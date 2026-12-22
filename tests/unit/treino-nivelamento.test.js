// Treino dos erros (ADR 0033) e nivelamento (ADR 0035).
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../../assets/core/treino.js');
const N = require('../../assets/core/nivelamento.js');
const estado = require('../../assets/core/estado.js');
const CURSO = require('../../data/curso.json');
const agora = new Date('2026-12-22T15:00:00Z');
const ev = (id, q, ok, extra = {}) => ({ id: `e${id}`, k: 'tentativa', t: `2026-12-2${id}T10:00:00Z`, q, aula: +q.slice(1, 4), ok, assist: false, v: null, ...extra });

test('treino junta o contador da prática e o último erro das revisões, sem repetir, do mais errado ao menos', () => {
  const e = estado.vazio(); e.erros = { 'a003-x1': 2, 'zzz-x9': 5 };
  e.eventos.push(ev(0, 'a003-x1', false), ev(1, 'a005-x2', false, { ctx: 'revisao' }), ev(0, 'a007-x3', false), ev(1, 'a007-x3', true));
  assert.deepEqual(T.pendentes(e, CURSO, agora, r => /^a00/.test(r)).map(x => x.ref), ['a003-x1', 'a005-x2'], 'a007-x3 já foi recuperada; zzz não existe mais');
});

test('rodada: errada volta no fim, no máximo mais duas vezes; só a primeira tentativa conta como de primeira', () => {
  const s = T.iniciar(['a', 'b'], 't1');
  assert.equal(T.responder(s, false), 1); T.avancar(s); assert.equal(T.responder(s, true), 1); T.avancar(s);
  assert.equal(T.atual(s), 'a'); assert.equal(T.responder(s, false), 2); T.avancar(s);
  assert.equal(T.responder(s, false), 3); assert.equal(T.avancar(s), null, 'não vira repetição sem fim');
  assert.equal(s.primeira, 1); assert.deepEqual(s.erradas, ['a']);
  assert.equal(T.iniciar(Array.from({ length: 30 }, (_, i) => `q${i}`), 't').fila.length, T.POR_SESSAO);
});

test('nivelamento: as questões existem, são de escolha e pertencem ao ambiente certo', () => {
  const porId = new Map(CURSO.aulas.flatMap(a => a.exercicios.map(e => [e.id, { a, e }])));
  N.QUESTOES.forEach((qs, i) => { assert.equal(qs.length, 4); for (const q of qs) { const x = porId.get(q); assert.ok(x, q); assert.equal(x.e.tipo, 'escolha', q); assert.equal(x.a.semana, i + 1, q); } });
});

const simular = (partida, sabeAte) => { const s = N.novo(partida); let n = 0; for (let p; (p = N.proxima(s)); n++) { assert.ok(n < 30, 'precisa terminar'); N.responder(s, p.ambiente <= sabeAte); } return { s, n }; };
test('nivelamento encontra o primeiro ambiente em que falta base, de qualquer partida, em poucas perguntas', () => {
  for (const partida of ['pouco', 'bastante']) for (let sabe = 0; sabe <= 8; sabe++) { const { s, n } = simular(partida, sabe); assert.equal(N.recomendado(s), Math.min(8, sabe + 1), `${partida}, sabe até ${sabe}`); assert.ok(n <= 21, `${n} perguntas`); }
});

test('começar adiante muda a ordem do percurso sem perder nenhuma aula', () => {
  const o = N.ordenar(CURSO.aulas, 106);
  assert.equal(o[0].id, 106); assert.equal(o.length, CURSO.aulas.length); assert.equal(new Set(o.map(a => a.id)).size, CURSO.aulas.length); assert.equal(o.at(-1).id, 105);
  assert.equal(N.ordenar(CURSO.aulas, 9999), CURSO.aulas);
  const e = estado.vazio(); e.nivelamento = { v: 1, t: '2026-12-22T10:00:00Z', comeco: 106 }; assert.deepEqual(estado.validarCompleto(e), []);
  e.nivelamento.comeco = 0; assert.ok(estado.validarCompleto(e).length);
});

test('minha cena e símbolos do aluno são validados no progresso', () => {
  const e = estado.vazio(); e.aulas[1] = { minhaCena: 'Minha avó gigante', simbolos: ['👵', '🐍'] };
  assert.deepEqual(estado.validarCompleto(e), []);
  e.aulas[1].simbolos = [1]; assert.ok(estado.validarCompleto(e).length);
});
