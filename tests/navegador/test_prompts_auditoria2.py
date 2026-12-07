"""F2 — P1-02 da segunda auditoria independente (SHA auditado 2dac8fb): a prévia não pode ser entregue (gerar, copiar, baixar)
com o progresso de uma aba que ficou para trás, mesmo quando o aviso entre abas atrasa ou nunca chega.
Os testes confirmam o CONTEÚDO entregue (área de transferência e arquivo), não só a tela. Roda nos três navegadores.
Dados sintéticos. O que não é garantido (janela residual) está documentado no ADR 0011 e reproduzido num teste."""
import json

from conftest import falha_gravacao, espiar_clipboard, negar_clipboard
from test_prompts import COM_ERROS, estado_v2, ev
from test_prompts_auditoria1 import OUTRO, abrir_prompts, gerar, importar, ir, sem_previa_com_aviso

# Sem aviso entre abas: o canal vira um objeto mudo (nem envia nem recebe).
SEM_AVISO = """(() => { window.BroadcastChannel = class { constructor(n) { this.name = n; } postMessage() {} close() {}
  addEventListener() {} removeEventListener() {} set onmessage(f) {} get onmessage() { return null; } }; })();"""
# Aviso atrasado: as mensagens recebidas ficam retidas até window.__liberar().
AVISO_ATRASADO = """(() => { const Real = window.BroadcastChannel; window.__retidas = [];
  window.BroadcastChannel = class { constructor(n) { this.r = new Real(n); this.h = null; this.r.onmessage = ev => window.__retidas.push(() => this.h && this.h(ev)); }
    postMessage(m) { this.r.postMessage(m); } close() { this.r.close(); } set onmessage(f) { this.h = f; } get onmessage() { return this.h; } };
  window.__liberar = () => { const f = window.__retidas; window.__retidas = []; f.forEach(x => x()); }; })();"""
# Falha de leitura do banco enquanto window.__lerFalha for true (só leituras: a gravação continua normal).
LEITURA_FALHA = """(() => { const tx0 = IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction = function (n, modo) { if (window.__lerFalha && modo === 'readonly') throw new DOMException('falha simulada', 'UnknownError'); return tx0.apply(this, arguments); }; })();"""
# Segura a CONCLUSÃO da próxima leitura do banco (a leitura já foi feita; o app só é avisado quando window.__retida() roda).
SEGURAR_LEITURA = """(() => { const d = Object.getOwnPropertyDescriptor(IDBTransaction.prototype, 'oncomplete');
  Object.defineProperty(IDBTransaction.prototype, 'oncomplete', { configurable: true, get() { return d.get.call(this); },
    set(f) { const t = this; d.set.call(this, f && function (ev) { if (window.__segurar && t.mode === 'readonly') { window.__segurar = false; window.__retida = () => f.call(t, ev); } else f.call(t, ev); }); } }); })();"""

DESCARTE = 'foi descartado'


def duas_abas(pagina, init=SEM_AVISO, estado=COM_ERROS):
    """Aba A com um prompt gerado e aba B (mesmo navegador) aberta na tela de revisão, sem ter feito nada ainda."""
    pg, a = abrir_prompts(pagina, estado=estado, init=init)
    velho = gerar(a)
    b = pg.abrir('revisao', aba=pg.nova_aba())
    return pg, a, b, velho


def apagar_na_aba(b):
    ir(b, 'revisao', '[data-act=reset]')
    b.click('[data-act=reset]')
    b.click('[data-act=reset]')
    b.wait_for_function("document.querySelector('#toast').textContent.includes('apagado')")


def nada_entregue(a, baixados=None):
    a.wait_for_timeout(400)
    assert (a.evaluate('window.__copiou') or []) == [], 'conteúdo velho chegou à área de transferência'
    assert a.locator('.copybox').count() == 0, 'conteúdo velho apareceu na caixa de contingência'
    if baixados is not None:
        assert baixados == [], 'conteúdo velho foi baixado'


# ---------------------------------------------------------------- aviso suprimido: o banco decide

