"""ADR 0038 no navegador: ouvir o professor, repetir, comparar. Player do YouTube e microfone são falsos."""
import json

from test_palacio_vivo import PLAYER, VOZ, estado, sem_sobra

# reconhecedor falso: devolve window.__diz assim que começa a ouvir
FALA = """window.SpeechRecognition = class { start() { setTimeout(() => { this.onspeechstart && this.onspeechstart(); this.onresult({ results: [[{ transcript: window.__diz }]] }); }, 60); setTimeout(() => this.onend(), 120); }
  stop() {} abort() {} }; window.MediaRecorder = undefined;"""
SEM_FALA = "window.SpeechRecognition = window.webkitSpeechRecognition = undefined; window.MediaRecorder = undefined;"


def abrir(pagina, rota='sombra-1', init=PLAYER + FALA, **k):
    pg = pagina(init=init, **k)
    p = pg.abrir(rota)
    p.wait_for_selector('[data-act=sb-ouvir]:not([disabled])')
    return pg, p


def test_ouvir_repetir_e_ver_palavra_por_palavra(pagina):
    pg, p = abrir(pagina)
    frase = p.text_content('.sb-frase').strip()
    p.evaluate('t => { window.__diz = t }', frase)
    p.click('#sb-mic')
    p.wait_for_selector('#sb-res.ok')
    assert '100%' in p.inner_text('#sb-res') and not p.locator('.sb-frase .falta').count()
    p.evaluate("window.__diz = 'banana'")
    p.click('#sb-mic')
    p.wait_for_selector('#sb-res.no')
    assert p.locator('.sb-frase .falta').count()
    s = pg.estado()
    assert list(s['sombra']['dias'].values()) == [2] and s['sombra']['aulas']['1']['melhor'] == 100
    assert not s['eventos'] and not s['fsrs']['cartoes'], 'falar não cria evidência nem mexe na agenda'


def test_tocar_na_palavra_errada_fala_so_ela_e_depois_devagar(pagina):
    _, p = abrir(pagina, init=PLAYER + FALA + VOZ)
    assert p.text_content('.sb-frase').strip() == 'I walk every single day of the week.'
    p.evaluate("window.__diz = 'I every single day of the week'")
    p.click('#sb-mic')
    p.wait_for_selector('.sb-pal.falta')
    p.click('.sb-pal.falta')
    p.wait_for_selector('#sb-palavra .muted')
    assert 'andar' in p.inner_text('#sb-palavra')
    p.click('.sb-pal.sel')
    p.click('[data-act=sb-pal-ouvir]')
    falas = p.evaluate('__falas')
    assert [f[0] for f in falas] == ['walk'] * 3 and falas[1][1] < falas[0][1] == falas[2][1]
    assert p.locator('#sb-res').count(), 'ouvir a palavra não apaga o resultado'
    p.click('[data-act=sb-segue]')
    assert not p.locator('#sb-palavra').count()


def test_video_so_aparece_enquanto_o_professor_fala(pagina):
    _, p = abrir(pagina)
    assert not p.locator('.sb-video').is_visible() and p.locator('.sb-capa .room').is_visible()
    p.click('[data-act=sb-ouvir]')
    assert p.locator('.sb-video').is_visible() and not p.locator('.sb-capa').is_visible()
    ini = p.evaluate('yt.t')
    assert p.evaluate('yt.st') == 1 and ini > 0
    p.wait_for_timeout(200)                               # deixa o vigia ver o trecho tocando
    p.evaluate('yt.t += 30')
    p.wait_for_selector('[data-act=sb-ouvir]')
    assert p.evaluate('yt.st') == 2 and not p.locator('.sb-video').is_visible()
    # ouvir de novo: o player ainda informa a posição antiga, e isso não pode encerrar o trecho
    p.evaluate("yt.seekTo = function (t) { const q = this.t; this.t = q; setTimeout(() => { this.t = t; }, 300); }")
    p.click('[data-act=sb-ouvir]')
    p.wait_for_timeout(700)
    assert p.locator('.sb-video').is_visible() and p.evaluate('yt.t') == ini


def test_seis_frases_e_a_segunda_volta_sem_texto(pagina):
    _, p = abrir(pagina)
    n = p.locator('.sb-passos i').count()
    for _ in range(n):
        p.click('[data-act=sb-segue]')
    p.wait_for_selector('#sb-fim')
    p.click('[data-act=sb-denovo]')
    assert 'escondido' in p.text_content('.sb-frase').strip()
    p.click('[data-act=sb-oculto]')
    assert 'escondido' not in p.text_content('.sb-frase').strip()


def test_sem_microfone_o_aluno_escreve(pagina):
    _, p = abrir(pagina, init=PLAYER + SEM_FALA)
    frase = p.text_content('.sb-frase').strip()
    p.fill('#sb-texto', frase.lower().rstrip('.'))
    p.press('#sb-texto', 'Enter')
    p.wait_for_selector('#sb-res.ok')


def test_aula_sem_frases_na_legenda_usa_a_voz_do_navegador(pagina):
    _, p = abrir(pagina, rota='sombra-90')
    assert 'voz do navegador' in p.inner_text('#sb-aviso') and not p.evaluate('!!window.yt')
    p.click('[data-act=sb-ouvir]')                        # não quebra mesmo sem vozes instaladas
    p.select_option('#sb-aula', '1')
    p.wait_for_function("location.hash === '#sombra-1' && window.yt")


def test_caminhos_ate_a_sombra_e_largura(pagina):
    pg = pagina(init=PLAYER + FALA, estado=estado((1, 2, 3)), mobile=True)
    p = pg.abrir('dia-1')
    p.set_viewport_size({'width': 320, 'height': 700})
    p.click('.ativs.hoje [href="#falar"]')
    p.click('.fl-duo [href="#sombra"]')
    p.wait_for_selector('#sb-aula')
    assert p.input_value('#sb-aula') == '3', 'abre na última aula estudada'
    assert sem_sobra(p)
    pg.abrir('revisao'); assert p.locator('#atalho-sombra').count() == 1
    pg.abrir('mais'); assert p.locator('.mais [href="#sombra"]').is_visible()
    salvo = pg.estado(); salvo['sombra'] = {'v': 1, 'dias': {'2026-12-06': 7}, 'aulas': {'3': {'n': 7, 'melhor': 88, 't': '2026-12-06T13:00:00.000Z'}}}
    pg.abrir('revisao'); p.fill('#importbox', json.dumps(salvo)); p.click('[data-act=import]')
    p.wait_for_function("/importado/.test(document.querySelector('#toast').textContent)")
    assert pg.estado()['sombra'] == salvo['sombra']
