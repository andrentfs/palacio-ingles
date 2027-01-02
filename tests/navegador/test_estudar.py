"""Estudar agora (ADR 0041): a sessão guiada, do botão ao resumo, em navegador real."""
import json
import pathlib

import pytest

from test_falar import D, MIC, dizer

RAIZ = pathlib.Path(__file__).resolve().parents[2]
AULAS = {a['id']: a for a in json.loads((RAIZ / 'data/curso.json').read_text(encoding='utf-8'))['aulas']}


def estado(n=3, **mais):
    feita = {'viu': True, 'pratica': True, 'veredito': 'correta', 'status': 'concluido', 'data': '2026-12-01', 'voz': {}}
    return {'v': 2, 'aulas': {str(i): dict(feita) for i in range(1, n + 1)}, 'videos': {}, 'erros': {}, 'eventos': [], 'seq': 0, 'revisaoAtual': None,
            'avaliacoes': {'v': 1, 'sessoes': {}},
            'fsrs': {'cartoes': {str(i): {'pendente': True, 'desde': '2026-12-01', 'origem': 'aula'} for i in range(1, n + 1)}, 'revlog': []}, **mais}


@pytest.fixture
def estudar(pagina):
    def ir(hash_='palacio', init=MIC, **kw):
        kw.setdefault('estado', estado())
        pg = pagina(init=init, **kw)
        pg.abrir(hash_)
        return pg.page
    return ir


def salvo(p):
    p.evaluate('Palacio.ocioso()')
    return p.evaluate('Palacio.depuracao.salvo()')


def rever(p, cartoes):
    """Responde as revisões pulando as perguntas: o que se testa aqui é a condução, não a correção."""
    for k in range(cartoes):
        for _ in range(12):                                             # o agendador carrega depois da última pergunta
            p.wait_for_selector('[data-act=rv-skip], [data-act=rv-next], [data-act=rv-seguir]')
            if p.locator('[data-act=rv-seguir]').count():
                break
            p.click('[data-act=rv-skip], [data-act=rv-next]')
            p.wait_for_timeout(60)
        if k < cartoes - 1:
            p.click('[data-act=rv-seguir]')


def test_sessao_inteira_conduz_resume_e_oferece_copia_e_lembrete(estudar):
    p = estudar()
    p.wait_for_selector('.est-plano li:nth-child(4)')
    assert [x.split('\n')[0] for x in p.locator('.est-plano li').all_inner_texts()] == ['Rever 2 aulas', f'Aula 4: {AULAS[4]["titulo"]}', f'Conversa: {D["conversas"][0]["titulo"]}', 'Falar da sua vida']
    p.click('[data-act=es-ir]')
    p.wait_for_selector('.guia-in')                                     # o endereço muda antes de a tela ser desenhada
    assert p.evaluate('location.hash') == '#revisar'
    assert '1 de 4' in p.inner_text('#guia') and 'Pular' in p.inner_text('#guia')
    rever(p, 2)
    p.wait_for_function("/Feito/.test(document.querySelector('#guia').innerText)")
    p.click('#guia [data-act=es-prox]')
    p.wait_for_function("location.hash === '#aula-4'")
    p.click('#guia [data-act=es-prox]')                                  # pula a aula
    p.wait_for_function("location.hash === '#falar-conversa-1'")
    p.evaluate('Palacio.ocioso()')
    p.reload()                                                          # fechar e voltar no mesmo dia não perde a sessão
    p.wait_for_function("/3 de 4/.test(document.querySelector('#guia').innerText)")
    p.click('[data-act=fl-cv-comecar]')
    for t in D['conversas'][0]['turnos']:
        dizer(p, t['modelos'][0], '.fl-res.ok')
        p.click('[data-act=fl-cv-segue]')
    p.wait_for_function("/Feito/.test(document.querySelector('#guia').innerText)")
    p.click('#guia [data-act=es-prox]')
    p.wait_for_function("location.hash === '#falar-minuto-aula-3'")
    assert AULAS[3]['tarefa'].split(' ', 1)[1] in p.inner_text('.fl-tema')
    p.evaluate("__dizer.push('my sister has a dog and an old car')")
    p.click('[data-act=fl-mn-ir]')
    p.wait_for_function("/old car/.test(document.querySelector('#fl-vivo').textContent)")
    p.click('[data-act=fl-mn-parar]')
    p.wait_for_function("/Terminar/.test(document.querySelector('#guia').innerText) && /Feito/.test(document.querySelector('#guia').innerText)")
    p.click('#guia [data-act=es-prox]')
    p.wait_for_selector('#es-fim')
    assert p.locator('#guia').is_hidden()
    txt = p.inner_text('.est-fim')
    assert all(AULAS[int(i)]['titulo'] in txt for i in salvo(p)['fsrs']['cartoes'] if 'cartao' in salvo(p)['fsrs']['cartoes'][i])
    assert 'falas em voz alta' in txt and f'Ficou para depois: Aula 4: {AULAS[4]["titulo"]}' in txt and 'Amanhã:' in txt
    s = salvo(p)
    assert s['estudo']['atual'] is None and sum(d['n'] for d in s['estudo']['dias'].values()) == 1
    assert s['fala']['minutos'][0]['tema'] == 1003 and len(s['fsrs']['revlog']) == 2
    with p.expect_download() as d:
        p.click('#es-copia [data-act=es-copia]')
    copia = json.loads(pathlib.Path(d.value.path()).read_text(encoding='utf-8'))
    assert copia['estudo']['copia'] and p.evaluate('e => Palacio.estado.validarCompleto(e)', copia) == []
    p.fill('#es-lembrete [name=hora]', '07:15')
    with p.expect_download() as d:
        p.click('#es-lembrete button')
    ics = pathlib.Path(d.value.path()).read_text(encoding='utf-8')
    assert d.value.suggested_filename.endswith('.ics') and 'T071500' in ics and 'RRULE:FREQ=DAILY' in ics
    p.click('[href="#palacio"].btn')
    p.wait_for_selector('[data-act=es-ir]')
    assert p.locator('.est-copia').count() == 0


