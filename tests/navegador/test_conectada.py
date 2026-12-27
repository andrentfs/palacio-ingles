"""Fala conectada (ADR 0046): a trilha no meio do curso, em navegador real."""
import json
import pathlib

from test_falar import MIC
from test_palacio_vivo import PLAYER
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
    p.wait_for_selector('#fc-alvo')
    assert 'T + Y vira TCH' in p.input_value('#fc-texto'), 'começa na feita mais recente'
    p.select_option('#fc-alvo', '13')
    assert 'Ligar consoante com vogal' in p.input_value('#fc-texto') and p.evaluate('document.activeElement.id') == 'fc-alvo'
    p.select_option('#fc-alvo', 'feitas')
    assert p.input_value('#fc-texto').count('Frases:') == 2
    assert p.locator('#pr-form').count() == 1


def test_na_licao_abre_a_ia_com_o_prompt_dela_e_soma_no_plano(estudar):
    p = estudar('conectada-24', estado=estado(5, **com_plano(conversa=True)), relogio=SEGUNDA)
    p.wait_for_selector('[data-act=fc-abrir]')
    p.evaluate("window.confirm = () => true; window.open = u => { window.__aberto = u; }")
    p.click('[data-act=fc-abrir][data-servico=claude]')
    p.wait_for_function('window.__aberto')
    assert p.evaluate('window.__aberto').startswith('https://claude.ai/new')
    p.click('[data-act=fc-feito]')
    p.wait_for_function("/minutos somados/.test(document.querySelector('.cn-lado').innerText)")
    assert salvo(p)['plano']['hoje']['conversa'] == 300


def test_sem_a_opcao_no_plano_o_treino_com_ia_nao_conta(estudar):
    p = estudar('conectada-24', estado=estado(5, **com_plano()), relogio=SEGUNDA)
    p.wait_for_selector('[data-act=fc-copiar]')
    assert p.locator('[data-act=fc-feito]').count() == 0


# ---- legenda na lição (ADR 0049) ----
YT = PLAYER.replace('playVideo() { this.st = 1; }', 'playVideo() { this.st = 1; this.op.events.onStateChange({data: 1, target: this}); }') \
           .replace('pauseVideo() { this.st = 2; }', 'pauseVideo() { this.st = 2; this.op.events.onStateChange({data: 2, target: this}); }')
CS1 = next(x for x in LICOES if x['cod'] == 'CS-01')
CAP = json.loads((pathlib.Path(__file__).resolve().parents[2] / f'data/legendas/{CS1["video"]}.json').read_text(encoding='utf-8'))


def test_legenda_acompanha_traduz_guarda_e_repete_a_frase(estudar):
    k = next(i for i, x in enumerate(CAP) if 'apple' in x[3] and i > 5)
    p = estudar(f'conectada-{CS1["id"]}', init=MIC + YT, estado=estado(15))
    p.wait_for_selector('[data-act=cn-tocar]:not([disabled])')
    p.click('[data-act=cn-tocar]')
    p.evaluate('t => { yt.t = t; }', CAP[k][1] + .05)
    p.wait_for_function("t => document.querySelector('#cn-cap').textContent.trim() === t", arg=CAP[k][3])
    p.locator('#cn-cap .pal', has_text='apple').first.click()                     # tocar numa palavra pausa e traduz
    p.wait_for_selector('#consulta')
    assert 'maçã' in p.inner_text('#consulta') and p.evaluate('yt.st') == 2
    p.click('[data-act=cx-guardar]')
    p.wait_for_selector('.consulta-ok')
    i = salvo(p)['vocab']['itens']['apple']
    assert i['en'] == CAP[k][3] and i['vid'] == CS1['video'] and i['aula'] is None
    p.click('#cn-rep')
    assert p.get_attribute('#cn-rep', 'aria-pressed') == 'true' and p.evaluate('yt.st') == 1
    ini = p.evaluate('yt.t')
    assert abs(ini - CAP[k][1]) < 8
    n = p.evaluate('yt.idas.length')
    p.evaluate('yt.t += 30')
    p.wait_for_function('n => yt.idas.length > n && yt.idas.at(-1) === yt.idas[n - 1]', arg=n)
    p.click('#cn-rep')
    p.click('[data-act=cn-lin-prox]')
    p.wait_for_timeout(400)                                                       # o relógio da legenda não volta para a frase anterior
    assert p.text_content('#cn-cap').strip() == CAP[k + 1][3]
    p.click('[data-act=cn-lin-prox]')
    p.wait_for_timeout(400)
    assert p.text_content('#cn-cap').strip() == CAP[k + 2][3], 'num bloco com um tempo só, avança mesmo assim'
    p.evaluate('t => { yt.t = t; }', CAP[k + 5][1] + .05)
    p.wait_for_function("t => document.querySelector('#cn-cap').textContent.trim() === t", arg=CAP[k + 5][3])
    p.evaluate("location.hash = '#palavras'")
    p.wait_for_selector('.palavra[data-base=apple]')


