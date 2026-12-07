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

test('B19: vínculos do histórico — ids, sessões, eventos citados, configuração e cartão', async () => {
  const F = require('../../assets/core/fsrs.js'), R = require('../../assets/core/revisao.js');
  const lib = require('../../' + F.CAMINHO_LIB);
  const ag = await F.criarAgendador(lib);
  assert.equal(E.hashConfig(ag.descricao.config), ag.descricao.configHash, 'o mesmo hash de fsrs.js');
  // um progresso produzido pelo próprio fluxo é válido
  const e = E.vazio(), t = '2026-12-06T13:00:00.000Z';
  const s = R.iniciarCartao(1, ['a001-x1'], t, 's1', { 'a001-x1': 1 });
  E.registrarEvento(e, { k: 'tentativa', t, q: 'a001-x1', aula: 1, ctx: 'revisao', sessao: 's1', ok: true, v: 1 });
  R.tentar(s, 'a001-x1', true);
  const saida = await ag.revisar(null, 3, new Date(t), 1);
  R.aplicarRevisao(e, s, 3, saida, ag.descricao, t, null);
  assert.deepEqual(E.validarCompleto(e), []);
  const ruim = f => { const x = JSON.parse(JSON.stringify(e)); f(x); return E.validarCompleto(x); };
  assert.match(ruim(x => x.eventos.push({ ...x.eventos[0] })).join(), /repetido/);
  assert.match(ruim(x => x.fsrs.revlog.push(x.fsrs.revlog[0])).join(), /aplicada duas vezes/);
  assert.match(ruim(x => { x.fsrs.revlog[0].eventos = ['e9']; }).join(), /não existe/);
  assert.match(ruim(x => { x.eventos[0].sessao = 'outra'; }).join(), /outra sessão/);
  assert.match(ruim(x => { x.fsrs.configs = {}; }).join(), /não guardada/);
  assert.match(ruim(x => { const h = Object.keys(x.fsrs.configs)[0]; x.fsrs.configs[h].desiredRetention = 0.5; }).join(), /não confere/);
  assert.match(ruim(x => { x.fsrs.revlog[0].questoes = [{ id: 'a001-x1', v: 'um' }]; }).join(), /versão inválida/);
  assert.match(ruim(x => { x.fsrs.cartoes['1'].cartao.stability = 99; }).join(), /diferente do resultado/);
  assert.match(ruim(x => { x.revisaoAtual = { ...s, id: 's1' }; }).join(), /já aplicada/);
});

test('B19: registrarEvento nunca repete id, nem quando o evento traz um id ou falta seq', () => {
  const e = E.vazio(), t = '2026-12-06T13:00:00.000Z';
  e.eventos = [{ id: 'e5', k: 'regra', t, aula: 1 }];       // progresso importado sem seq
  const a = E.registrarEvento(e, { k: 'regra', t, aula: 1, id: 'e5' });
  assert.equal(a.id, 'e6');
  assert.deepEqual(E.validarCompleto({ ...e, aulas: {}, videos: {}, erros: {} }).filter(x => /eventos/.test(x)), []);
});

test('P1-04 (invariante): campo presente e inválido nunca é normalizado em silêncio; ausente é aceito', () => {
  const base = () => ({ v: 2, aulas: {}, videos: {}, erros: {}, eventos: [], fsrs: { cartoes: {}, revlog: [], configs: {} }, revisaoAtual: null });
  const ruins = { lista: [[1]], objeto: [{ '0': {} }], texto: ['x'], numero: [3] };
  const caminhos = [['aulas', 'objeto'], ['videos', 'objeto'], ['erros', 'objeto'], ['eventos', 'lista'], ['fsrs', 'objeto'],
    ['fsrs.cartoes', 'objeto'], ['fsrs.revlog', 'lista'], ['fsrs.configs', 'objeto'], ['quarentena', 'objeto'], ['legado', 'objeto']];
  let casos = 0;
  for (const [caminho, tipo] of caminhos) {
    for (const [nome, [valor]] of Object.entries(ruins)) {
      if ((tipo === 'lista' && nome === 'lista') || (tipo === 'objeto' && nome === 'objeto')) continue;
      const e = base(), partes = caminho.split('.');
      (partes.length === 2 ? e[partes[0]] : e)[partes[partes.length - 1]] = valor;
      if (caminho === 'aulas') continue;               // aulas inválida já faz o documento ser 'invalido'
      assert.throws(() => E.migrar(e, {}, AGORA), /campos inválidos/, `${caminho} = ${nome}`);
      casos++;
    }
  }
  assert.ok(casos >= 25, casos);
  // ausentes: aceitos e completados (formatos históricos)
  const minimo = { v: 2, aulas: {} };
  const { estado } = E.migrar(minimo, {}, AGORA);
  assert.deepEqual([estado.eventos, estado.fsrs.revlog], [[], []]);
  assert.throws(() => E.migrar({ aulas: {}, videos: {}, erros: {}, eventos: {} }, {}, AGORA), /eventos deveria ser uma lista/, 'v1 também');
});

