"""Reprodução dos achados P1 da terceira auditoria independente (SHA auditado 519b1fa).

Cada teste C* descreve o comportamento exigido e foi executado primeiro contra 519b1fa, onde
falhou; R_* são regressões. Falhas de gravação são SIMULADAS (falha_gravacao no conftest), e
a "aba antiga" que grava durante a troca é simulada por uma escrita no localStorage seguida do
evento de storage que o navegador entregaria. Só Chromium.
"""
import json

from conftest import falha_gravacao
from test_revisao import TEXTO_V1, MANHA, responder, questao_atual, proxima
from test_auditoria import esperar
from test_auditoria2 import ESTADO_A, ESTADO_B, CONCLUIDAS

PENDENTES = set()

# outra conexão ao mesmo banco confirma uma gravação: a próxima gravação desta aba é um conflito
OUTRA_ABA_GRAVA = """async () => {
  const db = await Palacio.banco.abrir(indexedDB);
  const l = await db.ler(['principal']), d = l.lidos.principal;
  const r = await db.gravar({ ...d.estado, marcaOutraAba: true }, d.rev);
  db.fechar();
  return r.ok;
}"""


def baixado(p, acao):
    with p.expect_download() as d:
        p.click(acao)
    return open(d.value.path(), encoding='utf-8').read()


# ---------------------------------------------------------------- C1 — conflito com cópia que falhou

def test_C1_conflito_sem_copia_nao_diz_que_guardou_e_permite_recuperar(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA)
    p = pg.abrir('revisar')
    for _ in range(2):
        responder(p, certo=True)
        p.wait_for_selector('.fb.ok')
        proxima(p)
    questao_atual(p)
    p.evaluate(falha_gravacao('QuotaExceededError', 'copia:nao-gravado'))
    assert p.evaluate(OUTRA_ABA_GRAVA)
    responder(p, certo=True)
    p.wait_for_selector('.fb.ok')
    proxima(p)                                               # a revisão é finalizada aqui
    p.wait_for_selector('#rvnaosalvo')
    texto = p.inner_text('#rvnaosalvo')
    assert 'guardada como cópia' not in texto, 'diz que guardou uma cópia que não existe'
    assert 'só nesta aba' in texto, texto
    assert p.locator('#rvnaosalvo [data-act=download]').count()
    assert p.evaluate("document.activeElement.dataset.act") != 'av-recarregar', 'o foco não pode levar a recarregar e perder a revisão'
    # o aluno libera espaço e tenta de novo: a cópia é guardada e sobrevive à recarga
    p.evaluate("window.__semFalha = true")
    p.click('#rvnaosalvo [data-act=rv-guardar-copia]')
    p.wait_for_function("document.querySelector('#rvnaosalvo').textContent.includes('guardada como cópia')")
    p.goto(pg.base + '/#revisao')
    p.reload()
    p.wait_for_selector('#copias .copia[data-tipo=nao-gravado] [data-act=ng-importar]')
    p.click('#copias .copia[data-tipo=nao-gravado] [data-act=ng-importar]')
    p.wait_for_function("document.querySelector('#toast').textContent.includes('Cópia em uso')")
    assert any(r['aula'] == 1 for r in pg.estado()['fsrs']['revlog']), 'a revisão da aba derrotada não foi recuperada'


# ---------------------------------------------------------------- C2 — legado que muda durante a troca

V1_AULA = lambda n: json.dumps({'aulas': {str(n): {'status': 'concluido', 'data': '2026-11-20', 'voz': {}}}, 'videos': {}, 'erros': {}})
ABA_ANTIGA_GRAVA = """(texto) => {
  const antigo = localStorage.getItem('palacio-ingles-v1');
  localStorage.setItem('palacio-ingles-v1', texto);
  window.dispatchEvent(new StorageEvent('storage', { key: 'palacio-ingles-v1', oldValue: antigo, newValue: texto, storageArea: localStorage }));
}"""