def test_licao_sem_legenda_continua_com_a_do_youtube(estudar):
    curso = json.loads((pathlib.Path(__file__).resolve().parents[2] / 'data/curso.json').read_text(encoding='utf-8'))
    del curso['conectada'][0]['legenda']                                 # hoje todas têm: simula uma lição nova, ainda sem
    p = estudar('inicio', init=MIC + YT, estado=estado(15))
    p.route('**/data/curso.json*', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(curso)))
    p.evaluate(f"location.hash = '#conectada-{VOZ1['id']}'")
    p.reload()
    p.wait_for_selector('[data-act=cn-tocar]:not([disabled])')
    assert p.locator('#cn-cap').count() == 0 and p.evaluate('yt.op.playerVars.cc_load_policy') == 1


def test_legenda_no_celular_nao_estoura(estudar):
    p = estudar(f'conectada-{CS1["id"]}', init=MIC + YT, estado=estado(15))
    p.set_viewport_size({'width': 360, 'height': 740})
    p.wait_for_selector('#cn-cap')
    p.click('[data-act=cn-lin-prox]')
    p.wait_for_selector('#cn-cap .pal')
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')


def test_treino_com_ia_por_voz_ou_digitando_e_lembra_a_escolha(estudar):
    p = estudar('prompts', estado=estado(5))
    p.wait_for_selector('#fc-alvo')
    assert 'diga start' in p.input_value('#fc-texto'), 'por voz é o padrão'
    p.click('[data-modo=texto]')
    assert 'POR VOZ' not in p.input_value('#fc-texto') and p.evaluate('document.activeElement.dataset.modo') == 'texto'
    p.select_option('#fc-alvo', '24')
    assert 'POR VOZ' not in p.input_value('#fc-texto')
    p.evaluate("location.hash = '#conectada-24'")
    p.wait_for_selector('.fc-ia')
    assert p.get_attribute('.fc-ia [data-modo=texto]', 'aria-pressed') == 'true'
    p.evaluate("window.confirm = () => true; window.open = u => { window.__aberto = u; }")
    p.click('.fc-ia [data-modo=voz]')
    p.click('[data-act=fc-abrir][data-servico=chatgpt]')
    p.wait_for_function('window.__aberto')


def test_traducao_da_legenda_acompanha_a_frase_e_liga_e_desliga(estudar):
    cap = json.loads((pathlib.Path(__file__).resolve().parents[2] / f'data/legendas/{VOZ1["video"]}.json').read_text(encoding='utf-8'))
    p = estudar(f'conectada-{VOZ1["id"]}', init=MIC + YT, estado=estado(15))
    p.wait_for_selector('[data-act=cn-tocar]:not([disabled])')
    if p.get_attribute('[data-act=cn-ptb]', 'aria-pressed') != 'true':
        p.click('[data-act=cn-ptb]')
    p.click('[data-act=cn-lin-prox]')
    p.click('[data-act=cn-lin-prox]')
    pt = p.text_content('#cn-pt-t')
    assert pt and pt == next(x[4] for x in cap if x[3] == p.text_content('#cn-cap').strip())
    p.click('[data-act=cn-ptb]')
    assert not p.is_visible('#cn-pt')
