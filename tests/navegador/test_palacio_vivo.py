"""ADRs 0032 a 0037 no navegador: cômodo pintado pela memória, passeio no palco, palavras, treino dos erros,
nivelamento, escuta e player com a legenda pela metade. O player do YouTube é falso (o conftest bloqueia a rede externa)."""
import json

import pytest
from conftest import RAIZ

MANHA = '2026-12-06T13:00:00Z'
CURSO = {a['id']: a for a in json.loads((RAIZ / 'data/curso.json').read_text(encoding='utf-8'))['aulas']}
VAZIO = {'v': 2, 'aulas': {}, 'videos': {}, 'erros': {}, 'eventos': [], 'fsrs': {'cartoes': {}, 'revlog': []}, 'revisaoAtual': None}
FEITA = {'viu': True, 'pratica': True, 'status': 'concluido', 'data': '2026-12-01', 'voz': {}}


def estado(aulas=(), **x):
    e = json.loads(json.dumps(VAZIO))
    e['aulas'] = {str(i): dict(FEITA) for i in aulas}
    e['fsrs']['cartoes'] = {str(i): {'pendente': True, 'desde': '2026-12-01', 'origem': 'aula'} for i in aulas}
    e.update(x)
    return e


PLAYER = """
window.YT = {Player: class {
  constructor(id, op) { window.yt = this; this.t = 0; this.st = 2; this.idas = []; this.op = op;
    const el = document.getElementById(id); const f = document.createElement('div'); f.id = id; f.className = 'player-falso'; f.style.cssText = 'position:absolute;inset:0'; if (el) el.replaceWith(f);
    setTimeout(() => op.events.onReady && op.events.onReady({target: this}), 5); }
  getPlayerState() { return this.st; } getCurrentTime() { return this.t; } getDuration() { return 600; }
  getPlaybackRate() { return 1; } getAvailablePlaybackRates() { return [1]; } setPlaybackRate() {}
  seekTo(t) { this.t = t; this.idas.push(t); } playVideo() { this.st = 1; } pauseVideo() { this.st = 2; }
  loadVideoById(a) { this.carga = a; } cueVideoById(a) { this.fila = a; } destroy() {} unloadModule() {}
}};
"""

# voz do navegador falsa, trocada inteira: nem todo navegador de teste tem uma, nem deixa mudar o método
VOZ = """window.__falas = []; window.SpeechSynthesisUtterance = function (t) { this.text = t; };
Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => [{ lang: 'en-US', name: 'x' }], cancel() {}, speak: u => __falas.push([u.text, u.rate]), addEventListener() {} } });"""


def sem_sobra(p):
    return p.evaluate('document.documentElement.scrollWidth - innerWidth') <= 0


def test_so_a_legenda_entra_no_player_ate_a_metade_e_sai_com_o_mouse(pagina):
    pg = pagina(init=PLAYER)
    p = pg.abrir('aula-3')
    p.wait_for_function('window.yt')
    for t in (0, 30):
        p.evaluate(f'yt.t = {t}; yt.st = 1')
        p.wait_for_timeout(400)
        fora = p.evaluate("""() => { const v = document.querySelector('.video'), r = v.getBoundingClientRect(); v.scrollIntoView({block: 'center'}); const q = v.getBoundingClientRect(), ruins = [];
          for (const x of [.05, .5, .95]) for (const y of [.05, .5, .8]) { const e = document.elementFromPoint(q.left + q.width * x, q.top + q.height * y); if (!e.closest('.video') || !e.classList.contains('player-falso')) ruins.push(e.className || e.tagName); }
          return { ruins, dentro: (c => Math.round((q.bottom - c.top) / c.height * 100))(document.querySelector('#vcap').getBoundingClientRect()) }; }""")
        assert fora['ruins'] == [] and 45 <= fora['dentro'] <= 55, fora
    dentro = """() => { const v = document.querySelector('.video').getBoundingClientRect(), c = document.querySelector('#vcap').getBoundingClientRect(); return v.bottom - c.top; }"""
    p.hover('.video', position={'x': 60, 'y': 60})                       # controles do YouTube livres
    p.wait_for_function(f'({dentro})() < 0')
    p.hover('#vcap')                                                     # indo até a palavra, ela não foge
    p.wait_for_timeout(300)
    assert p.evaluate(dentro) < 0
    p.hover('h1')
    p.wait_for_function(f'({dentro})() > 20')
    assert p.evaluate('yt.op.playerVars.controls') == 1
    assert p.inner_text('#vcap').strip()


