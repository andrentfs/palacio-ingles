// Palavras (ADR 0034): divisão da legenda, busca da forma base, cartões próprios e lacuna na frase.
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../../assets/core/vocabulario.js');
const L = require('../../assets/core/legenda.js');
const estado = require('../../assets/core/estado.js');
const DIC = require('../../data/dicionario.json');
const fs = require('node:fs'), path = require('node:path');

test('dividir não perde nenhum caractere e não corta números ordinais', () => {
  for (const t of ["It's the 4th of July, isn't it?", 'Hello — "you"', '', '90s music', "the dogs' toys"]) assert.equal(V.dividir(t).map(x => x.t).join(''), t);
  assert.deepEqual(V.dividir('July 4th').filter(x => x.palavra).map(x => x.t), ['July']);
});

test('procurar acha a forma base das flexões comuns', () => {
  const casos = { goes: 'go', went: 'go', studies: 'study', studied: 'study', stopped: 'stop', making: 'make', caring: 'care', hoped: 'hope', helping: 'help', boxes: 'box', watches: 'watch', nicest: 'nice', "Don’t": "don't", children: 'children', Boxes: 'box', happily: 'happy' };
  for (const [p, b] of Object.entries(casos)) assert.equal(V.procurar(DIC, p)?.base, b, p);
  assert.equal(V.procurar(DIC, 'xyzzy'), null);
  for (const p of ['constructor', 'toString', '__proto__']) assert.equal(V.procurar(DIC, p), null, p);
});

test('o dicionário cobre pelo menos 95% das palavras ditas nas aulas', () => {
  const dir = path.join(__dirname, '../../data/legendas'); let t = 0, ok = 0;
  for (const f of fs.readdirSync(dir)) for (const l of JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))) for (const x of V.dividir(l[3])) if (x.palavra) { t++; if (V.procurar(DIC, x.t)) ok++; }
  assert.ok(ok / t >= .95, `${(ok / t * 100).toFixed(1)}%`);
});

const novo = (e, base, forma, en, dia = '21') => V.guardar(e, { base, forma, traducao: 'x', en, enPt: 'y', aula: 3, vid: 'abc', ini: 1, fim: 3 }, `2026-12-${dia}T15:00:00.000Z`);
test('guardar é idempotente, entra na fila só no dia seguinte e fica separada dos cartões das aulas', () => {
  const e = estado.vazio(), agora = new Date('2026-12-22T15:00:00Z');
  assert.equal(novo(e, 'go', 'went', 'She went home.'), 'nova'); assert.equal(novo(e, 'go', 'goes', 'She goes.'), 'ja');
  assert.equal(e.vocab.itens.go.forma, 'went');
  novo(e, 'awful', 'awful', 'It was awful.', '22');
  assert.deepEqual(V.fila(e, agora), ['go']); assert.deepEqual(V.resumo(e, agora), { total: 2, disponiveis: 1, proxima: null, amanha: 1 });
  assert.deepEqual(e.fsrs, { cartoes: {}, revlog: [] }); assert.deepEqual(estado.validarCompleto(e), []);
  assert.throws(() => novo(e, 'Não Vale', 'x', 'x'));
});

test('lacuna esconde a palavra inteira, e só ela', () => {
  assert.deepEqual(V.lacuna({ forma: 'he', en: 'She said he left.' }), { antes: 'She said ', depois: ' left.' });
  assert.deepEqual(V.lacuna({ forma: "don't", en: 'I don’t know.' }), { antes: 'I ', depois: ' know.' });
  assert.equal(V.lacuna({ forma: 'cat', en: 'A category.' }), null);
});

test('conferir separa certa, quase (outra forma) e errada; a nota segue a ADR 0007', () => {
  const i = { forma: 'went', en: 'She went home.' };
  assert.equal(V.conferir('go', i, ' Went '), 'certa'); assert.equal(V.conferir('go', i, 'goes'), 'quase'); assert.equal(V.conferir('go', i, 'ran'), 'errada');
  assert.equal(V.nota([true]), 3); assert.equal(V.nota([false, true]), 2); assert.equal(V.nota([false, false]), 1);
});

