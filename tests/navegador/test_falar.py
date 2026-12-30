"""Área Falar (ADR 0039) em navegador real, com microfone e voz simulados."""
import json
import pathlib

import pytest

RAIZ = pathlib.Path(__file__).resolve().parents[2]
D = json.loads((RAIZ / 'data/fala.json').read_text(encoding='utf-8'))
CURSO = json.loads((RAIZ / 'data/curso.json').read_text(encoding='utf-8'))
MIC = """
window.__dizer = []; window.__falas = [];
class SR {
  start() { setTimeout(() => { if (!__dizer.length) return; const r = [].concat(__dizer.shift()).map(x => ({ transcript: x }));
    this.onspeechstart && this.onspeechstart(); this.onresult({ results: [r] }); setTimeout(() => { this.onspeechend && this.onspeechend(); this.onend && this.onend(); }, 20); }, 10); }
  stop() { this.onend && this.onend(); }
  abort() {}
}
window.SpeechRecognition = window.webkitSpeechRecognition = SR;
Object.defineProperty(window, 'speechSynthesis', { value: { cancel() {}, getVoices() { return [{ lang: 'en-US', name: 'Google US English' }]; }, speak(u) { __falas.push(u.text); setTimeout(() => u.onend && u.onend(), 5); } } });
window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
"""
SEM_MIC = 'window.SpeechRecognition = window.webkitSpeechRecognition = undefined;'


def fala(p):
    """O registro já gravado no IndexedDB, não o que está na memória da tela."""
    p.evaluate('Palacio.ocioso()')
    return p.evaluate('Palacio.depuracao.salvo()')['fala']


def dizer(p, texto, espera):
    p.evaluate('t => __dizer.push(t)', texto)
    p.click('#fl-mic')
    p.wait_for_selector(espera)


@pytest.fixture
def falar(pagina):
    def ir(hash_, init=MIC, **kw):
        pg = pagina(init=init, **kw)
        pg.abrir(hash_.lstrip('#'))
        return pg.page
    return ir


def test_conversa_inteira_por_voz_com_ajuda_e_estrelas(falar):
    p = falar('#falar-conversa-3')
    p.click('[data-act=fl-cv-comecar]')
    for i, t in enumerate(D['conversas'][2]['turnos']):
        p.wait_for_function('t => __falas.includes(t)', arg=t['en'])
        if i == 1:                                       # age: o erro mais comum de brasileiro
            dizer(p, 'i have thirty years old', '.fl-res.no')
            assert 'I am thirty years old' in p.inner_text('.fl-avisos')
            p.click('[data-act=fl-cv-ajuda]')
            p.click('[data-act=fl-cv-ver]')
            assert t['modelos'][0] in p.inner_text('.fl-vez')
        dizer(p, [t['modelos'][0]], '.fl-res.ok')
        p.click('[data-act=fl-cv-segue]')
    p.wait_for_selector('.fl-fim')
    f = fala(p)
    assert f['conversas']['3']['estrelas'] == 1          # viu uma resposta
    assert f['cartoes']['C:3:1']['caixa'] == 0           # e ela volta nas frases de memória
    assert sum(d['n'] for d in f['dias'].values()) == 7
    assert p.evaluate('(async () => Palacio.estado.validarCompleto(await Palacio.depuracao.salvo()))()') == []


def test_so_de_ouvido_esconde_o_texto_e_da_tres_estrelas(falar):
    p = falar('#falar-conversa-1')
    p.check('[data-act=fl-cv-ouvido]')
    p.click('[data-act=fl-cv-comecar]')
    for t in D['conversas'][0]['turnos']:
        assert p.locator('#fl-npc').count() == 0
        dizer(p, t['modelos'][0], '.fl-res.ok')
        p.click('[data-act=fl-cv-segue]')
    p.wait_for_selector('.fl-fim')
    assert fala(p)['conversas']['1']['estrelas'] == 3


def test_sem_reconhecimento_responde_escrevendo(falar):
    p = falar('#falar-conversa-1', init=SEM_MIC)
    p.click('[data-act=fl-cv-comecar]')
    assert p.locator('#fl-mic').count() == 0
    p.fill('#fl-texto', D['conversas'][0]['turnos'][0]['modelos'][0])
    p.press('#fl-texto', 'Enter')
    p.wait_for_selector('.fl-res.ok')


