"""ADR 0053 — navegação, persistência e uso em tela estreita."""
from test_estudar import estudar, salvo  # noqa: F401


def test_acervo(estudar):
    p = estudar()
    p.set_viewport_size({'width': 360, 'height': 760})
    p.click('.ac-topo a[href="#acervo"]')
    p.wait_for_selector('#ac-itens a[href="#aula-1"]')
    p.fill('#ac-q', 'símple present')
    p.click('[data-fav="aula-1"]')
    assert salvo(p)['acervo']['favoritos'] == ['aula-1']
    p.reload()
    p.select_option('#ac-modo', 'favoritos')
    assert p.locator('#ac-itens a').count() == 1
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    p.click('#ac-itens a[href="#aula-1"]')
    p.wait_for_url('**/#aula-1')
    assert salvo(p)['acervo']['recentes'] == ['aula-1']
    p.go_back()
    p.click('[data-fav="aula-1"]')
    assert salvo(p)['acervo']['favoritos'] == []
    p.click('#ac-limpar')
    p.select_option('#ac-tipo', 'Conversa')
    p.fill('#ac-q', 'Emma')
    p.wait_for_selector('#ac-itens a[href="#falar-conversa-1"]')


def test_acervo_sem_voz(pagina):
    pg = pagina()
    pg.page.route('**/data/fala.json*', lambda route: route.abort())
    p = pg.abrir('acervo')
    p.wait_for_selector('#ac-aviso:has-text("indisponíveis")')
    p.fill('#ac-q', 'Present Simple')
    p.wait_for_selector('#ac-itens a[href="#aula-1"]')
