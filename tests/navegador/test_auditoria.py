"""Reprodução dos problemas da auditoria independente das fases F0 e F1.

Cada teste descreve o comportamento correto e foi executado primeiro contra o código
auditado (commit 0f9d3e8), onde falhou. O identificador no nome (A1, A2...) é o da
matriz de correções no PR.
"""
import json

import pytest

from conftest import RAIZ, falha_gravacao
from test_revisao import CURSO, ITENS, TEXTO_V1, V1, MANHA, SO_FONTES, responder, questao_atual, proxima

V1_KEY = 'palacio-ingles-v1'

# Problemas reproduzidos e ainda não corrigidos neste ponto do histórico (falha esperada estrita).
# Cada commit de correção tira o seu identificador daqui.
PENDENTES = set()


def aula_pronta_para_concluir(**kw):
    a = {'viu': True, 'pratica': True, 'veredito': 'correta', 'status': 'pendente', 'data': '', 'voz': {}}
    a.update(kw)
    return a


def concluir(p, base, n):
    p.goto(f'{base}/#aula-{n}')
    p.wait_for_selector('[data-act=step][data-n="4"]')
    p.click('[data-act=step][data-n="4"]')
    p.click('[data-act=done]')
    # A aba pode estar em segundo plano, sem quadros de animação para wait_for_function.
    p.wait_for_url(lambda url: not url.endswith(f'#aula-{n}'))


def esperar(p, ms=400):
    p.wait_for_timeout(ms)


# ---------------------------------------------------------------- A1 — concorrência entre abas (P0)

def test_A1_duas_abas_concluindo_aulas_distintas_nao_perdem_nada(pagina):
    estado = {'aulas': {'3': aula_pronta_para_concluir(), '4': aula_pronta_para_concluir()}, 'videos': {}, 'erros': {}}
    pg = pagina(estado=estado)
    a = pg.abrir('revisao')
    b = pg.abrir('revisao', aba=pg.nova_aba())
    concluir(a, pg.base, 3)
    esperar(b)
    concluir(b, pg.base, 4)
    esperar(a)
    st = pg.estado()
    assert st['aulas']['3']['status'] == 'concluido', 'a aba B apagou a aula concluída na aba A'
    assert st['aulas']['4']['status'] == 'concluido'


def test_A1_mesmo_cartao_em_duas_abas_nao_apaga_a_revisao_feita(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA)
    a = pg.abrir('revisar')
    b = pg.abrir('revisar', aba=pg.nova_aba())
    for _ in range(3):
        responder(a, certo=True)
        a.wait_for_selector('.fb.ok')
        proxima(a)
    a.wait_for_selector('#rvres')
    esperar(b)
    questao_atual(b)
    responder(b, certo=True)
    esperar(b)
    st = pg.estado()
    aula1 = [r for r in st['fsrs']['revlog'] if r['aula'] == 1]
    assert len(aula1) == 1, f'revisão da aba A perdida ou duplicada: {len(aula1)}'
    assert 'cartao' in st['fsrs']['cartoes']['1']


def test_A1_gravacao_obsoleta_e_bloqueada_e_preservada(pagina):
    """Aba B não recebe o aviso de mudança (corrida real). A gravação dela não pode apagar a de A."""
    estado = {'aulas': {'3': {'viu': True, 'status': 'pendente', 'voz': {}}, '4': {'viu': True, 'status': 'pendente', 'voz': {}}}, 'videos': {}, 'erros': {}}
    pg = pagina(estado=estado)
    a = pg.abrir('aula-3')
    b = pg.nova_aba(init="window.addEventListener('storage', e => e.stopImmediatePropagation(), true);")
    pg.abrir('aula-4', aba=b)
    a.wait_for_selector('#ans')
    a.fill('#ans', 'an')
    a.click('[data-act=check]')
    a.wait_for_selector('.fb.ok')
    esperar(a)
    b.wait_for_selector('.ex')
    if b.locator('#ans').count():
        b.fill('#ans', 'xyz')
        b.click('[data-act=check]')
    else:
        b.locator('.opts button').first.click()
    esperar(b, 600)
    st = pg.estado()
    eventos_a = [e for e in st.get('eventos', []) if e.get('aula') == 3 and e.get('ctx') == 'aula']
    assert eventos_a, 'a resposta da aba A sumiu do histórico'
    eventos_b = [e for e in st.get('eventos', []) if e.get('aula') == 4]
    if not eventos_b:
        assert b.locator('#aviso:not([hidden])').count(), 'a aba B perdeu a própria resposta sem avisar'
        assert any(k.startswith('palacio-nao-gravado') for k in pg.chaves()), 'a resposta da aba B não foi preservada'