def test_pausa_com_pergunta_nunca_prende_o_video_e_pode_ser_desligada(pagina):
    pg = pagina(init=PLAYER)
    p = pg.abrir('aula-3')
    p.wait_for_function('window.yt')
    pausa = CURSO[3]['paradas'][0]
    p.evaluate(f"yt.t = {pausa['t'] + .2}; yt.st = 1")
    p.wait_for_selector('#parada:not([hidden]) .opts')
    assert p.evaluate('yt.st') == 2
    p.evaluate(f"yt.st = 1; yt.t = {pausa['fim'] + .5}")          # só deu play, sem responder nem pular
    p.wait_for_selector('#parada .fb')
    p.evaluate("document.querySelector('[data-pausas]').click()")
    outra = CURSO[3]['paradas'][1]
    p.evaluate(f"yt.st = 1; yt.t = {outra['t'] + .2}")
    p.wait_for_timeout(700)
    assert p.evaluate('yt.st') == 1, 'com a opção desligada, o vídeo segue'


@pytest.mark.parametrize('aula', [46, 132, 218])
def test_aula_nova_pausa_pergunta_e_confere_a_aposta(pagina, aula):
    p = pagina(init=PLAYER).abrir(f'aula-{aula}')
    p.wait_for_function('window.yt')
    for q in next(a for a in CURSO.values() if a['id'] == aula)['paradas']:
        p.evaluate(f"yt.t = {q['t'] + .1}; yt.st = 1")
        p.wait_for_function('t => document.querySelector("#parada:not([hidden]) h3")?.textContent === t', arg=q['frase'])
        p.evaluate("v => [...document.querySelectorAll('#parada .opts button')].find(b => b.dataset.v === v).click()", q['resposta'])
        p.click('[data-act=pz-go]')
        p.evaluate(f"yt.t = {q['fim'] + .2}; yt.st = 1")
        p.wait_for_selector('#parada .fb.ok')


def test_tocar_na_palavra_traduz_guarda_com_a_frase_e_volta_no_dia_seguinte(pagina):
    pg = pagina(init=PLAYER, relogio=MANHA)
    p = pg.abrir('aula-3')
    p.wait_for_function('window.yt')
    legenda = json.loads((RAIZ / f"data/legendas/{CURSO[3]['video']['id']}.json").read_text(encoding='utf-8'))
    linha = next(x for x in legenda if 'cookie' in x[3].lower())
    p.evaluate(f'yt.t = {linha[1] + .1}; yt.st = 1')
    pg.ctx.clock.run_for(600)
    p.click('#vcap .pal:text-is("cookie")')
    p.wait_for_selector('#consulta')
    assert 'biscoito' in p.inner_text('#consulta') and p.evaluate('yt.st') == 2, 'o vídeo pausa para ler'
    p.click('#cx-guardar')
    p.wait_for_selector('.consulta-ok')
    item = pg.estado()['vocab']['itens']['cookie']
    assert item['en'] == linha[3] and item['aula'] == 3 and item['ini'] < item['fim'] and item['cartao'] is None
    pg.abrir('palavras')
    assert not p.locator('a[href="#palavras-treino"]').count(), 'no mesmo dia ainda não mede memória'
    pg.ctx.clock.fast_forward(24 * 3600 * 1000)
    pg.abrir('revisao'); p.reload(); p.wait_for_selector('#atalho-palavras')
    p.click('#atalho-palavras')
    p.wait_for_selector('#ans')
    assert 'cookie' not in p.inner_text('#palavras-treino').lower().replace(item['enPt'].lower(), '')
    p.fill('#ans', 'cake'); p.click('[data-act=pv-check]')
    p.wait_for_selector('#pv-aviso')
    p.fill('#ans', 'cookie'); p.keyboard.press('Enter')
    p.wait_for_selector('#pv-fb')
    e = pg.estado()
    assert e['vocab']['itens']['cookie']['cartao']['dueAt'] and e['vocab']['itens']['cookie']['n'] == 1
    assert e['fsrs'] == {'cartoes': {}, 'revlog': []}, 'palavra não mexe na agenda das aulas'
    p.click('#nextbtn'); p.wait_for_selector('#pv-fim')
    assert '1 de 1' in p.inner_text('#palavras-treino')


