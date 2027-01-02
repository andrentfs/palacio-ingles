"""Infraestrutura dos testes em navegador (Playwright + Chromium).

Serve a raiz do repositório num servidor local, como o GitHub Pages faria,
e bloqueia toda requisição para fora dele: os testes rodam sem rede e
registram quais domínios externos a página tentou acessar.
"""
import functools
import os
import http.server
import json
import pathlib
import socketserver
import threading
from urllib.parse import urlparse

import pytest
from playwright.sync_api import sync_playwright

RAIZ = pathlib.Path(__file__).resolve().parents[2]
KEY = 'palacio-ingles-v1'

# Domínios externos que o site já usava antes desta etapa (fontes e YouTube).
# Nenhum teste aceita domínio fora desta lista.
EXTERNOS_PERMITIDOS = {
    'fonts.googleapis.com', 'fonts.gstatic.com',
    'www.youtube.com', 'youtube.com', 'www.youtube-nocookie.com', 's.ytimg.com', 'i.ytimg.com',
}


class _Servidor(socketserver.ThreadingTCPServer):
    # O navegador pede dezenas de scripts em paralelo ao abrir o Palácio.
    # A fila padrão do Python 3.12 (5) pode recusar conexões no macOS.
    request_queue_size = 128


class _Silencioso(http.server.SimpleHTTPRequestHandler):
    """Servidor estático. Um caminho começando com /__lento/ responde o mesmo arquivo
    com 2,5 s de atraso, para simular uma biblioteca que demora a carregar."""
    def log_message(self, *a):
        pass

    def do_GET(self):
        if self.path.startswith('/__lento/'):
            import time
            time.sleep(2.5)
            self.path = self.path[len('/__lento'):]
        return super().do_GET()


@pytest.fixture(scope='session')
def servidor():
    handler = functools.partial(_Silencioso, directory=str(RAIZ))
    srv = _Servidor(('127.0.0.1', 0), handler)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f'http://127.0.0.1:{srv.server_address[1]}'
    srv.shutdown()


# Motor do navegador: PALACIO_NAVEGADOR=chromium (padrão), firefox ou webkit. O workflow
# .github/workflows/testes.yml roda a suíte nos três; localmente só o Chromium está instalado.
MOTOR = os.environ.get('PALACIO_NAVEGADOR', 'chromium')


@pytest.fixture(scope='session')
def navegador():
    with sync_playwright() as p:
        b = getattr(p, MOTOR).launch()
        yield b
        b.close()


LER_AREA = """() => Promise.race([navigator.clipboard.readText(),
    new Promise((_, no) => setTimeout(() => no(new Error('leitura da área de transferência indisponível')), 3000))])"""


ESPIAR_AREA = """() => {
  window.__copiou = [];
  navigator.clipboard.writeText = t => { window.__copiou.push(t); return Promise.resolve(); };
  navigator.clipboard.write = async itens => { for (const it of itens) { const b = await it.getType('text/plain'); window.__copiou.push(await b.text()); } };
}"""
NEGAR_AREA = """() => {
  navigator.clipboard.writeText = () => Promise.reject(new Error('sem clipboard'));
  navigator.clipboard.write = () => Promise.reject(new Error('sem clipboard'));
}"""


def espiar_clipboard(p):
    """Registra em window.__copiou o texto que o app ENTREGA à área de transferência (por write com ClipboardItem ou por writeText)."""
    p.evaluate(ESPIAR_AREA)


def negar_clipboard(p):
    """Recusa toda escrita na área de transferência: o app deve cair na caixa de contingência (.copybox)."""
    p.evaluate(NEGAR_AREA)


def texto_exportado(p, botao='[data-act=export]'):
    """Clica em exportar e devolve o texto exportado. Se o navegador deixa ler o que o app acabou de
    copiar (Chromium; no Firefox a leitura espera um clique em "Colar" e no WebKit é negada, por isso
    há limite de tempo), lê da área de transferência. Senão usa o mecanismo real de contingência do
    app: com a escrita recusada, ele mostra o texto numa caixa (.copybox)."""
    p.click(botao)
    p.wait_for_function("(document.querySelector('#toast')||{textContent:''}).textContent.length > 0")
    try:
        return p.evaluate(LER_AREA)
    except Exception:
        p.evaluate("() => { navigator.clipboard.writeText = () => Promise.reject(new Error('sem leitura da área de transferência')); }")
        p.click(botao)
        p.wait_for_selector('.copybox')
        return p.evaluate("document.querySelector('.copybox').value")


