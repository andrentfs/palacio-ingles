const test = require('node:test'), assert = require('node:assert/strict');
const D = require('../../assets/core/diario.js'), E = require('../../assets/core/estado.js');

test('diário guarda versões em dias distintos e só compartilha o trecho escolhido', () => {
  const s = E.vazio(), a = '2026-12-31', b = '2027-01-01';
  assert.ok(D.guardar(s, a, a, 1, 'Original privado'));
  assert.ok(!D.guardar(s, a, b, 1, 'Futuro'));
  assert.ok(D.guardar(s, b, a, 2, 'Versão nova'));
  assert.equal(s.diario.itens[a].original, 'Original privado');
  assert.equal(s.diario.itens[a].aula, 1);
  assert.deepEqual(E.validarCompleto(JSON.parse(JSON.stringify(s))), []);
  assert.ok(!D.pedido(s.diario.itens[a].reescrita, 'Present Simple').includes('privado'));
  assert.ok(!D.guardar(s, b, b, 1, 'a'.repeat(D.MAX + 1)));
  s.diario.itens[a].dia = a;
  assert.equal(D.valido(s.diario), false);
});