def test_A1_aba_da_versao_anterior_nao_apaga_o_progresso_novo(pagina, servidor_duas_versoes):
    base = servidor_duas_versoes
    pg = pagina(servidor_base=base, texto_bruto=TEXTO_V1, relogio=MANHA)
    velha = pg.abrir('aula-4', base=f'{base}/antigo')        # aba antiga, aberta antes da atualização
    nova = pg.abrir('revisar', aba=pg.nova_aba(), base=f'{base}/novo')
    for _ in range(3):
        responder(nova, certo=True)
        nova.wait_for_selector('.fb.ok')
        proxima(nova)
    nova.wait_for_selector('#rvres')
    # a aba antiga continua sendo usada e grava no formato v1
    velha.wait_for_selector('.ex')
    if velha.locator('#ans').count():
        velha.fill('#ans', 'xyz')
        velha.click('[data-act=check]')
    else:
        velha.locator('.opts button').first.click()
    esperar(velha)
    pg.abrir('revisao', aba=nova, base=f'{base}/novo')
    st = pg.estado(aba=nova)              # o progresso confirmado da versão nova (no código auditado, a chave v2)
    assert st and st.get('v') == 2 and any(r['aula'] == 1 for r in st['fsrs']['revlog']), 'a revisão feita na versão nova foi apagada'
    assert nova.locator('#aviso:not([hidden])').count(), 'o aluno precisa saber que a aba antiga gravou progresso à parte'


# ---------------------------------------------------------------- A2 — recuperação e preservação (P0)

# sem espaço para guardar a cópia do documento ilegível (simulação, nos dois meios)
FALHA_CORROMPIDO = falha_gravacao('QuotaExceededError', 'copia:corrompido', ls_prefixos=('palacio-corrompido',))


def test_A2_documento_ilegivel_sem_espaco_para_copia_nao_e_sobrescrito(pagina):
    ilegivel = '{"aulas": {"1": {"status": "concluido"  <<texto cortado'
    # o documento principal ilegível, na chave antiga (código auditado) e na nova (código corrigido)
    semente = f"if (!localStorage.getItem('__v2')) {{ localStorage.setItem('palacio-ingles-v2', {json.dumps(ilegivel)}); localStorage.setItem('__v2', '1'); }}"
    pg = pagina(texto_bruto=ilegivel, init=semente + FALHA_CORROMPIDO)
    p = pg.abrir('revisao')
    p.click('[data-act=reset]')
    p.click('[data-act=reset]')          # operação destrutiva: precisa ser recusada
    esperar(p)
    p.reload()
    p.wait_for_selector('#app section')
    textos = pg.chaves().values()
    assert any('texto cortado' in (t or '') for t in textos), 'o único original foi sobrescrito'
    p.wait_for_selector('#aviso:not([hidden])')          # o aviso chega depois da leitura do banco


def test_A2_versao_mais_nova_nao_e_tratada_como_corrompida_nem_sobrescrita(pagina):
    futuro = json.dumps({'v': 3, 'aulas': {'1': {'status': 'concluido'}}, 'novidade': True})
    pg = pagina(texto_bruto=futuro)
    p = pg.abrir('revisao')
    esperar(p)
    assert pg.chaves()[V1_KEY] == futuro
    assert pg.estado() is None, 'nada pode ser gravado como progresso por cima de uma versão mais nova'
    assert 'versão mais nova' in p.inner_text('#aviso')


