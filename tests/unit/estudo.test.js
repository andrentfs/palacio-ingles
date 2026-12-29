const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const nucleo = n => require(path.join(__dirname, '../../assets/core', n));
const E = nucleo('estudo.js'), EST = nucleo('estado.js'), F = nucleo('fala.js');
const D = require('../../data/fala.json');
const base = { revisar: 4, palavras: 8, erros: 6, aula: { id: 7, min: 25 }, frases: 12, conversa: 1, passeio: 5, vida: true };
const tipos = o => E.montar({ ...base, ...o }).map(e => e.tipo);
const t0 = '2026-12-22T13:00:00.000Z', dia = '2026-12-22';

test('a sessão começa por lembrar, passa pela aula e termina falando', () => {
  assert.deepEqual(tipos({ minutos: 20 }), ['revisar', 'aula', 'conversa', 'vida']);
  assert.deepEqual(tipos({ minutos: 40 }), ['revisar', 'aula', 'frases', 'vida', 'passeio']);
  assert.deepEqual(tipos({ minutos: 10 }), ['revisar', 'palavras', 'frases']);
});
test('nunca passa do tempo pedido, em nenhuma combinação', () => {
  for (const minutos of E.TEMPOS) for (const revisar of [0, 1, 3, 30]) for (const palavras of [0, 1, 40]) for (const erros of [0, 1, 40]) for (const aula of [null, { id: 7, min: 2 }, { id: 7, min: 25 }, { id: 7, min: 60 }])
    for (const frases of [0, 6]) for (const conversa of [null, 1]) for (const passeio of [0, 5]) for (const vida of [true, false]) {
      const e = E.montar({ minutos, revisar, palavras, erros, aula, frases, conversa, passeio, vida }), soma = e.reduce((n, x) => n + x.min, 0);
      assert.ok(soma <= minutos + 1, `${minutos}: ${JSON.stringify(e)}`);
      assert.equal(new Set(e.map(x => x.tipo)).size, e.length);
      assert.ok(e.every(x => x.min >= 1 && (x.n === undefined || x.n >= 1)));
      if (aula && minutos >= 20) assert.ok(e.some(x => x.tipo === 'aula'));
    }
});
test('quem está começando recebe a aula 1 e uma conversa', () => {
  const novo = { revisar: 0, palavras: 0, erros: 0, aula: { id: 1, min: 25 }, frases: 0, conversa: 1, passeio: 0, vida: false };
  for (const minutos of E.TEMPOS) assert.deepEqual(E.montar({ ...novo, minutos }).map(e => e.tipo), ['aula', 'conversa']);
  assert.equal(E.montar({ ...novo, minutos: 10 })[0].continua, true);
  assert.equal(E.montar({ ...novo, minutos: 40 })[0].continua, false);
});
test('a etapa termina pelo que está registrado, contado a partir do começo da sessão', () => {
  const st = EST.vazio(); st.fsrs.revlog.push({ t: '2026-12-20T10:00:00Z', aula: 1 });
  F.registrarMinuto(st, 1003, 'antes', 30, '2026-12-21T10:00:00Z');
  const s = E.comecar(st, 20, E.montar({ ...base, minutos: 20 }), dia, t0), [rev, aula, conv, vida] = s.etapas;
  assert.deepEqual([rev, aula, conv, vida].map(e => E.progresso(st, s, e).feito), [0, 0, 0, 0]);
  st.fsrs.revlog.push({ t: '2026-12-22T13:05:00Z', aula: 1 }); assert.deepEqual(E.progresso(st, s, rev), { feito: 1, meta: 2, ok: false });
  st.fsrs.revlog.push({ t: '2026-12-22T13:06:00Z', aula: 2 }); assert.ok(E.progresso(st, s, rev).ok);
  st.aulas[7] = { status: 'concluido' }; assert.ok(E.progresso(st, s, aula).ok);
  F.registrarConversa(st, 1, { dicas: 0 }, '2026-12-22T13:10:00Z'); assert.ok(E.progresso(st, s, conv).ok);
  F.registrarMinuto(st, 4, 'tema comum', 30, '2026-12-22T13:12:00Z'); assert.ok(!E.progresso(st, s, vida).ok);
  F.registrarMinuto(st, 1007, 'da aula', 30, '2026-12-22T13:14:00Z'); assert.ok(E.progresso(st, s, vida).ok);
  s.etapas[0].seg = 300; s.etapas[1].seg = 610;
  assert.ok(E.valido(st.estudo));
  const r = E.encerrar(st, dia);
  assert.equal(r.revisadas, 2); assert.equal(r.aulas, 1); assert.equal(r.minutos, 15); assert.ok(r.fez && r.etapas.every(e => e.ok));
  assert.deepEqual(st.estudo.dias[dia], { n: 1, min: 15 }); assert.equal(st.estudo.atual, null); assert.ok(E.valido(st.estudo));
});
test('abrir e fechar sem estudar não conta como sessão; a de ontem não continua hoje', () => {
  const st = EST.vazio(); E.comecar(st, 10, E.montar({ ...base, minutos: 10 }), dia, t0);
  assert.ok(E.atual(st, dia)); assert.equal(E.atual(st, '2026-12-23'), null);
  assert.equal(E.encerrar(st, dia).fez, false); assert.deepEqual(st.estudo.dias, {}); assert.equal(E.encerrar(st, dia), null);
});
test('cópia: só pede com aula concluída e última cópia há mais de 7 dias', () => {
  const st = EST.vazio(); assert.ok(!E.pedeCopia(st, t0));
  st.aulas[1] = { status: 'concluido' }; assert.ok(E.pedeCopia(st, t0));
  E.de(st).copia = '2026-12-16T13:00:00.000Z'; assert.ok(!E.pedeCopia(st, t0));
  E.de(st).copia = '2026-12-14T13:00:00.000Z'; assert.ok(E.pedeCopia(st, t0));
});
test('lembrete diário em iCalendar', () => {
  const t = E.lembrete({ hora: '07:05', minutos: 20, url: 'https://andrentfs.github.io/palacio-ingles/', agora: t0 });
  for (const l of ['BEGIN:VCALENDAR', 'DTSTART:20261222T070500', 'DURATION:PT20M', 'RRULE:FREQ=DAILY', 'BEGIN:VALARM', 'END:VCALENDAR']) assert.ok(t.includes(`${l}\r\n`), l);
  assert.ok(t.split('\r\n').every(l => Buffer.byteLength(l) <= 75), 'linhas de até 75 bytes');
});
test('estado: sessão inválida vai para a quarentena', () => {
  for (const estudo of [{ v: 1, minutos: 9, atual: null, dias: {} }, { v: 1, minutos: 20, atual: { i: 9 }, dias: {} }, { v: 1, minutos: 20, atual: null, dias: { ontem: { n: 1, min: 1 } } }]) {
    const st = EST.vazio(); st.estudo = estudo; assert.ok(EST.validarCompleto(st).some(x => /estudo/.test(x)));
  }
  const st = EST.vazio(); E.de(st); assert.deepEqual(EST.validarCompleto(st), []);
});
test('conversas de TI só entram na sessão de quem pediu, alternando com as do dia a dia', () => {
  const st = EST.vazio(), prox = () => F.proximaConversa(st, D.conversas).id;
  assert.equal(F.daTrilha(D.conversas, 'ti').length, 10); assert.equal(F.daTrilha(D.conversas, '').length, 30);
  assert.equal(prox(), 1); F.registrarConversa(st, 31, { dicas: 0 }, '2026-12-22T10:00:00Z'); assert.equal(prox(), 1);
  st.fala.trilha = 'ti'; assert.ok(F.valido(st.fala)); assert.equal(prox(), 1);      // a última foi de TI
  F.registrarConversa(st, 1, { dicas: 0 }, '2026-12-22T11:00:00Z'); assert.equal(prox(), 32);
  for (let i = 32; i <= 40; i++) F.registrarConversa(st, i, { dicas: 0 }, `2026-12-22T12:${i}:00Z`);
  assert.equal(prox(), 2); F.registrarConversa(st, 2, { dicas: 0 }, '2026-12-22T13:00:00Z'); assert.equal(prox(), 3);      // TI acabou
  assert.equal(F.proximaConversa(st, D.conversas, 'ti').id, 31);
  st.fala.trilha = 'x'; assert.ok(!F.valido(st.fala));
});
test('bloco do plano: sessão longa leva mais de uma aula, na ordem, sem passar do tempo', () => {
  const aulas = [{ id: 7, min: 25 }, { id: 8, min: 28 }, { id: 9, min: 30 }];
  for (const minutos of [25, 37, 50, 90]) for (const revisar of [0, 4, 30]) for (const frases of [0, 12]) {
    const e = E.montar({ ...base, aula: undefined, aulas, minutos, revisar, frases }), as = e.filter(x => x.tipo === 'aula');
    assert.ok(e.reduce((n, x) => n + x.min, 0) <= minutos + 1); assert.deepEqual(as.map(x => x.aula), aulas.slice(0, as.length).map(a => a.id));
    assert.ok(as.slice(0, -1).every(x => !x.continua), 'só a última pode ficar para depois');
  }
  assert.equal(E.montar({ ...base, aula: undefined, aulas, minutos: 90 }).filter(x => x.tipo === 'aula').length, 3);
});
test('o plano oferece um bloco, ou só o que falta; cumprido ou de folga, volta ao comum', () => {
  assert.deepEqual(E.doPlano({ meta: 180, usado: 0, bloco: 50 }), { falta: 180, sessao: 50, opcoes: [10, 20, 50] });
  assert.deepEqual(E.doPlano({ meta: 180, usado: 150, bloco: 50 }), { falta: 30, sessao: 30, opcoes: [10, 20, 30] });
  assert.deepEqual(E.doPlano({ meta: 180, usado: 177, bloco: 50 }), { falta: 3, sessao: 10, opcoes: [10] });
  for (const d of [{ meta: 60, usado: 60 }, { meta: 60, usado: 90 }, { meta: 0, usado: 0 }]) assert.deepEqual(E.doPlano({ ...d, bloco: 50 }), { falta: 0, sessao: null, opcoes: [10, 20, 40] });
});

test('reforço opcional conserva o tempo, a revisão, o mínimo de aula e a conversa', () => {
  const etapas = E.montar({ minutos: 40, revisar: 1, aulas: [{ id: 5, min: 40 }], ia: 10 });
  const minutos = lista => lista.reduce((n, x) => n + x.min, 0);
  const alternativa = E.reforcar(etapas, 5);
  assert.deepEqual(alternativa.map(x => x.tipo), ['revisar', 'treino', 'aula', 'ia']);
  assert.equal(minutos(alternativa), minutos(etapas));
  assert.deepEqual(alternativa.at(-1), etapas.at(-1));
  assert.equal(alternativa[2].continua, true);
  assert.equal(E.reforcar(alternativa, 2), null);
  assert.equal(E.reforcar(etapas, 0), null);
  assert.equal(E.reforcar([{ tipo: 'aula', min: 6 }], 1), null);
});