def test_copiar_na_aba_A_depois_de_importar_na_B_sem_aviso_nao_entrega_o_velho(pagina):
    pg, a, b, velho = duas_abas(pagina)
    espiar_clipboard(a)
    importar(b, OUTRO)
    assert a.evaluate('Palacio.depuracao.revisao()') < b.evaluate('Palacio.depuracao.revisao()'), 'a aba A não foi avisada (revisão atrasada)'
    assert a.input_value('#pr-texto') == velho, 'a tela da aba A ainda mostra o prompt velho'
    a.click('[data-act=pr-copiar]')
    sem_previa_com_aviso(a)
    nada_entregue(a)
    assert a.evaluate('Palacio.depuracao.revisao()') == b.evaluate('Palacio.depuracao.revisao()'), 'o fluxo normal de sincronização adotou a revisão nova'
    novo = gerar(a)
    assert novo != velho and '### Aula 5' in novo
    a.click('[data-act=pr-copiar]')
    a.wait_for_function('window.__copiou.length === 1')
    assert a.evaluate('window.__copiou') == [novo], 'o que chega à área de transferência é exatamente o prompt novo'


def test_baixar_na_aba_A_depois_de_importar_na_B_sem_aviso_nao_baixa_o_velho(pagina):
    pg, a, b, velho = duas_abas(pagina)
    baixados = []
    a.on('download', lambda d: baixados.append(d))
    importar(b, OUTRO)
    a.click('[data-act=pr-baixar]')
    sem_previa_com_aviso(a)
    nada_entregue(a, baixados)
    novo = gerar(a)
    with a.expect_download() as d:
        a.click('[data-act=pr-baixar]')
    assert open(d.value.path(), encoding='utf-8').read() == novo and novo != velho


def test_gerar_na_aba_A_atrasada_usa_o_progresso_salvo_e_nao_o_velho(pagina):
    pg, a = abrir_prompts(pagina, estado=COM_ERROS, init=SEM_AVISO)       # nenhum prompt gerado ainda
    b = pg.abrir('revisao', aba=pg.nova_aba())
    importar(b, OUTRO)
    assert a.evaluate('Palacio.depuracao.revisao()') < b.evaluate('Palacio.depuracao.revisao()')
    novo = gerar(a)
    assert '### Aula 5' in novo and '3 erro(s)' not in novo, 'o prompt foi gerado do progresso velho da aba A'
    assert a.evaluate('Palacio.depuracao.revisao()') == b.evaluate('Palacio.depuracao.revisao()')
    assert a.evaluate('Palacio.depuracao.previaRev()') == a.evaluate('Palacio.depuracao.revisao()'), 'a prévia está ligada à revisão que a originou'


def test_apagar_na_aba_B_sem_aviso_barra_copiar_e_baixar_na_A(pagina):
    pg, a, b, velho = duas_abas(pagina)
    espiar_clipboard(a)
    baixados = []
    a.on('download', lambda d: baixados.append(d))
    apagar_na_aba(b)
    a.click('[data-act=pr-copiar]')
    sem_previa_com_aviso(a)
    nada_entregue(a, baixados)
    novo = gerar(a)
    a.click('[data-act=pr-baixar]')
    a.wait_for_timeout(400)
    assert 'proficiência anterior é DESCONHECIDA' in novo and '3 erro(s)' not in novo
    assert len(baixados) == 1 and open(baixados[0].path(), encoding='utf-8').read() == novo


def test_baixar_depois_de_apagar_na_B_nao_baixa_o_velho(pagina):
    pg, a, b, velho = duas_abas(pagina)
    baixados = []
    a.on('download', lambda d: baixados.append(d))
    apagar_na_aba(b)
    a.click('[data-act=pr-baixar]')
    sem_previa_com_aviso(a)
    nada_entregue(a, baixados)


# ---------------------------------------------------------------- aviso atrasado

def test_aviso_atrasado_nao_deixa_copiar_o_velho_e_liberar_o_aviso_depois_e_inofensivo(pagina):
    pg, a, b, velho = duas_abas(pagina, init=AVISO_ATRASADO)
    espiar_clipboard(a)
    importar(b, OUTRO)
    a.wait_for_function('window.__retidas.length > 0')                   # o aviso chegou à aba A mas está retido
    a.click('[data-act=pr-copiar]')
    sem_previa_com_aviso(a)
    nada_entregue(a)
    novo = gerar(a)
    a.evaluate('window.__liberar()')                                     # o aviso atrasado chega depois: nada a adotar, nada quebra
    a.wait_for_timeout(300)
    assert a.input_value('#pr-texto') == novo
    a.click('[data-act=pr-copiar]')
    a.wait_for_function('window.__copiou.length === 1')
    assert a.evaluate('window.__copiou') == [novo]
    assert pg.erros_js == []