def test_escolher_o_tempo_muda_o_que_vem_e_fica_para_a_proxima(estudar):
    p = estudar()
    p.wait_for_selector('.est-plano li:nth-child(4)')
    p.click('[data-act=es-min][data-m="40"]')
    assert p.get_attribute('[data-act=es-min][data-m="40"]', 'aria-pressed') == 'true'
    assert 'Passeio' in p.inner_text('.est-plano')
    assert p.evaluate('document.activeElement.dataset.m') == '40'
    p.click('[data-act=es-min][data-m="10"]')
    assert 'Aula' not in p.inner_text('.est-plano')
    p.click('[data-act=es-ir]')
    p.wait_for_selector('.guia-in')
    p.click('#guia [data-act=es-fim]')
    p.wait_for_selector('#es-fim')
    assert 'Nada foi registrado' in p.inner_text('.est-fim')
    assert salvo(p)['estudo']['dias'] == {} and salvo(p)['estudo']['minutos'] == 10


def test_sair_da_etapa_mostra_o_caminho_de_volta(estudar):
    p = estudar()
    p.wait_for_selector('.est-plano li:nth-child(4)')
    p.click('[data-act=es-ir]')
    p.wait_for_selector('.guia-in')
    p.click('.nav [data-nav=progresso]')
    p.wait_for_function("/Você saiu desta etapa/.test(document.querySelector('#guia').innerText)")
    p.click('.nav [data-nav=palacio]')
    p.wait_for_selector('.est h2')
    assert p.locator('#guia').is_hidden() and 'Etapa 1 de 4' in p.inner_text('#est')
    p.click('#est [data-act=es-voltar]')
    p.wait_for_selector('.guia-in')
    assert p.evaluate('location.hash') == '#revisar'


def test_primeira_vez_vai_para_a_aula_1_e_o_plano_tambem_tem_o_botao(estudar):
    p = estudar(estado={'v': 2, 'aulas': {}, 'videos': {}, 'erros': {}})
    p.wait_for_selector('.est-plano li:nth-child(2)')
    assert p.locator('.est-copia').count() == 0
    p.click('[data-act=es-ir]')
    p.wait_for_function("location.hash === '#aula-1'")
    p.evaluate("location.hash = '#plano'")
    p.wait_for_selector('#pl-form')
    p.click('#pl-form button:not([type=button])')
    p.wait_for_selector('.est-plano-caixa [data-act=es-voltar]')
    p.click('.est-plano-caixa [data-act=es-voltar]')
    p.wait_for_function("location.hash === '#aula-1'")