def test_C2_atualizacao_legada_durante_a_troca_continua_visivel(pagina):
    pg = pagina(estado=ESTADO_A)
    p = pg.abrir('revisao')
    p.evaluate(ABA_ANTIGA_GRAVA, V1_AULA(7))                 # a aba antiga grava a aula 7
    p.wait_for_selector('[data-aviso=v1]')
    # durante o commit da troca, a aba antiga grava de novo (aula 8)
    p.evaluate("""(texto8) => {
      const _put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (v, k) {
        if (k === 'principal' && !window.__jaGravou) {
          window.__jaGravou = true;
          const antigo = localStorage.getItem('palacio-ingles-v1');
          localStorage.setItem('palacio-ingles-v1', texto8);
          window.dispatchEvent(new StorageEvent('storage', { key: 'palacio-ingles-v1', oldValue: antigo, newValue: texto8, storageArea: localStorage }));
        }
        return _put.call(this, v, k);
      };
    }""", V1_AULA(8))
    p.click('[data-act=av-v1-usar]')
    p.wait_for_function("document.querySelector('#toast').textContent.includes('aba antiga')")
    esperar(p)
    assert CONCLUIDAS(pg.estado()) == {'7'}, 'foi instalada outra versão que não a escolhida'
    assert p.locator('[data-aviso=v1]').count(), 'a versão com a aula 8 foi marcada como vista sem ter sido apresentada'
    p.click('[data-act=av-v1-usar]')
    p.wait_for_function("() => true")
    esperar(p)
    assert CONCLUIDAS(pg.estado()) == {'8'}


# ---------------------------------------------------------------- C3 — migração que esconde a única cópia

def test_C3_backup_legado_sem_principal_aparece_para_restaurar(pagina):
    semente = ("if (!localStorage.getItem('__b')) { localStorage.setItem('palacio-backup-anterior', %s); localStorage.setItem('__b', '1'); }"
               % json.dumps(json.dumps(ESTADO_B)))
    pg = pagina(init=semente)
    p = pg.abrir('revisao')
    assert p.locator('[data-act=restore-prev]').count(), 'o backup legado ficou escondido (abriu como instalação nova)'
    p.click('[data-act=restore-prev]')
    p.wait_for_function("document.querySelector('#toast').textContent.includes('restaurada')")
    assert CONCLUIDAS(pg.estado()) == {'5'}


def test_C3_envelope_v2_com_corpo_invalido_oferece_o_original(pagina):
    bruto = json.dumps({'formato': 'palacio/2', 'rev': 3, 'autor': 'aba-x', 'estado': {}})
    pg = pagina(texto_bruto=bruto, chave='palacio-ingles-v2')
    p = pg.abrir('revisao')
    p.wait_for_selector('#aviso:not([hidden]) [data-act=av-baixar-bruto]')
    assert baixado(p, '[data-act=av-baixar-bruto] >> nth=0') == bruto, 'o arquivo oferecido não é o documento original'
    assert pg.item('palacio-ingles-v2') == bruto


def test_R_C3_falha_seletiva_na_migracao_preserva_e_oferece_o_original(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, init=falha_gravacao('QuotaExceededError', 'copia:legado'))
    p = pg.abrir('revisao')
    p.wait_for_selector('#aviso:not([hidden]) [data-act=av-baixar-bruto]')
    assert TEXTO_V1 in baixado(p, '[data-act=av-baixar-bruto] >> nth=0')
    assert pg.item('palacio-ingles-v1') == TEXTO_V1
    assert pg.estado() is None, 'nada pode ficar gravado pela metade'


# ---------------------------------------------------------------- C4 — validar antes de normalizar

def _v2(**kw):
    e = {'v': 2, 'aulas': {'9': {'status': 'concluido', 'data': '2026-11-20', 'voz': {}}}, 'videos': {}, 'erros': {}, 'eventos': [],
         'fsrs': {'cartoes': {}, 'revlog': []}, 'revisaoAtual': None}
    e.update(kw)
    return e


def test_C4_campos_presentes_e_invalidos_recusam_a_importacao(pagina):
    pg = pagina(estado=ESTADO_A, init=__import__('test_auditoria2').SEMEAR_BACKUP_B)
    p = pg.abrir('revisao')
    for ruim in (_v2(eventos={'0': {'k': 'tentativa'}}), _v2(fsrs={'cartoes': {}, 'revlog': {'0': {'aula': 1}}}), _v2(fsrs=[])):
        p.fill('#importbox', json.dumps(ruim))
        p.evaluate("document.querySelector('#toast').textContent = ''")
        p.click('[data-act=import]')
        p.wait_for_function("document.querySelector('#toast').textContent.length > 0")
        assert 'importado' not in p.inner_text('#toast'), ruim
        assert CONCLUIDAS(pg.estado()) == {'1'}, 'o histórico recebido foi descartado em silêncio'
    p.click('[data-act=restore-prev]')
    p.wait_for_function("document.querySelector('#toast').textContent.includes('restaurada')")
    assert CONCLUIDAS(pg.estado()) == {'5'}, 'o backup mudou'