# ---------------------------------------------------------------- mudança externa abortada

def test_importacao_abortada_na_aba_B_nao_descarta_a_previa_da_A(pagina):
    pg, a = abrir_prompts(pagina, estado=COM_ERROS, init=SEM_AVISO)
    velho = gerar(a)
    b = pg.abrir('revisao', aba=pg.nova_aba(init=falha_gravacao('AbortError', 'principal', ls_prefixos=('palacio-ingles',))))
    ir(b, 'revisao', '#importbox')
    b.fill('#importbox', json.dumps(OUTRO))
    b.click('[data-act=import]')
    b.wait_for_function("document.querySelector('#toast').textContent.includes('Nada foi trocado')")
    assert a.evaluate('Palacio.depuracao.revisao()') == b.evaluate('Palacio.depuracao.revisao()'), 'nenhuma revisão mudou'
    espiar_clipboard(a)
    a.click('[data-act=pr-copiar]')
    a.wait_for_function('window.__copiou.length === 1')
    assert a.evaluate('window.__copiou') == [velho]
    assert a.locator('#pr-desatualizado').count() == 0 and a.input_value('#pr-texto') == velho


# ---------------------------------------------------------------- falha de leitura do banco

def test_falha_ao_ler_o_banco_nao_libera_o_conteudo_e_nao_descarta_a_previa(pagina):
    pg, a = abrir_prompts(pagina, estado=COM_ERROS, init=SEM_AVISO + LEITURA_FALHA)
    t = gerar(a)
    espiar_clipboard(a)
    baixados = []
    a.on('download', lambda d: baixados.append(d))
    a.evaluate('window.__lerFalha = true')
    a.click('[data-act=pr-copiar]')
    a.wait_for_function("document.querySelector('#toast').textContent.includes('Não consegui conferir')")
    a.click('[data-act=pr-baixar]')
    a.wait_for_timeout(400)
    nada_entregue(a, baixados)
    assert a.input_value('#pr-texto') == t and a.locator('#pr-desatualizado').count() == 0, 'nada indica que a prévia esteja errada: ela fica'
    a.evaluate('window.__lerFalha = false')
    a.click('[data-act=pr-copiar]')
    a.wait_for_function('window.__copiou.length === 1')
    assert a.evaluate('window.__copiou') == [t]


def test_falha_ao_ler_o_banco_nao_gera_prompt(pagina):
    pg, a = abrir_prompts(pagina, estado=COM_ERROS, init=SEM_AVISO + LEITURA_FALHA)
    a.evaluate('window.__lerFalha = true')
    a.click('#pr-gerar')
    a.wait_for_function("document.querySelector('#toast').textContent.includes('Não consegui conferir')")
    assert a.locator('#pr-texto').count() == 0
    a.evaluate('window.__lerFalha = false')
    assert gerar(a)


# ---------------------------------------------------------------- operações concorrentes durante a conferência

def test_aviso_que_chega_durante_a_conferencia_cancela_a_entrega(pagina):
    """A leitura da aba A já foi feita (com a revisão antiga) quando a B confirma a importação e o aviso chega à A, que adota o
    progresso novo antes de a conferência terminar: a entrega pendente é cancelada, nada velho é copiado."""
    pg, a, b, velho = duas_abas(pagina, init=SEGURAR_LEITURA)           # canal real: o aviso chega
    espiar_clipboard(a)
    a.evaluate('window.__segurar = true')
    a.click('[data-act=pr-copiar]')
    a.wait_for_function('typeof window.__retida === "function"')
    importar(b, OUTRO)
    sem_previa_com_aviso(a)                                              # a aba A adotou o progresso novo durante a conferência
    a.evaluate('window.__retida()')
    nada_entregue(a)
    assert a.evaluate('Palacio.depuracao.previa()') is None


def test_dois_cliques_em_copiar_ao_mesmo_tempo_entregam_o_mesmo_texto_conferido(pagina):
    pg, a, b, velho = duas_abas(pagina)
    espiar_clipboard(a)
    a.evaluate("() => { const b = document.querySelector('[data-act=pr-copiar]'); b.click(); b.click(); }")
    a.wait_for_function('window.__copiou.length === 2')
    assert a.evaluate('window.__copiou') == [velho, velho]
    assert pg.erros_js == []


