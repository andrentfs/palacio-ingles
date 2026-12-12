"""F3 — correções da 1ª auditoria independente (P1-01, P1-02, P2-01..P2-06 e a investigação de concorrência).
Cada teste reproduz o problema apontado, em navegador real (Chromium, Firefox e WebKit). Dados sintéticos."""
import json

import pytest

from conftest import falha_gravacao, texto_exportado
from test_avaliacoes import ID, ID2, NATIVO, retorno, texto, abrir_av, conferir, confirmar, importar_ok, sessoes, nativo

CANAL_OFF = "window.BroadcastChannel = undefined;"
HTML = '<img src=x onerror="window.__xss=1">'


def ler_principal(p):
    return p.evaluate("""async () => { const db = await Palacio.banco.abrir(indexedDB); const l = await db.ler(['principal','backup-anterior']); db.fechar(); return l.lidos; }""")


ADULTERA = """async (mut) => {
  const db = await Palacio.banco.abrir(indexedDB);
  const l = await db.ler(['principal']), d = l.lidos.principal;
  const e = JSON.parse(JSON.stringify(d.estado));
  new Function('e', mut)(e);
  const r = await db.gravar(e, d.rev); db.fechar(); return r.ok;
}"""

ADULTERACOES = {
    'ordem-html': f"e.avaliacoes.sessoes['{ID}'].dados.exercicios[0].ordem = {json.dumps(HTML)};",
    'aulas-html': f"e.avaliacoes.sessoes['{ID}'].dados.aulas = [{json.dumps(HTML)}];",
    'avisos-ausente': f"delete e.avaliacoes.sessoes['{ID}'].avisos;",
    'totais-html': f"e.avaliacoes.sessoes['{ID}'].totais.erros = {json.dumps(HTML)};",
    'importadaEm-html': f"e.avaliacoes.sessoes['{ID}'].importadaEm = {json.dumps(HTML)};",
    'campo-proibido': f"e.avaliacoes.sessoes['{ID}'].dados.exercicios[0].nota = 10;",
}


def sem_execucao(p):
    assert p.evaluate("window.__xss") is None, 'código de um registro adulterado foi executado'
    assert p.locator('img[src=x]').count() == 0


# ---------------------------------------------------------------- P1-01 — registro persistido adulterado
@pytest.mark.parametrize('nome', list(ADULTERACOES))
def test_P101_carga_do_indexeddb_adulterado_vai_para_quarentena_sem_executar(pagina, nome):
    pg, p = abrir_av(pagina)
    importar_ok(p)
    importar_ok(p, texto(sessao={**retorno()['sessao'], 'id': ID2}))
    assert p.evaluate(ADULTERA, ADULTERACOES[nome]) is True
    p.reload(); p.wait_for_selector('#app section', state='attached')
    p.evaluate("location.hash = '#avaliacoes'"); p.wait_for_selector('#ai-texto')
    sem_execucao(p)
    e = pg.estado()
    assert ID not in e['avaliacoes']['sessoes'] and ID2 in e['avaliacoes']['sessoes']
    assert ID in e['quarentena']['avaliacoes'], 'o original adulterado fica guardado'
    assert nativo(e) == nativo(NATIVO)
    assert p.locator('.av-hist li').count() == 1


def test_P101_importar_progresso_adulterado_nao_executa_nem_perde_o_valido(pagina):
    pg, p = abrir_av(pagina)
    importar_ok(p)
    p.evaluate("location.hash = '#revisao'"); p.wait_for_selector('#importbox')
    exportado = json.loads(texto_exportado(p))
    exportado['avaliacoes']['sessoes'][ID]['dados']['exercicios'][0]['ordem'] = HTML
    del exportado['avaliacoes']['sessoes'][ID]['avisos']
    p.fill('#importbox', json.dumps(exportado)); p.click('[data-act=import]')
    p.wait_for_function("document.querySelector('#toast').textContent.length > 0")
    p.evaluate("location.hash = '#avaliacoes'"); p.wait_for_selector('#ai-texto')
    sem_execucao(p)
    e = pg.estado()
    assert HTML not in json.dumps(e['avaliacoes'])
    assert nativo(e) == nativo(NATIVO)                                # FSRS, eventos e aulas válidos preservados


