"""F0 e F1 no navegador: migração, revisão com FSRS, interrupção, falhas e compatibilidade.

O relógio da página é controlado (Playwright clock) e o fuso é fixo por teste.
"""
import json
import pathlib

import pytest

from conftest import falha_gravacao, RAIZ, texto_exportado

CURSO = json.loads((RAIZ / 'data' / 'curso.json').read_text(encoding='utf-8'))
ITENS = {}
for _a in CURSO['aulas']:
    for _e in _a['exercicios']:
        ITENS[_e['id']] = _e
    for _p in _a.get('paradas', []):
        ITENS[_p['id']] = dict(_p, tipo='parada')
TEXTO_V1 = (RAIZ / 'tests' / 'fixtures' / 'progresso-v1.json').read_text(encoding='utf-8')
V1 = json.loads(TEXTO_V1)
SO_FONTES = {'fonts.googleapis.com', 'fonts.gstatic.com'}

# 06/12/2026 10:00 em São Paulo; as aulas 1 a 3 do progresso v1 foram concluídas em 28 a 30/11
MANHA = '2026-12-06T13:00:00Z'


def questao_atual(p):
    p.wait_for_selector('#rvcard')
    return p.get_attribute('#rvcard', 'data-q')


def responder(p, certo=True):
    """Responde a pergunta atual da revisão, certo ou errado, como o aluno faria."""
    q = questao_atual(p)
    e = ITENS[q]
    t = e['tipo']
    if t in ('escolha', 'parada'):
        alvo = e['resposta'] if certo else next(o for o in e['opcoes'] if o != e['resposta'])
        p.click(f'[data-act=rv-opt][data-v="{alvo}"]')
        return q
    if t == 'ordem':
        ks = list(range(len(e['palavras'])))
        if not certo:
            ks = ks[::-1]
        for k in ks:
            p.click(f'[data-act=rv-pick][data-k="{k}"]')
    else:
        resp = {'lacuna': lambda: e['resposta'][0], 'erro': lambda: e['resposta'][0],
                'traduzir': lambda: e['resposta'][0], 'ditado': lambda: e['en']}[t]()
        p.fill('#ans', resp if certo else 'zzz')
    p.click('[data-act=rv-check]')
    return q


def proxima(p):
    p.click('#nextbtn')


def test_migracao_v1_no_navegador_com_backup_e_idempotente(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA)
    p = pg.abrir('revisao')
    st = pg.estado()
    assert st['v'] == 2
    copias_v1 = lambda: [k for k, v in pg.chaves().items() if v == TEXTO_V1 and k != 'palacio-ingles-v1']
    assert pg.item('palacio-ingles-v1') == TEXTO_V1, 'o original v1 não pode mudar'
    assert len(copias_v1()) == 1, 'uma cópia exata do v1 guardada à parte'
    for k, a in V1['aulas'].items():
        for campo, valor in a.items():
            if campo not in ('fila', 'erradas'):
                assert st['aulas'][k][campo] == valor, (k, campo)
    assert st['eventos'] == [] and st['fsrs']['revlog'] == []
    assert sorted(st['fsrs']['cartoes']) == ['1', '2', '3']
    assert 'para lembrar agora' in p.inner_text('#revhoje')
    p.reload()
    p.wait_for_selector('#revhoje')
    assert pg.estado() == st
    assert pg.item('palacio-ingles-v1') == TEXTO_V1 and len(copias_v1()) == 1, 'migrar de novo não duplica nem altera'