def test_frases_de_memoria_erro_repete_e_contestacao(falar):
    estado = {'v': 2, 'aulas': {'1': {'status': 'concluido', 'data': '2026-12-01'}}, 'videos': {}, 'erros': {}}
    p = falar('#falar-frases', estado=estado)
    p.wait_for_selector('#fl-mic')
    assert '1 de 4' in p.inner_text('.fl-cab')
    dizer(p, 'something else', '.fl-res.no')
    assert '1 de 5' in p.inner_text('.fl-cab')           # a errada volta no fim
    p.click('[data-act=fl-fr-certo]')
    assert '1 de 4' in p.inner_text('.fl-cab')
    ex = next(a for a in CURSO['aulas'] if a['id'] == 1)['exemplos']
    for e in ex[1:]:
        p.click('[data-act=fl-fr-segue]')
        dizer(p, e, '.fl-res.ok')
    p.click('[data-act=fl-fr-segue]')
    p.wait_for_selector('.fl-placar')
    assert all(c['caixa'] == 1 for c in fala(p)['cartoes'].values())


def test_som_pede_a_palavra_exata(falar):
    p = falar('#falar-som-th')
    p.click('[data-act=fl-sn-ouvir]')
    dizer(p, 'sink', '#fl-res.no')                       # think dito como sink não passa
    dizer(p, 'think', '#fl-res.ok')
    assert fala(p)['sons']['th']['dizer'] == 1


def test_minuto_mede_aponta_erro_comum_e_registra(falar):
    p = falar('#falar-minuto-3')
    p.evaluate("__dizer.push('today is great but in monday i have to work')")
    p.click('[data-act=fl-mn-ir]')
    p.wait_for_function("/monday/.test(document.querySelector('#fl-vivo').textContent)")
    p.click('[data-act=fl-mn-parar]')
    p.wait_for_selector('.fl-numeros')
    assert p.inner_text('.fl-numeros b') == '10'
    assert 'on Monday' in p.inner_text('.fl-avisos')
    assert fala(p)['minutos'][0]['palavras'] == 10


def test_menu_palacio_e_volta_da_sombra(falar):
    p = falar('#palacio')
    p.click('.nav [data-nav=falar]')
    p.wait_for_selector('.fl-conv')
    assert p.locator('#fl-dia .fl-conv').count() == 30 and p.locator('#fl-ti .fl-conv').count() == 10 and p.locator('.fl-missao a').count() == 3
    assert 'on' in p.get_attribute('.nav [data-nav=falar]', 'class')
    p.click('.fl-duo a[href="#sombra"]')
    p.wait_for_selector('#sb-meta')
    p.click('.sb .fl-voltar')
    p.wait_for_selector('#fl-dia .fl-conv')


def test_sombra_e_falar_somam_a_mesma_meta(falar):
    estado = {'v': 2, 'aulas': {'1': {'status': 'concluido', 'data': '2026-12-01'}}, 'videos': {}, 'erros': {},
              'sombra': {'v': 1, 'dias': {'2026-12-06': 4}, 'aulas': {}}}
    p = falar('#falar-conversa-1', estado=estado, relogio='2026-12-06T13:00:00Z')
    p.click('[data-act=fl-cv-comecar]')
    dizer(p, 'hello yes i am', '.fl-res.ok')
    assert 'Hello yes I am' in p.inner_text('.fl-b.eu')
    p.evaluate("location.hash = '#falar'")
    p.wait_for_function("/5 de 20 falas hoje/.test(document.querySelector('#fl-meta')?.textContent)")
    assert p.evaluate('Palacio.habito.dias({fala: {dias: {"2026-12-06": {n: 1}}}, sombra: {dias: {"2026-12-06": 4}}}).size') == 1


def test_palavra_errada_da_frase_de_memoria_e_falada_ao_tocar(falar):
    p = falar('#falar-frases', estado={'v': 2, 'aulas': {'1': {'status': 'concluido', 'data': '2026-12-01'}}, 'videos': {}, 'erros': {}})
    p.wait_for_selector('#fl-mic')
    dizer(p, 'banana', '.fl-res.no')
    b = p.locator('.fl-mod .sb-pal.falta').first
    b.click()
    assert p.evaluate('__falas.at(-1)') == b.inner_text().strip('.,!?')


def test_nenhuma_tela_estoura_no_celular(falar):
    p = falar('#falar')
    p.set_viewport_size({'width': 320, 'height': 700})
    for h in ['#falar', '#falar-conversa-9', '#falar-som-teen', '#falar-minuto-12', '#sombra-3', '#palacio']:
        p.evaluate('h => { location.hash = h; }', h)
        p.wait_for_timeout(200)
        assert p.evaluate('document.documentElement.scrollWidth') <= 320, h


