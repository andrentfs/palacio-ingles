import json
from test_estudar import estado


def test_inicio_atalhos_e_caderno(pagina):
    pg = pagina(estado=estado())
    p = pg.abrir('palacio')
    p.set_viewport_size({'width': 360, 'height': 740})
    assert p.get_attribute('.in-resumo .btn', 'href') == '#aula-4'
    p.click('#in-opcoes summary')
    p.check('#in-opcoes input[value=blocos]')
    p.check('#in-opcoes input[value=pronuncia]')
    p.click('#in-salvar')
    p.wait_for_selector('#in-opcoes p:has-text("até cinco")')
    p.uncheck('#in-opcoes input[value=blocos]')
    p.click('#in-salvar')
    p.wait_for_selector('#in-opcoes p:has-text("salvas")')
    p.reload()
    p.wait_for_selector('#in-opcoes a[href="#pronuncia"]')
    p.click('#in-opcoes a[href="#caderno"]')
    p.fill('#in-corpo textarea', '<b>Good morning</b>')
    p.click('#in-nota')
    p.wait_for_selector('#in-corpo p:has-text("Caderno salvo")')
    p.reload()
    assert p.inner_text('#in-notas p') == '<b>Good morning</b>'
    assert not p.locator('#in-notas b').count()


def test_semana_previa_e_marcacao(pagina):
    pg = pagina(estado=estado())
    p = pg.abrir('semanal')
    p.fill('#in-json', json.dumps({'schema': 'palacio/semana-1', 'dias': [
        {'atividade': 'falar', 'minutos': 10, 'meta': 'Falar de casa'}] * 7}))
    p.click('#in-ver')
    assert p.locator('#in-previa article').count() == 7
    assert p.locator('#in-plano article').count() == 0
    p.click('#in-usar')
    p.wait_for_selector('#in-corpo p:has-text("Semana salva")')
    p.check('[data-dia="0"]')
    p.evaluate('Palacio.ocioso()')
    p.reload()
    assert p.is_checked('[data-dia="0"]')
    assert not p.is_checked('[data-dia="1"]')


def test_praticas_do_inicio(pagina):
    pg = pagina()
    p = pg.abrir('ouvido')
    p.click('a[href="#falar-escuta-12"]')
    p.wait_for_selector('#fl-transcricao')
    for rota in ['blocos', 'viagem', 'cotidiano', 'situacoes', 'pronuncia']:
        p.evaluate('h => location.hash = h', rota)
        p.wait_for_selector(f'#in-corpo[data-area="{rota}"] a[href^="#falar-"]')