@pytest.mark.parametrize('mobile', [False, True], ids=['desktop', 'celular'])
def test_revisao_completa_tudo_certo_vira_bom(pagina, mobile):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA, mobile=mobile)
    p = pg.abrir('revisao')
    p.click('[data-revisar]')
    regra_aula1 = ' '.join(v for _, v in CURSO['aulas'][0]['regra'])
    vistas = []
    for _ in range(3):
        texto_antes = p.inner_text('#app')
        assert regra_aula1[:40] not in texto_antes, 'a regra não pode aparecer antes das perguntas'
        vistas.append(responder(p, certo=True))
        p.wait_for_selector('.fb.ok')
        if mobile:
            larg = p.evaluate('[document.documentElement.scrollWidth, innerWidth]')
            assert larg[0] <= larg[1] + 1
        proxima(p)
    p.wait_for_selector('#rvres')
    assert p.get_attribute('#rvres', 'data-nota') == '3'
    assert 'Bom' in p.inner_text('#rvres')
    st = pg.estado()
    card = st['fsrs']['cartoes']['1']
    assert 'cartao' in card and card['cartao']['cardId'] == 'aula-1'
    log = st['fsrs']['revlog']
    assert len(log) == 1 and log[0]['nota'] == 3 and log[0]['resultados'] == ['independente'] * 3
    assert [q['id'] for q in log[0]['questoes']] == vistas            # formato A8: {id, v}
    assert log[0]['modelo'].startswith('ts-fsrs 6.0.1')
    assert log[0]['t'].startswith('2026-12-06T13:0')
    assert log[0]['depois']['dueAt'] > log[0]['t']
    assert [e['ok'] for e in st['eventos'] if e['ctx'] == 'revisao'] == [True] * 3
    assert '/assets/vendor/ts-fsrs-6.0.1/ts-fsrs.umd.js' in pg.locais
    assert pg.externos <= SO_FONTES, 'a revisão não pode pedir nada fora do site'


def test_erro_autocorrecao_pulo_e_regra_dao_errei(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA)
    p = pg.abrir('revisar')
    q1 = responder(p, certo=False)
    p.wait_for_selector('#rvfb')
    assert 'Tente de novo' in p.inner_text('#rvfb')
    assert ITENS[q1].get('explica', '#')[:20] not in p.inner_text('#app')
    responder(p, certo=True)
    p.wait_for_selector('.fb.ok')
    proxima(p)
    p.click('[data-act=rv-skip]')
    p.wait_for_selector('.fb.no')
    proxima(p)
    p.click('[data-act=rv-regra]')
    p.wait_for_selector('text=A regra (as próximas respostas contam como ajuda)')
    responder(p, certo=True)
    p.wait_for_selector('.fb.ok')
    proxima(p)
    p.wait_for_selector('#rvres')
    st = pg.estado()
    log = st['fsrs']['revlog'][0]
    assert log['resultados'] == ['autocorrecao', 'pulada', 'regra_revelada']   # nomes do ADR 0007
    assert log['nota'] == 1 and log['regraVista'] is True
    ks = [e['k'] for e in st['eventos']]
    assert ks.count('pulou') == 1 and ks.count('regra') == 1
    assert [e['assist'] for e in st['eventos'] if e['k'] == 'tentativa'] == [False, False, True]
    assert 'hoje às' in p.inner_text('#rvres'), 'depois de Errei o FSRS marca reaprendizagem no mesmo dia'


def test_traducao_aberta_conta_como_ajuda(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA)
    p = pg.abrir('revisar')
    for _ in range(3):
        q = questao_atual(p)
        if ITENS[q].get('trad'):
            p.click('[data-act=rv-tr]')
            p.wait_for_selector('.expt')
            responder(p, certo=True)
            p.wait_for_selector('#rvfb')
            assert 'com a tradução aberta' in p.inner_text('#rvfb')   # rótulo do ADR 0007
            ev = [e for e in pg.estado()['eventos'] if e['k'] == 'tentativa'][-1]
            assert ev['assist'] is True and ev['ajuda'] == 'traducao' and ev['q'] == q
            return
        responder(p, certo=True)
        p.wait_for_selector('.fb.ok')
        proxima(p)
    pytest.skip('nenhuma questão com tradução neste cartão')


