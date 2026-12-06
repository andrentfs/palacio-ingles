"""Reprodução dos achados da segunda auditoria independente (SHA auditado 0972053).

Cada teste descreve o comportamento exigido. Os testes B* foram executados primeiro contra o
código auditado, onde falharam; os R_* são regressões que já passavam e precisam continuar
passando. Os mecanismos de falha são SIMULAÇÕES (helper falha_gravacao no conftest): nenhum
navegador real foi levado ao limite de espaço. Só Chromium.
"""
import json

import pytest

from conftest import falha_gravacao
from test_revisao import ITENS, TEXTO_V1, V1, MANHA, responder, questao_atual, proxima
from test_auditoria import aula_pronta_para_concluir, concluir, esperar

PENDENTES = set()

# A aba "atrasada" não recebe nenhum aviso de outra aba (eventos de storage e BroadcastChannel
# bloqueados) e, no código em localStorage, lê o documento principal como estava quando abriu
# (intercalação real: ela lê antes de a outra gravar e grava depois). No código com IndexedDB
# o getItem congelado não tem efeito: a leitura acontece dentro da transação.
ABA_ATRASADA = """
window.addEventListener('storage', e => e.stopImmediatePropagation(), true);
window.BroadcastChannel = class { constructor() {} postMessage() {} close() {} addEventListener() {} set onmessage(f) {} };
document.addEventListener('visibilitychange', e => e.stopImmediatePropagation(), true);
"""
CONGELAR_LEITURA = """() => {
  const k = 'palacio-ingles-v2', foto = localStorage.getItem(k), _get = Storage.prototype.getItem;
  Storage.prototype.getItem = function (x) { return x === k && this === localStorage ? foto : _get.call(this, x); };
}"""


def aba_nova_limpa(pg, hash_):
    """Uma aba aberta depois de tudo, para ler o que ficou confirmado."""
    c = pg.nova_aba()
    pg.abrir(hash_, aba=c)
    return c


# ---------------------------------------------------------------- B1 — concorrência (P0)

def test_B1_alteracao_confirmada_nao_e_perdida_por_aba_atrasada(pagina):
    estado = {'aulas': {'3': aula_pronta_para_concluir(), '4': aula_pronta_para_concluir()}, 'videos': {}, 'erros': {}}
    pg = pagina(estado=estado)
    a = pg.abrir('revisao')
    b = pg.nova_aba(init=ABA_ATRASADA)
    pg.abrir('revisao', aba=b)
    b.evaluate(CONGELAR_LEITURA)
    concluir(a, pg.base, 3)                 # A confirma a conclusão da aula 3
    esperar(a)
    b.goto(f'{pg.base}/#aula-4')            # B parte da mesma revisão e tenta gravar a aula 4
    b.wait_for_selector('[data-act=step][data-n="4"]')
    b.click('[data-act=step][data-n="4"]')
    b.click('[data-act=done]')
    esperar(b, 800)
    c = aba_nova_limpa(pg, 'revisao')
    st = pg.estado(aba=c)
    assert st['aulas']['3']['status'] == 'concluido', 'a conclusão confirmada pela aba A foi perdida'
    if st['aulas'].get('4', {}).get('status') != 'concluido':
        assert b.locator('#aviso:not([hidden])').count(), 'a aba B perdeu a própria conclusão sem avisar'
        copias = pg.copias('nao-gravado')
        assert any('"4"' in v and 'concluido' in v for v in copias.values()), 'a conclusão da aba B não foi preservada'


