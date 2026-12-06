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
    def log_message(self, *a):
        pass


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

    def __init__(self, navegador, servidor, estado=None, mobile=False, relogio=None, fuso='America/Sao_Paulo', texto_bruto=None, caminho=''):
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
            self.ctx.add_init_script(
                f"if (!sessionStorage.getItem('__semeado')) {{ localStorage.setItem({json.dumps(KEY)}, {json.dumps(texto)}); sessionStorage.setItem('__semeado', '1'); }}")
        self.page = self.ctx.new_page()
        if relogio:
            self.page.clock.install(time=relogio)
        self.erros_js = []
        self.page.on('pageerror', lambda e: self.erros_js.append(str(e)))

    def abrir(self, hash_=''):
        self.page.goto(f'{self.base}/{("#" + hash_) if hash_ else ""}')
        self.page.wait_for_selector('#app section', state='attached')
        self.page.wait_for_function("document.querySelector('#meta') && !/Carregando/.test(document.querySelector('#meta').textContent)")
        return self.page

    def estado(self):
        return self.page.evaluate(f'JSON.parse(localStorage.getItem({json.dumps(KEY)}))')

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
