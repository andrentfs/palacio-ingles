'use strict';
// F2 — regressões da segunda auditoria independente (SHA auditado 2dac8fb): P1-01 (ordem de eventos migrados) e P3 (corte Unicode).
// O ID identifica o evento; não prova cronologia. Instante é a referência primária; empate de instante só vale como ordem quando o
// array e os ids concordam; senão a ordem é declarada desconhecida (nunca recuperação nem dificuldade recente).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const estado = require('../../assets/core/estado.js');
const sessao = require('../../assets/core/sessao.js');
const dados = require('../../assets/core/dados.js');
const evidencias = require('../../assets/core/evidencias.js');
const dificuldades = require('../../assets/core/dificuldades.js');
const prompts = require('../../assets/core/prompts.js');

const CURSO = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/curso.json'), 'utf8'));
const AGORA = new Date('2026-12-07T15:00:00.000Z');
const Q = CURSO.aulas.find(a => a.id === 2).exercicios.find(e => e.tipo === 'lacuna');
const T = '2026-12-03T10:00:00.000Z';

function ev(c, t, id) {
  const o = { k: 'tentativa', t, q: Q.id, aula: 2, ctx: 'revisao', n: 1, ok: c !== 'e', assist: c === 'a', v: Q.v };
  if (id !== undefined) o.id = id;
  return o;
}
/** Progresso v2 "como veio do disco": eventos exatamente como listados (ids e instantes dados), SEM registrarEvento. */
function bruto(eventos) {
  const e = estado.vazio();
  e.aulas[2] = { viu: true, pratica: true, status: 'concluido', data: '2026-12-01', voz: {}, frase: '', veredito: '' };
  e.eventos = eventos; e.seq = Math.max(0, ...eventos.map(x => (/^e(\d+)$/.exec(x.id || '') || [0, 0])[1] * 1));
  return JSON.parse(JSON.stringify(e));
}
/** Passa pela migração real, como na importação. */
const migrado = b => estado.migrar(JSON.parse(JSON.stringify(b)), CURSO.legado, '2026-12-07T12:00:00.000Z').estado;
const gerar = (e, c = {}) => prompts.gerar(e, CURSO, { modalidade: 'revisao', ...c }, AGORA);
const classe = e => dificuldades.classificar(evidencias.construir(e, CURSO, AGORA)).get(2);
const tipos = e => [...classe(e).tipos];
const seqDe = e => evidencias.construir(e, CURSO, AGORA).questoes.get(Q.id).sequencia;

// O cenário reproduzido pelo Codex: 2 erros legados sem id + 4 acertos com e9..e12, todos no mesmo instante.
const LEGADO_MISTO = () => bruto([ev('e', T), ev('e', T), ev('i', T, 'e9'), ev('i', T, 'e10'), ev('i', T, 'e11'), ev('i', T, 'e12')]);