def test_repetir_a_frase_e_esconder_a_legenda(pagina):
    pg = pagina(init=PLAYER)
    p = pg.abrir('aula-3')
    p.wait_for_function('window.yt')
    p.evaluate('yt.t = 30; yt.st = 1'); p.wait_for_selector('#vcap .pal')
    p.click('#lin-rep')
    ini = p.evaluate('yt.idas.at(-1)')
    p.evaluate('yt.t = yt.t + 15')
    p.wait_for_function(f'yt.idas.length >= 2 && yt.idas.at(-1) === {ini}')
    assert p.get_attribute('#lin-rep', 'aria-pressed') == 'true'
    p.click('[data-act=lin-prox]')
    assert p.evaluate('yt.idas.at(-1)') > ini
    p.click('#lin-rep')
    assert p.get_attribute('#lin-rep', 'aria-pressed') == 'false'
    p.click('.icon.cc[data-act=cc]')
    p.wait_for_selector('.vcap-espiar')
    assert not p.locator('#vcap .pal').count()
    p.click('.vcap-espiar')
    p.wait_for_selector('#vcap .pal')


def test_treino_dos_erros_abate_o_erro_e_nao_muda_a_agenda(pagina):
    pg = pagina(estado=estado((3,), erros={'a003-x2': 1}), relogio=MANHA)
    p = pg.abrir('revisao')
    antes = pg.estado()['fsrs']
    p.click('#atalho-treino')
    p.wait_for_selector('#treino')
    errada = p.locator('[data-act=tr-opt]:not([data-v="the"])').first
    errada.click()
    p.wait_for_selector('#tr-fb.no')
    p.click('#nextbtn')
    p.click('[data-act=tr-opt][data-v="the"]')
    p.wait_for_selector('#tr-fb.ok')
    p.click('#nextbtn')
    p.wait_for_selector('#tr-fim')
    e = pg.estado()
    ev = [x for x in e['eventos'] if x['k'] == 'tentativa']
    assert [x['ok'] for x in ev] == [False, True] and all(x['ctx'] == 'treino' for x in ev)
    assert e['fsrs'] == antes
    p.click('[data-act=tr-de-novo]')
    p.wait_for_selector('#treino .opts')
    p.click('[data-act=tr-opt][data-v="the"]'); p.wait_for_selector('#tr-fb.ok')
    assert pg.estado()['erros'].get('a003-x2', 0) == 1, 'acerto de primeira abate um'


def test_depois_da_resposta_so_oferece_o_professor_se_ele_diz_a_frase(pagina):
    pg = pagina(estado=estado((1, 3), erros={'a003-x2': 1}), relogio=MANHA, init=PLAYER + VOZ)
    p = pg.abrir('treino')
    p.click('[data-act=tr-opt][data-v="the"]')
    p.wait_for_selector('[data-clipe]')
    assert not p.locator('[data-act=clipe]').count(), 'o professor da aula 3 não diz esta frase'
    p.click('[data-clipe] [data-act=say]')
    assert p.evaluate('__falas')[0][0] == 'She lives in the United Kingdom.'


def test_trecho_do_professor_toca_a_frase_e_sai_da_tela_no_fim(pagina):
    pg = pagina(estado=estado((33,), erros={'a033-x4': 1}), relogio=MANHA, init=PLAYER)
    p = pg.abrir('treino')
    p.fill('#ans', 'How tall are you?'); p.press('#ans', 'Enter')
    p.click('[data-act=clipe]')
    p.wait_for_function('window.yt && yt.st === 1')
    assert p.locator('.clipe-player').is_visible() and not p.locator('.clipe-fim').is_visible()
    ini = p.evaluate('yt.t')
    for taxa in ('1', '0.75'):
        p.wait_for_timeout(200)
        p.evaluate('yt.t += 20')
        p.wait_for_selector('.clipe-fim')
        assert not p.locator('.clipe-player').is_visible() and p.evaluate('yt.st') == 2, 'terminou: o painel fica no lugar do player'
        assert 'How tall are you' in p.inner_text('.clipe-fim')
        p.click(f'[data-act=clipe-repetir][data-taxa="{taxa}"]')
        assert p.locator('.clipe-player').is_visible() and p.evaluate('[yt.t, yt.st]') == [ini, 1], 'repete do mesmo ponto'


