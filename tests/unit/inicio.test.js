const test = require('node:test'), assert = require('node:assert/strict');
const I = require('../../assets/core/inicio'), E = require('../../assets/core/estado');

test('atalhos, notas e plano ficam em coleção opcional e validada', () => {
  const e = E.vazio();
  assert.equal(e.inicio, undefined);
  const b = e.inicio = I.vazio();
  b.notas.push('Privado');
  const dia = { atividade: 'falar', minutos: 10, meta: 'Apresentar um amigo', feito: true };
  const json = (x,n=7) => JSON.stringify({ schema:'palacio/semana-1', dias:Array(n).fill({ ...dia, ...x }) });
  b.plano = I.importar(json({}));
  assert.equal(b.plano.dias[0].feito, false);
  assert.deepEqual(E.validarCompleto(JSON.parse(JSON.stringify(e))), []);
  for (const x of [{atividade:'__proto__'}, {minutos:91}, {minutos:4}, {meta:' '}]) assert.equal(I.importar(json(x)), null);
  assert.equal(I.importar(json({},6)), null);
  assert.equal(I.importar('texto'), null);
  for (const atalhos of [['diario','diario'], ['invalid'], Object.keys(I.areas)]) assert.ok(!I.valido({...b, atalhos}));
  b.notas.push('a'.repeat(1001));
  assert.ok(E.validarCompleto(e).length);
});

test('semanas locais separam períodos e excluem texto, ajuda e repetição', () => {
  const e = E.vazio();
  e.aulas[1] = { status:'concluido', data:'2026-12-24' };
  e.estudo = { dias:{ '2026-12-23':{min:9} } };
  const x = { k:'tentativa', n:1, t:'2026-12-30T09:00:00', ok:true, dado:'privado' };
  e.eventos.push(x, {...x,n:2}, {...x,assist:true}, {...x,contestada:true}, {...x,t:'2026-12-16T09:00:00'}, {...x,t:'2026-12-30T14:00:00'});
  assert.deepEqual(I.comparar(e,new Date(2026,11,30,12)), {
    atual:{aulas:1,minutos:0,tentativas:1,acertos:1},
    anterior:{aulas:0,minutos:9,tentativas:0,acertos:0}
  });
});

test('reserva é local, opcional, validada e só vale no dia escolhido', () => {
  const e = E.vazio(), hoje = '2027-01-02';
  e.inicio = I.vazio();
  const p = e.inicio.plano = I.importar(JSON.stringify({
    schema: 'palacio/semana-1', reserva:{indice:1, data:hoje, seg:0},
    dias:Array(7).fill({ atividade:'diario', minutos:10, meta:'Escrever' })
  }));
  assert.equal(p.reserva, undefined);
  e.plano = {};
  p.reserva = {indice:1, data:hoje, seg:125};
  assert.ok(I.valido(e.inicio));
  assert.equal(I.reserva(e, hoje).min, 8);
  assert.equal(I.reserva(e, '2027-01-03'), null);
  p.dias[1].feito = true;
  assert.equal(I.reserva(e, hoje), null);
  p.reserva.indice = 7;
  assert.ok(!I.valido(e.inicio));
});