def test_P101_restaurar_copia_anterior_adulterada_nao_executa(pagina):
    pg, p = abrir_av(pagina)
    importar_ok(p)
    p.evaluate("""async (ordem) => {
      const db = await Palacio.banco.abrir(indexedDB);
      let l = await db.ler(['principal']), d = l.lidos.principal;
      const ruim = JSON.parse(JSON.stringify(d.estado)); ruim.avaliacoes.sessoes['%s'].dados.exercicios[0].ordem = ordem; delete ruim.avaliacoes.sessoes['%s'].avisos;
      let r = await db.substituir(ruim, d.rev, 'teste');                 // o adulterado vira o principal...
      l = await db.ler(['principal']); d = l.lidos.principal;
      r = await db.substituir(JSON.parse(JSON.stringify(NATIVO_)), d.rev, 'teste');   // ...e depois a cópia anterior
      db.fechar();
    }""".replace('NATIVO_', json.dumps(NATIVO)) % (ID, ID), HTML)
    p.reload(); p.wait_for_selector('#app section', state='attached')
    p.evaluate("location.hash = '#revisao'"); p.wait_for_selector('[data-act=restore-prev]')
    p.click('[data-act=restore-prev]')
    p.wait_for_function("document.querySelector('#toast').textContent.length > 0")
    p.evaluate("location.hash = '#avaliacoes'"); p.wait_for_selector('#ai-texto')
    sem_execucao(p)
    assert ID not in sessoes(pg)


def test_P101_interface_nao_quebra_com_registro_sem_avisos_nem_executa_html_em_campos_numericos(pagina):
    """Defesa em profundidade: mesmo que um registro adulterado chegasse à tela, tudo o que é dinâmico é escapado."""
    pg, p = abrir_av(pagina)
    importar_ok(p)
    p.evaluate("""(h) => { const r = Palacio.avaliacoesTela.html({ historico: [{ id: h, importadaEm: h, origem: h, verificada: false, dados: { id: h, modalidade: h, estado: h, aulas: [h], encerradaEm: h, resumo: h, exercicios: [{ ordem: h, aula: h, resultado: 'erro' }], dificuldades: [{ aula: h, descricao: h }], recuperacoes: [], recomendacoes: [h] }, totais: { independentes: h, assistidos: h, erros: h, naoAvaliados: h } }], max: 200, texto: '', arquivo: '', previa: null, erroEntrada: null, detalhe: null, excluindo: null, mensagem: null, titulos: new Map(), ocupado: false });
      const d = document.createElement('div'); d.id = 'sonda'; d.innerHTML = r; document.body.appendChild(d); }""", HTML)
    sem_execucao(p)


# ---------------------------------------------------------------- P1-02 — primeira importação em instalação limpa
def test_P102_primeira_importacao_sem_progresso_salvo(pagina):
    pg = pagina()
    p = pg.abrir('prompts'); p.wait_for_selector('#pr-form')
    p.click('#pr-gerar'); p.wait_for_selector('#pr-texto')
    assert ler_principal(p)['principal'] is None, 'gerar prompt não grava progresso'
    p.evaluate("location.hash = '#avaliacoes'"); p.wait_for_selector('#ai-texto')
    conferir(p, texto(sessao={**retorno()['sessao'], 'aulas': [1]}, exercicios=[{'ordem': 1, 'aula': 1, 'resultado': 'independente'}], dificuldades=[]))
    msg = confirmar(p)
    assert 'importada' in msg, msg
    d = ler_principal(p)['principal']
    assert d['rev'] == 1 and ID in d['estado']['avaliacoes']['sessoes']
    assert d['estado']['fsrs']['cartoes'] == {} and d['estado']['eventos'] == [], 'nenhum cartão nem evento automático'
    p.reload(); p.wait_for_selector('#app section', state='attached')
    p.evaluate("location.hash = '#avaliacoes'"); p.wait_for_selector('#ai-texto')
    assert p.locator('.av-hist li').count() == 1