def test_B1_transacoes_simultaneas_nunca_confirmam_duas_vezes_a_mesma_revisao(pagina):
    pg = pagina()
    p = pg.abrir('revisao')
    r = p.evaluate("""async () => {
      const abrir = () => Palacio.banco.abrir(indexedDB, { nome: 'teste-concorrencia' });
      const [x, y] = await Promise.all([abrir(), abrir()]);           // duas conexões = duas abas
      const vazio = Palacio.estado.vazio();
      const corrida = await Promise.all([x.gravar({ ...vazio, marca: 'x' }, 0), y.gravar({ ...vazio, marca: 'y' }, 0)]);
      // 40 gravadores lendo, mudando e gravando com nova tentativa no conflito: nenhuma atualização perdida
      const conns = await Promise.all(Array.from({ length: 4 }, abrir));
      const incrementar = async c => {
        for (;;) {
          const l = await c.ler(['principal']);
          const doc = l.lidos.principal, e = doc.estado;
          const w = await c.gravar({ ...e, contador: (e.contador || 0) + 1 }, doc.rev);
          if (w.ok) return; if (w.motivo !== 'conflito') throw new Error(w.motivo);
        }
      };
      await Promise.all(Array.from({ length: 40 }, (_, i) => incrementar(conns[i % 4])));
      const fim = (await x.ler(['principal'])).lidos.principal;
      return { oks: corrida.map(c => c.ok), motivos: corrida.map(c => c.motivo || null), contador: fim.estado.contador, rev: fim.rev };
    }""")
    assert sorted(r['oks']) == [False, True], r
    assert 'conflito' in r['motivos']
    assert r['contador'] == 40 and r['rev'] == 41, r          # 1 gravação vencedora + 40 incrementos


def test_R_B1_aba_fechada_no_meio_da_gravacao_deixa_o_estado_anterior_ou_o_novo_inteiro(pagina):
    pg = pagina(estado=ESTADO_A)
    p = pg.abrir('revisao')
    antes = pg.estado()
    c = pg.nova_aba()                       # mantém o navegador aberto
    # uma gravação grande começa e a aba é fechada logo em seguida, sem esperar o commit
    p.evaluate("""() => {
      document.querySelector('#importbox').value = JSON.stringify({ aulas: { '9': { status: 'concluido', data: '2026-12-01', voz: {}, nota: 'x'.repeat(2000000) } }, videos: {}, erros: {} });
      document.querySelector('[data-act=import]').click();
    }""")
    p.close(run_before_unload=False)
    pg.page = c
    pg.abrir('revisao', aba=c)
    depois = pg.estado(aba=c)
    assert depois == antes or ('9' in depois['aulas'] and len(depois['aulas']['9']['nota']) == 2000000), 'estado parcial depois de fechar a aba'


def test_R_B1_gravacao_confirmada_sobrevive_ao_recarregamento(pagina):
    estado = {'aulas': {'3': aula_pronta_para_concluir()}, 'videos': {}, 'erros': {}}
    pg = pagina(estado=estado)
    p = pg.abrir('revisao')
    concluir(p, pg.base, 3)
    p.reload()
    p.wait_for_selector('#app section')
    assert pg.estado()['aulas']['3']['status'] == 'concluido'


# ---------------------------------------------------------------- B2 — backup e restauração (P0)

CONCLUIDAS = lambda st: {k for k, a in st['aulas'].items() if a.get('status') == 'concluido'}
ESTADO_A = {'aulas': {'1': {'status': 'concluido', 'data': '2026-11-20', 'voz': {}}}, 'videos': {}, 'erros': {}}
ESTADO_B = {'v': 2, 'aulas': {'5': {'status': 'concluido', 'data': '2026-11-10', 'voz': {}}}, 'videos': {}, 'erros': {}, 'eventos': [],
            'fsrs': {'cartoes': {}, 'revlog': []}, 'revisaoAtual': None}
SEMEAR_BACKUP_B = ("if (!localStorage.getItem('__b')) { localStorage.setItem('palacio-backup-anterior', %s); localStorage.setItem('__b', '1'); }"
                   % json.dumps(json.dumps(ESTADO_B)))


@pytest.mark.parametrize('operacao', ['restaurar', 'importar', 'apagar'])
def test_B2_falha_na_troca_preserva_o_estado_e_o_backup(pagina, operacao):
    pg = pagina(estado=ESTADO_A, init=SEMEAR_BACKUP_B)
    p = pg.abrir('revisao')
    assert p.locator('[data-act=restore-prev]').count(), 'o backup B deveria estar disponível'
    p.evaluate(falha_gravacao('AbortError', 'principal', ls_prefixos=('palacio-ingles',)))   # a gravação do principal aborta
    if operacao == 'restaurar':
        p.click('[data-act=restore-prev]')
    elif operacao == 'importar':
        p.fill('#importbox', json.dumps({'aulas': {'8': {'status': 'concluido', 'data': '2026-11-01', 'voz': {}}}, 'videos': {}, 'erros': {}}))
        p.click('[data-act=import]')
    else:
        p.click('[data-act=reset]')
        p.click('[data-act=reset]')
    esperar(p, 600)
    p.reload()                                            # aborto e recarregamento
    p.wait_for_selector('[data-act=reset]')
    assert CONCLUIDAS(pg.estado()) == {'1'}, 'o estado principal A não sobreviveu'
    assert p.locator('[data-act=restore-prev]').count(), 'o backup sumiu'
    p.click('[data-act=restore-prev]')
    p.wait_for_function("document.querySelector('#toast').textContent.includes('restaurada')")
    assert CONCLUIDAS(pg.estado()) == {'5'}, 'o backup B foi destruído pela operação que falhou'


