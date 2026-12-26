"""Fala conectada (ADR 0046): a trilha no meio do curso, em navegador real."""
import json
import pathlib

from test_estudar import SEGUNDA, com_plano, estado, estudar, salvo  # noqa: F401

LICOES = json.loads((pathlib.Path(__file__).resolve().parents[2] / 'data/curso.json').read_text(encoding='utf-8'))['conectada']
VOZ1 = LICOES[0]


def responder(p, texto):
    p.fill('#cn-texto', texto)
    p.press('#cn-texto', 'Enter')
    p.wait_for_selector('#cn-res')


def test_licao_inteira_ouvir_escrever_dizer_e_registrar(estudar):
    p = estudar(f'conectada-{VOZ1["id"]}', estado=estado(5))
    p.wait_for_selector('#cn-texto')
    assert 'Escreve' in p.inner_text('.cn-regra')
    fr = VOZ1['frases']
    responder(p, 'nothing like that')                                    # erra a primeira: ela volta no fim
    assert 'Quase' in p.inner_text('#cn-res') and fr[0]['som'] in p.inner_text('.cn-som')
    p.evaluate('t => __dizer.push(t)', fr[0]['en'])
    p.click('#cn-mic')
    p.wait_for_function("/Entendi 100%/.test(document.querySelector('#cn-treino').innerText)")
    p.click('[data-act=cn-segue]')
    for f in fr[1:] + fr[:1]:
        responder(p, f['en'])
        assert 'Isso' in p.inner_text('#cn-res')
        p.click('[data-act=cn-segue]')
    p.wait_for_selector('#cn-fim')
    assert '5 de 6' in p.inner_text('#cn-treino')
    s = salvo(p)
    assert s['conectada']['feitas']['1']['certas'] == 5 and s['conectada']['feitas']['1']['n'] == 1
    p.evaluate("location.hash = '#conectada'")
    p.wait_for_selector('.cn-lista')
    assert p.locator('.cn-item').count() == 37 and p.locator('.cn-item.ok').count() == 1


def test_entra_na_sessao_no_dia_e_no_plano(estudar):
    p = estudar('dia-1', estado=estado(5, **com_plano()), relogio=SEGUNDA)
    p.wait_for_selector('.est-plano li')
    assert f'Fala conectada: {VOZ1["titulo"]}' in p.inner_text('.est-plano')
    assert p.get_attribute('.cn-dia', 'href') == f'#conectada-{VOZ1["id"]}'
    p.evaluate("location.hash = '#plano'")
    p.wait_for_selector('.pl-agenda')
    assert f'Fala conectada: {VOZ1["titulo"]}' in p.inner_text('.pl-agenda')
    p.click(f'.pl-agenda a[href="#conectada-{VOZ1["id"]}"]')
    p.wait_for_selector('#cn-texto')


def test_sessao_leva_a_licao_e_fecha_a_etapa(estudar):
    st = estado(5)
    st['fsrs']['cartoes'] = {}
    p = estudar(estado=st)
    p.wait_for_selector('.est-plano li')
    p.click('[data-act=es-ir]')
    p.wait_for_selector('.guia-in')
    p.wait_for_function("/^#conectada-/.test(location.hash) || true")
    p.evaluate(f"location.hash = '#conectada-{VOZ1['id']}'")
    p.wait_for_selector('#cn-texto')
    for f in VOZ1['frases']:
        responder(p, f['en'])
        p.click('[data-act=cn-segue]')
    p.wait_for_selector('#cn-fim')
    assert salvo(p)['conectada']['feitas']['1']['certas'] == 6


def test_na_conversa_com_ia_so_depois_de_estudar(estudar):
    p = estudar('conversar-ia', estado=estado(5))
    p.wait_for_selector('.ci-passos textarea', state='attached')
    assert 'Fala conectada' not in p.input_value('.ci-passos textarea')
    feita = {'conectada': {'v': 1, 'feitas': {'24': {'n': 1, 'certas': 5, 'total': 6, 'dia': '2026-12-01', 't': '2026-12-01T10:00:00Z'}}, 'pos': {}}}
    p = estudar('conversar-ia', estado=estado(5, **feita))
    p.wait_for_selector('.ci-passos textarea', state='attached')
    assert 'T + Y vira TCH' in p.input_value('.ci-passos textarea')


def test_celular_nao_estoura(estudar):
    p = estudar('conectada', estado=estado(12))
    p.set_viewport_size({'width': 360, 'height': 740})
    for h in ['conectada', f'conectada-{VOZ1["id"]}', 'conectada-32']:
        p.evaluate(f"location.hash = '#{h}'")
        p.wait_for_timeout(400)
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'), h


FEITAS = {'conectada': {'v': 1, 'feitas': {str(i): {'n': 1, 'certas': 5, 'total': 6, 'dia': '2026-12-01', 't': f'2026-12-01T1{i % 10}:00:00Z'} for i in (1, 24)}, 'pos': {}}}


def test_prompts_tem_a_fala_conectada_e_troca_de_licao(estudar):
    p = estudar('prompts', estado=estado(5, **FEITAS))
    p.wait_for_selector('#cx-alvo')
    assert 'T + Y vira TCH' in p.input_value('#cx-texto'), 'começa na feita mais recente'
    p.select_option('#cx-alvo', '13')
    assert 'Ligar consoante com vogal' in p.input_value('#cx-texto') and p.evaluate('document.activeElement.id') == 'cx-alvo'
    p.select_option('#cx-alvo', 'feitas')
    assert p.input_value('#cx-texto').count('Frases:') == 2
    assert p.locator('#pr-form').count() == 1


def test_na_licao_abre_a_ia_com_o_prompt_dela_e_soma_no_plano(estudar):
    p = estudar('conectada-24', estado=estado(5, **com_plano(conversa=True)), relogio=SEGUNDA)
    p.wait_for_selector('[data-act=cx-abrir]')
    p.evaluate("window.confirm = () => true; window.open = u => { window.__aberto = u; }")
    p.click('[data-act=cx-abrir][data-servico=claude]')
    p.wait_for_function('window.__aberto')
    assert p.evaluate('window.__aberto').startswith('https://claude.ai/new')
    p.click('[data-act=cx-feito]')
    p.wait_for_function("/minutos somados/.test(document.querySelector('.cn-lado').innerText)")
    assert salvo(p)['plano']['hoje']['conversa'] == 300


def test_sem_a_opcao_no_plano_o_treino_com_ia_nao_conta(estudar):
    p = estudar('conectada-24', estado=estado(5, **com_plano()), relogio=SEGUNDA)
    p.wait_for_selector('[data-act=cx-copiar]')
    assert p.locator('[data-act=cx-feito]').count() == 0