def test_nivelamento_muda_o_ponto_de_partida_sem_criar_evidencia(pagina):
    pg = pagina()
    p = pg.abrir('palacio')
    p.click('text=Já sei um pouco')
    p.click('[data-v=pouco]')
    for _ in range(30):
        if p.query_selector('#nv-fim'):
            break
        p.click('[data-act=nv-opt][data-v=""]')
    assert 'Sua Casa' in p.inner_text('#nivelamento')
    pg.abrir('nivelamento'); p.reload(); p.wait_for_selector('.nv-ops')
    p.click('[data-v=bastante]')
    respostas = {e['frase']: e['resposta'] for a in CURSO.values() for e in a['exercicios'] if e['tipo'] == 'escolha'}
    for _ in range(3):
        p.click(f'[data-act=nv-opt][data-v="{respostas[p.inner_text("#nivelamento .q")]}"]')
    for _ in range(2):
        p.click('[data-act=nv-opt][data-v=""]')
    p.wait_for_selector('#nv-fim')
    assert '5. Aeroporto' in p.inner_text('#nivelamento')
    p.click('[data-act=nv-usar] >> nth=0')
    p.wait_for_function("location.hash === '#dia-29'")
    e = pg.estado()
    assert e['nivelamento']['comeco'] == 141 and e['eventos'] == [] and e['erros'] == {}
    pg.abrir('palacio')
    assert 'Dia 29' in p.inner_text('.casa')


def test_comodo_pinta_o_que_foi_aprendido_e_o_movel_leva_a_aula(pagina):
    pg = pagina(estado=estado((1, 2)), relogio=None)
    p = pg.abrir('dia-1')
    assert p.locator('.casa-sala .pin.done').count() == 2 and p.locator('.casa-sala .pin.next').count() == 1
    assert p.locator('.casa-sala .pin.n-apagando').count() == 2
    assert p.locator('.casa-sala .mancha:not(.chama)').count() == 2
    p.click('.casa-sala .pin >> nth=2')
    p.wait_for_function("location.hash === '#aula-3'")


def test_minha_cena_aparece_na_aula_no_comodo_e_no_passeio(pagina):
    pg = pagina(estado=estado((1,)), relogio=MANHA)
    p = pg.abrir('aula-1')
    p.click('[data-act=mc-editar]')
    p.fill('#mc-texto', 'Minha avó <b>gigante</b> dorme na porta')
    p.fill('#mc-simbolos', 'abc 👵🐘 1')
    p.click('[data-act=mc-salvar]')
    p.wait_for_selector('.mcena-t')
    assert '<b>gigante</b>' in p.inner_text('.mcena-t'), 'texto do aluno é texto'
    s = pg.estado()['aulas']['1']
    assert s['simbolos'] == ['👵', '🐘']
    pg.abrir('dia-1')
    assert '👵' in p.text_content('.casa-sala')
    pg.abrir('passeio')
    p.wait_for_selector('.palco')
    assert '👵' not in p.text_content('#passeio'), 'antes de lembrar, só o lugar'
    p.click('[data-act=ps-dica]')
    assert '👵' in p.text_content('.palco') and not p.query_selector('#ps-resposta')
    p.click('#ps-mostrar')
    assert 'Minha avó' in p.inner_text('#ps-resposta')
    p.click('[data-act=ps-marca][data-m="2"]')
    ev = [x for x in pg.estado()['eventos'] if x['k'] == 'passeio']
    assert len(ev) == 1 and ev[0]['pista'] is True


def test_sequencia_conta_dia_de_revisao_e_escuta_soma_minutos(pagina):
    e = estado((1,), eventos=[{'id': 'e1', 'k': 'tentativa', 't': '2026-12-05T13:00:00Z', 'q': 'a001-x1', 'aula': 1, 'ctx': 'revisao', 'ok': True, 'assist': False}], seq=1)
    pg = pagina(estado=e, relogio=MANHA)
    p = pg.abrir('progresso')
    assert p.inner_text('.seq b') == '1'
    p.fill('#escuta-min', '90'); p.click('#escuta-form button')
    p.wait_for_function("document.querySelector('.escuta-num strong').textContent === '1h 30min'")
    assert pg.estado()['escuta']['dias'] == {'2026-12-06': [0, 5400]}
    assert p.inner_text('.seq b') == '2'


