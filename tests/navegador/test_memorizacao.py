"""ADRs 0029 a 0031 no navegador: Passeio pelo Palácio, ditado com trechos do vídeo e frases do aluno.

O player do YouTube é substituído por um falso (o conftest bloqueia a rede externa): o teste só confere
que o trecho certo é pedido e que nada vai para fora sem o aluno pedir.
"""
import json

from conftest import RAIZ

MANHA = '2026-12-06T13:00:00Z'
FONTES = {'fonts.googleapis.com', 'fonts.gstatic.com'}
DITADOS = json.loads((RAIZ / 'data' / 'ditados.json').read_text(encoding='utf-8'))
ESTADO = {'v': 2, 'aulas': {str(i): {'status': 'concluido', 'data': '2026-12-01'} for i in (2, 3, 4)}, 'videos': {}, 'erros': {}}

YT_FALSO = """
window.__yt = {cargas: [], taxas: []};
window.YT = {Player: function (id, op) {
  window.__yt.p = this; this.t = 0; this.st = 5; this.passo = 5;           // cada consulta avança 5 s de vídeo
  this.seekTo = t => { this.t = t; window.__yt.cargas.push({videoId: op.videoId, startSeconds: t}); };
  this.playVideo = () => { this.st = 1; }; this.pauseVideo = () => { this.st = 2; };
  this.getCurrentTime = () => { const t = this.t; if (this.st === 1) this.t += this.passo; return t; }; this.getPlayerState = () => this.st;
  this.setPlaybackRate = r => window.__yt.taxas.push(r);
  this.stopVideo = () => {}; this.destroy = () => {};
  setTimeout(() => op.events.onReady({target: this}), 10);
}};
"""


def eventos(pg, k):
    return [e for e in pg.estado().get('eventos', []) if e['k'] == k]


def test_passeio_esconde_a_resposta_registra_so_evidencia_e_nao_mexe_no_cartao(pagina):
    pg = pagina(estado=ESTADO, relogio=MANHA)
    p = pg.abrir('passeio')
    antes = json.dumps(pg.estado().get('fsrs'), sort_keys=True)
    p.wait_for_selector('#ps-pista')
    assert 'Aula ' not in p.inner_text('#passeio h2') and not p.query_selector('#ps-resposta')
    p.fill('#ps-rascunho', 'meu rascunho')
    p.click('#ps-mostrar')
    p.wait_for_selector('#ps-resposta')
    n = 0
    while p.query_selector('[data-act=ps-marca]'):
        p.click('[data-act=ps-marca][data-m="4"]'); n += 1
        p.wait_for_selector('#ps-pista, #ps-fim')
        if p.query_selector('#ps-fim'):
            break
        p.click('#ps-mostrar')
    assert n >= 1 and p.query_selector('#ps-fim')
    ev = eventos(pg, 'passeio')
    assert len(ev) == n and all(e['nota'] == 3 and e['marcada'] == 4 and e['origem'] == 'autoavaliacao' for e in ev)
    assert json.dumps(pg.estado().get('fsrs'), sort_keys=True) == antes, 'o Passeio não pode mexer na agenda'
    assert 'meu rascunho' not in json.dumps(pg.estado()), 'o rascunho não é salvo'
    assert not pg.externos - FONTES


def test_passeio_sem_aulas_estudadas_mostra_aviso(pagina):
    p = pagina(estado={'v': 2, 'aulas': {}, 'videos': {}, 'erros': {}}, relogio=MANHA).abrir('passeio')
    assert 'Ainda não há aulas estudadas' in p.inner_text('#passeio')


def test_ditado_toca_so_o_trecho_limita_ouvidas_e_registra_com_origem_video(pagina):
    pg = pagina(estado=ESTADO, relogio=MANHA, init=YT_FALSO)
    p = pg.abrir('ditado')
    p.wait_for_selector('#dv-ouvir:not([disabled])')
    t_id = None
    p.click('[data-act=dv-vel][data-v="0.75"]')
    for k in range(3):
        p.wait_for_selector('#dv-ouvir:not([disabled])', timeout=5000)
        p.click('#dv-ouvir')
    p.wait_for_function("document.querySelector('#dv-ouvir').disabled")
    cargas = p.evaluate('window.__yt.cargas')
    assert len(cargas) == 3 and len({c['startSeconds'] for c in cargas}) == 1, 'sempre do mesmo ponto'
    assert set(p.evaluate('window.__yt.taxas')) == {0.75}
    p.fill('#dv-resp', 'zzz')
    p.click('[data-act=dv-conferir]')
    p.wait_for_selector('#dv-res')
    ev = eventos(pg, 'tentativa')
    assert len(ev) == 1 and ev[0]['ctx'] == 'ditado-video' and ev[0]['origem'] == 'video' and ev[0]['assist'] is False
    assert ev[0]['q'].startswith('D:')
    assert not pg.estado().get('fsrs', {}).get('revlog'), 'o ditado não grava revlog'
    assert 'Ainda não' in p.inner_text('#dv-res')
    assert not pg.externos - FONTES - {'www.youtube.com', 'youtube.com', 's.ytimg.com', 'www.youtube-nocookie.com'}


