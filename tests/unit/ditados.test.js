// Ditado com trechos do vídeo (ADR 0030): escolha, evidência e integridade dos dados gerados.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const D = require('../../assets/core/ditados.js');
const Fr = require('../../assets/core/frases.js');
const E = require('../../assets/core/estado.js');

const RAIZ = path.resolve(__dirname, '../..');
const dados = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/ditados.json'), 'utf8'));
const curso = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/curso.json'), 'utf8'));
const T = (id, aula, extra = {}) => ({ id, vid: 'x', ini: 1, fim: 4, en: `Sentence ${id}.`, pt: '', v: 1, ...extra });
const mini = { v: 1, aulas: { 2: [T('D:2:10', 2), T('D:2:200', 2), T('D:2:400', 2)], 3: [T('D:3:50', 3)], 9: [T('D:9:50', 9)] } };
const estudadas = (...ids) => { const e = E.vazio(); for (const id of ids) e.aulas[id] = { status: 'concluido' }; return e; };

test('só entram trechos de aulas já estudadas, e no máximo 2 por aula', () => {
  const r = D.escolher({ ditados: mini, estado: estudadas(2, 3) });
  assert.deepEqual(r.map(t => t.id), ['D:2:10', 'D:2:200', 'D:3:50']);       // aula 9 não foi estudada; a 3ª da aula 2 fica de fora
  assert.deepEqual(D.escolher({ ditados: mini, estado: E.vazio() }), []);
});

test('o limite e a restrição por aula são respeitados', () => {
  assert.equal(D.escolher({ ditados: mini, estado: estudadas(2, 3, 9), limite: 2 }).length, 2);
  assert.deepEqual(D.escolher({ ditados: mini, estado: estudadas(2, 3, 9), aulasIds: [9] }).map(t => t.id), ['D:9:50']);
});

test('ordem: nunca tentados, depois os errados da última vez, depois os acertados há mais tempo', () => {
  const e = estudadas(2, 3);
  D.registrar(e, { ...T('D:2:10', 2), aula: 2 }, { ok: true }, '2026-12-10T10:00:00.000Z');
  D.registrar(e, { ...T('D:2:200', 2), aula: 2 }, { ok: false }, '2026-12-11T10:00:00.000Z');
  const r = D.escolher({ ditados: mini, estado: e });
  // nunca tentados (2:400, 3:50), depois o errado (2:200); o acertado (2:10) seria o 3º da aula 2 e fica de fora
  assert.deepEqual(r.map(t => t.id), ['D:2:400', 'D:3:50', 'D:2:200']);
  const so2 = D.escolher({ ditados: { v: 1, aulas: { 2: mini.aulas[2].slice(0, 2) } }, estado: e });
  assert.deepEqual(so2.map(t => t.id), ['D:2:200', 'D:2:10']);                // errado antes do acertado
});

test('registrar grava a tentativa como evidência separada, sem mexer em FSRS nem em aulas', () => {
  const e = estudadas(2);
  E.marcarParaRevisao(e, 2, '2026-12-01');
  const antes = JSON.stringify({ f: e.fsrs, a: e.aulas, er: e.erros });
  const t = { ...T('D:2:10', 2, { v: 77 }), aula: 2 };
  const a = D.registrar(e, t, { ok: false, ouvidas: 2, velocidade: 0.75, sessao: 's9' }, '2026-12-14T12:00:00.000Z');
  const b = D.registrar(e, t, { ok: true, ouvidas: 1, velocidade: 1 }, '2026-12-14T12:01:00.000Z');
  assert.deepEqual({ k: a.k, q: a.q, aula: a.aula, ctx: a.ctx, origem: a.origem, n: a.n, ok: a.ok, assist: a.assist, v: a.v, ouvidas: a.ouvidas, velocidade: a.velocidade, sessao: a.sessao },
    { k: 'tentativa', q: 'D:2:10', aula: 2, ctx: 'ditado-video', origem: 'video', n: 1, ok: false, assist: false, v: 77, ouvidas: 2, velocidade: 0.75, sessao: 's9' });
  assert.equal(b.n, 2);
  assert.equal(JSON.stringify({ f: e.fsrs, a: e.aulas, er: e.erros }), antes);
  assert.deepEqual(E.validarCompleto(e), []);
});

test('aulaDe lê a aula do ID do trecho', () => {
  assert.equal(D.aulaDe('D:12:345'), 12);
  assert.equal(D.aulaDe('F:12'), null);
  assert.equal(D.aulaDe('D:x:1'), null);
});

test('data/ditados.json: IDs únicos, aula coerente, tempos válidos e versão = hash do texto (Python e JS iguais)', () => {
  const ids = new Set(), aulas = new Map(curso.aulas.map(a => [a.id, a]));
  let n = 0;
  for (const [aula, lista] of Object.entries(dados.aulas)) {
    assert.ok(aulas.has(+aula), `aula ${aula} não existe no curso`);
    assert.ok(lista.length >= 1 && lista.length <= 5);
    for (const t of lista) {
      n++;
      assert.ok(!ids.has(t.id), `ID repetido ${t.id}`); ids.add(t.id);
      assert.equal(D.aulaDe(t.id), +aula);
      assert.equal(t.vid, aulas.get(+aula).video.id);
      assert.ok(t.ini >= 0 && t.fim > t.ini && t.fim - t.ini <= (t.folga ? 16 : 9), `tempo inválido em ${t.id}`);
      assert.ok(t.en.trim().length > 0);
      assert.equal(t.v, Fr.hash32(t.en), `versão fora do hash em ${t.id}`);
      assert.ok(D.versaoAtual(t, Fr.hash32));
    }
  }
  assert.ok(n > 500, `poucos trechos: ${n}`);
});