test('P1-01: ids atribuídos pela migração (e13, e14) não provam recência: a ordem do mesmo instante é desconhecida', () => {
  const m = migrado(LEGADO_MISTO());
  assert.deepEqual(m.eventos.map(x => x.id), ['e13', 'e14', 'e9', 'e10', 'e11', 'e12'], 'ids existentes preservados; os novos vêm depois');
  assert.deepEqual(m.eventos.map(x => x.t), Array(6).fill(T), 'instantes intactos');
  const t = tipos(m);
  assert.ok(t.includes('ordem_desconhecida'), t.join());
  assert.ok(!t.some(x => ['recorrente', 'isolado', 'recuperacao_independente', 'recuperacao_assistida'].includes(x)), 'sem recuperação nem dificuldade recente');
  const texto = gerar(m).texto;
  assert.match(texto, /ordem desconhecida/);
  assert.doesNotMatch(texto, /recuperação recente|dificuldade recente: o último/);
  assert.doesNotMatch(texto, /acerto independente ×4 → erro ×2|erro ×2 → acerto independente ×4/, 'nenhuma das duas ordens é afirmada');
  assert.match(texto, /2 erros, 4 acertos independentes|erro ×2, acerto independente ×4/, 'os totais continuam honestos');
});
test('P1-01: a ambiguidade tem prioridade própria: nem recorrente (5) nem recuperação (1)', () => {
  assert.equal(dificuldades.PESO.ordem_desconhecida, 2);
  const m = migrado(LEGADO_MISTO());
  assert.equal(classe(m).pontos, dificuldades.PESO.ordem_desconhecida);
  assert.ok(classe(m).pontos < dificuldades.PESO.recorrente && classe(m).pontos > dificuldades.PESO.recuperacao_independente);
});
test('P1-01: com instantes diferentes o instante decide, com ou sem id (id migrado nunca vence o instante)', () => {
  const erros = t => [ev('e', t), ev('e', t)], acertos = t => ['e9', 'e10', 'e11', 'e12'].map(id => ev('i', t, id));
  const a = migrado(bruto([...erros('2026-12-01T10:00:00.000Z'), ...acertos('2026-12-02T10:00:00.000Z')]));       // erros (sem id) são mais antigos
  assert.equal(seqDe(a), 'eeiiii'); assert.ok(tipos(a).includes('recuperacao_independente') && !tipos(a).includes('recorrente'));
  const b = migrado(bruto([...erros('2026-12-02T10:00:00.000Z'), ...acertos('2026-12-01T10:00:00.000Z')]));       // erros (sem id) são mais novos
  assert.equal(seqDe(b), 'iiiiee'); assert.ok(tipos(b).includes('recorrente'));
  assert.notEqual(gerar(a).texto, gerar(b).texto);
});
test('P1-01: mesmo instante com array e ids concordando (ids naturais e2/e10): a ordem do array vale', () => {
  const ok = bruto([ev('e', T, 'e2'), ev('i', T, 'e10')]);
  assert.equal(seqDe(migrado(ok)), 'ei');                                          // e2 < e10 (numérico; lexicográfico inverteria)
  assert.match(gerar(migrado(ok)).texto, /erro ×1 → acerto independente ×1/);
  const inv = bruto([ev('i', T, 'e10'), ev('e', T, 'e2')]);                       // array e ids discordam: não há como saber
  assert.ok(tipos(migrado(inv)).includes('ordem_desconhecida'));
});
test('P1-01: histórico antigo SEM nenhum id e no mesmo instante: a ordem do array é a única evidência registrada e é mantida', () => {
  const m = migrado(bruto([ev('e', T), ev('e', T), ev('i', T), ev('i', T), ev('i', T), ev('i', T)]));
  assert.deepEqual(m.eventos.map(x => x.id), ['e1', 'e2', 'e3', 'e4', 'e5', 'e6']);
  assert.equal(seqDe(m), 'eeiiii');
});
test('P1-01: grupo de mesmo instante com um só tipo de resultado não é ambíguo', () => {
  assert.equal(seqDe(migrado(bruto([ev('e', T), ev('e', T, 'e5'), ev('i', '2026-12-04T10:00:00.000Z', 'e6')]))), 'eei');
});
test('P1-01: ambiguidade no começo não impede ler o fim (recuperação certa); no fim impede', () => {
  const comRecuperacao = migrado(bruto([ev('e', T), ev('i', T, 'e9'), ev('i', '2026-12-05T10:00:00.000Z', 'e10')]));
  assert.ok(tipos(comRecuperacao).includes('recuperacao_independente') && !tipos(comRecuperacao).includes('ordem_desconhecida'));
  const terminaErro = migrado(bruto([ev('i', T, 'e9'), ev('i', '2026-12-02T10:00:00.000Z', 'e10'), ev('e', '2026-12-05T10:00:00.000Z')]));
  assert.ok(tipos(terminaErro).includes('isolado'));
  const ambiguoNoFim = migrado(bruto([ev('i', '2026-12-01T10:00:00.000Z', 'e9'), ev('e', T), ev('i', T, 'e3')]));
  assert.ok(tipos(ambiguoNoFim).includes('ordem_desconhecida'));
});
test('P1-01: eventos de sessões distintas seguem o instante mesmo com ids que discordam', () => {
  const m = migrado(bruto([ev('i', '2026-12-05T10:00:00.000Z', 'e1'), ev('e', '2026-12-01T10:00:00.000Z', 'e7'), ev('e', '2026-12-02T10:00:00.000Z', 'e8')]));
  assert.equal(seqDe(m), 'eei');
});
test('P1-01: exportar e reimportar não muda trajetória, texto nem prioridade (idempotente, ids e instantes preservados)', () => {
  for (const b of [LEGADO_MISTO(), bruto([ev('e', T, 'e2'), ev('i', T, 'e10')]), bruto([ev('e', T), ev('e', T), ev('i', T), ev('i', T)])]) {
    const m1 = migrado(b);
    const m2 = migrado(JSON.parse(JSON.stringify(m1)));                        // exportação (JSON) seguida de importação (migração)
    assert.deepEqual(m2.eventos, m1.eventos);
    assert.equal(seqDe(m2), seqDe(m1)); assert.equal(gerar(m2).texto, gerar(m1).texto); assert.equal(classe(m2).pontos, classe(m1).pontos);
  }
});
test('P1-01: nenhum id existente, instante ou campo do evento é alterado pela leitura (função pura)', () => {
  const m = Object.freeze(migrado(LEGADO_MISTO())); m.eventos.forEach(Object.freeze);
  assert.doesNotThrow(() => gerar(m));
});
test('P1-01: a ordem do array de importação não muda nada quando os instantes diferem', () => {
  const b = bruto([ev('e', '2026-12-01T10:00:00.000Z', 'e1'), ev('e', '2026-12-02T10:00:00.000Z', 'e2'), ev('i', '2026-12-03T10:00:00.000Z', 'e3')]);
  const r = JSON.parse(JSON.stringify(b)); r.eventos.reverse();
  assert.equal(gerar(migrado(r)).texto, gerar(migrado(b)).texto);
});