# ---------------------------------------------------------------- C5 — portabilidade do histórico

EVENTOS_SEM_ID = [{'k': 'tentativa', 't': '2026-11-20T10:00:00.000Z', 'q': 'a003-x1', 'aula': 3, 'ctx': 'aula', 'n': 1, 'ok': False, 'assist': False},
                  {'k': 'tentativa', 't': '2026-11-20T10:01:00.000Z', 'q': 'a003-x1', 'aula': 3, 'ctx': 'aula', 'n': 2, 'ok': True, 'assist': False}]


def test_C5_importar_estudar_exportar_reimportar_e_restaurar(pagina):
    antigo = _v2(aulas={'3': {'viu': True, 'status': 'pendente', 'voz': {}}}, eventos=EVENTOS_SEM_ID)
    pg = pagina(estado=ESTADO_A)
    p = pg.abrir('revisao')
    p.fill('#importbox', json.dumps(antigo), timeout=120_000)                   # progresso v2 da versão anterior
    p.click('[data-act=import]')
    p.wait_for_function("document.querySelector('#toast').textContent.includes('importado')")
    p.goto(pg.base + '/#aula-3')                               # estuda
    p.wait_for_selector('.ex')
    if p.locator('#ans').count():
        p.fill('#ans', 'an')
        p.click('[data-act=check]')
    else:
        p.locator('.opts button').first.click()
    esperar(p)
    p.goto(pg.base + '/#revisao')
    p.wait_for_selector('[data-act=download]')
    exportado = baixado(p, '[data-act=download]')            # exporta
    assert len(json.loads(exportado)['eventos']) == 3
    p.fill('#importbox', exportado, timeout=120_000)                            # reimporta o que o próprio app exportou
    p.evaluate("document.querySelector('#toast').textContent = ''")
    p.click('[data-act=import]')
    p.wait_for_function("document.querySelector('#toast').textContent.length > 0")
    assert 'importado' in p.inner_text('#toast'), p.inner_text('#toast')
    p.click('[data-act=restore-prev]')                         # e restaura a cópia anterior
    p.wait_for_function("document.querySelector('#toast').textContent.includes('restaurada')")
    assert len(pg.estado()['eventos']) == 3


# ---------------------------------------------------------------- C5 — ida e volta de todas as fontes

def _canon(x):
    return json.dumps(x, sort_keys=True, ensure_ascii=False)


def _sem_campos_de_tela(e):
    """O que importa para a integridade: histórico, cartões, configurações, revlog e aulas."""
    return {k: e.get(k) for k in ('v', 'aulas', 'erros', 'eventos', 'fsrs', 'legado', 'quarentena')}


def ida_e_volta(pg, p, fonte):
    """Importa `fonte`, estuda uma questão, exporta (download), reimporta e restaura.
    Devolve (exportado, depois de reimportar, depois de restaurar)."""
    p.goto(pg.base + '/#revisao')
    p.wait_for_selector('#importbox')
    p.fill('#importbox', fonte, timeout=120_000)
    p.evaluate("document.querySelector('#toast').textContent = ''")
    p.click('[data-act=import]')
    p.wait_for_function("document.querySelector('#toast').textContent.length > 0")
    assert 'importado' in p.inner_text('#toast'), p.inner_text('#toast')
    antes = pg.estado()
    p.goto(pg.base + '/#aula-3')
    p.wait_for_selector('[data-act=step]')
    if not p.locator('.ex').count() and p.locator('[data-act=step][data-n="2"]:not([disabled])').count():
        p.click('[data-act=step][data-n="2"]')
        p.wait_for_timeout(100)
    if not p.locator('.ex').count() and p.locator('[data-act=redo]').count():
        p.click('[data-act=redo]')                    # prática já concluída: refaz
    if not p.locator('.ex').count():
        p.click('[data-act=step][data-n="1"]')
        p.click('[data-act=viu]')                     # 'já assisti': libera os exercícios
    p.wait_for_selector('.ex')
    if p.locator('#ans').count():
        p.fill('#ans', 'an')
        p.click('[data-act=check]')
    elif p.locator('.opts button').count():
        p.locator('.opts button').first.click()
    esperar(p, 300)
    p.goto(pg.base + '/#revisao')
    p.wait_for_selector('[data-act=download]')
    exportado = json.loads(baixado(p, '[data-act=download]'))
    assert len(exportado['eventos']) == len(antes['eventos']) + 1, 'o estudo não entrou no histórico exportado'
    assert [e['id'] for e in exportado['eventos'][:-1]] == [e['id'] for e in antes['eventos']], 'ids do histórico mudaram'
    assert p.evaluate("(e) => Palacio.estado.validarCompleto(e)", exportado) == [], 'o app produziu um arquivo que ele mesmo recusa'
    p.fill('#importbox', json.dumps(exportado), timeout=120_000)
    p.evaluate("document.querySelector('#toast').textContent = ''")
    p.click('[data-act=import]')
    p.wait_for_function("document.querySelector('#toast').textContent.length > 0")
    assert 'importado' in p.inner_text('#toast'), p.inner_text('#toast')
    reimportado = pg.estado()
    p.click('[data-act=restore-prev]')
    p.wait_for_function("document.querySelector('#toast').textContent.includes('restaurada')")
    restaurado = pg.estado()
    assert _canon(_sem_campos_de_tela(reimportado)) == _canon(_sem_campos_de_tela(exportado))
    assert _canon(_sem_campos_de_tela(restaurado)) == _canon(_sem_campos_de_tela(exportado))
    return exportado, reimportado, restaurado


