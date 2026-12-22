// ADR 0038: comparar a fala com a frase, escolher os trechos do professor e registrar o que foi dito.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const S = require('../../assets/core/sombra.js');
const H = require('../../assets/core/habito.js');
const E = require('../../assets/core/estado.js');

const ler = f => JSON.parse(fs.readFileSync(path.join(__dirname, '../../data', f), 'utf8'));
const CURSO = ler('curso.json').aulas, DITADOS = ler('ditados.json').aulas;
const legenda = a => { try { return ler(`legendas/${a.video.id}.json`); } catch (e) { return []; } };

test('comparar: contração, número, hora e som igual não contam como erro', () => {
  for (const [alvo, ouvido] of [["Don't go there at 6:30.", 'do not go their at six thirty'], ["It's two o'clock.", "it is 2 o'clock"], ["I'm gonna buy 42 books.", 'I am going to by forty two books'],
    ['In 1995, I won 1,200 dollars.', 'in nineteen ninety five I one 1200 dollars'], ["That's 50%.", 'that is fifty percent']]) assert.strictEqual(S.comparar(alvo, ouvido).score, 100, alvo);
});
test('comparar: marca a palavra que faltou e a quase certa, na palavra original', () => {
  const r = S.comparar('She works at a bank.', 'she work at bank');
  assert.deepStrictEqual(r.palavras.map(x => [x.w, x.r]), [['She', 2], ['works', 1], ['at', 2], ['a', 0], ['bank.', 2]]);
  assert.ok(r.score > 50 && r.score < 100);
  assert.strictEqual(S.comparar("I don't know.", 'I do know').palavras[1].r, 0, 'sem o "not", a contração inteira fica marcada');
  assert.strictEqual(S.comparar('Hello there.', '').score, 0);
});
test('melhor: vale a melhor hipótese do reconhecedor, e nada ouvido não quebra', () => {
  assert.strictEqual(S.melhor('I like tea.', ['I like tee', 'I like tea']).ouvido, 'I like tea');
  const v = S.melhor('I like tea.', []); assert.strictEqual(v.score, 0); assert.strictEqual(v.palavras.length, 3);
});
test('trechos: todas as aulas têm frases, dentro do vídeo certo, inteiras e na ordem', () => {
  let doVideo = 0;
  for (const a of CURSO) {
    const ts = S.trechos(a, DITADOS[a.id], legenda(a));
    assert.ok(ts.length >= 1 && ts.length <= S.POR_AULA, `aula ${a.id}`);
    if (!ts[0].vid) { assert.deepStrictEqual(ts.map(t => t.en), a.exemplos); continue; }
    doVideo++;
    ts.forEach((t, i) => { assert.strictEqual(t.vid, a.video.id); assert.ok(t.fim > t.ini && t.ini >= 0); if (i) assert.ok(t.ini >= ts[i - 1].ini); assert.ok(!/www\.|\.com\b/.test(t.en)); });
    assert.strictEqual(new Set(ts.map(t => S.norm(t.en))).size, ts.length, `aula ${a.id}: frase repetida`);
  }
  assert.ok(doVideo >= 190, `só ${doVideo} aulas com a voz do professor`);
});
test('trechos: legenda cortada no meio, música e resto de frase ficam de fora', () => {
  const a = { video: { id: 'v' }, exemplos: ['I am here.'], regra: [] };
  const l = (en, pt, i) => [i * 20, i * 20, i * 20 + 3, en, pt];
  const ts = S.trechos(a, [], [l('and then we go to the', 'e então', 0), l('[Music] I like this song.', 'Música', 1), l('"I would like some tea.', '"Eu quero', 2), l('Works in a big bank.', 'trabalha num banco', 3), l('She works in a big bank.', 'Ela trabalha num banco.', 4)]);
  assert.deepStrictEqual(ts.map(t => t.en), ['She works in a big bank.']);
});
test('trechos: a fala nunca é cortada; onde o tempo é palpite, toca o bloco inteiro', () => {
  for (const a of CURSO) {
    const ls = legenda(a);
    for (const t of S.trechos(a, DITADOS[a.id], ls)) {
      if (!t.vid) continue;
      const dentro = ls.filter(l => t.en.includes(l[3].trim()) && l[1] >= t.ini - .01 && l[2] <= t.fim + .01); assert.ok(dentro.length, `${a.id} ${t.en}`);
      for (const l of dentro) { const [de, ate] = l[5] || [l[1], l[2]]; assert.ok(t.ini <= de + .01 && t.fim >= ate - .01, `${a.id}: ${t.en}`); }
    }
  }
});
test('registro: conta por dia e por aula, guarda o melhor resultado e passa na validação do progresso', () => {
  const st = E.vazio();
  for (let i = 0; i < 5; i++) S.registrar(st, { dia: '2026-12-06', aula: 3, score: [40, 90, 70, null, 10][i] }, '2026-12-06T13:00:00.000Z');
  assert.strictEqual(S.doDia(st, '2026-12-06'), 5); assert.strictEqual(S.total(st), 5);
  assert.deepStrictEqual(st.sombra.aulas[3], { n: 5, melhor: 90, t: '2026-12-06T13:00:00.000Z' });
  assert.ok(S.valido(st.sombra)); assert.ok(S.valido(JSON.parse(JSON.stringify(st.sombra))));
  for (const ruim of [{ v: 1, dias: { hoje: 1 }, aulas: {} }, { v: 1, dias: { '2026-12-06': -1 }, aulas: {} }, { v: 1, dias: {}, aulas: { 3: { n: 1, melhor: 101, t: '2026-12-06T13:00:00.000Z' } } }, { v: 2, dias: {}, aulas: {} }, []]) assert.ok(!S.valido(ruim));
});
test('sequência: 5 frases ditas valem o dia; 4, não', () => {
  const st = { sombra: { v: 1, dias: { '2026-12-05': 4, '2026-12-06': 5 }, aulas: {} } };
  assert.deepStrictEqual([...H.dias(st)], ['2026-12-06']);
});
test('legenda: palavras grudadas ou mal escritas não voltam', () => {
  const tudo = CURSO.flatMap(a => S.trechos(a, DITADOS[a.id], legenda(a)).map(t => t.en)).join(' ');
  assert.ok(!/singsays|guideing/.test(tudo)); assert.ok(tudo.includes('study, sing, stays in its base form'));
});
