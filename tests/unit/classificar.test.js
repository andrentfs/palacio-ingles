// Regra de classificação (ADR 0007): todos os cenários e o efeito real de cada nota no FSRS.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const C = require('../../assets/core/classificar.js');
const F = require('../../assets/core/fsrs.js');
const lib = require(path.resolve(__dirname, '../..', F.CAMINHO_LIB));

const t = (ok, ajuda = null) => ({ ok, ajuda });

test('resultado de cada questão', () => {
  const casos = [
    ['recuperação independente', { tentativas: [t(true)] }, 'independente'],
    ['autocorreção depois do aviso de erro', { tentativas: [t(false), t(true)] }, 'autocorrecao'],
    ['tradução usada, acerto de primeira', { tentativas: [t(true, 'traducao')] }, 'com_traducao'],
    ['regra revelada antes de acertar', { tentativas: [t(true, 'regra')] }, 'regra_revelada'],
    ['errou, viu a regra, acertou', { tentativas: [t(false), t(true, 'regra')] }, 'regra_revelada'],
    ['errou, abriu a tradução, acertou', { tentativas: [t(false), t(true, 'traducao')] }, 'corrigida_com_ajuda'],
    ['dois erros', { tentativas: [t(false), t(false)] }, 'errada'],
    ['pulou sem tentar', { tentativas: [], pulou: true }, 'pulada'],
    ['errou e pulou', { tentativas: [t(false)], pulou: true }, 'pulada'],
    ['sessão incompleta antes de responder', { tentativas: [] }, 'pendente'],
    ['sessão incompleta depois de 1 erro', { tentativas: [t(false)] }, 'pendente'],
    ['registro antigo com "assistida": lido como regra (conservador)', { tentativas: [{ ok: true, assistida: true }] }, 'regra_revelada'],
  ];
  for (const [nome, reg, esperado] of casos) assert.equal(C.resultadoQuestao(reg), esperado, nome);
});

test('nota do cartão: falha material nunca vira Difícil', () => {
  const casos = [
    ['3 independentes', ['independente', 'independente', 'independente'], 3],
    ['1 autocorreção', ['independente', 'autocorrecao', 'independente'], 2],
    // B6 (segunda auditoria): acerto com a tradução aberta não é recuperação; antes dava 2
    ['1 com tradução', ['com_traducao', 'independente', 'independente'], 1],
    ['autocorreção e tradução', ['autocorrecao', 'com_traducao', 'independente'], 1],
    ['1 errada entre 2 independentes', ['independente', 'independente', 'errada'], 1],
    ['1 pulada', ['independente', 'independente', 'pulada'], 1],
    ['regra revelada', ['independente', 'regra_revelada', 'independente'], 1],
    ['corrigida com ajuda', ['independente', 'independente', 'corrigida_com_ajuda'], 1],
    ['tudo pulado', ['pulada', 'pulada', 'pulada'], 1],
    ['uma questão só, independente', ['independente'], 3],
  ];
  for (const [nome, rs, esperado] of casos) assert.equal(C.notaCartao(rs), esperado, nome);
});

test('sessão incompleta não gera nota', () => {
  assert.equal(C.notaCartao(['independente', 'pendente', 'independente']), null);
  assert.equal(C.notaCartao([]), null);
});

test('Easy nunca é atribuída automaticamente', () => {
  const todos = C.RESULTADOS.filter(r => r !== 'pendente');
  for (const a of todos) for (const b of todos) for (const c of todos) assert.notEqual(C.notaCartao([a, b, c]), 4);
});

test('resultado desconhecido é erro de programação', () => {
  assert.throws(() => C.notaCartao(['inventado']));
});

/* efeito no FSRS real: um cartão já em revisão (2 acertos anteriores), revisado no vencimento */
async function cartaoEmRevisao() {
  const ag = await F.criarAgendador(lib);
  let c = null, agora = new Date('2026-11-01T12:00:00Z');
  for (const n of [3, 3]) { const r = await ag.revisar(c, n, agora, 5); c = r.cartao; agora = new Date(c.dueAt); }
  return { ag, c, agora };
}

test('no FSRS real: uma questão errada leva a lapso e reaprendizagem; autocorreção não', async () => {
  const { ag, c, agora } = await cartaoEmRevisao();
  const nota = rs => C.notaCartao(rs);
  const falha = await ag.revisar(c, nota(['independente', 'independente', 'errada']), agora, 5);
  const esforco = await ag.revisar(c, nota(['independente', 'autocorrecao', 'independente']), agora, 5);
  const pleno = await ag.revisar(c, nota(['independente', 'independente', 'independente']), agora, 5);
  assert.equal(falha.cartao.lapses, c.lapses + 1, 'falha material conta lapso');
  assert.equal(falha.cartao.state, lib.State.Relearning);
  assert.ok(falha.cartao.stability < c.stability, 'a estabilidade cai');
  assert.equal(esforco.cartao.lapses, c.lapses, 'esforço não é lapso');
  assert.equal(esforco.cartao.state, lib.State.Review);
  const dias = r => (Date.parse(r.cartao.dueAt) - agora.getTime()) / 864e5;
  assert.ok(dias(falha) < 1, `reaprendizagem no mesmo dia (${dias(falha)})`);
  assert.ok(dias(esforco) < dias(pleno), `Difícil (${dias(esforco).toFixed(1)} d) espaça menos que Bom (${dias(pleno).toFixed(1)} d)`);
  assert.ok(dias(esforco) >= 1);
});
