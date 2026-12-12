"""Variações de escrita geradas pelo reconhecimento de voz."""
def test_horas_inteiras_na_fala(pagina):
    pg = pagina(estado={'aulas': {'1': {'viu': True, 'pratica': True,
        'veredito': 'correta', 'voz': {}}}, 'videos': {}, 'erros': {}},
        init="""window.SpeechRecognition = class {
            start() {
                this.onresult({results: [[{transcript: window.fraseTeste}]]});
                this.onend();
            }
        }""")
    p = pg.abrir('aula-1')
    for hora, ok in [('6:30', False), ('7:00', False), ('6', True), ('06:00', True), ('6:00', True)]:
        frase = f'I wake up at {hora} every day.'
        p.evaluate('s => {window.fraseTeste=s}', frase)
        p.click('[data-row="1-2"]')
        assert frase in p.inner_text('#heard-1-2')
        assert (p.inner_text('#score-1-2') == '100%') == ok
        assert (p.locator('#heard-1-2 s').count() == 0) == ok
    assert pg.estado()['aulas']['1']['voz']['2'] == 100
    p.evaluate("window.fraseTeste='Our class starts at 9:00.'")
    p.click('[data-row="1-3"]')
    assert p.inner_text('#score-1-3') == '100%'