def test_ditado_nao_corta_a_fala_e_diz_que_parte_escrever(pagina):
    # aula 2: a legenda dá um tempo só para duas frases; o trecho tem de ir até o fim do bloco (1:53,6), depois de "apricots"
    pg = pagina(estado={**ESTADO, 'aulas': {'2': ESTADO['aulas']['2']}}, relogio=MANHA, init=YT_FALSO)
    p = pg.abrir('ditado')
    p.wait_for_selector('#dv-ouvir:not([disabled])')
    assert '8 palavras' in p.inner_text('#dv-parte') and 'For' in p.inner_text('#dv-parte')
    assert not p.locator('.dv-video').is_visible() and p.locator('.dv-capa').is_visible()
    p.evaluate('__yt.p.passo = 0')
    p.click('#dv-ouvir')
    assert p.locator('.dv-video').is_visible()
    p.wait_for_timeout(200)
    p.evaluate('__yt.p.t = 113.6'); p.wait_for_timeout(250)
    assert p.evaluate('__yt.p.st') == 1, 'ainda está falando'
    p.evaluate('__yt.p.t = 114.1')
    p.wait_for_selector('#dv-ouvir:not([disabled])')
    assert p.evaluate('__yt.p.st') == 2 and not p.locator('.dv-video').is_visible()
    p.fill('#dv-resp', 'for example she likes chickens he hates apricots')
    p.click('[data-act=dv-conferir]')
    p.wait_for_selector('#dv-res.ok')


def test_ditado_acertando_a_frase_conta_certo(pagina):
    pg = pagina(estado=ESTADO, relogio=MANHA, init=YT_FALSO)
    p = pg.abrir('ditado')
    p.wait_for_selector('#dv-ouvir:not([disabled])')
    p.click('#dv-ouvir')
    # descobre o trecho atual pela carga pedida ao player
    c = p.evaluate('window.__yt.cargas[0]')
    alvo = next(t for a in ('2', '3', '4') for t in DITADOS['aulas'].get(a, []) if abs(t['ini'] - c['startSeconds']) < 1e-6 and t['vid'] == c['videoId'])
    p.fill('#dv-resp', alvo['en'])
    p.click('[data-act=dv-conferir]')
    p.wait_for_selector('#dv-res')
    assert 'Certo' in p.inner_text('#dv-res')
    assert eventos(pg, 'tentativa')[0]['ok'] is True


def test_ditado_sem_youtube_cai_na_voz_sintetica(pagina):
    pg = pagina(estado=ESTADO, relogio=MANHA, init="window.speechSynthesis && 0; Object.defineProperty(navigator,'language',{value:'en-US'});")
    p = pg.abrir('ditado')
    p.wait_for_selector('#dv-titulo, #passeio, #ditado', timeout=15000)
    assert not pg.erros_js


def test_atalhos_aparecem_na_revisao_so_com_aula_estudada(pagina):
    p = pagina(estado=ESTADO, relogio=MANHA).abrir('revisao')
    assert p.query_selector('#atalho-passeio') and p.query_selector('#atalho-ditado')
    q = pagina(estado={'v': 2, 'aulas': {}, 'videos': {}, 'erros': {}}, relogio=MANHA).abrir('revisao')
    assert not q.query_selector('#atalho-passeio')


def estado_com_frase(dias_atras):
    t = '2026-12-%02dT12:00:00Z' % (6 - dias_atras)
    return {'v': 2, 'videos': {}, 'erros': {}, 'eventos': [], 'revisaoAtual': None,
            'aulas': {'3': {'status': 'concluido', 'data': '2026-11-28', 'frase': 'I would like an ice cream, please.', 'veredito': 'correta',
                            'correcoes': [{'t': t, 'origem': 'local', 'motivo': 'ok', 'assistida': False}]}},
            'fsrs': {'cartoes': {'3': {'pendente': True, 'desde': '2026-11-28', 'origem': 'aula'}}, 'revlog': []}}


def perguntas_do_cartao(p):
    qs = []
    for _ in range(4):
        try:
            p.wait_for_selector('#rvcard', timeout=3000)
        except Exception:
            break
        qs.append(p.get_attribute('#rvcard', 'data-q'))
        p.click('[data-act=rv-skip]')
        p.wait_for_selector('.fb.no')
        if p.query_selector('#nextbtn'):
            p.click('#nextbtn')
    return qs


def test_frase_do_aluno_entra_no_cartao_so_depois_de_tres_dias(pagina):
    recente = pagina(estado=estado_com_frase(2), relogio=MANHA).abrir('revisar')
    assert not any(q.startswith('F:') for q in perguntas_do_cartao(recente))
    pg = pagina(estado=estado_com_frase(4), relogio=MANHA)
    p = pg.abrir('revisar')
    p.wait_for_selector('#rvcard')
    qs = perguntas_do_cartao(p)
    assert 'F:3' in qs and len(qs) <= 3