def test_celular_barra_no_lugar_do_menu_sem_cobrir_nem_estourar(estudar):
    p = estudar()
    p.set_viewport_size({'width': 360, 'height': 700})
    p.wait_for_selector('.est-plano li:nth-child(4)')
    p.click('[data-act=es-ir]')
    p.wait_for_selector('.guia-in')
    assert p.locator('.abas').is_hidden()
    for _ in range(4):
        p.wait_for_timeout(250)
        assert p.evaluate('document.documentElement.scrollWidth') <= 360
        p.evaluate('window.scrollTo(0, document.body.scrollHeight)')
        assert p.evaluate("document.querySelector('.foot').getBoundingClientRect().bottom <= document.querySelector('#guia').getBoundingClientRect().top + 1")
        p.click('#guia [data-act=es-prox]')
    p.wait_for_selector('#es-fim')
    assert p.locator('.abas').is_visible() and p.evaluate('document.documentElement.scrollWidth') <= 360


def test_trilha_de_ti_entra_na_sessao(estudar):
    p = estudar('falar')
    p.wait_for_selector('#fl-ti')
    p.check('[data-act=fl-trilha]')
    p.wait_for_selector('#fl-ti .fl-conv.hoje')
    assert salvo(p)['fala']['trilha'] == 'ti'
    p.click('.nav [data-nav=palacio]')
    p.wait_for_selector('.est-plano')
    assert 'The daily stand-up' in p.inner_text('.est-plano')


def test_aula_concluida_oferece_falar_da_propria_vida(estudar):
    p = estudar('aula-3')
    p.click('[data-act=step][data-n="4"]')
    p.click('a[href="#falar-minuto-aula-3"]')
    p.wait_for_selector('.fl-tema')
    assert 'Fale da sua vida' in p.inner_text('.fl')


def com_plano(ativo=0, data='2026-12-07', dias=None, **config):
    """Segunda-feira, 7/12/2026: 180 minutos por dia, domingo de folga."""
    c = {'dias': dias or [0, 180, 180, 180, 180, 180, 180], 'inicio': 1140, 'velocidade': 1, 'bloco': 50, 'pausa': 10, 'objetivo': 'geral', 'ritmo': 'regular', 'conversa': False, **config}
    return {'plano': {'v': 1, 'config': c, 'hoje': {'data': data, 'ativo': ativo, 'intervalos': 0, 'reforco': 0, 'conversa': 0, 'revisao': 0}, 'tempos': {}}}


SEGUNDA = '2026-12-07T13:00:00Z'


def test_com_plano_mostra_quanto_falta_a_previsao_e_oferece_o_bloco(estudar):
    p = estudar(estado=estado(**com_plano(ativo=30 * 60)), relogio=SEGUNDA)
    p.wait_for_selector('.est-dia')
    t = p.inner_text('.est-dia')
    assert 'Faltam 2h 30 min do seu plano hoje' in t
    fim, sem = p.evaluate("[...document.querySelector('.est-dia p').textContent.matchAll(/(\\d\\d)\\/(\\d\\d)\\/(\\d{4})/g)].map(m => m[3] + m[2] + m[1])")
    assert sem > fim and 'o plano se refaz' in t
    assert p.locator('[data-act=es-min]').all_inner_texts() == ['10 min', '20 min', '50 min\ndo plano']
    assert p.get_attribute('[data-act=es-min][data-m="50"]', 'aria-pressed') == 'true'
    p.evaluate("location.hash = '#plano'")
    p.wait_for_selector('.est-plano-caixa .est-dia')
    assert fim[6:] + '/' + fim[4:6] + '/' + fim[:4] in p.inner_text('.pl aside'), 'a mesma data da jornada'


def test_plano_cumprido_descanso_e_volta_depois_de_dias(estudar):
    p = estudar(estado=estado(**com_plano(ativo=180 * 60)), relogio=SEGUNDA)
    p.wait_for_selector('.est-dia')
    assert 'Você cumpriu o plano de hoje' in p.inner_text('.est-dia') and p.locator('[data-act=es-min]').all_inner_texts() == ['10 min', '20 min', '40 min']
    p = estudar(estado=estado(**com_plano(dias=[180, 0, 180, 180, 180, 180, 180])), relogio=SEGUNDA)
    p.wait_for_selector('.est-dia')
    assert 'dia de descanso' in p.inner_text('.est-dia')
    p = estudar(estado=estado(**com_plano(ativo=900, data='2026-12-03')), relogio=SEGUNDA)      # quinta; faltou sexta e sábado, domingo é folga
    p.wait_for_selector('.est-dia')
    assert 'Você ficou 2 dias de estudo sem vir, e o plano já se refez.' in p.inner_text('.est-dia')