EVENTOS_COM_ID = [dict(e, id=f'e{i + 1}') for i, e in enumerate(EVENTOS_SEM_ID)]


def _fonte(nome):
    if nome == 'v1':
        return TEXTO_V1
    if nome == 'v2_antigo':        # v2 da época anterior ao A8: revlog sem sessão nem agendador
        cartao = {'dueAt': '2026-12-08T10:00:00.000Z', 'lastReviewAt': '2026-12-01T10:00:00.000Z', 'stability': 3.1, 'difficulty': 5.2, 'state': 2, 'reps': 1, 'lapses': 0}
        return json.dumps(_v2(aulas={'1': {'status': 'concluido', 'data': '2026-11-20', 'voz': {}}}, eventos=EVENTOS_COM_ID, seq=2,
                              fsrs={'cartoes': {'1': {'cartao': cartao}}, 'revlog': [{'aula': 1, 't': '2026-12-01T10:00:00.000Z', 'nota': 3, 'modelo': 'ts-fsrs 6.0.1', 'depois': cartao}]}))
    if nome == 'eventos_sem_id':
        return json.dumps(_v2(eventos=EVENTOS_SEM_ID))
    if nome == 'eventos_com_id':
        return json.dumps(_v2(eventos=EVENTOS_COM_ID, seq=2))
    if nome == 'copia_de_conflito':
        return json.dumps({'formato': 'palacio/copia', 'salvoEm': '2026-12-05T10:00:00.000Z', 'estado': _v2(eventos=EVENTOS_COM_ID, seq=2)})
    if nome == 'copia_v2_localstorage':
        return json.dumps({'salvoEm': '2026-12-05T10:00:00.000Z', 'estado': _v2(eventos=EVENTOS_SEM_ID)})
    raise KeyError(nome)


import pytest  # noqa: E402


@pytest.mark.parametrize('fonte', ['eventos_sem_id', 'copia_v2_localstorage'])
def test_C5_ida_e_volta_com_eventos_sem_id(pagina, fonte):
    pg = pagina(estado=ESTADO_A)
    p = pg.abrir('revisao')
    ida_e_volta(pg, p, _fonte(fonte))


@pytest.mark.parametrize('fonte', ['v1', 'v2_antigo', 'eventos_com_id', 'copia_de_conflito'])
def test_R_C5_ida_e_volta_de_cada_fonte(pagina, fonte):
    pg = pagina(estado=ESTADO_A)
    p = pg.abrir('revisao')
    ida_e_volta(pg, p, _fonte(fonte))