def test_A2_falha_de_leitura_nao_vira_progresso_vazio(pagina):
    falha = """
    const _get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (k) {
      if (_get.call(sessionStorage, '__falhar') !== '0' && String(k).startsWith('palacio-ingles')) { throw new DOMException('falha de leitura', 'UnknownError'); }
      return _get.call(this, k);
    };"""
    estado = {'aulas': {'1': {'viu': True, 'pratica': True, 'veredito': 'correta', 'status': 'concluido', 'data': '2026-11-20', 'voz': {}}}, 'videos': {}, 'erros': {}}
    pg = pagina(estado=estado, init=falha)
    p = pg.abrir('revisao')
    # o aluno vê um progresso vazio (a leitura falhou) e resolve recomeçar
    p.click('[data-act=reset]')
    p.click('[data-act=reset]')
    esperar(p)
    p.evaluate("sessionStorage.setItem('__falhar', '0')")
    p.goto(pg.base + '/#revisao')
    p.reload()
    p.wait_for_selector('.flash')
    assert p.locator('.flash').count() == 1, 'o progresso foi trocado por um vazio depois de uma falha de leitura'


# ---------------------------------------------------------------- A3 — importação (P1)

def test_A3_importacao_que_nao_consegue_gravar_nao_troca_o_progresso(pagina):
    pg = pagina(estado={'aulas': {'1': {'status': 'concluido', 'data': '2026-11-20', 'voz': {}}}, 'videos': {}, 'erros': {}})
    p = pg.abrir('revisao')
    p.evaluate(falha_gravacao('QuotaExceededError', '*'))      # simulação de falta de espaço
    novo = {'aulas': {str(i): {'status': 'concluido', 'data': '2026-11-21', 'voz': {}} for i in (1, 2, 3)}, 'videos': {}, 'erros': {}}
    p.fill('#importbox', json.dumps(novo))
    p.click('[data-act=import]')
    esperar(p)
    assert 'importado' not in p.inner_text('#toast'), 'anunciou sucesso sem conseguir gravar'
    assert p.locator('.flash').count() == 1, 'trocou o progresso na tela mesmo sem gravar'


@pytest.mark.parametrize('defeito', ['evento_sem_data', 'cartao_com_data_invalida', 'aula_com_tipo_errado', 'revlog_sem_nota'])
def test_A3_importacao_valida_v2_por_inteiro(pagina, defeito):
    pg = pagina(estado={'aulas': {'1': {'status': 'concluido', 'data': '2026-11-20', 'voz': {}}}, 'videos': {}, 'erros': {}})
    p = pg.abrir('revisao')
    ruim = {'v': 2, 'aulas': {'2': {'status': 'concluido', 'data': '2026-11-21'}}, 'videos': {}, 'erros': {}, 'eventos': [],
            'fsrs': {'cartoes': {}, 'revlog': []}, 'revisaoAtual': None}
    if defeito == 'evento_sem_data':
        ruim['eventos'] = [{'k': 'tentativa', 't': 'ontem', 'q': 'a001-x1', 'aula': 1, 'ok': True}]
    elif defeito == 'cartao_com_data_invalida':
        ruim['fsrs']['cartoes'] = {'2': {'cartao': {'dueAt': 'amanhã', 'stability': 1, 'difficulty': 5, 'state': 2}}}
    elif defeito == 'aula_com_tipo_errado':
        ruim['aulas']['2']['fila'] = 'não é uma lista'
    else:
        ruim['fsrs']['revlog'] = [{'aula': 2, 't': '2026-12-01T10:00:00Z'}]
    p.fill('#importbox', json.dumps(ruim))
    p.click('[data-act=import]')
    p.wait_for_function("document.querySelector('#toast').textContent.length > 0")
    assert 'importado' not in p.inner_text('#toast')
    assert p.locator('.flash').count() == 1


# ---------------------------------------------------------------- A4 — operação assíncrona obsoleta (P1)

