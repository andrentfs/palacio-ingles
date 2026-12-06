// Migração v1 -> v2 e registro de evidências. Rode com: node --test tests/unit
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../../assets/core/estado.js');

const RAIZ = path.resolve(__dirname, '../..');
const curso = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/curso.json'), 'utf8'));
const v1 = () => JSON.parse(fs.readFileSync(path.join(RAIZ, 'tests/fixtures/progresso-v1.json'), 'utf8'));
const AGORA = '2026-12-06T15:00:00.000Z';

test('progresso v1 real migra para v2 sem perder nada das aulas', () => {
  const original = v1();
  const { estado, migrou, avisos } = E.migrar(original, curso.legado, AGORA);
  assert.equal(migrou, true);
  assert.equal(estado.v, 2);
  assert.deepEqual(avisos, []);
  assert.deepEqual(original, v1(), 'a migração não pode alterar o objeto recebido');
  for (const [id, a] of Object.entries(original.aulas)) {
    const b = estado.aulas[id];
    for (const k of Object.keys(a)) if (k !== 'fila' && k !== 'erradas') assert.deepEqual(b[k], a[k], `aula ${id}.${k}`);
    if (a.fila) assert.equal(b.fila.length, a.fila.length);
  }
  assert.deepEqual(estado.videos, original.videos);
});

test('contadores de erro: mesmos números, chave pelo ID permanente, original guardado como legado', () => {
  const original = v1();
  const { estado } = E.migrar(original, curso.legado, AGORA);
  assert.deepEqual(estado.legado.erros, original.erros);
  assert.equal(estado.legado.origem, 'v1');
  const soma = o => Object.values(o).reduce((s, n) => s + n, 0);
  assert.equal(soma(estado.erros), soma(original.erros));
  assert.equal(estado.erros['a004-x1'], original.erros['4:0']);
  assert.equal(estado.erros['a004-p1'], original.erros['P:4:0']);
  const fila = estado.aulas['4'].fila;
  assert.ok(fila.includes('C:3'), 'a pergunta da cena continua com a referência dela');
  assert.ok(fila.every(r => /^a\d{3}-[xp]\d+$/.test(r) || /^C:\d+$/.test(r)), fila.join(','));
});

test('não inventa eventos nem notas: cartões das concluídas ficam pendentes', () => {
  const { estado } = E.migrar(v1(), curso.legado, AGORA);
  assert.deepEqual(estado.eventos, []);
  assert.deepEqual(estado.fsrs.revlog, []);
  assert.deepEqual(Object.keys(estado.fsrs.cartoes).sort(), ['1', '2', '3']);
  assert.deepEqual(estado.fsrs.cartoes['1'], { pendente: true, desde: '2026-11-28', origem: 'legado' });
  assert.ok(!('cartao' in estado.fsrs.cartoes['2']));
});

test('migrar de novo não muda nada (idempotente)', () => {
  const um = E.migrar(v1(), curso.legado, AGORA).estado;
  const dois = E.migrar(um, curso.legado, '2027-01-01T00:00:00.000Z');
  assert.equal(dois.migrou, false);
  assert.deepEqual(dois.estado, um);
  const tres = E.migrar(JSON.parse(JSON.stringify(dois.estado)), curso.legado, AGORA);
  assert.deepEqual(tres.estado, um);
});

test('referência antiga sem questão correspondente é mantida e avisada', () => {
  const x = v1();
  x.erros['99:9'] = 3;
  const { estado, avisos } = E.migrar(x, curso.legado, AGORA);
  assert.equal(estado.erros['99:9'], 3);
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /99:9/);
});

test('progresso inválido ou de versão desconhecida é recusado sem efeito colateral', () => {
  assert.throws(() => E.migrar(null, curso.legado, AGORA));
  assert.throws(() => E.migrar({ erros: {} }, curso.legado, AGORA));
  assert.throws(() => E.migrar({ v: 3, aulas: {} }, curso.legado, AGORA));
  assert.equal(E.versaoDe({ aulas: [] }), 'invalido');
});

test('estado migrado é válido e aceita eventos de evidência', () => {
  const { estado } = E.migrar(v1(), curso.legado, AGORA);
  assert.deepEqual(E.validar(estado), []);
  E.registrarEvento(estado, { k: 'tentativa', t: AGORA, q: 'a004-x1', aula: 4, ctx: 'aula', n: 1, ok: true, assist: false, v: 1 });
  assert.equal(estado.eventos.length, 1);
  assert.throws(() => E.registrarEvento(estado, { k: 'inventado', t: AGORA }));
  assert.throws(() => E.registrarEvento(estado, { k: 'tentativa' }));
});

test('concluir aula cria cartão pendente uma vez só', () => {
  const e = E.vazio();
  E.marcarParaRevisao(e, 7, '2026-12-06');
  E.marcarParaRevisao(e, 7, '2026-12-09');
  assert.deepEqual(e.fsrs.cartoes['7'], { pendente: true, desde: '2026-12-06', origem: 'aula' });
});

test('v2 com campos faltando é completado sem perder o resto', () => {
  const parcial = { v: 2, aulas: { '1': { status: 'concluido' } } };
  const { estado } = E.migrar(parcial, curso.legado, AGORA);
  assert.deepEqual(E.validar(estado), []);
  assert.equal(estado.aulas['1'].status, 'concluido');
});

test('apostas da v1 passam a valer pelo ID da pausa; o registro original fica', () => {
  const { estado } = E.migrar(v1(), curso.legado, AGORA);
  const a1 = estado.aulas['1'];
  assert.deepEqual(a1.apostas, v1().aulas['1'].apostas);
  assert.deepEqual(a1.apostasId, { 'a001-p1': 'ganha um S', 'a001-p2': '', 'a001-p3': 'has' });
  assert.deepEqual(a1.reveladasId, ['a001-p1', 'a001-p2', 'a001-p3']);
  const de_novo = E.migrar(estado, curso.legado, AGORA).estado;
  assert.deepEqual(de_novo.aulas['1'], a1, 'idempotente');
});

test('migração guarda os erros legados já com IDs como linha de base (P2)', () => {
  const v1 = { aulas: {}, videos: {}, erros: { '3:1': 2 } };
  const { estado } = E.migrar(v1, curso.legado, AGORA);
  assert.deepEqual(estado.legado.errosId, estado.erros);
  assert.equal(estado.legado.errosId[curso.legado['3:1']], 2);
});
