// Regra de classificação: todos os cenários pedidos, em tabela.
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../../assets/core/classificar.js');

const t = (ok, assistida = false) => ({ ok, assistida });

test('resultado de cada questão', () => {
  const casos = [
    ['acerto sem dica', { tentativas: [t(true)] }, 'independente'],
    ['acerto com tradução aberta antes', { tentativas: [t(true, true)] }, 'assistida'],
    ['acerto depois de ver a regra', { tentativas: [t(true, true)] }, 'assistida'],
    ['um erro e autocorreção', { tentativas: [t(false), t(true)] }, 'autocorrigida'],
    ['erro, ajuda e depois acerto', { tentativas: [t(false), t(true, true)] }, 'corrigida_apos_ajuda'],
    ['dois erros', { tentativas: [t(false), t(false)] }, 'errada'],
    ['pulou sem tentar', { tentativas: [], pulou: true }, 'pulada'],
    ['errou e pulou', { tentativas: [t(false)], pulou: true }, 'pulada'],
    ['sessão interrompida antes de responder', { tentativas: [] }, 'pendente'],
    ['sessão interrompida depois de 1 erro', { tentativas: [t(false)] }, 'pendente'],
  ];
  for (const [nome, reg, esperado] of casos) assert.equal(C.resultadoQuestao(reg), esperado, nome);
});

test('nota do cartão', () => {
  const casos = [
    ['3 independentes', ['independente', 'independente', 'independente'], 3],
    ['2 independentes e 1 assistida', ['independente', 'independente', 'assistida'], 2],
    ['2 independentes e 1 errada', ['independente', 'independente', 'errada'], 2],
    ['2 independentes e 1 pulada', ['independente', 'independente', 'pulada'], 2],
    ['1 independente e 2 autocorrigidas', ['independente', 'autocorrigida', 'autocorrigida'], 2],
    ['3 autocorrigidas', ['autocorrigida', 'autocorrigida', 'autocorrigida'], 2],
    ['1 independente, 1 autocorrigida, 1 errada', ['independente', 'autocorrigida', 'errada'], 2],
    ['1 independente e 2 erradas', ['independente', 'errada', 'errada'], 1],
    ['3 assistidas: nenhuma recuperação independente', ['assistida', 'assistida', 'assistida'], 1],
    ['corrigidas após ajuda não contam', ['corrigida_apos_ajuda', 'corrigida_apos_ajuda', 'independente'], 1],
    ['tudo pulado', ['pulada', 'pulada', 'pulada'], 1],
    ['uma questão só, independente', ['independente'], 3],
    ['uma questão só, autocorrigida', ['autocorrigida'], 2],
  ];
  for (const [nome, rs, esperado] of casos) assert.equal(C.notaCartao(rs), esperado, nome);
});

test('sessão interrompida não gera nota', () => {
  assert.equal(C.notaCartao(['independente', 'pendente', 'independente']), null);
  assert.equal(C.notaCartao([]), null);
});

test('Fácil nunca é atribuída automaticamente', () => {
  const todos = ['independente', 'autocorrigida', 'assistida', 'corrigida_apos_ajuda', 'errada', 'pulada'];
  for (const a of todos) for (const b of todos) for (const c of todos) assert.notEqual(C.notaCartao([a, b, c]), 4);
});

test('resultado desconhecido é erro de programação', () => {
  assert.throws(() => C.notaCartao(['inventado']));
});
