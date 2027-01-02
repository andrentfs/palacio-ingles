const test = require('node:test'), assert = require('node:assert/strict');
const I = require('../../assets/core/imersao.js'), E = require('../../assets/core/estado.js');
test('imersão é opcional e não aceita caminhos ou resultados inexistentes', () => {
  const s = E.vazio(), x = s.imersao = I.vazio();
  x.caminhos[1] = '10';
  x.resultados.e0 = { respostas: [true,false], apoio: true };
  assert.deepEqual(E.validarCompleto(JSON.parse(JSON.stringify(s))), []);
  for (const caminhos of [['0','2',''],['111','',''],[1,'','']]) assert.ok(!I.valido({...x,caminhos}));
  for (const k of ['h0','e3']) assert.ok(!I.valido({...x,resultados:{[k]:x.resultados.e0}}));
  assert.ok(!I.valido({...x,modo:'xyz'}));
});

test('compara apenas a mesma conversa com o mesmo número de turnos', () => {
  const s = E.vazio(), dupla = [{ apoio: false }, { apoio: true }];
  assert.equal(I.registrar(s, 1, dupla), null);
  assert.equal(I.registrar(s, 2, dupla), null);
  assert.equal(I.registrar(s, 1, dupla), 1);
  assert.equal(I.registrar(s, 1, dupla.slice(1)), null);
  assert.deepEqual(E.validarCompleto(s), []);
});
