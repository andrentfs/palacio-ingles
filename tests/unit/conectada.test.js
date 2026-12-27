const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const nucleo = n => require(path.join(__dirname, '../../assets/core', n));
const C = nucleo('conectada.js'), E = nucleo('estudo.js'), EST = nucleo('estado.js'), PL = nucleo('plano.js'), PR = nucleo('prompts.js'), F = nucleo('fala.js');
const curso = require('../../data/curso.json'), dia = '2026-12-22', t = '2026-12-22T13:00:00.000Z', agora = new Date(t);
const com = n => { const s = EST.vazio(); for (let i = 1; i <= n; i++) s.aulas[i] = { viu: true, pratica: true, status: 'concluido', data: '2026-12-01', voz: {} }; return s; };

test('a trilha tem as 37 lições da planilha, espalhadas pelo curso e sem mexer nas 264 aulas', () => {
  const ls = C.licoes(curso); assert.equal(ls.length, 37); assert.equal(curso.aulas.length, 264); assert.equal(curso.total, 264);
  assert.equal(ls.filter(l => !l.depois).length, 1);
  const ds = ls.filter(l => l.depois).map(l => l.depois); assert.deepEqual(ds, [...new Set(ds)].sort((a, b) => a - b)); assert.ok(ds.every(d => d % 5 === 0), 'sempre no fim de um dia');
  assert.equal(new Set(ls.map(l => l.video)).size, 37); assert.ok(ls.every(l => l.seg > 60 && l.seg < 7000));
  for (const l of ls) for (const f of l.frases) { assert.ok(/[.?!]$/.test(f.en) && f.pt && f.som, `${l.cod}: ${f.en}`); assert.ok(f.en.split(' ').length <= 13, f.en); }
});
test('uma por dia, na ordem, só depois da aula que libera', () => {
  const s = com(4); assert.equal(C.daVez(s, curso, dia), null);
  const p = com(12), a = C.daVez(p, curso, dia); assert.equal(a.cod, 'VOZ-01');
  C.registrar(p, a.id, { certas: 4, total: 6 }, dia, t); assert.equal(C.daVez(p, curso, dia), null); assert.equal(C.daVez(p, curso, '2026-12-23').cod, 'VOZ-04');
  C.registrar(p, a.id, { certas: 2, total: 6 }, dia, t); assert.deepEqual(p.conectada.feitas[a.id], { n: 2, certas: 4, total: 6, dia, t }); assert.deepEqual(EST.validarCompleto(p), []);
});
test('escrever a forma falada ou a escrita dá no mesmo; errar a palavra não', () => {
  const ok = (en, d) => C.conferir({ en }, d).score >= 90;
  assert.ok(ok("I'm going to call her.", 'im gonna call her')); assert.ok(ok('Let me see it.', 'lemme see it')); assert.ok(ok("It's kind of cold.", 'its kinda cold')); assert.ok(ok('I should have called you.', 'i shoulda called you'));
  assert.ok(ok("I don't know what to say.", 'i dunno what to say')); assert.ok(ok('What are you doing?', 'whatcha doing')); assert.ok(!ok('See you next week.', 'see you necks')); assert.ok(!ok('Turn off the light.', ''));
  for (const l of C.licoes(curso)) for (const f of l.frases) assert.equal(C.conferir(f, f.en).score, 100, f.en);
});
test('na sessão: não entra na de 10 minutos, cabe no tempo e nas longas ainda sobra aula', () => {
  const b = { revisar: 4, palavras: 8, erros: 6, aulas: [{ id: 7, min: 25 }, { id: 8, min: 25 }], frases: 12, conversa: 1, passeio: 5, vida: true };
  for (const minutos of [10, 20, 25, 40, 50, 90]) for (const ia of [0, 5, 15]) for (const min of [7, 12, 32]) {
    const e = E.montar({ ...b, minutos, ia, conectada: { id: 13, min } }), tp = e.map(x => x.tipo);
    assert.ok(e.reduce((n, x) => n + x.min, 0) <= minutos + 1, `${minutos}/${ia}/${min}`); assert.equal(tp.includes('conectada'), minutos >= 20); if (minutos >= 50 || (minutos === 40 && ia < 10)) assert.ok(tp.includes('aula'), `${minutos}/${ia}/${min}`);
  }
  assert.ok(!E.montar({ ...b, minutos: 40, conectada: null }).some(x => x.tipo === 'conectada'));
});
test('terminar a lição fecha a etapa', () => {
  const s = com(5), ss = E.comecar(s, 20, [{ tipo: 'conectada', min: 9, seg: 0, lic: 1 }], dia, t);
  assert.ok(E.valido(s.estudo)); assert.ok(!E.progresso(s, ss, ss.etapas[0]).ok); C.registrar(s, 1, { certas: 6, total: 6 }, dia, '2026-12-22T13:09:00.000Z'); assert.ok(E.progresso(s, ss, ss.etapas[0]).ok);
});
test('no plano, cada lição aparece uma vez, depois da aula dela, e as atrasadas vêm espaçadas', () => {
  const p = { v: 1, config: PL.padrao(), hoje: PL.novoDia(dia), tempos: {} }, dur = nucleo('duracoes.js').segundos;
  const lista = s => PL.tarefas(p, curso.aulas, s.aulas, dur, C.paraPlano(s, curso, 1, dia)).lista;
  const l0 = lista(com(0)), pos = id => l0.findIndex(x => x.lic === id); assert.equal(l0.filter(x => x.lic).length, 36);
  for (const x of C.licoes(curso).filter(l => l.depois)) { assert.ok(pos(x.id) > l0.findLastIndex(y => y.id === x.depois)); const prox = l0.findIndex(y => y.id === x.depois + 1); if (prox >= 0) assert.ok(pos(x.id) < prox); }
  const l1 = lista(com(100)); assert.equal(l1.filter(x => x.lic).length, 36); assert.ok(l1[0].lic); assert.ok(!l1[1].lic);
  const s = com(100); C.registrar(s, 1, { certas: 6, total: 6 }, dia, t); assert.ok(!lista(s)[0].lic); assert.equal(lista(s).filter(x => x.lic).length, 35);
  const m = PL.montar(p, curso.aulas, s.aulas, dur, agora, { revisoes: 0, conectada: C.paraPlano(s, curso, 1, dia) }); assert.ok(m.semana.some(d => d.itens.some(i => i.tipo === 'conectada')));
});
test('a conversa com IA recebe só o que já foi estudado', () => {
  const cfg = { modalidade: 'conversacao' }, gera = (s, c = cfg) => PR.gerar(s, curso, c, agora, { sessaoId: 'ia-abcdef123456' });
  assert.doesNotMatch(gera(com(20)).texto, /Fala conectada/);
  const s = com(20); C.registrar(s, 24, { certas: 5, total: 6 }, dia, t);
  const r = gera(s); assert.match(r.texto, /Fala conectada que já estudei/); assert.match(r.texto, /T \+ Y vira TCH/); assert.ok(r.caracteres <= PR.MAX_CARACTERES);
  assert.doesNotMatch(gera(s, { modalidade: 'avaliacao' }).texto, /Fala conectada que/);
  for (const l of C.licoes(curso)) C.registrar(s, l.id, { certas: 5, total: 6 }, dia, t);
  assert.ok(gera(s).caracteres <= PR.MAX_CARACTERES);
});
test('as frases feitas entram no baralho de memória', () => {
  const s = com(5); assert.equal(C.frases(s, curso).length, 0); C.registrar(s, 1, { certas: 6, total: 6 }, dia, t);
  const fs = C.frases(s, curso); assert.equal(fs.length, 6); assert.equal(new Set(fs.map(f => f.id)).size, 6); F.responder(s, fs[0].id, true, t); assert.deepEqual(EST.validarCompleto(s), []);
});
test('dado inválido é recusado na carga', () => {
  for (const c of [null, {}, { v: 1, feitas: { x: {} }, pos: {} }, { v: 1, feitas: {}, pos: { 3: -1 } }, { v: 1, feitas: { 3: { n: 1, certas: 1, total: 6, dia: 'x', t } }, pos: {} }]) { const s = EST.vazio(); s.conectada = c; assert.ok(EST.validarCompleto(s).some(x => /conectada/.test(x))); }
});
test('prompt de treino: uma lição por vez, ou as feitas misturadas, sempre com os limites de honestidade', () => {
  const s = com(20);
  for (const l of C.licoes(curso)) { const p = C.promptTreino(s, curso, l.id); assert.ok(p.includes(l.titulo) && p.includes(l.frases[0].en) && p.includes('não avalie a minha pronúncia')); assert.ok(p.length < 4500, `${l.cod} ${p.length}`); assert.doesNotMatch(p, /undefined|null/); }
  assert.equal(C.promptTreino(s, curso, 'feitas'), ''); assert.equal(C.promptTreino(s, curso, 999), '');
  for (const l of C.licoes(curso)) C.registrar(s, l.id, { certas: 5, total: 6 }, dia, t);
  const m = C.promptTreino(s, curso, 'feitas'); assert.equal((m.match(/Frases:/g) || []).length, 6); assert.ok(m.length < 5000, m.length);
});
test('prompt por voz: espera o start, sem mandar escrever, e continua honesto sobre a pronúncia', () => {
  const s = com(20);
  for (const l of C.licoes(curso)) { const v = C.promptTreino(s, curso, l.id, 'voz'); assert.ok(v.includes('diga start') && v.includes(l.frases[0].en) && v.includes('Só comente a minha pronúncia se você ouvir mesmo o áudio')); assert.doesNotMatch(v, /peça que eu escreva|Marque em/); assert.ok(v.length < 4500, v.length); }
  assert.match(C.promptTreino(s, curso, 1), /estou por voz/); assert.notEqual(C.promptTreino(s, curso, 1), C.promptTreino(s, curso, 1, 'voz'));
});