def test_sem_plano_nada_muda(estudar):
    p = estudar()
    p.wait_for_selector('.est-tempos')
    assert p.locator('.est-dia').count() == 0


def test_tempo_de_conversa_conta_no_dia_e_o_fim_oferece_o_proximo_bloco(estudar):
    p = estudar(estado=estado(**com_plano()), relogio=SEGUNDA)
    p.wait_for_selector('.est-dia')
    p.click('[data-act=es-ir]')
    p.wait_for_selector('.guia-in')
    p.evaluate("location.hash = '#falar-conversa-1'")
    p.wait_for_selector('[data-act=fl-cv-comecar]')
    p.click('[data-act=fl-cv-comecar]')
    p.wait_for_function("document.querySelector('#guia').hidden === false")
    p.wait_for_timeout(3300)
    p.click('#guia [data-act=es-fim]')
    p.wait_for_selector('#es-fim')
    s = salvo(p)
    assert s['plano']['hoje']['ativo'] >= 2 and s['plano']['hoje']['revisao'] == 0
    assert 'Próximo bloco: 50 min' in p.inner_text('.est-fim')
    p.click('[data-act=es-outra]')
    p.wait_for_selector('.guia-in')
    assert salvo(p)['estudo']['atual']['minutos'] == 50


def avaliacao(sid):
    return 'Resumo.\n```json\n' + json.dumps({'schema': 'palacio/avaliacao-ia', 'versao': 2, 'sessao': {'id': sid, 'modalidade': 'conversacao', 'estado': 'concluida', 'aulas': [1]},
                                               'exercicios': [{'ordem': 1, 'aula': 1, 'resultado': 'independente', 'resposta': 'I am ready'}]}) + '\n```'


def test_conversa_com_ia_entra_na_sessao_soma_no_dia_e_leva_a_avaliacao(estudar):
    """ADR 0045: só com a opção marcada no plano; estimativa do site, uma vez por dia."""
    p = estudar(estado=estado(**com_plano(conversa=True)), relogio=SEGUNDA)
    p.wait_for_selector('.est-dia')
    assert p.locator('.est-plano li').last.inner_text().split('\n')[0] == 'Conversar com a IA'
    p.click('[data-act=es-ir]')
    p.wait_for_selector('.guia-in')
    p.evaluate("location.hash = '#conversar-ia'")
    p.wait_for_selector('.ci-passos')
    assert 'Conta 5 minutos' in p.inner_text('.ci')
    texto = p.input_value('.ci-passos textarea')
    assert 'Clique no ChatGPT ou no Claude para começar' in p.inner_text('.ci') and 'em tempo real' in texto
    assert 'conversa guiada' in texto and '"modalidade":"conversacao"' in texto
    p.click('[data-act=ci-fim]')
    p.wait_for_selector('#ci-texto')
    h = salvo(p)['plano']['hoje']
    assert h['conversa'] == 300 and 300 <= h['ativo'] < 330
    sid = __import__('re').search(r'"id":"(ia-[a-z0-9]{12})"', texto).group(1)
    p.fill('#ci-texto', avaliacao(sid))
    p.click('[data-act=ci-avaliar]')
    p.wait_for_selector('#ai-confirmar')
    p.click('#ai-confirmar')
    p.wait_for_selector('#ai-msg')
    s = salvo(p)
    assert s['conversaIa'] == {'v': 1, 'n': 1, 'ultima': '2026-12-07'} and s['plano']['hoje']['conversa'] == 300, 'importar depois não conta de novo'


def test_importar_a_avaliacao_ja_conta_a_conversa_do_dia(estudar):
    p = estudar('avaliacoes', estado=estado(**com_plano(conversa=True)), relogio=SEGUNDA)
    p.fill('#ai-texto', avaliacao('ia-abcdef123456'))
    p.click('#ai-conferir')
    p.click('#ai-confirmar')
    p.wait_for_selector('#ai-msg')
    assert '5 minutos estimados' in p.inner_text('#ai-msg') and salvo(p)['plano']['hoje']['conversa'] == 300