def test_R_B2_restaurar_troca_estado_e_backup_sem_perder_nenhum(pagina):
    pg = pagina(estado=ESTADO_A, init=SEMEAR_BACKUP_B)
    p = pg.abrir('revisao')
    p.click('[data-act=restore-prev]')
    p.wait_for_function("document.querySelector('#toast').textContent.includes('restaurada')")
    assert CONCLUIDAS(pg.estado()) == {'5'}
    p.wait_for_selector('[data-act=restore-prev]')
    p.click('[data-act=restore-prev]')
    p.wait_for_function("document.querySelectorAll('.flash').length === 1")
    assert CONCLUIDAS(pg.estado()) == {'1'}


# ---------------------------------------------------------------- B3 — migração e banco indisponível (P0/P1)

def test_B3_sem_indexeddb_avisa_e_nao_usa_persistencia_insegura(pagina):
    sem = "Object.defineProperty(window, 'indexedDB', { get() { return undefined; }, configurable: true });"
    pg = pagina(texto_bruto=TEXTO_V1, init=sem)
    p = pg.abrir('revisao')
    texto = p.inner_text('#aviso')
    assert 'não permite salvar' in texto, texto
    antes = pg.chaves()
    p.goto(pg.base + '/#aula-4')
    p.wait_for_selector('[data-act=step]')
    p.reload()
    p.wait_for_selector('[data-act=step]')
    depois = pg.chaves()
    assert {k: v for k, v in depois.items() if k.startswith('palacio-')} == {k: v for k, v in antes.items() if k.startswith('palacio-')}, 'gravou no localStorage'
    with p.expect_download() as d:
        p.click('[data-act=av-baixar-bruto]')
    assert open(d.value.path(), encoding='utf-8').read() == TEXTO_V1


def test_R_B3_migracao_interrompida_nao_perde_o_original_e_completa_depois(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA, init=falha_gravacao('QuotaExceededError', '*', ls_prefixos=('palacio-ingles-v2', 'palacio-backup')))
    p = pg.abrir('revisao')
    assert pg.item('palacio-ingles-v1') == TEXTO_V1
    p.evaluate("window.__semFalha = true")
    pg.ctx.add_init_script("window.__semFalha = true")
    p.reload()
    p.wait_for_selector('#revhoje')
    st = pg.estado()
    assert st['v'] == 2 and sorted(st['fsrs']['cartoes']) == ['1', '2', '3']
    assert pg.item('palacio-ingles-v1') == TEXTO_V1


def test_R_B3_duas_abas_migrando_ao_mesmo_tempo_geram_um_progresso_so(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA)
    a, b = pg.page, pg.nova_aba()
    a.goto(pg.base + '/#revisao')
    b.goto(pg.base + '/#revisao')
    for x in (a, b):
        x.wait_for_selector('#revhoje')
    st_a, st_b = pg.estado(aba=a), pg.estado(aba=b)
    assert st_a == st_b and st_a['v'] == 2
    copias_v1 = [k for k, v in pg.chaves().items() if v == TEXTO_V1 and k != 'palacio-ingles-v1']
    assert len(copias_v1) == 1, copias_v1


def test_R_B3_versao_futura_no_banco_bloqueia_sem_sobrescrever(pagina):
    futuro = json.dumps({'v': 3, 'aulas': {'1': {'status': 'concluido'}}, 'novidade': True})
    pg = pagina(texto_bruto=futuro)
    p = pg.abrir('revisao')
    esperar(p)
    assert pg.item('palacio-ingles-v1') == futuro
    assert pg.estado() is None, 'nada pode ser gravado por cima de um progresso de versão mais nova'
    assert 'versão mais nova' in p.inner_text('#aviso')


