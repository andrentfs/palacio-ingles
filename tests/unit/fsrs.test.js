// Adaptador do FSRS com a cópia da ts-fsrs que vai para o site (mesmo arquivo, mesma versão).
// Inclui a prova de conceito de 06/12/2026 como teste reproduzível.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const F = require('../../assets/core/fsrs.js');

const RAIZ = path.resolve(__dirname, '../..');
const LIB_ARQ = path.join(RAIZ, F.CAMINHO_LIB);
const lib = require(LIB_ARQ);
const DIA = 864e5;

test('a cópia da biblioteca é exatamente a registrada em ORIGEM.md', () => {
  const hash = crypto.createHash('sha256').update(fs.readFileSync(LIB_ARQ)).digest('hex');
  const origem = fs.readFileSync(path.join(path.dirname(LIB_ARQ), 'ORIGEM.md'), 'utf8');
  assert.ok(origem.includes(hash), `SHA-256 ${hash} não está em ORIGEM.md`);
  assert.ok(fs.existsSync(path.join(path.dirname(LIB_ARQ), 'LICENSE')));
  assert.ok(fs.existsSync(path.join(path.dirname(LIB_ARQ), 'LICENSE-srs-kit')));
});

test('prova de conceito: parâmetros padrão, revisando sempre na data marcada', async () => {
  const ag = await F.criarAgendador(lib);
  let cartao = null, agora = new Date('2026-12-01T12:00:00Z');
  const linhas = [];
  for (const nota of [3, 3, 1, 3, 4]) {
    const r = await ag.revisar(cartao ? JSON.parse(JSON.stringify(cartao)) : null, nota, agora, 3);
    cartao = r.cartao;
    linhas.push([nota, +r.cartao.scheduledDays.toFixed(1), +r.cartao.stability.toFixed(1)]);
    agora = new Date(r.cartao.dueAt);
  }
  // mesmos números da tabela publicada na proposta (estabilidade em dias, intervalo em dias)
  assert.deepEqual(linhas, [[3, 4.8, 3.9], [3, 26.2, 10.9], [1, 0.1, 2.6], [3, 1, 4], [4, 3.4, 6.5]]);
  assert.match(ag.modelo, /^ts-fsrs 6\.0\.1/);
});

test('determinístico: o mesmo histórico dá exatamente os mesmos horários', async () => {
  const rodar = async () => {
    const ag = await F.criarAgendador(lib);
    let c = null, agora = new Date('2026-12-01T21:13:07.123Z'); const saida = [];
    for (const n of [3, 2, 3, 1, 3]) { const r = await ag.revisar(c, n, agora, 42); c = r.cartao; saida.push(c.dueAt); agora = new Date(Date.parse(c.dueAt) + 3600e3); }
    return saida;
  };
  assert.deepEqual(await rodar(), await rodar());
});

test('cartão sobrevive ao JSON (localStorage) e os horários não são arredondados', async () => {
  const ag = await F.criarAgendador(lib);
  const agora = new Date('2026-12-01T21:13:07.123Z');
  const r = await ag.revisar(null, 3, agora, 7);
  const guardado = JSON.parse(JSON.stringify(r));
  assert.deepEqual(guardado, r, 'o que sai do adaptador já é JSON simples');
  assert.equal(r.cartao.cardId, 'aula-7');
  assert.equal(r.log.reviewTime, '2026-12-01T21:13:07.123Z');
  assert.notEqual(new Date(r.cartao.dueAt).getUTCSeconds() + new Date(r.cartao.dueAt).getUTCMilliseconds(), 0, 'horário exato, não meia-noite');
  const lido = F.paraLib(guardado.cartao);
  assert.ok(lido.dueAt instanceof Date && lido.lastReviewAt instanceof Date);
  const r2 = await ag.revisar(guardado.cartao, 3, new Date(r.cartao.dueAt), 7);
  assert.ok(Date.parse(r2.cartao.dueAt) > Date.parse(r.cartao.dueAt));
});

test('revisão no mesmo dia: "Errei" volta em minutos (reaprendizagem do próprio FSRS)', async () => {
  const ag = await F.criarAgendador(lib);
  const t0 = new Date('2026-12-01T10:00:00Z');
  const a = await ag.revisar(null, 3, t0, 1);
  const vence = new Date(a.cartao.dueAt);
  const b = await ag.revisar(a.cartao, 1, vence, 1);
  const espera = Date.parse(b.cartao.dueAt) - vence.getTime();
  assert.ok(espera > 0 && espera < DIA, `reaprendizagem em ${espera / 6e4} min`);
  assert.equal(b.cartao.lapses, 1);
  const c = await ag.revisar(b.cartao, 3, new Date(b.cartao.dueAt), 1);
  assert.ok(Date.parse(c.cartao.dueAt) > Date.parse(b.cartao.dueAt));
});

test('revisão atrasada: lembrar depois de muito tempo dá estabilidade maior que lembrar na data', async () => {
  const ag = await F.criarAgendador(lib);
  const a = await ag.revisar(null, 3, new Date('2026-12-01T10:00:00Z'), 1);
  const noPrazo = await ag.revisar(a.cartao, 3, new Date(a.cartao.dueAt), 1);
  const atrasada = await ag.revisar(a.cartao, 3, new Date(Date.parse(a.cartao.dueAt) + 30 * DIA), 1);
  assert.ok(atrasada.cartao.stability > noPrazo.cartao.stability);
  assert.ok(Date.parse(atrasada.cartao.dueAt) > Date.parse(atrasada.log.reviewTime));
});

test('notas e instantes inválidos são recusados', async () => {
  const ag = await F.criarAgendador(lib);
  await assert.rejects(ag.revisar(null, 0, new Date(), 1));
  await assert.rejects(ag.revisar(null, 5, new Date(), 1));
  await assert.rejects(ag.revisar(null, 3, new Date('x'), 1));
  await assert.rejects(F.criarAgendador({}));
});