def test_R_C5_ida_e_volta_do_progresso_produzido_pela_versao_indexeddb(pagina):
    pg = pagina(texto_bruto=TEXTO_V1, relogio=MANHA)
    p = pg.abrir('revisar')
    for _ in range(3):
        responder(p, certo=True)
        p.wait_for_selector('.fb.ok')
        proxima(p)
    p.wait_for_selector('#rvres')
    p.goto(pg.base + '/#revisao')
    p.wait_for_selector('[data-act=download]')
    fonte = baixado(p, '[data-act=download]')
    assert json.loads(fonte)['fsrs']['configs'], 'o progresso deveria ter a configuração do agendador'
    exportado, _, _ = ida_e_volta(pg, p, fonte)
    assert exportado['fsrs']['revlog'][0]['agendador']['configHash'] in exportado['fsrs']['configs']
    r = p.evaluate("""async (e) => { const lib = await Palacio.fsrs.carregarNoNavegador(document);
      const x = await Palacio.fsrs.reconstruir(lib, e.fsrs.revlog, e.fsrs.configs); return x.cartoes; }""", exportado)
    assert r['1'] == exportado['fsrs']['cartoes']['1']['cartao'], 'os cartões não se reconstroem a partir do histórico exportado'


def test_R_C5_ida_e_volta_de_um_backup_legado(pagina):
    semente = __import__('test_auditoria2').SEMEAR_BACKUP_B
    pg = pagina(estado=ESTADO_A, init=semente)
    p = pg.abrir('revisao')
    p.click('[data-act=restore-prev]')
    p.wait_for_function("document.querySelector('#toast').textContent.includes('restaurada')")
    fonte = json.dumps(pg.estado())
    ida_e_volta(pg, p, fonte)


# ---------------------------------------------------------------- C6 — tela obsoleta na prática da aula

def test_C6_acao_numa_tela_de_pratica_obsoleta_e_ignorada(pagina):
    pg = pagina(estado={'aulas': {'3': {'viu': True, 'status': 'pendente', 'voz': {}}}, 'videos': {}, 'erros': {}})
    p = pg.abrir('aula-3')
    p.wait_for_selector('.ex')
    antes = len(pg.estado()['eventos'])
    # a tela mostra uma questão que não é mais a da fila (atualização vinda de outra aba)
    p.evaluate("() => { const x = document.querySelector('.ex'); x.dataset.ref = 'a999-x1'; x.dataset.pos = '42'; }")
    if p.locator('#ans').count():
        p.fill('#ans', 'an')
        p.click('[data-act=check]')
    else:
        p.locator('.opts button').first.click()
    esperar(p)
    assert len(pg.estado()['eventos']) == antes, 'uma resposta dada numa tela de prática obsoleta virou evidência'


# ---------------------------------------------------------------- invariantes do banco (modelo)

def test_R_invariantes_do_banco_em_sequencias_aleatorias_com_falhas(pagina):
    """Teste por modelo: 300 operações aleatórias (gravar, trocar, restaurar, cópia), com revisão
    certa ou obsoleta e falhas injetadas (cota, aborto) em puts aleatórios. Depois de cada uma,
    o banco lido por outra conexão é igual ao modelo do último estado confirmado; 'ok' só com
    commit; operação recusada ou abortada não muda nada."""
    pg = pagina()
    p = pg.abrir('revisao')
    r = p.evaluate("""async () => {
      let semente = 12345; const rnd = () => (semente = (semente * 1103515245 + 12345) % 2147483648) / 2147483648;
      const abrir = () => Palacio.banco.abrir(indexedDB, { nome: 'teste-invariantes' });
      const db = await abrir(), leitor = await abrir();
      const _put = IDBObjectStore.prototype.put;
      let falhar = null;
      IDBObjectStore.prototype.put = function (v, k) {
        if (falhar && rnd() < 0.5) { const f = falhar; falhar = null;
          if (f === 'abort') { const x = _put.call(this, v, k); this.transaction.abort(); return x; }
          throw new DOMException('simulada', 'QuotaExceededError'); }
        return _put.call(this, v, k);
      };
      const modelo = { principal: null, backup: null, copias: 0 };
      const erros = [];
      for (let i = 0; i < 300; i++) {
        const op = ['gravar', 'gravar', 'substituir', 'restaurar', 'copia'][Math.floor(rnd() * 5)];
        const revCerta = modelo.principal ? modelo.principal.rev : 0;
        const rev = rnd() < 0.2 ? revCerta + 1 : revCerta;          // às vezes, revisão obsoleta
        falhar = rnd() < 0.3 ? (rnd() < 0.5 ? 'abort' : 'quota') : null;
        const estado = { ...Palacio.estado.vazio(), marca: i };
        let r;
        if (op === 'gravar') r = await db.gravar(estado, rev);
        else if (op === 'substituir') r = await db.substituir(estado, rev, 'teste');
        else if (op === 'restaurar') r = await db.restaurar(rev);
        else r = await db.guardarCopia('teste', 'c' + i);
        falhar = null;
        if (r.ok) {
          if (op === 'gravar') modelo.principal = { rev: rev + 1, marca: i };
          if (op === 'substituir') { if (modelo.principal) modelo.backup = modelo.principal.marca; modelo.principal = { rev: rev + 1, marca: i }; }
          if (op === 'restaurar') { const b = modelo.backup; modelo.backup = modelo.principal ? modelo.principal.marca : b; modelo.principal = { rev: rev + 1, marca: b }; }
          if (op === 'copia') modelo.copias++;
        }
        const l = (await leitor.ler(['principal', 'backup-anterior'])).lidos;
        const real = { principal: l.principal ? { rev: l.principal.rev, marca: l.principal.estado.marca } : null,
                       backup: l['backup-anterior'] ? l['backup-anterior'].estado.marca : null,
                       copias: (await leitor.listarCopias()).length };
        if (JSON.stringify(real) !== JSON.stringify(modelo)) { erros.push({ i, op, ok: r.ok, motivo: r.motivo, real, modelo: JSON.parse(JSON.stringify(modelo)) }); break; }
      }
      IDBObjectStore.prototype.put = _put;
      return { erros, modelo };
    }""")
    assert r['erros'] == [], r['erros']
    assert r['modelo']['principal'] and r['modelo']['principal']['rev'] > 20