# ---------------------------------------------------------------- B6 — ajuda que revela o alvo (P1)

def test_B6_acerto_com_a_traducao_aberta_nao_vira_dificil(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA)
    p = pg.abrir('revisar')
    usou = False
    for _ in range(3):
        questao_atual(p)
        if not usou and p.locator('[data-act=rv-tr]').count():
            p.click('[data-act=rv-tr]')
            p.wait_for_selector('.expt')
            usou = True
        responder(p, certo=True)
        p.wait_for_selector('.fb.ok')
        proxima(p)
    p.wait_for_selector('#rvres')
    assert usou
    assert p.get_attribute('#rvres', 'data-nota') == '1', 'a tradução revelou o alvo: não é recuperação bem-sucedida'


# ---------------------------------------------------------------- B8 — privacidade (P1)

def test_B8_texto_do_aluno_nunca_vai_no_endereco_da_ia(pagina):
    pg = pagina(estado={'aulas': {'3': {'viu': True, 'pratica': True, 'status': 'pendente', 'voz': {}}}, 'videos': {}, 'erros': {}})
    p = pg.abrir('aula-3')
    p.click('[data-act=step][data-n="3"]')
    p.fill('#frase', 'My secret sentence about my family')
    p.evaluate("() => { navigator.clipboard.writeText = () => Promise.reject(new Error('sem área de transferência')); }")
    p.click('[data-act=eval-copy]')
    p.wait_for_selector('.copybox')                   # sem clipboard: o texto aparece para copiar à mão
    assert 'My secret sentence' in p.input_value('.copybox')
    hrefs = p.evaluate("[...document.querySelectorAll('a[href]')].map(a => a.href)")
    assert not [h for h in hrefs if 'secret' in h or '?q=' in h or 'q=' in h.split('?', 1)[-1]], hrefs
    if p.locator('#ask').count():
        p.fill('#ask', 'duvida pessoal secreta')
        p.click('[data-act=ask-copy]')
        p.wait_for_timeout(200)
        hrefs = p.evaluate("[...document.querySelectorAll('a[href]')].map(a => a.href)")
        assert not [h for h in hrefs if 'secreta' in h or '?q=' in h], hrefs


# ---------------------------------------------------------------- B9 — interface obsoleta e rascunhos (P1)

def test_B9_rascunho_continua_depois_de_abrir_a_ajuda(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA)
    p = pg.abrir('revisar')
    for _ in range(3):
        questao_atual(p)
        if p.locator('#ans').count() and p.locator('[data-act=rv-tr]').count():
            break
        responder(p, certo=True)
        p.wait_for_selector('.fb.ok')
        proxima(p)
    assert p.locator('#ans').count() and p.locator('[data-act=rv-tr]').count(), 'nenhuma questão com campo e tradução'
    p.focus('#ans')
    p.keyboard.press('End')
    p.keyboard.type(' rascunho')
    esperado = p.input_value('#ans')
    p.click('[data-act=rv-tr]')
    p.wait_for_selector('.expt')
    assert p.input_value('#ans') == esperado, 'o rascunho sumiu ao abrir a ajuda'


def test_B9_acao_numa_tela_de_outra_sessao_ou_questao_e_ignorada(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA)
    p = pg.abrir('revisar')
    questao_atual(p)
    antes = len(pg.estado()['eventos'])
    # a tela mostra uma questão que não é mais a da sessão (atualização vinda de outra aba)
    p.evaluate("() => { const c = document.querySelector('#rvcard'); c.dataset.sessao = 'sessao-velha'; c.dataset.q = 'a999-x1'; }")
    if p.locator('#ans').count():
        p.fill('#ans', 'qualquer')
        p.click('[data-act=rv-check]')
    elif p.locator('[data-act=rv-opt]').count():
        p.locator('[data-act=rv-opt]').first.click()
    else:
        p.locator('[data-act=rv-pick]').first.click()
        p.click('[data-act=rv-skip]')
    esperar(p)
    assert len(pg.estado()['eventos']) == antes, 'uma resposta dada numa tela obsoleta virou evidência'


# ---------------------------------------------------------------- B10 — cópias importáveis e descarte (P1)

