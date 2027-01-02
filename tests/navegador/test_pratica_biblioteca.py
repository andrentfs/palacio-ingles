from test_estudar import estudar, salvo  # noqa: F401
from test_sombra import PLAYER, abrir


def test_simulado_sem_audio_e_retomada(estudar):
    p = estudar('simulado', init="Object.defineProperty(window,'speechSynthesis',{value:null})")
    p.set_viewport_size({'width': 360, 'height': 740})
    p.click('text=Sem limite de tempo')
    assert p.eval_on_selector('#simulado', 'e => e.scrollWidth <= e.clientWidth')
    antes = salvo(p)['fsrs']
    for i in [0, 1, 1, 0]:
        if len(salvo(p)['simulado']['respostas']) == 2:
            p.reload()
            p.wait_for_selector('#sm-texto:has-text("plates")')
            assert salvo(p)['simulado']['apoio']
        p.click(f'#simulado input[value="{i}"]')
        p.click('#simulado form button')
    for frase in ["She doesn't live here.", "Do they play tennis?"]:
        p.fill('#simulado input', frase)
        p.click('#simulado form button')
    assert 'Com transcrição · 2 acertos em 2' in p.inner_text('#simulado')
    assert salvo(p)['fsrs'] == antes
    assert all(r['ok'] for r in salvo(p)['simulado']['respostas'])


def test_simulado_tempo(estudar):
    p = estudar('simulado')
    p.click('text=Começar com tempo')
    p.evaluate('Date.now = () => 4102444800000')
    p.wait_for_selector('text=Tempo esgotado')
    assert salvo(p)['simulado']['expirou']


def test_consulta_no_acervo(estudar):
    p = estudar('acervo')
    p.fill('#ac-q', 'uôrks')
    p.click('.ac-item:has(a[href="#aula-1"]) summary')
    p.wait_for_selector('.ac-ref[open]:has-text("works")')
    assert p.locator('.ac-ref[open] span[lang=en]').count() >= 3


MIC_LOCAL = """
window.paradas = window.revogadas = window.tocadas = 0;
Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>({
  getTracks:()=>[{stop(){window.paradas++}}]})}});
window.MediaRecorder = class {
  start(){this.state='recording'}
  stop(){this.state='inactive'; this.ondataavailable({data:new Blob(['a'])});this.onstop()}
};
window.Audio = class { play(){window.tocadas++;setTimeout(()=>this.onended?.(),5);return Promise.resolve()} pause(){} };
URL.revokeObjectURL = ()=>window.revogadas++;
"""


def test_comparar_e_apagar(pagina):
    _, p = abrir(pagina, init=PLAYER + MIC_LOCAL)
    p.click('[data-act=sb-comparar]')
    for n in ['primeira', 'segunda']:
        p.click('text=Gravar ' + n)
        p.click('text=Parar gravação')
    p.click('text=Ouvir as duas')
    p.wait_for_selector('text=Reprodução concluída')
    assert p.evaluate('[paradas,tocadas]') == [2, 2]
    p.click('text=Apagar gravações')
    assert p.evaluate('revogadas') == 2
    p.click('text=Gravar primeira')
    p.keyboard.press('Escape')
    assert p.evaluate('paradas') == 3


def test_comparar_sem_permissao(pagina):
    _, p = abrir(pagina, init=PLAYER + MIC_LOCAL + 'navigator.mediaDevices.getUserMedia=async()=>{throw Error()}')
    p.click('[data-act=sb-comparar]')
    p.click('text=Gravar primeira')
    p.wait_for_selector('dialog:has-text("permissão")')
    assert p.is_enabled('dialog button:has-text("Gravar primeira")')


def test_comparar_sair_durante_permissao(pagina):
    _, p = abrir(pagina, init=PLAYER + MIC_LOCAL + """
    const abrirMic = navigator.mediaDevices.getUserMedia;
    navigator.mediaDevices.getUserMedia = () => new Promise(ok => { window.autorizar = () => ok(abrirMic()); });
    """)
    p.click('[data-act=sb-comparar]')
    p.click('text=Gravar primeira')
    p.evaluate("location.hash = 'progresso'")
    p.wait_for_selector('dialog.comparar', state='detached')
    p.evaluate('autorizar()')
    p.wait_for_function('paradas === 1')


def test_simulado_audio_independente_e_ajuda(estudar):
    p = estudar('simulado', init="""
      Object.defineProperty(window,'speechSynthesis',{value:{speak(u){u.onend()},cancel(){}}});
      window.SpeechSynthesisUtterance = class {};
    """)
    p.click('text=Sem limite de tempo')
    for i in [0, 1]:
        p.click(f'#simulado input[value="{i}"]')
        p.click('#simulado form button')
    assert p.is_disabled('#simulado form button')
    p.click('text=Ouvir trecho')
    p.click('#simulado input[value="1"]')
    p.click('#simulado form button')
    p.click('text=Mostrar transcrição')
    p.click('#simulado input[value="0"]')
    p.click('#simulado form button')
    assert salvo(p)['simulado']['respostas'][2:] == [{'ok': True, 'apoio': False}, {'ok': True, 'apoio': True}]


def test_desafio_ultimas_aulas(estudar):
    from test_estudar import estado
    s = estado(264)
    s['aulas'] = {k: v for k, v in s['aulas'].items() if int(k) > 261}
    p = estudar('desafio', estado=s)
    p.set_viewport_size({'width': 360, 'height': 740})
    p.locator('#ds-form input').first.check()
    p.click('#ds-form button')
    assert salvo(p)['desafio']['meses'][0]['ids'] == ['blocos-262', 'blocos-263', 'blocos-264']
    p.reload()
    p.wait_for_selector('#ds-form textarea')
    assert 'blocos' in p.inner_text('#ds-form')
    assert p.eval_on_selector('#desafio', 'e => e.scrollWidth <= e.clientWidth')
