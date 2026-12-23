"""ADR 0040: depois de uma atualização, o navegador que guardou a versão antiga usa os arquivos novos."""
import functools
import http.server
import json
import shutil
import socketserver
import subprocess
import threading

import pytest

from conftest import MOTOR, RAIZ


class _ComCache(http.server.SimpleHTTPRequestHandler):
    """Como o GitHub Pages: tudo pode ficar guardado por 10 minutos. Só o index é sempre buscado, para o teste não esperar."""
    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store' if self.path.split('?')[0].endswith(('/', 'index.html')) else 'max-age=600')
        super().end_headers()


@pytest.fixture
def site(tmp_path):
    for d in ('assets', 'data'):
        shutil.copytree(RAIZ / d, tmp_path / d)
    shutil.copy(RAIZ / 'index.html', tmp_path)
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(_ComCache, directory=str(tmp_path)))
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield tmp_path, f'http://127.0.0.1:{srv.server_address[1]}/'
    srv.shutdown()


def mudar(pasta, titulo, versionar):
    js = pasta / 'assets' / 'app.js'
    js.write_text(f"window.__versao = {json.dumps(titulo)};\n" + (RAIZ / 'assets' / 'app.js').read_text(encoding='utf-8'), encoding='utf-8')
    curso = json.loads((RAIZ / 'data' / 'curso.json').read_text(encoding='utf-8'))
    curso['aulas'][0]['titulo'] = titulo
    (pasta / 'data' / 'curso.json').write_text(json.dumps(curso), encoding='utf-8')
    if versionar:
        subprocess.run(['node', str(RAIZ / 'scripts' / 'versionar.js'), '--raiz', str(pasta)], check=True, capture_output=True)


def ler(pg, url):
    pg.goto('about:blank')
    pg.goto(url + '#aula-1')
    pg.wait_for_selector('#app h1')
    return [pg.evaluate('window.__versao'), pg.inner_text('#app h1').strip()]


def test_atualizacao_nao_mistura_arquivo_antigo_com_novo(navegador, site):
    pasta, url = site
    mudar(pasta, 'antiga', True)
    ctx = navegador.new_context()                          # sem rotas: interceptar pedidos desliga o cache do navegador
    pg = ctx.new_page()
    assert ler(pg, url) == ['antiga', 'antiga']
    mudar(pasta, 'nova', False)
    if MOTOR == 'chromium':
        assert ler(pg, url) == ['antiga', 'antiga'], 'sem mudar a versão, o navegador usa o que guardou: é o problema'
    mudar(pasta, 'nova', True)
    assert ler(pg, url) == ['nova', 'nova']
    ctx.close()