def test_P102_primeira_importacao_falha_sem_gravacao_parcial(pagina):
    pg = pagina(init=falha_gravacao(alvo='principal'))
    p = pg.abrir('avaliacoes'); p.wait_for_selector('#ai-texto')
    conferir(p, texto(sessao={**retorno()['sessao'], 'aulas': [1]}, exercicios=[{'ordem': 1, 'aula': 1, 'resultado': 'independente'}], dificuldades=[]))
    msg = confirmar(p)
    assert 'importada' not in msg.lower().replace('não foi importada', '') or 'não' in msg.lower()
    assert ler_principal(p)['principal'] is None
    p.evaluate("window.__semFalha = true")
    p.click('#ai-conferir'); p.wait_for_selector('#ai-previa')
    assert 'importada' in confirmar(p)
    assert ler_principal(p)['principal']['rev'] == 1


@pytest.mark.parametrize('mesmo_id', [False, True])
def test_P102_duas_abas_disputam_a_primeira_importacao(pagina, mesmo_id):
    pg = pagina(init=CANAL_OFF)
    a = pg.abrir('avaliacoes'); a.wait_for_selector('#ai-texto')
    b = pg.nova_aba(init=CANAL_OFF); pg.abrir('avaliacoes', aba=b); b.wait_for_selector('#ai-texto')
    ta = texto(sessao={**retorno()['sessao'], 'aulas': [1]}, exercicios=[{'ordem': 1, 'aula': 1, 'resultado': 'independente'}], dificuldades=[])
    tb = ta if mesmo_id else texto(sessao={**retorno()['sessao'], 'id': ID2, 'aulas': [1]}, exercicios=[{'ordem': 1, 'aula': 1, 'resultado': 'independente'}], dificuldades=[])
    conferir(a, ta); conferir(b, tb)
    a.evaluate("document.querySelector('#ai-confirmar').click()")
    b.evaluate("document.querySelector('#ai-confirmar').click()")
    a.wait_for_selector('#ai-msg'); b.wait_for_selector('#ai-msg')
    d = ler_principal(a)['principal']
    assert d['rev'] == 1 or d['rev'] == 2
    ids = set(d['estado']['avaliacoes']['sessoes'])
    if mesmo_id:
        assert ids == {ID} and d['rev'] == 1
    else:
        assert ids in ({ID}, {ID2}) and d['rev'] == 1                # a outra foi recusada com aviso, nada se perdeu em silêncio
        perdedora = b if ID in ids else a
        assert 'mudou em outra aba' in perdedora.inner_text('#ai-msg')
        perdedora.click('#ai-conferir'); perdedora.wait_for_selector('#ai-previa'); confirmar(perdedora)
        assert set(ler_principal(a)['principal']['estado']['avaliacoes']['sessoes']) == {ID, ID2}


# ---------------------------------------------------------------- P2-02 — CR
@pytest.mark.parametrize('valor', ['a\rb', '\rab', 'ab\r', 'a\r\nb', '\r\n'])
def test_P202_cr_e_recusado_na_interface(pagina, valor):
    pg, p = abrir_av(pagina)
    d = retorno(); d['exercicios'][0]['resposta'] = valor
    p.fill('#ai-texto', json.dumps(d)); p.click('#ai-conferir')
    p.wait_for_selector('#ai-previa, .av-recusa, #ai-erro, #ai-msg, #ai-texto')
    p.wait_for_timeout(300)
    assert p.locator('#ai-confirmar').count() == 0, 'CR não pode chegar à prévia importável'
    assert 'recusada' in p.inner_text('#ai-previa') and 'resposta' in p.inner_text('#ai-previa')
    assert sessoes(pg) == {}