def test_pausa_da_conversa_inteira_e_saida(falar):
    p = falar('#falar-conversa-1', relogio='2026-12-29T14:00:00Z')
    p.set_viewport_size({'width': 390, 'height': 844})
    p.click('[data-act=fl-cv-comecar]')
    turnos = D['conversas'][0]['turnos']
    for t in turnos:
        dizer(p, t['modelos'][0], '.fl-res.ok')
        p.click('[data-act=fl-cv-segue]')
    botao = p.locator('[data-act=fl-cv-tudo]')
    parar = p.locator('[data-act=fl-cv-parar]')
    botao.wait_for()
    assert not parar.is_visible()
    p.evaluate("""() => {
      window.fila = [];
      window.pausada = false;
      speechSynthesis.speak = u => fila.push(u);
      speechSynthesis.pause = () => { pausada = true; };
      speechSynthesis.resume = () => { pausada = false; };
    }""")
    botao.click()
    assert 'Pausar' in botao.inner_text()
    botao.click()
    assert 'Continuar' in botao.inner_text() and p.evaluate('pausada')
    p.context.clock.fast_forward(60000)
    botao.click()
    assert not p.evaluate('pausada')
    assert p.evaluate('fila.map(u => u.text)') == [turnos[0]['en']]
    p.evaluate('fila[0].onend()')
    assert p.evaluate('fila[1].text') == turnos[0]['modelos'][0]
    botao.click()
    parar.click()
    assert not p.evaluate('pausada') and not parar.is_visible()
    botao.click()
    p.evaluate('fila[1].onend()')
    assert p.evaluate('fila.length === 3 && fila[2].text === fila[0].text')
    botao.click()
    p.evaluate("location.hash = 'falar'")
    botao.wait_for(state='detached')
    assert not p.evaluate('pausada')
    p.evaluate('fila[2].onend()')
    assert p.evaluate('fila.length') == 3


def test_escuta_completa_e_repeticao_com_texto(falar):
    p = falar('falar-escuta-1')
    p.click('[data-act=fl-cv-tudo]')
    p.wait_for_selector('#fl-audio-status:has-text("até o fim")')
    p.click('[data-act=fl-entendi][data-i="1"]')
    assert fala(p)['compreensao']['1']['primeira']['modo'] == 'independente'
    p.reload()
    p.click('#fl-transcricao summary')
    p.click('#fl-transcricao summary')
    p.click('[data-act=fl-entendi][data-i="0"]')
    r = fala(p)['compreensao']['1']
    assert r['n'] == 2 and r['primeira']['ok'] and r['ultima']['modo'] == 'leitura'


def test_escuta_sem_audio(falar):
    p = falar('falar-escuta-1', init="Object.defineProperty(window,'speechSynthesis',{value:null})")
    p.wait_for_selector('#fl-transcricao[open]')
    p.click('[data-act=fl-entendi][data-i="1"]')
    assert fala(p)['compreensao']['1']['primeira']['modo'] == 'leitura'


def test_ditar_e_falar_de_memoria(falar):
    p = falar('aula-1', estado={'aulas': {'1': {'viu': True, 'pratica': True,
               'veredito': 'correta', 'voz': {}}}, 'videos': {}, 'erros': {}})
    p.click('[data-act=memoria-aula]')
    assert CURSO['aulas'][0]['exemplos_pt'][2] in p.locator('.say .phrase').nth(2).inner_text()
    p.evaluate('''__dizer.push(["something else", "I wake up at 6:00 every day."])''')
    p.click('[data-row="1-2"]')
    p.wait_for_selector('#score-1-2:has-text("100%")')
    p.click('[data-act=step][data-n="3"]')
    p.evaluate('''__dizer.push("He doesn't work today.")''')
    p.click('[data-act=ditar]')
    p.wait_for_selector('#heard-ditar:has-text("Confira")')
    assert p.input_value('#frase') == "He doesn't work today."
    assert sum(d['n'] for d in fala(p)['dias'].values()) == 2


def test_escuta_escolher_ultimo_e_voltar_ao_primeiro(falar):
    p = falar('falar')
    p.wait_for_selector('#fl-contagem:has-text("0 de 40")')
    p.click('#fl-escutas summary')
    p.click('#fl-escutas a[href="#falar-escuta-40"]')
    p.click('#fl-transcricao summary')
    p.click('[data-act=fl-entendi][data-i="0"]')
    assert fala(p)['compreensao']['40']['primeira']['ok']
    p.click('a[href="#falar-escuta-1"]')
    p.wait_for_selector('#fl-transcricao')