def test_sem_a_opcao_no_plano_a_conversa_com_ia_nao_entra_nem_conta(estudar):
    p = estudar(estado=estado(**com_plano()), relogio=SEGUNDA)
    p.wait_for_selector('.est-dia')
    assert 'Conversar com a IA' not in p.inner_text('.est-plano')
    p.evaluate("location.hash = '#conversar-ia'")
    p.wait_for_selector('.ci-passos')
    assert p.locator('[data-act=ci-fim]').count() == 0 and 'desligada no seu plano' in p.inner_text('.ci')
    p.evaluate("location.hash = '#avaliacoes'")
    p.wait_for_selector('#ai-texto')
    p.fill('#ai-texto', avaliacao('ia-abcdef123456'))
    p.click('#ai-conferir')
    p.click('#ai-confirmar')
    p.wait_for_selector('#ai-msg')
    s = salvo(p)
    assert 'conversaIa' not in s and s['plano']['hoje']['conversa'] == 0


def test_conversa_com_ia_no_celular_nao_estoura(estudar):
    p = estudar('conversar-ia', estado=estado(**com_plano(conversa=True)), relogio=SEGUNDA)
    p.set_viewport_size({'width': 360, 'height': 740})
    p.wait_for_selector('.ci-passos')
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')


def test_estilos_da_conversa_respeitam_plano(estudar):
    p = estudar('conversar-ia', estado=estado(**com_plano(conversa=True)), relogio=SEGUNDA)
    p.select_option('#ci-estilo', 'entrevista')
    t = p.input_value('.ci-passos textarea')
    assert 'entrevista de emprego' in t and 'Duração: 5 minutos' in t
    p.select_option('#ci-estilo', 'ingles')
    t = p.input_value('.ci-passos textarea')
    assert 'Somente inglês.' in t and 'entrevista de emprego' not in t
    assert not salvo(p).get('conversaIa')


def test_motivos_da_sessao_sem_ia(estudar):
    p = estudar(estado=estado(0))
    p.click('#es-motivos summary')
    assert 'Próxima aula da trilha' in p.inner_text('#es-motivos')
    assert 'avaliações externas' not in p.inner_text('#es-motivos')


def test_desafio_retoma_sem_mudar_fsrs(estudar):
    p = estudar('desafio')
    p.wait_for_selector('#ds-form')
    antes = salvo(p)['fsrs']
    p.locator('#ds-form input').first.check()
    p.click('#ds-form button')
    p.wait_for_selector('#ds-seguir')
    p.reload()
    p.wait_for_selector('#ds-form textarea')
    assert 'Questão 2 de 6' in p.inner_text('#desafio')
    assert salvo(p)['fsrs'] == antes


def test_desafio_em_tela_estreita_e_foco_ao_avancar(estudar):
    p = estudar('desafio')
    p.set_viewport_size({'width': 360, 'height': 740})
    p.wait_for_selector('#ds-form fieldset')
    assert p.locator('#ds-form label').first.bounding_box()['height'] >= 44
    assert p.eval_on_selector('#desafio', 'e => e.scrollWidth <= e.clientWidth')
    p.locator('#ds-form label').first.click()
    p.click('#ds-form button')
    p.wait_for_selector('#ds-seguir')
    assert p.get_attribute('#desafio progress', 'value') == '1'
    p.click('#ds-seguir')
    p.wait_for_selector('#ds-form textarea:focus')


def test_sessao_fora_do_comodo_e_recolhivel(estudar):
    p = estudar(estado=estado(2, **com_plano(conversa=True)), relogio=SEGUNDA)
    p.wait_for_selector('.hoje-etapas li:nth-child(4)')
    for largura in [1440, 1050, 820, 360]:
        p.set_viewport_size({'width': largura, 'height': 900})
        assert p.eval_on_selector('.hoje-sessao', """s => s.getBoundingClientRect().top >=
            document.querySelector('.hero.casa').getBoundingClientRect().bottom && s.scrollWidth <= s.clientWidth""")
        assert p.eval_on_selector_all('.est-plano span', 'xs => xs.every(x => x.scrollWidth <= x.clientWidth + 1)')
        if largura >= 1050:
            assert p.eval_on_selector('.hoje-agenda', "a => a.getBoundingClientRect().left > document.querySelector('.hoje-etapas').getBoundingClientRect().right")
    p.click('.hoje-etapas > summary')
    p.click('[data-act=es-min][data-m="10"]')
    assert not p.is_visible('.est-plano')
    p.click('.hoje-etapas > summary')
    p.wait_for_selector('.est-plano')
    p.click('.hoje-agenda > summary')
    assert not p.is_visible('.checkins')