@pytest.mark.parametrize('operacao', ['importar', 'restaurar', 'apagar'])
def test_A4_revisao_atrasada_nao_contamina_o_progresso_novo(pagina, operacao):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA)
    p = pg.page
    # a biblioteca FSRS chega 2,5 s depois (servidor de teste), enquanto o aluno importa, restaura ou apaga
    p.route('**/ts-fsrs.umd.js', lambda r: r.continue_(url=r.request.url.replace(pg.base.split('/', 3)[2], pg.base.split('/', 3)[2] + '/__lento', 1)))
    pg.abrir('revisar')
    for _ in range(3):
        responder(p, certo=True)
        p.wait_for_selector('.fb.ok')
        proxima(p)
    p.wait_for_selector('#rvcalc')
    p.evaluate("location.hash = '#revisao'")
    p.wait_for_selector('#importbox')
    if operacao == 'importar':
        p.fill('#importbox', json.dumps({'aulas': {'7': {'status': 'concluido', 'data': '2026-11-20', 'voz': {}}}, 'videos': {}, 'erros': {}}))
        p.click('[data-act=import]')
    elif operacao == 'restaurar':
        p.fill('#importbox', json.dumps({'aulas': {'7': {'status': 'concluido', 'data': '2026-11-20', 'voz': {}}}, 'videos': {}, 'erros': {}}))
        p.click('[data-act=import]')
        esperar(p, 200)
        p.click('[data-act=restore-prev]')
        esperar(p, 200)
        p.click('[data-act=restore-prev]')      # volta para o importado (sem a sessão de revisão)
    else:
        p.click('[data-act=reset]')
        p.click('[data-act=reset]')
    esperar(p, 3500)
    st = pg.estado()
    assert st['fsrs']['revlog'] == [], 'uma revisão começada antes entrou no progresso novo'
    assert '1' not in st['fsrs']['cartoes'] or 'cartao' not in st['fsrs']['cartoes']['1']


# ---------------------------------------------------------------- A5 — referências órfãs (P1)

def test_A5_referencias_desconhecidas_nao_quebram_revisao_nem_aula(pagina):
    estado = {'v': 2, 'aulas': {'3': {'viu': True, 'status': 'pendente', 'voz': {}, 'fila': ['a003-x99', 'a003-x1'], 'pos': 0, 'erradas': ['a003-x99']},
                                '999': {'status': 'concluido', 'data': '2026-11-01'}},
              'videos': {}, 'erros': {'a003-x99': 2, '99:9': 1, 'a003-x1': 1}, 'eventos': [],
              'fsrs': {'cartoes': {'999': {'pendente': True, 'desde': '2026-11-01', 'origem': 'aula'}}, 'revlog': []}, 'revisaoAtual': None}
    pg = pagina(estado=estado, relogio=MANHA)
    p = pg.abrir('revisao')
    p.wait_for_selector('h2:has-text("Pontos fracos")')
    pg.abrir('aula-3')
    p.wait_for_selector('.ex')
    pg.abrir('revisar')
    esperar(p)
    st = pg.estado()
    assert st['erros'].get('a003-x99') == 2, 'o histórico da referência desconhecida tem que ficar guardado'


def test_A5_apostas_seguem_a_pausa_mesmo_se_a_ordem_mudar(pagina):
    """O curso servido troca a ordem das pausas da aula 1; a aposta certa continua ligada à mesma pausa."""
    curso = json.loads((RAIZ / 'data' / 'curso.json').read_text(encoding='utf-8'))
    aula1 = curso['aulas'][0]
    paradas = aula1['paradas']
    certas = {str(i): p['resposta'] for i, p in enumerate(paradas)}
    certas['1'] = next(o for o in paradas[1]['opcoes'] if o != paradas[1]['resposta'])   # errou a 2ª pausa
    estado = {'aulas': {'1': {'viu': True, 'status': 'pendente', 'voz': {}, 'apostas': certas, 'reveladas': list(range(len(paradas)))}},
              'videos': {}, 'erros': {}}
    pg = pagina(estado=estado)
    aula1['paradas'] = list(reversed(paradas))
    corpo = json.dumps(curso)
    pg.page.route('**/data/curso.json*', lambda r: r.fulfill(status=200, content_type='application/json', body=corpo))
    p = pg.abrir('aula-1')
    p.click('[data-act=step][data-n="1"]')
    chips = p.eval_on_selector_all('.pzchip', 'cs => cs.map(c => c.className)')
    # depois da troca, a pausa errada (antes a 2ª) virou a penúltima
    n = len(paradas)
    esperado = ['ok'] * n
    esperado[n - 2] = 'no'
    assert [('no' if 'no' in c.split() else 'ok' if 'ok' in c.split() else '?') for c in chips] == esperado


# ---------------------------------------------------------------- A6 — semântica das notas FSRS (P1)

