const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const F = require('../../assets/core/fala.js'), P = require('../../assets/core/portingles.js'), E = require('../../assets/core/estado.js');
const D = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/fala.json'))), C = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/curso.json')));

test('toda resposta-modelo das conversas é aceita, e a de outra fala não', () => {
  assert.equal(D.conversas.length, 40);
  for (const c of D.conversas) for (const t of c.turnos) {
    for (const m of t.modelos) assert.ok(F.avaliarTurno(t, [m]).ok, `${c.id}: ${m}`);
    assert.ok(!F.avaliarTurno(t, ['the purple lamp jumps']).ok, `${c.id}: aceita qualquer coisa em "${t.meta}"`);
    assert.ok(!F.avaliarTurno(t, []).ok);
    assert.ok(!F.avaliarTurno(t, [t.en]).ok, `${c.id}: aceita repetir a pergunta: ${t.en}`);
    for (const m of [...t.modelos, t.en]) assert.deepEqual(P.verificar(m), [], `alarme falso em: ${m}`);
  }
});
test('conversa aceita jeitos diferentes de dizer e recusa outro assunto', () => {
  const [, cafe] = D.conversas, tel = D.conversas[19].turnos[4];
  assert.ok(F.avaliarTurno(cafe.turnos[0], ['could i get a latte']).ok); assert.ok(F.avaliarTurno(cafe.turnos[0], ['i will have a coffee with milk']).ok);
  assert.ok(!F.avaliarTurno(cafe.turnos[0], ['a tea please']).ok);
  assert.ok(F.avaliarTurno(tel, ['555 123 4567']).ok); assert.ok(F.avaliarTurno(tel, ['it is five five five one two three four']).ok); assert.ok(!F.avaliarTurno(tel, ['i do not have a phone']).ok);
  assert.ok(F.avaliarTurno(D.conversas[4].turnos[1], ["it's at 6:30"]).ok, 'o reconhecedor escreve a hora em algarismos');
});
test('portinglês: acha os erros comuns', () => {
  const casos = { 'I have 30 years': 'I am 30 years old', 'She has twenty-five years old': 'she is', "I'm agree with you": 'I agree', "I'm not agree": "don't agree", 'People is happy': 'people are', 'It depends of the day': 'depends on',
    'I need some informations': 'information', 'I work in Monday': 'on Monday', 'I study in the night': 'at night', 'I like of music': 'I like', "She don't work": "she doesn't", 'He work here': 'he works', 'I born in Brazil': 'I was born',
    'Explain me this': 'explain to me', 'He said me the truth': 'told me', 'Can I make a question?': 'ask a question', 'I lost the bus': 'missed the bus', 'I live here since two years': 'for two years', 'I went to home': 'went home', 'It is more better': 'better',
    "I didn't went": "didn't go", 'Did you saw it?': 'did you see', "I'm with hunger": "I'm hungry", 'She is married with him': 'married to him', 'I no speak English': "I don't speak", 'I want that you help': 'want you to', 'I ate a apple': 'an apple', 'Eu like it': 'I' };
  for (const [t, s] of Object.entries(casos)) assert.ok(P.verificar(t).some(a => a.sugestao.includes(s)), `${t} -> ${JSON.stringify(P.verificar(t))}`);
});
test('portinglês: nenhum alarme falso nos exemplos do curso e em frases parecidas certas', () => {
  const certas = ['I have ten years of experience.', 'The people is a noun.', 'Does she work here?', 'I want to help him do that.', 'Have a look at this.', 'I go in the morning.', 'We were married with two kids.', 'I am 30 and she is 25.', 'It has been two years since we met.'];
  const ruins = certas.filter(t => P.verificar(t).length && !/noun/.test(t));
  for (const a of C.aulas) for (const e of a.exemplos) if (P.verificar(e).length) ruins.push([a.id, e, P.verificar(e)[0].trecho]);
  assert.deepEqual(ruins, []);
});
test('frases de memória: sobe e volta de caixa', () => {
  const st = E.vazio(), t0 = '2026-12-22T15:00:00.000Z';
  assert.equal(F.responder(st, 'E:1:0', true, t0).caixa, 1);
  assert.ok(st.fala.cartoes['E:1:0'].vence > t0);
  F.responder(st, 'E:1:0', true, t0); assert.equal(st.fala.cartoes['E:1:0'].caixa, 2);
  const c = F.responder(st, 'E:1:0', false, t0); assert.equal(c.caixa, 0); assert.equal(c.vence, t0); assert.equal(c.erros, 1);
  assert.ok(F.valido(st.fala)); assert.deepEqual(E.validar(st), []);
});
test('sessão: vencidas antes, até 6 novas, só de aulas praticadas', () => {
  const st = E.vazio(); for (const a of C.aulas.slice(0, 4)) st.aulas[a.id] = { status: 'concluido' };
  const todas = F.frases(st, C.aulas, D.conversas);
  assert.ok(todas.length >= 12 && todas.every(x => x.pt && x.en[0]));
  assert.equal(F.sessao(st, todas, '2026-12-22T15:00:00Z').length, 6);
  F.responder(st, todas[0].id, false, '2026-12-20T15:00:00Z');
  const s = F.sessao(st, todas, '2026-12-22T15:00:00Z'); assert.equal(s[0].id, todas[0].id); assert.equal(s.length, 7);
});
test('estrelas, sequência e minuto', () => {
  const st = E.vazio();
  F.registrarConversa(st, 1, { dicas: 0, soOuvido: true }, '2026-12-22T10:00:00Z'); F.registrarConversa(st, 1, { dicas: 3 }, '2026-12-22T11:00:00Z');
  assert.deepEqual(st.fala.conversas[1].estrelas, 3); assert.equal(st.fala.conversas[1].n, 2);
  F.contar(st, '2026-12-20'); F.contar(st, '2026-12-21', { n: 2, s: 9.6 });
  assert.equal(F.sequencia(st, '2026-12-22'), 2); assert.equal(st.fala.dias['2026-12-21'].s, 10);
  const m = F.registrarMinuto(st, 1, 'My name is Ana and I like coffee', 30, '2026-12-22T10:00:00Z'); assert.equal(m.porMinuto, 16); assert.equal(m.diferentes, 8);
  assert.equal(F.proximaConversa(st, D.conversas).id, 2);
  assert.ok(F.valido(st.fala));
});
test('estado: fala inválida vai para a quarentena, e a importação recusa', () => {
  const st = E.vazio(); st.fala = { v: 1, dias: 'x' };
  assert.ok(E.validarCompleto(st).some(x => /fala/.test(x)));
  const r = E.sanear(st); assert.equal(r.estado.fala, undefined); assert.equal(r.estado.quarentena.fala.length, 1);
});
test('sons e temas completos', () => {
  assert.ok(D.sons.length >= 14 && D.temas.length === 30);
  for (const s of D.sons) assert.ok(s.pares.length >= 2 && s.palavras.length === 5 && s.frase.length === 2 && s.trava);
});
test('dados gerados em dia', () => { require('node:child_process').execFileSync('node', [path.join(__dirname, '../../scripts/build_fala.js'), '--verifica']); });