def test_B10_copia_guardada_pelo_app_pode_ser_importada_sem_edicao(pagina):
    copia = json.dumps({'salvoEm': '2026-12-05T10:00:00.000Z', 'estado': ESTADO_B})
    pg = pagina(estado=ESTADO_A)
    p = pg.abrir('revisao')
    p.fill('#importbox', copia)
    p.click('[data-act=import]')
    p.wait_for_function("document.querySelector('#toast').textContent.length > 0")
    assert 'importado' in p.inner_text('#toast'), p.inner_text('#toast')
    assert CONCLUIDAS(pg.estado()) == {'5'}


def test_B10_descartar_copia_pede_confirmacao(pagina):
    copia = json.dumps({'salvoEm': '2026-12-05T10:00:00.000Z', 'estado': ESTADO_B})
    semente = "if (!localStorage.getItem('__c')) { localStorage.setItem('palacio-nao-gravado-x1', %s); localStorage.setItem('__c', '1'); }" % json.dumps(copia)
    pg = pagina(estado=ESTADO_A, init=semente)
    p = pg.abrir('revisao')
    p.wait_for_selector('[data-act=ng-descartar]')
    p.click('[data-act=ng-descartar]')
    esperar(p)
    assert pg.copias('nao-gravado'), 'um único clique apagou a única cópia, sem aviso'


# ---------------------------------------------------------------- B11 — FSRS carregado sem o objeto esperado (P2)

def test_B11_biblioteca_fsrs_vazia_permite_nova_tentativa(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA)
    p = pg.page
    vezes = {'n': 0}

    def vazia_na_primeira(route):
        vezes['n'] += 1
        if vezes['n'] == 1:
            return route.fulfill(status=200, content_type='text/javascript', body='/* corpo vazio */')
        return route.continue_()
    p.route('**/ts-fsrs.umd.js', vazia_na_primeira)
    pg.abrir('revisar')
    for _ in range(3):
        responder(p, certo=True)
        p.wait_for_selector('.fb.ok')
        proxima(p)
    p.wait_for_selector('[data-act=rv-retry]')
    p.click('[data-act=rv-retry]')
    p.wait_for_selector('#rvres', timeout=8000)
    assert len(pg.estado()['fsrs']['revlog']) == 1


# ---------------------------------------------------------------- B12 — ajuda registrada sobrevive ao recarregamento (P2)

def test_B12_traducao_vista_na_pratica_continua_contando_depois_de_recarregar(pagina):
    pg = pagina(estado={'aulas': {'3': {'viu': True, 'status': 'pendente', 'voz': {}}}, 'videos': {}, 'erros': {}})
    p = pg.abrir('aula-3')
    p.wait_for_selector('.ex')
    assert p.locator('[data-act=extr]').count(), 'a primeira questão da aula 3 deveria ter tradução'
    p.click('[data-act=extr]')
    esperar(p, 200)
    p.reload()
    p.wait_for_selector('.ex')
    if p.locator('#ans').count():
        p.fill('#ans', 'an')
        p.click('[data-act=check]')
    else:
        p.locator('.opts button').first.click()
    esperar(p)
    ev = [e for e in pg.estado()['eventos'] if e['k'] == 'tentativa' and e['ctx'] == 'aula']
    assert ev and ev[-1]['assist'] is True, 'a tradução vista antes de recarregar sumiu da evidência'


# ---------------------------------------------------------------- B13 — pausa depois de 10 cartões (P2)

def test_B13_pausa_continua_depois_de_recarregar(pagina):
    hoje = {'status': 'concluido', 'data': '2026-11-20', 'voz': {}}
    estado = {'aulas': {str(i): dict(hoje) for i in range(1, 15)}, 'videos': {}, 'erros': {}}
    pg = pagina(estado=estado, relogio=MANHA)
    p = pg.abrir('revisar')
    for _ in range(10):
        for _ in range(3):
            responder(p, certo=True)
            p.wait_for_selector('.fb.ok')
            proxima(p)
        p.wait_for_selector('#rvres')
        proxima(p)
    p.wait_for_selector('text=Boa pausa')
    p.reload()
    p.wait_for_selector('#app section')
    esperar(p)
    assert p.locator('#rvcard').count() == 0, 'recarregar a página pula a pausa depois de 10 cartões'


# ---------------------------------------------------------------- B15 — voz para ditado (P2)