class Pagina:
    """Uma aba com estado inicial controlado e registro de requisições externas."""

    def __init__(self, navegador, servidor, estado=None, mobile=False, relogio=None, fuso='America/Sao_Paulo', texto_bruto=None, caminho='', init=None, chave=None):
        opts = {'viewport': {'width': 390, 'height': 844}, 'is_mobile': True, 'has_touch': True} if mobile else {}
        opts['timezone_id'] = fuso
        self.ctx = navegador.new_context(**opts)
        if MOTOR == 'chromium':   # só o Chromium tem essas permissões (o WebKit as recusa ao abrir a página); nos outros, os testes usam a caixa de texto
            self.ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=servidor)
        self.externos = set()
        self.base = servidor + caminho
        self.locais = []

        def rota(route):
            # O player nativo do WebKit cria blobs na origem do próprio servidor.
            if route.request.url.startswith('blob:' + servidor + '/'):
                return route.continue_()
            host = urlparse(route.request.url).hostname
            if host in ('127.0.0.1', 'localhost'):
                self.locais.append(urlparse(route.request.url).path)
                return route.continue_()
            self.externos.add(host)
            return route.abort()

        self.ctx.route('**/*', rota)
        if estado is not None or texto_bruto is not None:
            texto = texto_bruto if texto_bruto is not None else json.dumps(estado)
            ch = chave or KEY
            # semeia uma vez por contexto (vale para todas as abas dele)
            self.ctx.add_init_script(
                f"if (!localStorage.getItem('__semeado')) {{ localStorage.setItem({json.dumps(ch)}, {json.dumps(texto)}); localStorage.setItem('__semeado', '1'); }}")
        if init:
            self.ctx.add_init_script(init)
        self.relogio = relogio
        if relogio:   # no contexto, uma vez: vale para todas as abas (no WebKit, instalar por aba falha na segunda)
            self.ctx.clock.install(time=relogio)
        self.erros_js = []
        self.page = self.nova_aba()

    def nova_aba(self, init=None):
        """Outra aba no mesmo navegador: mesmo localStorage, eventos de storage reais."""
        pg = self.ctx.new_page()
        if init:
            pg.add_init_script(init)
        pg.on('pageerror', lambda e: self.erros_js.append(str(e)))
        return pg

    def abrir(self, hash_='', aba=None, base=None):
        pg = aba or self.page
        pg.goto(f'{base or self.base}/{("#" + hash_) if hash_ else ""}')
        pg.wait_for_selector('#app section', state='attached')
        pg.wait_for_function("document.querySelector('#meta') && !/Carregando/.test(document.querySelector('#meta').textContent)")
        return pg

    def estado(self, chave=None, aba=None):
        """O progresso confirmado. Na versão com IndexedDB, lido do banco pela própria página
        (Palacio.depuracao.salvo); nas versões em localStorage, da chave em uso. Com `chave`,
        lê aquela chave do localStorage (progresso legado)."""
        pg = aba or self.page
        pg.evaluate("() => window.Palacio && Palacio.ocioso ? Palacio.ocioso() : null")
        if chave is None and pg.evaluate("!!(window.Palacio && Palacio.depuracao)"):
            return pg.evaluate("Palacio.depuracao.salvo()")
        ch = chave or pg.evaluate("(window.Palacio && Palacio.armazem && Palacio.armazem.CHAVE) || 'palacio-ingles-v1'")
        doc = pg.evaluate(f'JSON.parse(localStorage.getItem({json.dumps(ch)}))')
        # nas versões em localStorage o progresso fica num envelope {formato, rev, estado}
        return doc['estado'] if isinstance(doc, dict) and 'formato' in doc and 'estado' in doc else doc

    def chaves(self):
        """Tudo o que o app guardou: chaves do localStorage e, na versão com IndexedDB, os
        registros do banco (principal, backup-anterior, meta e cópias 'copia:<tipo>:<id>')."""
        self.page.evaluate("() => window.Palacio && Palacio.ocioso ? Palacio.ocioso() : null")
        out = self.page.evaluate('Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)]))')
        if self.page.evaluate("!!(window.Palacio && Palacio.depuracao)"):
            out.update(self.page.evaluate("Palacio.depuracao.registros()"))
        return out

    def copias(self, tipo):
        """Cópias preservadas de um tipo ('nao-gravado', 'corrompido'...), nas duas versões."""
        prefixos = {'nao-gravado': ('palacio-nao-gravado', 'copia:nao-gravado:'), 'corrompido': ('palacio-corrompido', 'copia:corrompido:')}[tipo]
        return {k: v for k, v in self.chaves().items() if k.startswith(prefixos)}

    def item(self, chave):
        return self.page.evaluate(f'localStorage.getItem({json.dumps(chave)})')

    def fechar(self):
        self.ctx.close()


@pytest.fixture(scope='session')
def servidor_pages(tmp_path_factory):
    """Como no GitHub Pages: o site fica num subcaminho (/palacio-ingles/), não na raiz."""
    raiz = tmp_path_factory.mktemp('pages')
    (raiz / 'palacio-ingles').symlink_to(RAIZ, target_is_directory=True)
    handler = functools.partial(_Silencioso, directory=str(raiz))
    srv = _Servidor(('127.0.0.1', 0), handler)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f'http://127.0.0.1:{srv.server_address[1]}'
    srv.shutdown()


