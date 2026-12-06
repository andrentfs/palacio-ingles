// Mudança de fuso horário: os horários do FSRS são instantes absolutos e não dependem do fuso;
// só a decisão "já é outro dia local?" depende, e de propósito.
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

const RAIZ = path.resolve(__dirname, '../..');
const script = `
const F = require(${JSON.stringify(path.join(RAIZ, 'assets/core/fsrs.js'))});
const R = require(${JSON.stringify(path.join(RAIZ, 'assets/core/revisao.js'))});
const E = require(${JSON.stringify(path.join(RAIZ, 'assets/core/estado.js'))});
const lib = require(${JSON.stringify(path.join(RAIZ, 'assets/vendor/ts-fsrs-6.0.1/ts-fsrs.umd.js'))});
(async () => {
  const ag = await F.criarAgendador(lib);
  let c = null, t = new Date('2026-12-01T23:30:00Z'); const datas = [];
  for (const n of [3, 3, 1, 3]) { const r = await ag.revisar(c, n, t, 9); c = r.cartao; datas.push(c.dueAt); t = new Date(c.dueAt); }
  const e = E.vazio(); E.marcarParaRevisao(e, 9, '2026-12-01');
  const momento = new Date('2026-12-02T01:30:00Z');   // 22:30 do dia 1 em São Paulo; 10:30 do dia 2 em Tóquio
  console.log(JSON.stringify({ datas, liberada: R.fila(e, momento).length === 1 }));
})();`;

const rodar = tz => JSON.parse(execFileSync(process.execPath, ['-e', script], { env: { ...process.env, TZ: tz } }).toString());

test('mesmos horários do FSRS em qualquer fuso', () => {
  const sp = rodar('America/Sao_Paulo'), tk = rodar('Asia/Tokyo'), utc = rodar('UTC');
  assert.deepEqual(sp.datas, tk.datas);
  assert.deepEqual(sp.datas, utc.datas);
});

test('a aula concluída no dia 1 libera conforme o dia local do aparelho', () => {
  assert.equal(rodar('America/Sao_Paulo').liberada, false);   // ainda é dia 1 lá
  assert.equal(rodar('Asia/Tokyo').liberada, true);           // já é dia 2 lá
});