# ---------------------------------------------------------------- P2-06 — transparência da exportação
def test_P206_avisos_de_privacidade_na_tela_de_avaliacoes_e_na_exportacao(pagina):
    pg, p = abrir_av(pagina)
    t = p.inner_text('#app')
    assert 'incluídas no arquivo de progresso' in t and 'compartilhar' in t.lower()
    assert 'separada do seu progresso' not in t and 'separado do seu progresso' not in t
    assert 'compartilha também suas respostas, resumos' in t
    p.evaluate("location.hash = '#revisao'"); p.wait_for_selector('#importbox')
    r = p.inner_text('#app')
    assert 'avaliações de IA' in r and 'respostas' in r and 'resumos' in r
    assert p.locator('[data-act=export]').get_attribute('aria-describedby')
    assert p.locator('#' + p.locator('[data-act=export]').get_attribute('aria-describedby')).count() == 1
    assert 'passa a incluir as avaliações de IA que você importar' in p.inner_text('#exp-aviso')
    exportado = json.loads(texto_exportado(p)); assert exportado['avaliacoes'] == {'v': 1, 'sessoes': {}}
    p.evaluate("location.hash = '#avaliacoes'"); p.wait_for_selector('#ai-texto')
    importar_ok(p)
    p.evaluate("location.hash = '#revisao'"); p.wait_for_selector('#importbox')
    assert 'inclui suas respostas, frases e resumos e as 1 avaliação(ões) de IA importada(s)' in p.inner_text('#exp-aviso')
    exportado = json.loads(texto_exportado(p)); assert ID in exportado['avaliacoes']['sessoes']


def test_P206_exportacao_com_avaliacoes_preserva_apos_importar(pagina):
    pg, p = abrir_av(pagina)
    importar_ok(p)
    p.evaluate("location.hash = '#revisao'"); p.wait_for_selector('#importbox')
    exportado = json.loads(texto_exportado(p))
    assert ID in exportado['avaliacoes']['sessoes']
    p.fill('#importbox', json.dumps(exportado)); p.click('[data-act=import]')
    p.wait_for_function("document.querySelector('#toast').textContent.includes('importado')")
    assert ID in sessoes(pg)


# ---------------------------------------------------------------- Concorrência: conclusão atrasada de uma gravação
ATRASA = """(() => {
  const d = Object.getOwnPropertyDescriptor(IDBTransaction.prototype, 'oncomplete');
  Object.defineProperty(IDBTransaction.prototype, 'oncomplete', { configurable: true, get: d.get, set(fn) {
    const t = this;
    d.set.call(this, typeof fn !== 'function' ? fn : function (ev) {
      const ms = window.__atrasoMs || 0;
      if (ms && t.mode === 'readwrite') { window.__atrasoMs = 0; window.__atrasada = true; setTimeout(() => { window.__atrasada = false; fn.call(t, ev); }, ms); } else fn.call(t, ev);
    });
  } });
})();"""

OUTRA_ABA = """async ([mut, substitui]) => {
  const db = await Palacio.banco.abrir(indexedDB);
  const l = await db.ler(['principal']), d = l.lidos.principal;
  const e = JSON.parse(JSON.stringify(d.estado));
  new Function('e', mut)(e);
  const r = substitui ? await db.substituir(e, d.rev, 'teste') : await db.gravar(e, d.rev);
  db.fechar();
  if (r.ok) new BroadcastChannel('palacio-ingles').postMessage({ rev: r.resultado.rev, autor: 'outra-aba-simulada' });
  return r.ok ? r.resultado.rev : null;
}"""


def aguardar_commit(p, rev):
    p.wait_for_function("""async (rev) => { const db = await Palacio.banco.abrir(indexedDB); const l = await db.ler(['principal']); db.fechar(); return l.lidos.principal && l.lidos.principal.rev >= rev; }""", arg=rev, timeout=15000)


CENARIOS = {
    'outra-aba-exclui': (f"delete e.avaliacoes.sessoes['{ID}'];", False, set()),
    'outra-aba-reset': ("e.avaliacoes = { v: 1, sessoes: {} }; e.eventos = []; e.seq = 0;", True, set()),
    'outra-aba-importa-outra': (f"e.avaliacoes.sessoes['{ID2}'] = JSON.parse(JSON.stringify(e.avaliacoes.sessoes['{ID}'])); e.avaliacoes.sessoes['{ID2}'].id = '{ID2}'; e.avaliacoes.sessoes['{ID2}'].dados.id = '{ID2}';", False, {ID, ID2}),
}