def test_A6_erro_material_nao_vira_dificil(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA)
    p = pg.abrir('revisar')
    responder(p, certo=True); p.wait_for_selector('.fb.ok'); proxima(p)
    responder(p, certo=True); p.wait_for_selector('.fb.ok'); proxima(p)
    responder(p, certo=False); p.wait_for_selector('#rvfb')
    responder(p, certo=False); p.wait_for_selector('.fb.no'); proxima(p)
    p.wait_for_selector('#rvres')
    assert pg.estado()['fsrs']['revlog'][0]['nota'] == 1, 'errar uma questão da aula é falha de recuperação, não Difícil'


# ---------------------------------------------------------------- A8 — rastreabilidade do revlog (P1)

def test_A8_revlog_liga_a_revisao_as_evidencias(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA)
    p = pg.abrir('revisar')
    for _ in range(3):
        responder(p, certo=True)
        p.wait_for_selector('.fb.ok')
        proxima(p)
    p.wait_for_selector('#rvres')
    st = pg.estado()
    r = st['fsrs']['revlog'][0]
    assert r.get('sessao'), 'revlog sem identificador da sessão'
    ev = [e for e in st['eventos'] if e.get('sessao') == r['sessao']]
    assert len(ev) == 3 and r.get('eventos') == [e['id'] for e in ev]
    assert [q['v'] for q in r['questoes']] == [ITENS[q['id']]['v'] for q in r['questoes']]
    assert r.get('agendador', {}).get('versao') == '6.0.1'
    assert 'cartaoAntes' in r



def test_A8_questao_que_muda_de_versao_no_meio_interrompe_a_sessao(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA)
    p = pg.abrir('revisar')
    q1 = responder(p, certo=True)
    p.wait_for_selector('.fb.ok')
    sx = pg.estado()['revisaoAtual']
    assert sx['versoes'][q1] == ITENS[q1]['v']
    curso = json.loads(json.dumps(CURSO))
    for a in curso['aulas']:
        for e in a['exercicios'] + a.get('paradas', []):
            if e['id'] in sx['questoes']:
                e['v'] += 1                                # a equipe corrigiu o conteúdo
    p.route('**/data/curso.json*', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(curso)))
    p.reload()
    questao_atual(p)
    st = pg.estado()
    ev = [e for e in st['eventos'] if e['k'] == 'interrompida' and e.get('sessao') == sx['id']]
    assert ev and ev[0]['motivo'] == 'catalogo'
    assert st['revisaoAtual']['id'] != sx['id'] and st['fsrs']['revlog'] == []
    assert all(v == ITENS[q]['v'] + 1 for q, v in st['revisaoAtual']['versoes'].items() if q in sx['questoes'])

# ---------------------------------------------------------------- A9 — acessibilidade (P1)

def test_A9_foco_continua_util_depois_de_cada_acao(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA)
    p = pg.abrir('revisar')
    vistos = []
    for _ in range(3):
        q = questao_atual(p)
        e = ITENS[q]
        if e['tipo'] in ('escolha', 'parada'):
            errada = next(o for o in e['opcoes'] if o != e['resposta'])
            p.focus(f'[data-act=rv-opt][data-v="{errada}"]')
            p.keyboard.press('Enter')
            p.wait_for_selector('#rvfb')
            vistos.append(p.evaluate("document.activeElement && document.activeElement.dataset.act"))
            p.focus(f'[data-act=rv-opt][data-v="{e["resposta"]}"]')
            p.keyboard.press('Enter')
        elif e['tipo'] == 'ordem':
            p.focus('[data-act=rv-pick][data-k="0"]')
            p.keyboard.press('Enter')
            vistos.append(p.evaluate("document.activeElement && document.activeElement.dataset.act"))
            for k in range(1, len(e['palavras'])):
                p.click(f'[data-act=rv-pick][data-k="{k}"]')
            p.click('[data-act=rv-check]')
        else:
            p.focus('#ans')
            digitado = p.input_value('#ans') + 'zzz'           # no tipo "erro" o campo já vem com a frase
            p.keyboard.press('End')
            p.keyboard.type('zzz')
            p.keyboard.press('Enter')
            p.wait_for_selector('#rvfb')
            vistos.append(p.evaluate("[document.activeElement.id, document.activeElement.value]") + [digitado])
            resp = e['en'] if e['tipo'] == 'ditado' else e['resposta'][0]
            p.fill('#ans', resp)
            p.keyboard.press('Enter')
        p.wait_for_selector('#nextbtn')
        assert p.evaluate("document.activeElement.id") == 'nextbtn'
        p.keyboard.press('Enter')
        p.wait_for_timeout(150)
    for v in vistos:
        assert v in ('rv-opt', 'rv-pick', 'rv-unpick') or (isinstance(v, list) and v[0] == 'ans' and v[1] == v[2]), f'foco perdido: {v}'
    assert p.locator('[aria-live]').count(), 'o resultado de cada resposta precisa ser anunciado'