test('P1-04: um progresso com itens em quarentena continua sendo aceito', () => {
  const e = { ...E.vazio(), eventos: [{ id: 'e1', k: 'tentativa', t: 'ontem' }] };
  const s = E.sanear(E.migrar(e, {}, AGORA).estado);
  assert.ok(s.problemas.length && s.estado.quarentena);
  assert.doesNotThrow(() => E.migrar(JSON.parse(JSON.stringify(s.estado)), {}, AGORA));
});

test('P1-05 (invariante): ids para eventos antigos são estáveis, únicos, idempotentes e não mexem no resto', () => {
  const t = '2026-11-20T10:00:00.000Z';
  const ev = (o) => ({ k: 'tentativa', t, q: 'a001-x1', aula: 1, ctx: 'aula', ok: true, ...o });
  const casos = [
    [ev({}), ev({ ok: false })],                                   // nenhum com id
    [ev({ id: 'e1' }), ev({}), ev({ id: 'e2' })],                   // misturado
    [ev({ id: 'e7' }), ev({})],                                     // id alto, sem seq
  ];
  for (const eventos of casos) {
    const bruto = { v: 2, aulas: {}, videos: {}, erros: {}, eventos, fsrs: { cartoes: {}, revlog: [] } };
    const a = E.migrar(bruto, {}, t).estado, b = E.migrar(JSON.parse(JSON.stringify(bruto)), {}, t).estado;
    assert.deepEqual(a.eventos, b.eventos, 'determinístico');
    assert.deepEqual(E.migrar(a, {}, t).estado.eventos, a.eventos, 'idempotente');
    const ids = a.eventos.map(x => x.id);
    assert.equal(new Set(ids).size, ids.length, 'únicos');
    eventos.forEach((x, i) => { if (x.id) assert.equal(a.eventos[i].id, x.id, 'ids existentes preservados'); });
    a.eventos.forEach((x, i) => { const { id, ...resto } = x; const { id: _, ...orig } = eventos[i]; assert.deepEqual(resto, orig, 'evento inalterado'); });
    assert.deepEqual(E.validarCompleto(a), []);
    const depois = E.registrarEvento(a, ev({ ok: false }));        // estudar depois de importar
    assert.ok(!ids.includes(depois.id));
    assert.deepEqual(E.validarCompleto(a), [], 'o progresso continua exportável e reimportável');
  }
});

test('C7: cartão igual ao do revlog com as chaves em outra ordem é aceito', () => {
  const t = '2026-12-01T10:00:00.000Z';
  const depois = { dueAt: '2026-12-08T10:00:00.000Z', lastReviewAt: t, stability: 3.1, difficulty: 5.2, state: 2, reps: 1, lapses: 0 };
  const invertido = Object.fromEntries(Object.entries(depois).reverse());
  const e = { ...E.vazio(), fsrs: { cartoes: { '1': { cartao: invertido } }, revlog: [{ aula: 1, t, nota: 3, depois }] } };
  assert.deepEqual(E.validarCompleto(e), []);
  e.fsrs.cartoes['1'].cartao = { ...invertido, stability: 3.2 };
  assert.match(E.validarCompleto(e).join(), /diferente do resultado/);
});