def test_escuta_conta_so_com_o_video_tocando(pagina):
    pg = pagina(init=PLAYER, relogio=MANHA)
    p = pg.abrir('aula-3')
    pg.ctx.clock.run_for(5000)
    assert not (pg.estado() or {}).get('escuta')
    p.evaluate('yt.st = 1'); pg.ctx.clock.run_for(31000); p.evaluate('yt.st = 2')
    seg = pg.estado()['escuta']['dias']['2026-12-06'][0]
    assert 28 <= seg <= 32


ROTAS = ['palacio', 'aula-1', 'aula-13', 'revisao', 'passeio', 'palavras', 'treino', 'nivelamento', 'ditado', 'progresso', 'mais', 'plano', 'prompts']


@pytest.mark.parametrize('largura', [320, 390, 820, 1280])
def test_todas_as_telas_cabem_na_largura(pagina, largura):
    pg = pagina(estado=estado((1, 2, 3, 11, 12), erros={'a003-x2': 1}), mobile=largura < 600)
    p = pg.abrir('palacio')                              # o Firefox trava se a janela muda antes da primeira página
    p.set_viewport_size({'width': largura, 'height': 800})
    for r in ROTAS:
        pg.abrir(r)
        assert sem_sobra(p), f'{r} em {largura}px'
    abas = p.locator('.abas')
    assert abas.is_visible() == (largura <= 820)
    if largura <= 820:
        assert p.locator('.abas a').evaluate_all('ls => ls.every(a => a.getBoundingClientRect().height >= 44)')


def test_progresso_exportado_com_as_novidades_volta_inteiro(pagina):
    e = estado((1,)); e['aulas']['1'].update(minhaCena='x', simbolos=['🐘'])
    e.update(escuta={'v': 1, 'dias': {'2026-12-05': [600, 0]}}, nivelamento={'v': 1, 't': '2026-12-01T10:00:00Z', 'comeco': 36},
             vocab={'v': 1, 'itens': {'go': {'forma': 'went', 'pt': 'ir', 'en': 'She went.', 'enPt': 'Ela foi.', 'aula': 1, 'vid': None, 'ini': None, 'fim': None, 'criada': '2026-12-05T10:00:00.000Z', 'cartao': None, 'n': 0, 'erros': 0, 'ultima': None}}})
    pg = pagina(estado=e, relogio=MANHA)
    p = pg.abrir('revisao')
    salvo = pg.estado()
    for k in ('escuta', 'nivelamento', 'vocab'):
        assert salvo[k] == e[k]
    p.fill('#importbox', json.dumps(salvo)); p.click('[data-act=import]')
    p.wait_for_function("/importado/.test(document.querySelector('#toast').textContent)")
    assert pg.estado() == salvo
    ruim = json.loads(json.dumps(salvo)); ruim['vocab']['itens']['go']['n'] = -1
    p.fill('#importbox', json.dumps(ruim)); p.click('[data-act=import]')
    p.wait_for_function("/problemas/.test(document.querySelector('#toast').textContent)")
    assert pg.estado() == salvo


def test_video_parado_sai_da_tela_em_vez_de_ser_coberto(pagina):
    pg = pagina(init=PLAYER)
    p = pg.abrir('aula-3')
    p.wait_for_function('window.yt')
    p.wait_for_timeout(1200)
    assert p.locator('.video').is_visible(), 'antes do primeiro play, o player do YouTube está à vista'
    p.evaluate('yt.t = 20; yt.st = 1'); p.wait_for_timeout(500)
    p.evaluate('yt.st = 2')
    p.wait_for_selector('#troca:not([hidden])')
    assert not p.locator('.video').is_visible() and p.locator('#vcap .pal').count()
    p.click('[data-act=tr0-quadro]')                     # ler o que está no quadro do professor
    p.wait_for_timeout(1200)
    assert p.locator('.video').is_visible() and not p.locator('#troca').is_visible()
    p.evaluate('yt.st = 1'); p.wait_for_timeout(400); p.evaluate('yt.st = 2')
    p.click('[data-act=tr0-volta]')
    assert p.evaluate('yt.st') == 1 and p.evaluate('yt.t') == 15 and p.locator('.video').is_visible()
    # arrastar a barra: pausado, mas com o tempo andando, não troca
    for t in range(16, 24):
        p.evaluate(f'yt.st = 2; yt.t = {t}'); p.wait_for_timeout(180)
        assert p.locator('.video').is_visible()
    # pergunta: entra no lugar do vídeo
    pausa = CURSO[3]['paradas'][0]
    p.evaluate(f"yt.st = 1; yt.t = {pausa['t'] + .2}")
    p.wait_for_selector('#parada:not([hidden]) .opts')
    p.wait_for_function("getComputedStyle(document.querySelector('.video')).display === 'none'")
    p.click('[data-act=pz-skip]')
    p.wait_for_function("getComputedStyle(document.querySelector('.video')).display !== 'none'")
    # fim: para um instante antes
    p.evaluate('yt.st = 1; yt.t = 599.3')
    p.wait_for_selector('#troca:has-text("Fim do vídeo")')
    assert p.evaluate('yt.st') == 2 and not p.locator('.video').is_visible()
    p.click('#troca [data-act=viu]')
    p.wait_for_selector('.ex')


