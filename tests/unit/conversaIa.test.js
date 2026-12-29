const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const nucleo = n => require(path.join(__dirname, '../../assets/core', n));
const C = nucleo('conversaIa.js'), E = nucleo('estudo.js'), EST = nucleo('estado.js'), PL = nucleo('plano.js');
const dia = '2026-12-22';
const com = (conversa, objetivo = 'geral') => { const s = EST.vazio(); s.plano = { v: 1, config: { ...PL.padrao(), conversa, objetivo }, hoje: PL.novoDia(dia), tempos: {} }; return s; };

test('só conta com a opção marcada no plano', () => {
  for (const s of [EST.vazio(), com(false)]) { const antes = JSON.stringify(s); assert.equal(C.registrar(s, dia), 0); assert.equal(JSON.stringify(s), antes); }
  const s = com(true); assert.equal(C.registrar(s, dia), 5);
  assert.equal(s.plano.hoje.ativo, 300); assert.equal(s.plano.hoje.conversa, 300); assert.deepEqual(EST.validarCompleto(s), []);
});
test('conta uma vez por dia e recomeça no dia seguinte', () => {
  const s = com(true); C.registrar(s, dia); assert.equal(C.registrar(s, dia), 0); assert.equal(s.plano.hoje.ativo, 300);
  assert.equal(C.registrar(s, '2026-12-23'), 5); assert.equal(s.plano.hoje.data, '2026-12-23'); assert.equal(s.plano.hoje.ativo, 300); assert.equal(C.feitas(s), 2);
});
test('a estimativa cresce com a prática, e o objetivo Conversação soma 5', () => {
  for (const [n, min] of [[1, 5], [9, 5], [10, 10], [29, 10], [30, 15], [500, 15]]) {
    const s = com(true), f = com(true, 'fala'); s.conversaIa = f.conversaIa = { v: 1, n, ultima: '2026-12-01' };
    assert.equal(C.minutos(s), min); assert.equal(C.minutos(f), min + 5);
  }
});
test('três avaliações com mais erros do que acertos descem um degrau', () => {
  const s = com(true); s.conversaIa = { v: 1, n: 12, ultima: '2026-12-01' };
  const r = (id, erros) => ({ id, importadaEm: '2026-12-0' + id + 'T10:00:00Z', dados: { modalidade: 'conversacao', exercicios: [], encerradaEm: null }, totais: { erros, independentes: 1, assistidos: 1, naoAvaliados: 0 } });
  s.avaliacoes.sessoes = { 1: r(1, 4), 2: r(2, 4) }; assert.equal(C.minutos(s), 10);
  s.avaliacoes.sessoes[3] = r(3, 4); assert.equal(C.minutos(s), 5);
});
test('dado inválido é recusado na carga', () => {
  for (const c of [null, {}, { v: 1, n: 0, ultima: dia }, { v: 1, n: 2, ultima: 'ontem' }, { v: 2, n: 1, ultima: dia }]) { const s = EST.vazio(); s.conversaIa = c; assert.ok(EST.validarCompleto(s).some(x => /conversaIa/.test(x))); }
});
test('na sessão, a conversa com IA fecha, cabe no tempo e não entra na de 10 minutos', () => {
  const b = { revisar: 4, palavras: 8, erros: 6, aulas: [{ id: 7, min: 25 }, { id: 8, min: 25 }], frases: 12, conversa: 1, passeio: 5, vida: true };
  for (const minutos of [10, 20, 25, 40, 50, 90]) for (const ia of [0, 5, 10, 15, 20]) for (const aulas of [b.aulas, []]) {
    const e = E.montar({ ...b, aulas, minutos, ia }), t = e.map(x => x.tipo);
    assert.ok(e.reduce((n, x) => n + x.min, 0) <= minutos + 1, `${minutos}/${ia}`);
    assert.equal(t.includes('ia'), minutos >= 20 && ia > 0); if (t.includes('ia')) assert.equal(t.at(-1), 'ia');
    if (minutos >= 20 && aulas.length) assert.ok(t.includes('aula'));
  }
});
test('terminar a conversa fecha a etapa da sessão', () => {
  const s = com(true), ss = E.comecar(s, 20, [{ tipo: 'ia', min: 5, seg: 0 }], dia, '2026-12-22T13:00:00.000Z');
  assert.equal(E.progresso(s, ss, ss.etapas[0]).ok, false); C.registrar(s, dia);
  assert.ok(E.progresso(s, ss, ss.etapas[0]).ok); assert.equal(ss.etapas[0].seg, 300); assert.ok(E.valido(s.estudo));
});
test('o plano reserva a estimativa e para de reservar hoje depois de feita', () => {
  const p = com(true).plano, aulas = [{ id: 1, titulo: 'a', video: { id: 'v' } }], agora = new Date('2026-12-22T15:00:00Z');
  const itens = conversa => PL.montar(p, aulas, {}, { v: 600 }, agora, { conversa }).semana[0].itens.filter(x => x.tipo === 'conversa').reduce((n, x) => n + x.min, 0);
  assert.equal(itens({ min: 5, feita: false }), 5); assert.equal(itens({ min: 15, feita: false }), 15); assert.equal(itens({ min: 15, feita: true }), 0);
});

test('o pedido e o registro usam o tempo reservado na sessão curta', () => {
  const s = com(true, 'fala');
  const etapas = E.montar({ minutos: 20, aula: { id: 1, min: 30 }, ia: C.minutos(s) });
  const ss = E.comecar(s, 20, etapas, dia, dia + 'T12:00:00Z');
  ss.i = etapas.length - 1;
  assert.equal(C.minutos(s), 10);
  assert.equal(C.tempoDaSessao(s, dia), 5);
  assert.equal(C.registrar(s, dia), 5);
  assert.equal(C.registrar(s, dia), 0);
  assert.equal(s.plano.hoje.conversa, 300);
  assert.equal(ss.etapas[ss.i].seg, 300);
});
