const test = require('node:test'), assert = require('node:assert/strict');
const S = require('../../assets/core/simulado.js');
test('transcrição só na escuta, fora dos acertos independentes', () => {
  const s = S.iniciar(true, 100);
  assert.equal(s.fim, 600100);
  s.respostas = [false, false, true, false].map(apoio => ({ ok: true, apoio }));
  assert.ok(S.valido(s));
  assert.deepEqual(S.resumo(s, 'Escuta'), { feitas: 2, independentes: 1, assistidas: 1, comAjuda: 1 });
  s.respostas[0].apoio = true;
  assert.ok(!S.valido(s));
  assert.ok(!S.valido({ ...S.iniciar(false, 0), expirou: true }));
});

test('backup retoma o piloto e rejeita uma transcrição em questão escrita', () => {
  const E = require('../../assets/core/estado.js'), e = E.vazio();
  e.simulado = S.iniciar(false, 0);
  e.simulado.respostas = [true, false, true, false].map(ok => ({ ok, apoio: false }));
  assert.deepEqual(E.validarCompleto(JSON.parse(JSON.stringify(e))), []);
  e.simulado.apoio = true;
  assert.ok(E.validarCompleto(e).includes('simulado inválido'));
});