@pytest.fixture(scope='session')
def servidor_duas_versoes(tmp_path_factory):
    """Mesma origem servindo a versão nova (/novo/) e a publicada antes desta etapa (/antigo/),
    para testar uma aba antiga aberta durante a migração."""
    import subprocess
    raiz = tmp_path_factory.mktemp('versoes')
    antigo = raiz / 'antigo-worktree'
    subprocess.run(['git', '-C', str(RAIZ), 'worktree', 'add', '-f', '--detach', str(antigo), '77f0674'], check=True, capture_output=True)
    (raiz / 'novo').symlink_to(RAIZ, target_is_directory=True)
    (raiz / 'antigo').symlink_to(antigo, target_is_directory=True)
    handler = functools.partial(_Silencioso, directory=str(raiz))
    srv = _Servidor(('127.0.0.1', 0), handler)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f'http://127.0.0.1:{srv.server_address[1]}'
    srv.shutdown()
    subprocess.run(['git', '-C', str(RAIZ), 'worktree', 'remove', '--force', str(antigo)], capture_output=True)


@pytest.fixture(scope='session')
def servidor_v2_antigo(tmp_path_factory):
    """Mesma origem servindo a versão nova (/novo/) e a versão 2 em localStorage (/antigo/,
    commit 0972053, a auditada), para testar uma aba v2 que continua aberta depois da migração
    para o IndexedDB."""
    import subprocess
    raiz = tmp_path_factory.mktemp('v2')
    antigo = raiz / 'antigo-worktree'
    subprocess.run(['git', '-C', str(RAIZ), 'worktree', 'add', '-f', '--detach', str(antigo), '0972053'], check=True, capture_output=True)
    (raiz / 'novo').symlink_to(RAIZ, target_is_directory=True)
    (raiz / 'antigo').symlink_to(antigo, target_is_directory=True)
    handler = functools.partial(_Silencioso, directory=str(raiz))
    srv = _Servidor(('127.0.0.1', 0), handler)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f'http://127.0.0.1:{srv.server_address[1]}'
    srv.shutdown()
    subprocess.run(['git', '-C', str(RAIZ), 'worktree', 'remove', '--force', str(antigo)], capture_output=True)


@pytest.fixture
def pagina(navegador, servidor):
    criadas = []

    def fabrica(servidor_base=None, **kw):
        p = Pagina(navegador, servidor_base or servidor, **kw)
        criadas.append(p)
        return p

    yield fabrica
    for p in criadas:
        assert not p.erros_js, f'erros de JavaScript na página: {p.erros_js}'
        assert p.externos <= EXTERNOS_PERMITIDOS, f'requisição externa nova: {p.externos - EXTERNOS_PERMITIDOS}'
        p.fechar()


def pytest_collection_modifyitems(config, items):
    """Testes de reprodução de um problema ainda não corrigido (listado em PENDENTES no
    módulo) rodam como falha esperada estrita: se passarem antes da correção, o teste
    não reproduz nada e a suíte acusa."""
    for item in items:
        pendentes = getattr(item.module, 'PENDENTES', set())
        partes = item.name.split('_')
        if len(partes) > 1 and partes[1] in pendentes:
            item.add_marker(pytest.mark.xfail(strict=True, reason=f'{partes[1]}: reproduzido; correção em commit posterior'))


def falha_gravacao(erro='QuotaExceededError', alvo='principal', ls_prefixos=('palacio-ingles', 'palacio-backup')):
    """JS que faz a gravação do progresso falhar (simulação: o navegador real não foi levado ao
    limite de espaço). Vale para os dois meios, para o mesmo teste rodar no código auditado
    (localStorage) e no atual (IndexedDB):
    - localStorage: setItem das chaves com `ls_prefixos` lança `erro`;
    - IndexedDB: put da chave `alvo` ('*' = qualquer uma) lança `erro`; com erro 'AbortError',
      o put acontece e a transação é abortada logo em seguida (aborto real do IndexedDB).
    Só age enquanto window.__semFalha não for true."""
    return f"""(() => {{
      const nome = {json.dumps(erro)}, alvo = {json.dumps(alvo)}, prefixos = {json.dumps(list(ls_prefixos))};
      const ativa = () => !window.__semFalha;
      const _set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {{
        if (ativa() && prefixos.some(p => String(k).startsWith(p))) throw new DOMException('falha simulada', nome);
        return _set.call(this, k, v);
      }};
      if (window.IDBObjectStore) {{
        const _put = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (v, k) {{
          if (ativa() && (alvo === '*' || String(k) === alvo || String(k).startsWith(alvo))) {{
            if (nome === 'AbortError') {{ const r = _put.call(this, v, k); this.transaction.abort(); return r; }}
            throw new DOMException('falha simulada', nome);
          }}
          return _put.call(this, v, k);
        }};
      }}
    }})();"""