def test_A9_anuncio_proprio_e_foco_depois_de_pedir_ajuda(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA)
    p = pg.abrir('revisar')
    assert p.get_attribute('#app', 'aria-live') is None, 'o <main> inteiro não deve ser anunciado a cada clique'
    for _ in range(3):
        q = questao_atual(p)
        e = ITENS[q]
        if p.locator('[data-act=rv-tr]').count():
            p.focus('[data-act=rv-tr]')
            p.keyboard.press('Enter')
            p.wait_for_selector('.expt')
            foco = p.evaluate("document.activeElement.id || document.activeElement.dataset.act")
            assert foco in ('ans', 'rv-opt', 'rv-pick'), f'foco perdido depois da ajuda: {foco}'
        responder(p, certo=False)
        p.wait_for_selector('#rvfb')
        p.wait_for_function("document.querySelector('#anuncio').textContent.length > 0")
        assert p.inner_text('#rvfb').split('.')[0] in p.text_content('#anuncio')
        while not p.locator('#nextbtn').count():
            if p.locator('[data-act=rv-skip]').count():
                p.click('[data-act=rv-skip]')
        p.click('#nextbtn')
        if p.locator('#rvres').count():
            break


# ---------------------------------------------------------------- P2 — melhorias de baixo risco
# (test_R_*: comportamento que já estava certo no código auditado; ficam como regressão)

def test_P2_limite_de_dez_cartoes_por_sessao(pagina):
    aulas = {str(i): {'viu': True, 'pratica': True, 'veredito': 'correta', 'status': 'concluido', 'data': '2026-11-01', 'voz': {}} for i in range(1, 13)}
    pg = pagina(estado={'aulas': aulas, 'videos': {}, 'erros': {}}, relogio=MANHA)
    p = pg.abrir('revisar')
    for _ in range(10):
        for _ in range(3):
            p.click('[data-act=rv-skip]')
            p.wait_for_selector('#nextbtn')
            p.click('#nextbtn')
        p.wait_for_selector('#rvres')
        p.click('[data-act=rv-seguir]')
    p.wait_for_timeout(300)
    assert p.locator('#rvcard').count() == 0, 'passou do limite de 10 aulas por sessão'


def test_P2_revisar_hoje_atualiza_sem_recarregar(pagina):
    estado = {'v': 2, 'aulas': {'3': {'status': 'concluido', 'data': '2026-12-01'}}, 'videos': {}, 'erros': {}, 'eventos': [],
              'fsrs': {'cartoes': {'3': {'cartao': {'dueAt': '2026-12-06T13:05:00.000Z', 'lastReviewAt': '2026-12-03T13:00:00.000Z',
                                                    'stability': 3.1, 'difficulty': 5.2, 'state': 2, 'reps': 1, 'lapses': 0}}}, 'revlog': []}, 'revisaoAtual': None}
    pg = pagina(estado=estado, relogio=MANHA)
    p = pg.abrir('revisao')
    assert 'Nada para revisar agora' in p.inner_text('#revhoje')
    p.clock.fast_forward('06:00')
    p.wait_for_function("document.querySelector('#revhoje').textContent.includes('para lembrar agora')", timeout=5000)