def test_sessao_interrompida_retoma_no_mesmo_dia_e_expira_no_outro(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA)
    p = pg.abrir('revisar')
    q1 = responder(p, certo=True)
    p.wait_for_selector('.fb.ok')
    # espera a gravação confirmar: recarregar antes do commit perde a ação pendente (limitação
    # documentada no ADR 0010) e tornava este teste intermitente sob carga
    p.evaluate("() => window.Palacio && Palacio.ocioso ? Palacio.ocioso() : null")
    p.reload()
    q2 = questao_atual(p)
    assert q2 != q1 and 'Pergunta 2 de 3' in p.inner_text('.pbar')
    assert pg.estado()['fsrs']['revlog'] == [], 'sem nota enquanto houver pergunta sem resposta'
    p.clock.set_system_time('2026-12-07T13:00:00Z')
    p.reload()
    questao_atual(p)
    st = pg.estado()
    assert any(e['k'] == 'interrompida' and e['aula'] == 1 for e in st['eventos'])
    assert st['fsrs']['revlog'] == []
    assert 'Pergunta 1 de 3' in p.inner_text('.pbar')
    assert any(e['k'] == 'tentativa' and e['q'] == q1 for e in st['eventos']), 'a tentativa feita continua como evidência'


def test_aula_concluida_hoje_entra_amanha(pagina):
    estado = {'aulas': {'3': {'viu': True, 'pratica': True, 'veredito': 'correta', 'status': 'pendente', 'data': '', 'voz': {}}}, 'videos': {}, 'erros': {}}
    pg = pagina(estado=estado, relogio=MANHA)
    p = pg.abrir('aula-3')
    p.click('[data-act=step][data-n="4"]')
    p.click('[data-act=done]')
    p.wait_for_function("location.hash !== '#aula-3'")
    st = pg.estado()
    assert st['fsrs']['cartoes']['3'] == {'pendente': True, 'desde': '2026-12-06', 'origem': 'aula'}
    p.goto(pg.base + '/#revisao')
    p.wait_for_selector('#revhoje')
    assert 'entra amanhã' in p.inner_text('#revhoje')
    p.clock.set_system_time('2026-12-07T03:01:00Z')   # 00:01 do dia 7 em São Paulo
    p.reload()
    p.wait_for_selector('#revhoje')
    assert '1 aula' in p.inner_text('#revhoje')


@pytest.mark.parametrize('fuso,liberada', [('America/Sao_Paulo', False), ('Asia/Tokyo', True)])
def test_dia_local_depende_do_fuso_do_aparelho(pagina, fuso, liberada):
    estado = {'v': 2, 'aulas': {'3': {'status': 'concluido', 'data': '2026-12-06'}}, 'videos': {}, 'erros': {},
              'eventos': [], 'fsrs': {'cartoes': {'3': {'pendente': True, 'desde': '2026-12-06', 'origem': 'aula'}}, 'revlog': []},
              'revisaoAtual': None}
    pg = pagina(estado=estado, relogio='2026-12-07T01:30:00Z', fuso=fuso)   # 22:30 do dia 6 em SP; 10:30 do dia 7 em Tóquio
    p = pg.abrir('revisao')
    assert ('para lembrar agora' in p.inner_text('#revhoje')) is liberada


def test_reaprendizagem_volta_no_mesmo_dia_quando_o_fsrs_marca(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA)
    p = pg.abrir('revisar')
    for _ in range(3):
        p.click('[data-act=rv-skip]')
        p.wait_for_selector('.fb.no')
        proxima(p)
    p.wait_for_selector('#rvres')
    due = pg.estado()['fsrs']['cartoes']['1']['cartao']['dueAt']
    assert due.startswith('2026-12-06'), due
    p.click('[data-act=rv-seguir]')
    questao_atual(p)
    assert p.get_attribute('#rvcard', 'data-q').startswith('a002'), 'a aula 1 não volta antes do horário marcado'
    pg.estado()   # espera a gravação terminar antes de recarregar
    p.clock.set_system_time(due)
    p.goto(pg.base + '/#revisao')
    p.reload()
    p.wait_for_selector('#revhoje')
    st = pg.estado()
    assert st['revisaoAtual']['aula'] == 2
    assert len(st['fsrs']['revlog']) == 1