def test_dois_cliques_concorrentes_depois_de_mudanca_externa_nao_entregam_nada(pagina):
    pg, a, b, velho = duas_abas(pagina)
    espiar_clipboard(a)
    importar(b, OUTRO)
    a.evaluate("() => { const b = document.querySelector('[data-act=pr-copiar]'); b.click(); b.click(); }")
    sem_previa_com_aviso(a)
    nada_entregue(a)
    assert pg.erros_js == []


def test_janela_residual_o_que_ja_foi_conferido_e_entregue_nao_e_revogado_mas_a_acao_seguinte_e_barrada(pagina):
    """Limite conhecido (ADR 0011): se a outra aba confirma a troca DEPOIS de a leitura do banco terminar e ANTES da entrega, o texto
    conferido (que era o salvo no momento da leitura) ainda é entregue; não há como revogar o que já foi copiado. A ação seguinte,
    porém, é barrada. Documentado aqui para que a limitação não seja esquecida."""
    pg, a, b, velho = duas_abas(pagina, init=SEM_AVISO + SEGURAR_LEITURA)
    espiar_clipboard(a)
    a.evaluate('window.__segurar = true')
    a.click('[data-act=pr-copiar]')
    a.wait_for_function('typeof window.__retida === "function"')
    importar(b, OUTRO)
    a.evaluate('window.__retida()')
    a.wait_for_function('window.__copiou.length === 1')
    assert a.evaluate('window.__copiou') == [velho]
    a.evaluate('window.__copiou.length = 0')
    a.click('[data-act=pr-copiar]')
    sem_previa_com_aviso(a)
    nada_entregue(a)


# ---------------------------------------------------------------- compartilhamento normal e contingência

def test_compartilhamento_normal_com_revisao_consistente_entrega_exatamente_o_texto_exibido(pagina):
    pg, a = abrir_prompts(pagina, estado=COM_ERROS)
    t = gerar(a)
    espiar_clipboard(a)
    a.click('[data-act=pr-copiar]')
    a.wait_for_function('window.__copiou.length === 1')
    assert a.evaluate('window.__copiou') == [t] and t == a.input_value('#pr-texto')
    with a.expect_download() as d:
        a.click('[data-act=pr-baixar]')
    assert open(d.value.path(), encoding='utf-8').read() == t
    assert a.evaluate('Palacio.depuracao.previa()') == t, 'conferir não descarta uma prévia que vale'


def test_copiar_so_com_writeText_depois_da_conferencia_assincrona(pagina):
    """Sem ClipboardItem (ou com write recusado) o app usa writeText com o texto conferido."""
    pg, a = abrir_prompts(pagina, estado=COM_ERROS)
    t = gerar(a)
    a.evaluate("() => { window.__copiou = []; navigator.clipboard.write = () => Promise.reject(new Error('sem write')); navigator.clipboard.writeText = x => { window.__copiou.push(x); return Promise.resolve(); }; }")
    a.click('[data-act=pr-copiar]')
    a.wait_for_function('window.__copiou.length === 1')
    assert a.evaluate('window.__copiou') == [t]


def test_contingencia_depois_da_conferencia_mostra_o_texto_conferido(pagina):
    pg, a = abrir_prompts(pagina, estado=COM_ERROS)
    t = gerar(a)
    negar_clipboard(a)
    a.click('[data-act=pr-copiar]')
    a.wait_for_selector('.copybox')
    assert a.input_value('.copybox') == t and a.input_value('#pr-texto') == t


def test_contingencia_nunca_mostra_o_texto_velho_depois_de_mudanca_externa(pagina):
    pg, a, b, velho = duas_abas(pagina)
    negar_clipboard(a)
    importar(b, OUTRO)
    a.click('[data-act=pr-copiar]')
    sem_previa_com_aviso(a)
    nada_entregue(a)


def test_gerar_copiar_e_baixar_nao_gravam_eventos_nem_tocam_o_fsrs(pagina):
    pg, a = abrir_prompts(pagina, estado=COM_ERROS)
    antes = pg.estado()
    gerar(a)
    espiar_clipboard(a)
    a.click('[data-act=pr-copiar]')
    a.wait_for_function('window.__copiou.length === 1')
    with a.expect_download():
        a.click('[data-act=pr-baixar]')
    assert pg.estado() == antes
