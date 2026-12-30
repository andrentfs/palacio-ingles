const test = require('node:test'), assert = require('node:assert/strict');
const D = require('../../assets/core/desafio.js'), E = require('../../assets/core/estado.js');

test('desafio prioriza dificuldades, retoma no mês e não repete pares', () => {
  const s = E.vazio();
  assert.equal(D.montar(s, '2026-12'), null);
  for (const id of [1, 2, 3, 4]) s.aulas[id] = { status: 'concluido' };
  s.eventos.push({ k: 'tentativa', ok: false, aula: 4, n: 1 });
  const a = D.montar(s, '2026-12');
  assert.equal(D.buscar(a.ids[0]).aula, 4);
  a.acertos.push(true);
  s.desafio = { v: 1, meses: [a] };
  assert.equal(D.montar(s, '2026-12'), a);
  const b = D.montar(s, '2027-01');
  assert.ok(b.ids.every(id => !a.ids.includes(id)));
  s.desafio.meses.push(b);
  assert.ok(D.valido(s.desafio));
  b.ids[0] = a.ids[0];
  assert.ok(!D.valido(s.desafio));
});

test('aulas 7 a 30 sustentam oito meses distintos sem repetir pares', () => {
  const s = E.vazio(), aulas = new Set();
  s.desafio = { v: 1, meses: [] };
  for (let i = 7; i <= 30; i++) s.aulas[i] = { status: 'concluido' };
  for (let i = 1; i <= 8; i++) {
    const rodada = D.montar(s, '2027-0' + i);
    s.desafio.meses.push(rodada);
    assert.ok(D.valido(s.desafio));
    for (const id of rodada.ids) {
      const p = D.buscar(id);
      aulas.add(p.aula);
      assert.ok(p.opcoes[p.correta] && p.explica && p.respostas[0]);
      assert.ok(!p.respostas[0].includes('___'));
    }
  }
  assert.equal(aulas.size, 24);
  assert.equal(D.montar(s, '2027-09'), null);
});