// ---------------------------------------------------------------- P3 — corte Unicode
const semSubstitutoIsolado = s => !/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(s);
test('P3: tema com emoji atravessando o limite não deixa substituto UTF-16 isolado e respeita o limite', () => {
  const t = sessao.normalizar({ foco: 'tema', tema: 'a'.repeat(59) + '😀' }).config.tema;
  assert.ok(semSubstitutoIsolado(t), JSON.stringify(t));
  assert.ok(t.length <= 60);
  assert.equal(t, 'a'.repeat(59));
});
test('P3: pares substitutos antes, em cima e depois do limite; caracteres suplementares e emojis', () => {
  const n = x => sessao.normalizar({ foco: 'tema', tema: x }).config.tema;
  assert.equal(n('a'.repeat(58) + '😀'), 'a'.repeat(58) + '😀');                  // cabe exatamente (60 unidades)
  assert.equal(n('a'.repeat(58) + '😀' + 'b'), 'a'.repeat(58) + '😀');             // corte depois do par
  assert.equal(n('a'.repeat(60) + '😀'), 'a'.repeat(60));                          // corte antes do par
  for (const extra of ['😀', '𝒜', '𠀀', '👩🏽‍💻', '🇧🇷', '👨‍👩‍👧']) for (let k = 50; k <= 62; k++) {
    const r = n('a'.repeat(k) + extra + 'z');
    assert.ok(semSubstitutoIsolado(r) && r.length <= 60, `${k} ${extra}`);
  }
  assert.equal(n('😀'.repeat(40)).length, 60);                                       // 30 emojis
  assert.ok(semSubstitutoIsolado(n('😀'.repeat(40))));
});
test('P3: dados.cortar e citar usam o mesmo corte seguro e mantêm o limite', () => {
  assert.equal(dados.cortarSeguro('a'.repeat(59) + '😀', 60), 'a'.repeat(59));
  assert.equal(dados.cortarSeguro('abc', 60), 'abc');
  const c = JSON.parse(dados.citar('a'.repeat(159) + '😀', 160));
  assert.ok(semSubstitutoIsolado(c) && c.endsWith('…') && c.length <= 161);
  for (let k = 150; k <= 165; k++) assert.ok(semSubstitutoIsolado(JSON.parse(dados.citar('a'.repeat(k) + '😀😀', 160))), String(k));
});
test('P3: limites existentes preservados (tema 60, citar 160)', () => {
  assert.equal(sessao.normalizar({ foco: 'tema', tema: 'x'.repeat(100) }).config.tema.length, 60);
  assert.equal(JSON.parse(dados.citar('x'.repeat(500))).length, 161);
});

test('#3: {ei}a preserva os totais e o peso sem inventar ordem entre erro e acerto independente', () => {
  const m = migrado(bruto([ev('e', T, 'e2'), ev('i', T, 'e1'), ev('a', '2026-12-04T10:00:00.000Z', 'e3')]));
  const q = evidencias.construir(m, CURSO, AGORA).questoes.get(Q.id);
  assert.equal(q.sequencia, '{ei}a');
  assert.deepEqual([q.erros, q.acertosIndependentes, q.acertosAssistidos], [1, 1, 1]);
  const sinal = classe(m).questoes.find(x => x.q.id === Q.id).sinais[0];
  assert.equal(sinal.peso, 2);
  const texto = gerar(m).texto;
  assert.match(texto, /ordem desconhecida, depois acerto com ajuda/);
  assert.doesNotMatch(texto, /recuperação só com ajuda|sem acerto independente depois/);
  assert.equal(evidencias.situacao('{ei}ai'), 'recuperacao_independente');
  assert.equal(evidencias.situacao('ea'), 'recuperacao_assistida');
});