def test_falha_de_gravacao_avisa_e_nao_perde_o_que_esta_na_tela(pagina):
    estado = {'aulas': {'3': {'viu': True, 'status': 'pendente', 'voz': {}}}, 'videos': {}, 'erros': {}}
    pg = pagina(estado=estado)
    p = pg.abrir('aula-3')
    p.wait_for_selector('#ans')
    antes = pg.estado()
    p.evaluate(falha_gravacao('QuotaExceededError', '*'))      # simulação de falta de espaço
    p.fill('#ans', 'an')
    p.click('[data-act=check]')
    p.wait_for_selector('#aviso:not([hidden])')
    assert 'sem espaço' in p.inner_text('#aviso')
    assert 'Correto' in p.inner_text('.fb.ok')
    assert pg.estado() == antes, 'nada foi gravado pela metade'


def test_exportar_v2_importar_v1_e_restaurar(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA)
    p = pg.abrir('revisar')
    responder(p, certo=True)
    p.goto(pg.base + '/#revisao')
    p.wait_for_selector('[data-act=export]')
    exportado = json.loads(texto_exportado(p))
    assert exportado['v'] == 2 and len(exportado['eventos']) == 1
    so_aula1 = {'aulas': {'1': V1['aulas']['1']}, 'videos': {}, 'erros': {'1:0': 1}}
    p.fill('#importbox', json.dumps(so_aula1))
    p.click('[data-act=import]')
    p.wait_for_function("document.querySelector('#toast').textContent.includes('importado')")
    st = pg.estado()
    assert st['v'] == 2 and list(st['aulas']) == ['1'] and st['erros'] == {'a001-x1': 1}
    p.click('[data-act=restore-prev]')
    p.wait_for_function("document.querySelector('#toast').textContent.includes('restaurada')")
    assert pg.estado() == exportado


def test_github_pages_em_subcaminho(pagina, servidor_pages):
    pg = pagina(servidor_base=servidor_pages, caminho='/palacio-ingles', texto_bruto=TEXTO_V1, relogio=MANHA)
    p = pg.abrir('revisar')
    for _ in range(3):
        responder(p, certo=True)
        p.wait_for_selector('.fb.ok')
        proxima(p)
    p.wait_for_selector('#rvres')
    assert '/palacio-ingles/assets/vendor/ts-fsrs-6.0.1/ts-fsrs.umd.js' in pg.locais
    assert pg.externos <= SO_FONTES


def test_prova_de_conceito_fsrs_no_navegador(pagina):
    """A mesma tabela da prova de conceito, agora rodando pelo adaptador do site."""
    pg = pagina()
    p = pg.abrir('revisao')
    linhas = p.evaluate("""async () => {
      const lib = await Palacio.fsrs.carregarNoNavegador(document);
      const ag = await Palacio.fsrs.criarAgendador(lib);
      let c = null, agora = new Date('2026-12-01T12:00:00Z'); const out = [];
      for (const n of [3, 3, 1, 3, 4]) {
        const r = await ag.revisar(c ? JSON.parse(JSON.stringify(c)) : null, n, agora, 3);
        c = r.cartao; out.push([n, +c.scheduledDays.toFixed(1), +c.stability.toFixed(1)]); agora = new Date(c.dueAt);
      }
      const t0 = performance.now(); let k = null; const t = new Date('2026-12-01T12:00:00Z');
      for (let i = 0; i < 2000; i++) k = (await ag.revisar(null, 3, t, i)).cartao;
      return { out, ms: performance.now() - t0 };
    }""")
    assert linhas['out'] == [[3, 4.8, 3.9], [3, 26.2, 10.9], [1, 0.1, 2.6], [3, 1, 4], [4, 3.4, 6.5]]
    assert linhas['ms'] < 5000
    assert pg.externos <= SO_FONTES