test('escuta preserva a primeira resposta, a última e o uso de apoio no backup', () => {
  const s = E.vazio(), t = '2026-12-29T09:30:00Z';
  const q = F.perguntas[0];
  for (const p of F.perguntas) {
    assert.ok(D.conversas.some(c => c.id === p.id));
    assert.ok(p.opcoes[p.correta]);
  }
  const a = F.registrarEscuta(s, q.id, (q.correta + 1) % 3, { completo: true }, t);
  assert.equal(a.modo, 'independente');
  assert.equal(a.repeticao, false);
  const b = F.registrarEscuta(s, q.id, q.correta, { completo: true, texto: true }, t);
  assert.equal(b.repeticao, true);
  assert.equal(b.modo, 'leitura');
  assert.equal(s.fala.compreensao[q.id].primeira.ok, false);
  assert.equal(s.fala.compreensao[q.id].ultima.ok, true);
  assert.equal(F.registrarEscuta(s, 2, 0, {}, t).modo, 'incompleto');
  assert.deepEqual(E.validarCompleto(JSON.parse(JSON.stringify(s))), []);
  s.fala.compreensao[q.id].ultima.modo = 'inventado';
  assert.ok(!F.valido(s.fala));
});

test('cada conversa tem uma pergunta de escuta e aceita registro no backup', () => {
  const s = E.vazio();
  assert.deepEqual(F.perguntas.map(q => q.id), D.conversas.map(c => c.id));
  for (const q of F.perguntas) {
    assert.equal(new Set(q.opcoes).size, 3);
    assert.ok(q.pergunta && q.explicacao && q.opcoes[q.correta]);
    assert.ok(F.registrarEscuta(s, q.id, q.correta, { completo: true }, '2026-12-29T10:00:00Z').ok);
  }
  assert.deepEqual(E.validarCompleto(JSON.parse(JSON.stringify(s))), []);
});