def test_R_C2_troca_legada_abortada_nao_marca_nada_como_visto(pagina):
    pg = pagina(estado=ESTADO_A)
    p = pg.abrir('revisao')
    p.evaluate(ABA_ANTIGA_GRAVA, V1_AULA(7))
    p.wait_for_selector('[data-aviso=v1]')
    p.evaluate(falha_gravacao('AbortError', 'principal'))      # o commit da troca aborta
    p.click('[data-act=av-v1-usar]')
    p.wait_for_function("document.querySelector('#toast').textContent.includes('Nada foi trocado')")
    assert CONCLUIDAS(pg.estado()) == {'1'}, 'o principal mudou mesmo com a transação abortada'
    p.reload()
    p.wait_for_selector('[data-aviso=v1]')                     # continua pendente depois da recarga
    p.click('[data-act=av-v1-usar]')
    p.wait_for_function("document.querySelector('#toast').textContent.includes('aba antiga')")
    assert CONCLUIDAS(pg.estado()) == {'7'}


def test_C3_falha_seletiva_de_leitura_do_legado_nao_migra_pela_metade(pagina):
    semente = ("if (!localStorage.getItem('__b')) { localStorage.setItem('palacio-backup-anterior', %s); localStorage.setItem('__b', '1'); }"
               % json.dumps(json.dumps(ESTADO_B)))
    falha = """const _get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (k) {
      if (k === 'palacio-backup-anterior' && sessionStorage.getItem('__ler') !== '1') throw new DOMException('falha simulada', 'UnknownError');
      return _get.call(this, k);
    };"""
    pg = pagina(estado=ESTADO_A, init=semente + falha)
    p = pg.abrir('revisao')
    assert 'Não consegui ler' in p.inner_text('#aviso')
    assert pg.estado() is None, 'migrou sem o backup que não pôde ser lido'
    p.evaluate("sessionStorage.setItem('__ler', '1')")
    p.reload()
    p.wait_for_selector('[data-act=restore-prev]')
    assert CONCLUIDAS(pg.estado()) == {'1'}
    p.click('[data-act=restore-prev]')
    p.wait_for_function("document.querySelector('#toast').textContent.includes('restaurada')")
    assert CONCLUIDAS(pg.estado()) == {'5'}


def test_R_C3_versao_futura_no_envelope_v2_bloqueia_e_oferece_o_original(pagina):
    bruto = json.dumps({'formato': 'palacio/9', 'rev': 3, 'estado': {'v': 9}})
    pg = pagina(texto_bruto=bruto, chave='palacio-ingles-v2')
    p = pg.abrir('revisao')
    assert 'versão mais nova' in p.inner_text('#aviso')
    assert baixado(p, '[data-act=av-baixar-bruto] >> nth=0') == bruto
    assert pg.estado() is None