test('uma palavra estragada vai para a quarentena sem levar as outras', () => {
  const e = estado.vazio(); novo(e, 'go', 'went', 'She went.'); novo(e, 'run', 'ran', 'He ran.'); e.vocab.itens.run.n = -3;
  const s = estado.sanear(e);
  assert.deepEqual(Object.keys(s.estado.vocab.itens), ['go']); assert.ok(s.estado.quarentena.vocab.run);
});

const linhas = [[0, 1, 3, 'Hi there.', 'Oi.'], [3, 4, 6, 'If it rains, we will stay home.', 'Se chover, ficaremos em casa.'], [6, 9, 12, 'So, let us look.', 'Vamos ver.']];
test('legenda: linha visível, silêncio, limite da pausa e vizinhas', () => {
  assert.equal(L.visivel(linhas, 2).i, 0); assert.equal(L.visivel(linhas, 7).i, 2); assert.equal(L.visivel(linhas, 20), null);
  assert.equal(L.visivel(linhas, 8, 8.9).i, 1, 'parado na pergunta, a resposta que vem depois não aparece');
  assert.equal(L.vizinha(linhas, 5, 1), 2); assert.equal(L.vizinha(linhas, 5, -5), 0); assert.equal(L.vizinha([], 5, 1), -1);
  const t = L.trecho(linhas, 1); assert.ok(t.ini < 4 && t.fim > 6); assert.equal(L.trecho(linhas, 9), null);
});
test('voz do professor: só quando ele diz mesmo a frase', () => {
  const f = L.fala(linhas, "If it rains, we'll stay home."); assert.equal(f.cobre, 1); assert.ok(f.ini < 4 && f.fim > 6); assert.match(f.en, /^If it rains/);
  assert.equal(L.fala(linhas, 'elephant'), null);
  const l = (i, en) => [i * 5, i * 5, i * 5 + 4, en, ''], uk = '___ United Kingdom';
  // o caso real da aula 3: a resposta "the" aparece em toda parte, mas a frase não é dita
  assert.equal(L.doExercicio([l(0, 'The next is "the".'), l(1, 'We use the for the same noun.')], { tipo: 'escolha', frase: `She lives in ${uk}.`, resposta: 'the' }), null);
  assert.equal(L.doExercicio([l(0, 'My aunt lives in the'), l(1, 'United Kingdom with her son.')], { tipo: 'escolha', frase: `She lives in ${uk}.`, resposta: 'the' }).ini, 0, 'a frase pode atravessar duas linhas');
  assert.equal(L.doExercicio([l(0, 'She lives in a big city now.')], { tipo: 'lacuna', frase: 'She lives in a big city ___.', resposta: ['today'] }), null, 'sem a resposta, não vale');
  assert.deepEqual(L.frases({ tipo: 'cena', frase: 'Quem está na porta?', resposta: 'O sol' }), []);
});
test('voz do professor: em todo o curso, cada trecho oferecido contém a resposta e é curto', () => {
  const fs = require('node:fs'), path = require('node:path'), S = require('../../assets/core/sombra.js'), ler = f => JSON.parse(fs.readFileSync(path.join(__dirname, '../../data', f), 'utf8'));
  let n = 0;
  for (const a of ler('curso.json').aulas) {
    let ls; try { ls = ler(`legendas/${a.video.id}.json`); } catch (e) { continue; }
    for (const e of a.exercicios) {
      const d = L.doExercicio(ls, e); if (!d) continue; n++;
      assert.ok(d.cobre >= .75 && d.fim > d.ini && d.fim - d.ini < 20, `${a.id} ${e.id}`);
      if (e.tipo === 'lacuna' || e.tipo === 'escolha') assert.ok([].concat(e.resposta).some(r => ` ${S.norm(d.en)} `.includes(` ${S.norm(r)} `)), e.id);
    }
  }
  assert.ok(n >= 50, `só ${n}`);
});