def test_menu_de_baixo_nao_rouba_o_toque_ao_sair_de_um_campo(pagina):
    pg = pagina(estado=estado((1,)), mobile=True)
    p = pg.abrir('revisao')
    p.locator('#importbox').focus()
    p.wait_for_function("getComputedStyle(document.querySelector('.abas')).visibility === 'hidden'")
    # o alvo fica onde o menu aparece; o dedo desce, o campo perde o foco e o dedo sobe
    p.evaluate("""() => { const b = document.querySelector('[data-act=export]'); window.toques = 0; window.trilha = [];
      for (const t of ['mousedown', 'mouseup', 'click']) addEventListener(t, e => trilha.push([t, e.target.dataset?.act || e.target.className || e.target.tagName, getComputedStyle(document.querySelector('.abas')).visibility]), true);
      b.addEventListener('click', () => window.toques++);
      const r = b.getBoundingClientRect(); scrollBy({ top: r.bottom - innerHeight + 12, behavior: 'instant' }); }""")
    p.wait_for_timeout(300)                              # o WebKit só acerta o alvo depois que a rolagem assenta
    alvo = p.evaluate("() => { const q = document.querySelector('[data-act=export]').getBoundingClientRect(); return [q.left + 20, q.top + q.height / 2]; }")
    p.mouse.move(*alvo); p.mouse.down(); p.wait_for_timeout(120); p.mouse.up()
    assert p.evaluate('window.toques') == 1, (alvo, p.evaluate('[window.trilha, innerHeight, scrollY]'))
    p.evaluate('document.activeElement.blur()')
    p.wait_for_function("getComputedStyle(document.querySelector('.abas')).visibility === 'visible'")


def test_proxima_frase_avanca_num_bloco_com_um_tempo_so(pagina):
    """Na aula 22, uma legenda traz várias frases com um tempo só: tocar em Próxima começa no bloco, sem prender o botão."""
    cap = json.loads((RAIZ / f'data/legendas/{CURSO[22]["video"]["id"]}.json').read_text(encoding='utf-8'))
    k = next(i for i, x in enumerate(cap) if i > 3 and len(x) > 5 and len(cap[i + 1]) > 5 and x[5] == cap[i + 1][5])
    pg = pagina(init=PLAYER)
    p = pg.abrir('aula-22')
    p.wait_for_function('window.yt && window.yt.op')
    p.evaluate('t => { yt.playVideo(); yt.t = t; }', cap[k - 1][1] + .1)
    p.wait_for_function("t => document.querySelector('#vcap').textContent.trim() === t", arg=cap[k - 1][3])
    for i in (k, k + 1, k + 2):
        p.click('[data-act=lin-prox]')
        p.wait_for_timeout(450)
        assert p.text_content('#vcap').strip() == cap[i][3], i - k


def test_recuperacao_com_variacao_e_agenda_intacta(pagina):
    e = estado((1,), erros={'a001-x1': 1})
    agenda = e['fsrs']
    for dia, resposta in enumerate(['takes', 'She always takes the bus.', 'My dad takes the train to work.'], 1):
        pg = pagina(estado=e, relogio=f'2026-12-0{dia + 5}T13:00:00Z')
        p = pg.abrir('treino')
        p.fill('#ans', resposta)
        p.click('[data-act=tr-check]')
        p.wait_for_selector('#tr-fb.ok')
        assert f'{dia}/3 dias' in p.inner_text('#treino')
        p.click('#nextbtn')
        p.wait_for_selector('#tr-fim')
        assert ('Volte amanhã' in p.inner_text('#treino')) == (dia < 3)
        e = pg.estado()
        assert e['fsrs'] == agenda