@pytest.mark.parametrize('cenario', list(CENARIOS))
def test_CONC_conclusao_atrasada_nao_regride_revisao_nem_ressuscita_dados(pagina, cenario):
    mut, substitui, esperadas = CENARIOS[cenario]
    pg = pagina(estado=NATIVO, init=ATRASA)
    a = pg.abrir('avaliacoes'); a.wait_for_selector('#ai-texto')
    b = pg.nova_aba(); pg.abrir('avaliacoes', aba=b); b.wait_for_selector('#ai-texto')
    rev0 = a.evaluate("Palacio.depuracao.revisao()")
    if cenario == 'outra-aba-importa-outra':
        pass
    conferir(a, texto())
    a.evaluate("window.__atrasoMs = 2500")
    a.evaluate("document.querySelector('#ai-confirmar').click()")
    a.wait_for_function("window.__atrasada === true")
    aguardar_commit(b, rev0 + 1)                                      # a gravação de A já foi confirmada no banco; só o aviso à tela atrasa
    rev_b = b.evaluate(OUTRA_ABA, [mut, substitui])
    assert rev_b == rev0 + 2
    a.wait_for_function("window.__atrasada === false", timeout=10000)
    a.wait_for_selector('#ai-msg')
    a.wait_for_timeout(600)
    assert a.evaluate("Palacio.depuracao.revisao()") == rev_b, 'a revisão em memória regrediu'
    assert a.evaluate("Palacio.depuracao.bloqueio()") in (None, False, '')
    a.evaluate("location.hash = '#revisao'"); a.wait_for_selector('#importbox')
    em_memoria = set(json.loads(texto_exportado(a))['avaliacoes']['sessoes'])
    assert em_memoria == (esperadas if esperadas else set()), f'a tela de A mostra {em_memoria}'
    salvo = set((pg.estado(aba=a) or {}).get('avaliacoes', {}).get('sessoes', {}))
    assert salvo == em_memoria


def test_CONC_alteracao_local_durante_a_importacao_nao_gera_conflito(pagina):
    pg = pagina(estado=NATIVO, init=ATRASA)
    a = pg.abrir('avaliacoes'); a.wait_for_selector('#ai-texto')
    conferir(a, texto())
    a.evaluate("window.__atrasoMs = 1500")
    a.evaluate("document.querySelector('#ai-confirmar').click()")
    a.wait_for_function("window.__atrasada === true")
    a.evaluate("location.hash = '#aula-4'"); a.wait_for_selector('[data-act=viu]')
    a.click('[data-act=viu]')                                         # alteração local enquanto a importação ainda não terminou
    a.wait_for_function("window.__atrasada === false", timeout=10000)
    a.wait_for_timeout(500)
    e = pg.estado(aba=a)
    assert ID in e['avaliacoes']['sessoes'] and e['aulas']['4']['viu'] is True
    assert a.evaluate("Palacio.depuracao.bloqueio()") in (None, False, '')


def test_P205_prompt_com_retorno_e_evidencia_externa_respeita_o_limite_e_declara_a_reducao(pagina):
    pg, p = abrir_av(pagina)
    importar_ok(p)
    p.evaluate("location.hash = '#prompts'"); p.wait_for_selector('#pr-form')
    p.check('#pr-retorno'); p.click('#pr-gerar'); p.wait_for_selector('#pr-texto')
    t = p.input_value('#pr-texto')
    assert len(t) <= 7000 and 'Contrato (o app recusa' in t and 'Sem nível, nota nem proficiência' in t
    tem_externa = 'Avaliações de IA importadas (relato externo NÃO verificado' in t
    declarada = 'avaliações de IA importadas omitidas' in t
    assert tem_externa != declarada, 'a evidência externa ou está no prompt, ou a redução declara que saiu'
