"""Infraestrutura dos testes em navegador (Playwright + Chromium).

Serve a raiz do repositório num servidor local, como o GitHub Pages faria,
e bloqueia toda requisição para fora dele: os testes rodam sem rede e
registram quais domínios externos a página tentou acessar.
"""
import functools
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
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), handler)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f'http://127.0.0.1:{srv.server_address[1]}'
    srv.shutdown()


@pytest.fixture(scope='session')
def navegador():
    with sync_playwright() as p:
        b = p.chromium.launch()
        yield b
        b.close()


class Pagina:
    """Uma aba com estado inicial controlado e registro de requisições externas."""

    def __init__(self, navegador, servidor, estado=None, mobile=False, relogio=None, fuso='America/Sao_Paulo', texto_bruto=None, caminho='', init=None, chave=None):
        opts = {'viewport': {'width': 390, 'height': 844}, 'is_mobile': True, 'has_touch': True} if mobile else {}
        opts['timezone_id'] = fuso
        self.ctx = navegador.new_context(**opts)
        self.ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=servidor)
        self.externos = set()
        self.base = servidor + caminho
        self.locais = []

        def rota(route):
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
        self.erros_js = []
        self.page = self.nova_aba()

    def nova_aba(self, init=None):
        """Outra aba no mesmo navegador: mesmo localStorage, eventos de storage reais."""
        pg = self.ctx.new_page()
        if init:
            pg.add_init_script(init)
        if self.relogio:
            pg.clock.install(time=self.relogio)
        pg.on('pageerror', lambda e: self.erros_js.append(str(e)))
        return pg

    def abrir(self, hash_='', aba=None, base=None):
        pg = aba or self.page
        pg.goto(f'{base or self.base}/{("#" + hash_) if hash_ else ""}')
        pg.wait_for_selector('#app section', state='attached')
        pg.wait_for_function("document.querySelector('#meta') && !/Carregando/.test(document.querySelector('#meta').textContent)")
        return pg

    def estado(self, chave=None):
        """O progresso salvo, lido direto do armazenamento (a chave em uso pela versão do app)."""
        # espera a gravação pendente da página (a partir da v2 ela é assíncrona)
        self.page.evaluate("() => window.Palacio && Palacio.ocioso ? Palacio.ocioso() : null")
        ch = chave or self.page.evaluate("(window.Palacio && Palacio.armazem && Palacio.armazem.CHAVE) || 'palacio-ingles-v1'")
        doc = self.page.evaluate(f'JSON.parse(localStorage.getItem({json.dumps(ch)}))')
        # a partir da v2 o progresso fica num envelope {formato, rev, estado}
        return doc['estado'] if isinstance(doc, dict) and 'formato' in doc and 'estado' in doc else doc

    def chaves(self):
        self.page.evaluate("() => window.Palacio && Palacio.ocioso ? Palacio.ocioso() : null")
        return self.page.evaluate('Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)]))')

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
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), handler)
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
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), handler)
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