def test_B15_sem_voz_em_ingles_a_revisao_nao_pede_ditado(pagina):
    # redefine getVoices na instância e no protótipo: no WebKit a simples atribuição pode não valer
    sem_voz = """if (window.speechSynthesis) { const so_pt = () => [{ lang: 'pt-BR', name: 'Português' }];
      for (const alvo of [speechSynthesis, Object.getPrototypeOf(speechSynthesis)]) {
        try { Object.defineProperty(alvo, 'getVoices', { value: so_pt, configurable: true, writable: true }); } catch (e) {} } }"""
    feita = {'viu': True, 'pratica': True, 'veredito': 'correta', 'status': 'concluido', 'voz': {}}
    # o ditado (posição 5 em cada aula) é a questão mais errada: sem a correção, ela vem primeiro
    estado = {'aulas': {str(i): dict(feita, data=f'2026-11-2{i}') for i in (1, 2, 3)}, 'videos': {}, 'erros': {f'{i}:5': 4 for i in (1, 2, 3)}}
    pg = pagina(estado=estado, relogio=MANHA, init=sem_voz)
    p = pg.abrir('revisar')
    # a simulação precisa estar valendo neste navegador: sem voz em inglês de fato
    assert p.evaluate("!window.speechSynthesis || !speechSynthesis.getVoices().some(v => /^en/i.test(v.lang))")
    tipos = []
    for _ in range(3):
        for _ in range(3):
            q = questao_atual(p)
            tipos.append(ITENS[q]['tipo'])
            responder(p, certo=True)
            p.wait_for_selector('.fb.ok')
            proxima(p)
        p.wait_for_selector('#rvres')
        proxima(p)
    assert 'ditado' not in tipos, tipos


# ---------------------------------------------------------------- B19 — integridade do histórico na importação (P1)

def _v2(**kw):
    e = {'v': 2, 'aulas': {'1': {'status': 'concluido', 'data': '2026-11-20', 'voz': {}}}, 'videos': {}, 'erros': {}, 'eventos': [],
         'fsrs': {'cartoes': {}, 'revlog': []}, 'revisaoAtual': None}
    e.update(kw)
    return e


EV = lambda i, **kw: {'id': f'e{i}', 'k': 'tentativa', 't': '2026-12-01T10:00:00.000Z', 'q': 'a001-x1', 'aula': 1, 'ctx': 'revisao', 'ok': True, 'v': 1, **kw}
CARTAO = {'dueAt': '2026-12-08T10:00:00.000Z', 'lastReviewAt': '2026-12-01T10:00:00.000Z', 'stability': 3.1, 'difficulty': 5.2, 'state': 2, 'reps': 1, 'lapses': 0}
LINHA = lambda **kw: {'sessao': 's1', 'aula': 1, 't': '2026-12-01T10:00:00.000Z', 'nota': 3, 'modelo': 'x', 'eventos': ['e1'],
                      'questoes': [{'id': 'a001-x1', 'v': 1}], 'resultados': ['independente'], 'depois': CARTAO, **kw}


@pytest.mark.parametrize('defeito', ['evento_id_repetido', 'revlog_sessao_repetida', 'revlog_cita_evento_inexistente',
                                     'revlog_config_desconhecida', 'versao_nao_inteira', 'evento_de_outra_sessao'])
def test_B19_importacao_rejeita_historico_incoerente(pagina, defeito):
    if defeito == 'evento_id_repetido':
        ruim = _v2(eventos=[EV(1), EV(1, ok=False)])
    elif defeito == 'revlog_sessao_repetida':
        ruim = _v2(eventos=[EV(1, sessao='s1')], fsrs={'cartoes': {'1': {'cartao': CARTAO}}, 'revlog': [LINHA(), LINHA()]})
    elif defeito == 'revlog_cita_evento_inexistente':
        ruim = _v2(eventos=[], fsrs={'cartoes': {'1': {'cartao': CARTAO}}, 'revlog': [LINHA(eventos=['e7'])]})
    elif defeito == 'revlog_config_desconhecida':
        ruim = _v2(eventos=[EV(1, sessao='s1')], fsrs={'cartoes': {'1': {'cartao': CARTAO}}, 'configs': {},
                                                       'revlog': [LINHA(agendador={'lib': 'ts-fsrs', 'versao': '6.0.1', 'modelo': 'fsrs-7', 'configHash': 'deadbeef'})]})
    elif defeito == 'versao_nao_inteira':
        ruim = _v2(eventos=[EV(1, sessao='s1')], fsrs={'cartoes': {'1': {'cartao': CARTAO}}, 'revlog': [LINHA(questoes=[{'id': 'a001-x1', 'v': 'um'}])]})
    else:
        ruim = _v2(eventos=[EV(1, sessao='s9')], fsrs={'cartoes': {'1': {'cartao': CARTAO}}, 'revlog': [LINHA()]})
    pg = pagina(estado=ESTADO_A)
    p = pg.abrir('revisao')
    p.fill('#importbox', json.dumps(ruim))
    p.click('[data-act=import]')
    p.wait_for_function("document.querySelector('#toast').textContent.length > 0")
    assert 'importado' not in p.inner_text('#toast'), defeito
    assert CONCLUIDAS(pg.estado()) == {'1'}