def test_R_exportacao_de_contingencia_fica_atualizada(pagina):
    pg = pagina(estado={'aulas': {'1': {'status': 'concluido', 'data': '2026-11-20', 'voz': {}}}, 'videos': {}, 'erros': {}})
    p = pg.abrir('revisao')
    p.evaluate("() => { navigator.clipboard.writeText = () => Promise.reject(new Error('negado')); }")
    p.click('[data-act=export]')
    p.wait_for_selector('.copybox')
    primeiro = p.input_value('.copybox')
    p.fill('#importbox', json.dumps({'aulas': {'1': {'status': 'concluido', 'data': '2026-11-20', 'voz': {}}, '2': {'status': 'concluido', 'data': '2026-11-21', 'voz': {}}}, 'videos': {}, 'erros': {}}))
    p.click('[data-act=import]')
    p.wait_for_selector('.flash >> nth=1')
    p.click('[data-act=export]')
    p.wait_for_selector('.copybox')
    assert p.input_value('.copybox') != primeiro and '"2"' in p.input_value('.copybox')


def test_A2_baixar_progresso_como_arquivo(pagina):
    pg = pagina(estado={'aulas': {'1': {'status': 'concluido', 'data': '2026-11-20', 'voz': {}}}, 'videos': {}, 'erros': {}})
    p = pg.abrir('revisao')
    with p.expect_download() as d:
        p.click('[data-act=download]')
    caminho = d.value.path()
    dados = json.loads(open(caminho, encoding='utf-8').read())
    assert dados['aulas']['1']['status'] == 'concluido'
    assert d.value.suggested_filename.startswith('palacio-ingles-progresso')


def test_R_nova_tentativa_depois_de_falha_ao_carregar_o_fsrs(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA)
    p = pg.page
    falhas = {'n': 0}

    def primeira_falha(route):
        if falhas['n'] == 0:
            falhas['n'] += 1
            return route.abort()
        return route.continue_()
    p.route('**/ts-fsrs.umd.js', primeira_falha)
    pg.abrir('revisar')
    for _ in range(3):
        responder(p, certo=True)
        p.wait_for_selector('.fb.ok')
        proxima(p)
    p.wait_for_selector('[data-act=rv-retry]')
    p.click('[data-act=rv-retry]')
    p.wait_for_selector('#rvres')
    assert len(pg.estado()['fsrs']['revlog']) == 1


def test_P2_ajuda_na_pratica_vale_so_para_aquela_tentativa(pagina):
    pg = pagina(estado={'aulas': {'3': {'viu': True, 'status': 'pendente', 'voz': {}}}, 'videos': {}, 'erros': {}})
    p = pg.abrir('aula-3')
    p.wait_for_selector('#ans')
    if p.locator('[data-act=extr]').count():
        p.click('[data-act=extr]')
    p.fill('#ans', 'a')
    p.click('[data-act=check]')
    p.wait_for_selector('.fb.no')
    for _ in range(14):
        if p.locator('#nextbtn').count():
            p.click('#nextbtn')
            p.wait_for_timeout(80)
        if p.locator('#ans').count() and 'hour' in p.inner_text('.ex'):
            break
        if p.locator('[data-act=ditado-sem-voz]').count():      # navegador sem voz em inglês: pula sem contar
            p.click('[data-act=ditado-sem-voz]')
            p.wait_for_timeout(80)
            continue
        if p.locator('.opts button').count():
            p.locator('.opts button').first.click()
        elif p.locator('[data-act=pick]').count():
            while p.locator('[data-act=pick]').count():
                p.locator('[data-act=pick]').first.click()
            p.click('[data-act=check]')
        elif p.locator('#ans').count():
            p.fill('#ans', 'x')
            p.click('[data-act=check]')
        p.wait_for_selector('.fb')
    p.fill('#ans', 'an')
    p.click('[data-act=check]')
    p.wait_for_selector('.fb.ok')
    leitura = p.evaluate("Palacio.depuracao.lerPrincipal()")
    salvo = leitura.pop('estado', None)
    assert salvo is not None, f'Progresso ausente após a segunda tentativa: {leitura}'
    evs = [e for e in salvo['eventos'] if e['q'] == 'a003-x1']
    assert len(evs) == 2 and evs[0]['assist'] is True and evs[1]['assist'] is False, evs
    p.reload()
    p.wait_for_selector('[data-act=step]')
    recarga = p.evaluate("Palacio.depuracao.lerPrincipal()")
    persistido = recarga.pop('estado', None)
    assert persistido is not None, f'Progresso ausente após recarregar: {recarga}'
    assert persistido['eventos'] == salvo['eventos']
