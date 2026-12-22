// Passeio pelo Palácio (ADR 0029): roteiro, nota limitada a Bom e evidência separada.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../../assets/core/passeio.js');
const E = require('../../assets/core/estado.js');
const R = require('../../assets/core/revisao.js');

const RAIZ = path.resolve(__dirname, '../..');
const curso = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/curso.json'), 'utf8'));
const aulas = curso.aulas;
const concluir = (e, ...ids) => { for (const id of ids) e.aulas[id] = { status: 'concluido' }; };

test('autoavaliação vale no máximo Bom, qualquer que seja a marca', () => {
  assert.deepEqual([1, 2, 3, 4].map(P.notaEfetiva), [1, 2, 3, 3]);
  assert.throws(() => P.notaEfetiva(0));
  assert.throws(() => P.notaEfetiva(5));
  assert.throws(() => P.notaEfetiva('3'));
});

test('roteiro de um dia: só aulas já estudadas, na ordem do palácio, alternando os formatos', () => {
  const e = E.vazio();
  const doDia = aulas.filter(a => a.dia === 2).map(a => a.id);
  assert.ok(doDia.length >= 3);
  concluir(e, doDia[2], doDia[0]);            // fora de ordem de propósito; a do meio não foi estudada
  const r = P.escolher({ aulas, estado: e, dia: 2 });
  assert.deepEqual(r.map(p => p.aula), [doDia[0], doDia[2]]);
  assert.deepEqual(r.map(p => p.formato), ['lugar', 'ancora']);
});

test('roteiro de revisão: usa as aulas disponíveis, sem repetir, na ordem das aulas', () => {
  const r = P.escolher({ aulas, estado: E.vazio(), vencidas: [9, 3, 9, 5, 99999] });
  assert.deepEqual(r.map(p => p.aula), [3, 5, 9]);
});

test('o roteiro respeita o limite de passos', () => {
  const e = E.vazio();
  concluir(e, ...aulas.slice(0, 30).map(a => a.id));
  const r = P.escolher({ aulas, estado: e, vencidas: aulas.slice(0, 30).map(a => a.id) });
  assert.equal(r.length, P.LIMITE);
  assert.equal(P.escolher({ aulas, estado: e, vencidas: [1, 2, 3, 4], limite: 2 }).length, 2);
});

test('a âncora mostrada gira a cada passeio da mesma aula', () => {
  const e = E.vazio();
  const a = aulas[0], n = a.ancoras.length;
  assert.ok(n >= 2);
  const antes = P.escolher({ aulas, estado: e, vencidas: [a.id] })[0].ancora;
  P.registrar(e, { aula: a.id, formato: 'lugar' }, 3, '2026-12-14T12:00:00.000Z');
  const depois = P.escolher({ aulas, estado: e, vencidas: [a.id] })[0].ancora;
  assert.equal(depois, (antes + 1) % n);
});

test('pista: o lugar não revela o título; a âncora mostra só a âncora', () => {
  const a = aulas[0];
  const lugar = P.pista({ aula: a.id, formato: 'lugar', ancora: 0 }, a, () => 'Sua Casa');
  assert.equal(lugar.texto, `Sua Casa · ${a.movel}`);
  assert.ok(!lugar.texto.includes(a.titulo));
  const anc = P.pista({ aula: a.id, formato: 'ancora', ancora: 1 }, a, () => 'x');
  assert.equal(anc.texto, a.ancoras[1]);
});

test('registrar grava só uma evidência de autoavaliação e não mexe em cartão, revlog nem nota', () => {
  const e = E.vazio();
  E.marcarParaRevisao(e, 4, '2026-12-01');
  const antes = JSON.stringify({ f: e.fsrs, a: e.aulas });
  const ev = P.registrar(e, { aula: 4, formato: 'ancora', ancora: 2 }, 4, '2026-12-14T12:00:00.000Z', 's1');
  assert.equal(e.eventos.length, 1);
  assert.deepEqual({ k: ev.k, aula: ev.aula, formato: ev.formato, marcada: ev.marcada, nota: ev.nota, origem: ev.origem, ancora: ev.ancora, sessao: ev.sessao },
    { k: 'passeio', aula: 4, formato: 'ancora', marcada: 4, nota: 3, origem: 'autoavaliacao', ancora: 2, sessao: 's1' });
  assert.equal(JSON.stringify({ f: e.fsrs, a: e.aulas }), antes);
  assert.deepEqual(R.fila(e, new Date('2026-12-14T12:00:00Z')), [{ aula: 4, motivo: 'primeira' }]);
});

test('o estado aceita o evento passeio e a validação completa recusa um inválido', () => {
  const e = E.vazio();
  P.registrar(e, { aula: 4, formato: 'lugar' }, 2, '2026-12-14T12:00:00.000Z');
  assert.deepEqual(E.validarCompleto(e), []);
  assert.throws(() => P.registrar(e, { aula: 4, formato: 'lugar' }, 9, '2026-12-14T12:00:00.000Z'));
  const ruim = f => { const x = JSON.parse(JSON.stringify(e)); f(x.eventos[0]); return E.validarCompleto(x).join(' | '); };
  assert.match(ruim(ev => { ev.marcada = 9; }), /marca do passeio inválida/);
  assert.match(ruim(ev => { ev.nota = 4; }), /nota do passeio inválida/);
  assert.match(ruim(ev => { ev.formato = 'x'; }), /formato do passeio inválido/);
  assert.match(ruim(ev => { delete ev.aula; }), /passeio sem aula/);
});

test('resumo conta as marcas', () => {
  assert.deepEqual(P.resumo([1, 3, 3, 4, 2]), { errei: 1, dificil: 1, bom: 2, facil: 1, total: 5 });
});