# ---------------------------------------------------------------- B20 — mesmo corretor na prática e na revisão (P2)

def test_B20_lacuna_errada_pode_ser_contestada_na_pratica_como_na_revisao(pagina):
    pg = pagina(estado={'aulas': {'3': {'viu': True, 'status': 'pendente', 'voz': {}}}, 'videos': {}, 'erros': {}})
    p = pg.abrir('aula-3')
    p.wait_for_selector('.ex')
    assert 'Complete' in p.inner_text('.ex'), 'a primeira questão da aula 3 é uma lacuna'
    p.fill('#ans', 'one')                    # sinônimo plausível que o gabarito não lista
    p.click('[data-act=check]')
    p.wait_for_selector('.fb.no')
    assert p.locator('[data-act=mine-ok]').count(), 'a revisão aceita contestar lacuna; a prática não'


# ---------------------------------------------------------------- migração com aba v2 aberta e nova tentativa

def test_B3_aba_v2_aberta_depois_da_migracao_nao_sobrescreve_e_pode_ser_usada(pagina, servidor_v2_antigo):
    base = servidor_v2_antigo
    estado = {'aulas': {'3': aula_pronta_para_concluir(), '4': aula_pronta_para_concluir()}, 'videos': {}, 'erros': {}}
    pg = pagina(servidor_base=base, estado=estado)
    velha = pg.abrir('revisao', base=f'{base}/antigo')        # versão 2 (localStorage), aberta antes da atualização
    nova = pg.abrir('revisao', aba=pg.nova_aba(), base=f'{base}/novo')
    concluir(nova, f'{base}/novo', 3)                          # na versão nova: aula 3
    concluir(velha, f'{base}/antigo', 4)                       # a aba v2 continua sendo usada: aula 4
    nova.wait_for_selector('[data-aviso=v1]', timeout=5000)
    st = pg.estado(aba=nova)
    assert CONCLUIDAS(st) == {'3'}, 'o progresso da aba antiga entrou sem o aluno decidir'
    nova.click('[data-act=av-v1-usar]')
    nova.wait_for_function("document.querySelector('#toast').textContent.includes('aba antiga')")
    assert CONCLUIDAS(pg.estado(aba=nova)) == {'4'}
    nova.goto(f'{base}/novo/#revisao')
    nova.click('[data-act=restore-prev]')                    # o progresso novo virou a cópia anterior
    nova.wait_for_function("document.querySelector('#toast').textContent.includes('restaurada')")
    assert CONCLUIDAS(pg.estado(aba=nova)) == {'3'}


def test_B21_falha_de_gravacao_pode_ser_tentada_de_novo(pagina):
    pg = pagina(estado={'aulas': {'3': aula_pronta_para_concluir()}, 'videos': {}, 'erros': {}})
    p = pg.abrir('aula-3')
    p.evaluate(falha_gravacao('QuotaExceededError', 'principal'))
    p.click('[data-act=step][data-n="4"]')
    p.click('[data-act=done]')
    p.wait_for_selector('[data-act=av-gravar-de-novo]')
    assert 'não consegui salvar' in p.inner_text('#toast').lower()
    p.evaluate("window.__semFalha = true")
    p.click('[data-act=av-gravar-de-novo]')
    p.wait_for_selector('#aviso[hidden]', state='attached')
    assert CONCLUIDAS(pg.estado()) == {'3'}
