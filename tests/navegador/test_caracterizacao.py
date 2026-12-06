"""Testes de caracterização: descrevem o comportamento do app ANTES das fases F0 e F1.

Eles foram escritos e executados contra o código anterior, e continuam
valendo depois: qualquer quebra aqui é regressão de um recurso existente.
Os testes olham para o que o aluno vê, não para o formato interno do estado.
"""
import json


def aula(**kw):
    base = {'viu': False, 'pct': 0, 'seen': '', 'fila': None, 'pos': 0, 'primeira': 0, 'pratica': False,
            'frase': '', 'veredito': '', 'ai': None, 'voz': {}, 'status': 'pendente', 'data': ''}
    base.update(kw)
    return base


def concluida(data='2026-11-20'):
    return aula(viu=True, pratica=True, veredito='correta', status='concluido', data=data)


def test_palacio_mostra_as_5_aulas_do_dia_1(pagina):
    p = pagina().abrir()
    links = p.eval_on_selector_all('a[href^="#aula-"]', 'as => [...new Set(as.map(a => a.getAttribute("href")))]')
    for n in range(1, 6):
        assert f'#aula-{n}' in links


def test_pratica_erro_volta_para_a_fila_e_vira_ponto_fraco(pagina):
    pg = pagina(estado={'aulas': {'3': aula(viu=True)}, 'videos': {}, 'erros': {}})
    p = pg.abrir('aula-3')
    p.wait_for_selector('#ans')
    assert 'hour' in p.inner_text('.ex')
    p.fill('#ans', 'a')
    p.click('[data-act=check]')
    p.wait_for_selector('.fb.no')
    assert 'an' in p.inner_text('.fb.no')
    total = p.inner_text('.pbar')
    assert 'com repetições' in total  # o erro voltou para o fim da fila
    p.goto(pg.base + '/#revisao')
    p.wait_for_selector('h2:has-text("Pontos fracos")')
    fracos = p.inner_text('.panel:below(h2:has-text("Pontos fracos"))')
    assert 'It takes an hour to get there.' in fracos and 'errou 1x' in fracos


def test_acerto_de_primeira_conta_e_avanca(pagina):
    pg = pagina(estado={'aulas': {'3': aula(viu=True)}, 'videos': {}, 'erros': {}})
    p = pg.abrir('aula-3')
    p.wait_for_selector('#ans')
    p.fill('#ans', 'an')
    p.click('[data-act=check]')
    p.wait_for_selector('.fb.ok')
    assert '1 acertos de primeira' in p.inner_text('.pbar')
    p.click('#nextbtn')
    p.wait_for_function("document.querySelector('.pbar b').textContent.startsWith('Exercício 2')")


def test_revisao_mostra_cartoes_das_concluidas(pagina):
    estado = {'aulas': {str(i): concluida() for i in (1, 2, 3)}, 'videos': {}, 'erros': {'3:0': 2}}
    p = pagina(estado=estado).abrir('revisao')
    p.wait_for_selector('.flash')
    assert p.locator('.flash').count() == 3
    assert 'errou 2x' in p.inner_text('#app')
    p.click('#flash-3 [data-act=flip]')
    assert 'open' in p.get_attribute('#flash-3', 'class')


def test_concluir_aula_marca_e_vai_para_a_proxima_pendente(pagina):
    estado = {'aulas': {'3': aula(viu=True, pratica=True, veredito='correta')}, 'videos': {}, 'erros': {}}
    pg = pagina(estado=estado)
    p = pg.abrir('aula-3')
    p.click('[data-act=step][data-n="4"]')
    p.click('[data-act=done]')
    p.wait_for_function("location.hash === '#aula-1'")  # a primeira aula ainda pendente
    st = pg.estado()
    assert st['aulas']['3']['status'] == 'concluido'


def test_exportar_e_importar_progresso_v1(pagina):
    pg = pagina(estado={'aulas': {'1': concluida()}, 'videos': {}, 'erros': {}})
    p = pg.abrir('revisao')
    p.click('[data-act=export]')
    exportado = json.loads(p.evaluate('navigator.clipboard.readText()'))
    assert exportado['aulas']['1']['status'] == 'concluido'

    novo = {'aulas': {'1': concluida(), '2': concluida()}, 'videos': {}, 'erros': {'2:1': 1}}
    p.fill('#importbox', json.dumps(novo))
    p.click('[data-act=import]')
    # a importação só troca a tela depois de confirmar a gravação (auditoria A3): esperar o resultado
    p.wait_for_function("document.querySelectorAll('.flash').length === 2")
    assert p.locator('.flash').count() == 2
    assert pg.estado()['aulas']['2']['status'] == 'concluido'


def test_importar_texto_invalido_nao_apaga_nada(pagina):
    pg = pagina(estado={'aulas': {'1': concluida()}, 'videos': {}, 'erros': {}})
    p = pg.abrir('revisao')
    p.fill('#importbox', '{isso não é json')
    p.click('[data-act=import]')
    p.wait_for_function("document.querySelector('#toast').textContent.includes('não é um progresso válido')")
    assert pg.estado()['aulas']['1']['status'] == 'concluido'


def test_apagar_progresso_pede_dois_toques(pagina):
    pg = pagina(estado={'aulas': {'1': concluida()}, 'videos': {}, 'erros': {}})
    p = pg.abrir('revisao')
    p.click('[data-act=reset]')
    assert pg.estado()['aulas']['1']['status'] == 'concluido'
    p.click('[data-act=reset]')
    p.wait_for_function("document.querySelector('#toast').textContent.includes('apagado')")
    assert not pg.estado()['aulas']


def test_celular_sem_rolagem_horizontal(pagina):
    pg = pagina(estado={'aulas': {'3': aula(viu=True)}, 'videos': {}, 'erros': {}}, mobile=True)
    for h in ('palacio', 'aula-3', 'revisao'):
        p = pg.abrir(h)
        largura = p.evaluate('[document.documentElement.scrollWidth, innerWidth]')
        assert largura[0] <= largura[1] + 1, f'{h}: conteúdo mais largo que a tela {largura}'
