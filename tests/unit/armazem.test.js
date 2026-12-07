// Persistência: os oito casos de leitura e gravação, concorrência entre abas e preservação.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const A = require('../../assets/core/armazem.js');
const E = require('../../assets/core/estado.js');

const RAIZ = path.resolve(__dirname, '../..');
const curso = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/curso.json'), 'utf8'));
const textoV1 = fs.readFileSync(path.join(RAIZ, 'tests/fixtures/progresso-v1.json'), 'utf8');
const AGORA = '2026-12-06T15:00:00.000Z';

function storageFalso(inicial = {}, { cota = Infinity, falhaEscrita = null, falhaLeitura = null } = {}) {
  const m = new Map(Object.entries(inicial));
  const erro = nome => { const e = new Error(nome); e.name = nome; return e; };
  return {
    m,
    get length() { return m.size; },
    key: i => [...m.keys()][i] ?? null,
    getItem(k) { if (falhaLeitura && falhaLeitura(k)) throw erro('UnknownError'); return m.has(k) ? m.get(k) : null; },
    setItem(k, v) {
      if (falhaEscrita && falhaEscrita(k)) throw erro('QuotaExceededError');
      const total = [...m.entries()].filter(([x]) => x !== k).reduce((s, [, x]) => s + x.length, 0) + v.length;
      if (total > cota) throw erro('QuotaExceededError');
      m.set(k, String(v));
    },
    removeItem: k => m.delete(k),
  };
}
const carregar = (st, mod = E) => A.carregar(A.criarArmazem(st), mod, curso.legado, AGORA);
const doc = (estado, rev = 1) => JSON.stringify({ formato: A.FORMATO, rev, gravadoEm: AGORA, v1Visto: null, estado });

test('chave inexistente: progresso novo, sem gravar nada', () => {
  const st = storageFalso();
  const r = carregar(st);
  assert.deepEqual([r.origem, r.modo, r.precisaGravar], ['novo', 'normal', false]);
  assert.equal(st.m.size, 0);
});

test('falha de leitura: modo bloqueado, nada é gravado', async () => {
  const st = storageFalso({ [A.CHAVE_V1]: textoV1 }, { falhaLeitura: k => k.startsWith('palacio-ingles') });
  const arm = A.criarArmazem(st);
  const r = A.carregar(arm, E, curso.legado, AGORA);
  assert.deepEqual([r.modo, r.motivo], ['bloqueado', 'leitura']);
  assert.equal((await arm.gravar(E.vazio())).motivo, 'leitura', 'gravar também confere antes');
  assert.equal(st.m.get(A.CHAVE_V1), textoV1);
  assert.ok(!st.m.has(A.CHAVE));
});

test('v1: migra sem nunca escrever na chave v1', async () => {
  const st = storageFalso({ [A.CHAVE_V1]: textoV1 });
  const arm = A.criarArmazem(st);
  const r = A.carregar(arm, E, curso.legado, AGORA);
  assert.deepEqual([r.origem, r.migrou, r.precisaGravar], ['v1', true, true]);
  assert.equal((await arm.gravar(r.estado)).ok, true);
  assert.equal(st.m.get(A.CHAVE_V1), textoV1, 'a chave antiga continua intacta');
  const salvo = JSON.parse(st.m.get(A.CHAVE));
  assert.equal(salvo.formato, A.FORMATO);
  assert.equal(salvo.v1Visto, A.hashTexto(textoV1));
  const r2 = carregar(st);
  assert.equal(r2.origem, 'principal');
  assert.deepEqual(r2.estado, r.estado);
  assert.equal(r2.v1Alterado, null);
});

test('aba da versão anterior grava na chave v1 depois da migração: nada aqui muda e o app sabe', async () => {
  const st = storageFalso({ [A.CHAVE_V1]: textoV1 });
  const arm = A.criarArmazem(st);
  const r = A.carregar(arm, E, curso.legado, AGORA);
  await arm.gravar(r.estado);
  const v1Novo = JSON.parse(textoV1); v1Novo.aulas['5'].status = 'concluido';
  st.m.set(A.CHAVE_V1, JSON.stringify(v1Novo));
  const r2 = carregar(st);
  assert.deepEqual(r2.estado, r.estado);
  assert.ok(r2.v1Alterado && r2.v1Alterado.includes('"concluido"'));
});

test('documento inválido: copia antes, abre a cópia anterior e só então permite sobrescrever', async () => {
  const anterior = JSON.stringify({ ...E.vazio(), aulas: { '5': { status: 'concluido' } } });
  const st = storageFalso({ [A.CHAVE]: '{quebrado', [A.BACKUP_ANTERIOR]: anterior });
  const arm = A.criarArmazem(st);
  const r = A.carregar(arm, E, curso.legado, AGORA);
  assert.deepEqual([r.origem, r.modo], ['backup', 'normal']);
  assert.equal(r.estado.aulas['5'].status, 'concluido');
  const copias = [...st.m.keys()].filter(k => k.startsWith(A.PREFIXO_CORROMPIDO));
  assert.equal(copias.length, 1);
  assert.equal(st.m.get(copias[0]), '{quebrado');
  assert.equal((await arm.gravar(r.estado)).ok, true);
});

test('documento inválido e sem espaço para a cópia: bloqueado, original intacto e oferecido para baixar', async () => {
  const st = storageFalso({ [A.CHAVE]: '{quebrado' }, { falhaEscrita: k => k.startsWith(A.PREFIXO_CORROMPIDO) });
  const arm = A.criarArmazem(st);
  const r = A.carregar(arm, E, curso.legado, AGORA);
  assert.deepEqual([r.modo, r.motivo], ['bloqueado', 'copia']);
  assert.equal(r.brutos[0].texto, '{quebrado');
  assert.equal((await arm.gravar(E.vazio())).motivo, 'ilegivel', 'mesmo chamado por engano, gravar não sobrescreve o que não entende');
  assert.equal(st.m.get(A.CHAVE), '{quebrado');
});

test('documento parcialmente recuperável: itens ruins vão para a quarentena, o resto abre', () => {
  const estado = { ...E.vazio(), aulas: { '1': { status: 'concluido', data: '2026-11-20' }, '2': { status: 'talvez' } },
    eventos: [{ k: 'tentativa', t: 'ontem', q: 'x', ok: true }] };
  const st = storageFalso({ [A.CHAVE]: doc(estado, 4) });
  const r = carregar(st);
  assert.equal(r.modo, 'normal');
  assert.equal(r.precisaGravar, true);
  assert.deepEqual(Object.keys(r.estado.aulas), ['1']);
  assert.ok(r.estado.quarentena.aulas['2'] && r.estado.quarentena.eventos.length === 1);
  assert.equal([...st.m.keys()].filter(k => k.startsWith(A.PREFIXO_CORROMPIDO)).length, 1);
});

test('versão incompatível (mais nova): bloqueado e intocado, nos dois lugares possíveis', () => {
  const futuroV1 = JSON.stringify({ v: 3, aulas: {} });
  const st1 = storageFalso({ [A.CHAVE_V1]: futuroV1 });
  assert.deepEqual([carregar(st1).modo, carregar(st1).motivo], ['bloqueado', 'versao']);
  const st2 = storageFalso({ [A.CHAVE]: JSON.stringify({ formato: 'palacio/3', rev: 9, estado: {} }) });
  assert.deepEqual([carregar(st2).modo, carregar(st2).motivo], ['bloqueado', 'versao']);
});

test('falha de gravação e limite de armazenamento devolvem o motivo', async () => {
  const arm = A.criarArmazem(storageFalso({}, { cota: 50 }));
  const r = arm.gravar({ texto: 'x'.repeat(100) });
  assert.deepEqual([r.ok, r.motivo], [false, 'cota']);
  const arm2 = A.criarArmazem(storageFalso({}, { falhaEscrita: () => true }));
  assert.equal((await arm2.gravar(E.vazio())).motivo, 'cota');
  assert.equal((await A.criarArmazem(null).gravar({})).motivo, 'leitura');
});

test('falha de migração: bloqueado, nada gravado', () => {
  const quebrado = { ...E, migrar() { throw new Error('bug'); } };
  const st = storageFalso({ [A.CHAVE_V1]: textoV1 });
  const r = carregar(st, quebrado);
  assert.deepEqual([r.modo, r.motivo], ['bloqueado', 'migracao']);
  assert.ok(!st.m.has(A.CHAVE));
});

test('duas abas: a segunda gravação sobre uma revisão antiga é recusada e nada se perde', async () => {
  const st = storageFalso();
  const a = A.criarArmazem(st), b = A.criarArmazem(st);
  A.carregar(a, E, curso.legado, AGORA); A.carregar(b, E, curso.legado, AGORA);
  const ea = E.vazio(); ea.aulas['3'] = { status: 'concluido' };
  const eb = E.vazio(); eb.aulas['4'] = { status: 'concluido' };
  assert.equal((await a.gravar(ea)).ok, true);
  const rb = await b.gravar(eb);
  assert.deepEqual([rb.ok, rb.motivo, rb.revAtual], [false, 'obsoleto', 1]);
  assert.ok(JSON.parse(st.m.get(A.CHAVE)).estado.aulas['3']);
  // a aba B adota o salvo e regrava em cima dele
  b.definirRevisao(1);
  const adotado = JSON.parse(st.m.get(A.CHAVE)).estado; adotado.aulas['4'] = { status: 'concluido' };
  assert.equal((await b.gravar(adotado)).rev, 2);
});

test('corrida que o localStorage não impede: mesma revisão gravada por outra aba é detectada', () => {
  // as duas abas leram a revisão 1 antes de verem a gravação uma da outra
  const st = storageFalso();
  const a = A.criarArmazem(st, { id: 'aba-a' }), b = A.criarArmazem(st, { id: 'aba-b' });
  assert.equal(a.gravar({ v: 2, aulas: {} }).rev, 1);
  b.definirRevisao(1);
  assert.equal(a.gravar({ v: 2, aulas: { '3': {} } }).rev, 2);
  const textoA = st.m.get(A.CHAVE);
  st.m.set(A.CHAVE, textoA.replace('"rev":2', '"rev":1'));   // simula B ainda vendo a revisão 1
  b.definirRevisao(1);
  assert.equal(b.gravar({ v: 2, aulas: { '4': {} } }).rev, 2);  // B cobre a gravação de A
  const textoB = st.m.get(A.CHAVE);
  assert.equal(a.analisarMudanca(textoB).tipo, 'coberta', 'A percebe que foi coberta e preserva o que tinha');
  assert.equal(b.analisarMudanca(textoA).tipo, 'coberta', 'B também percebe, quando o aviso de A chegar');
});

test('analisarMudanca: adota revisão mais nova, ignora a própria e lixo', () => {
  const st = storageFalso();
  const a = A.criarArmazem(st, { id: 'aba-a' });
  a.gravar({ v: 2, aulas: {} });
  const propria = st.m.get(A.CHAVE);
  assert.equal(a.analisarMudanca(propria).tipo, 'ignorar');
  const nova = JSON.stringify({ formato: A.FORMATO, rev: 5, autor: 'aba-b', estado: {} });
  assert.equal(a.analisarMudanca(nova).tipo, 'adotar');
  assert.equal(a.analisarMudanca('{lixo').tipo, 'ignorar');
  assert.equal(a.analisarMudanca(null).tipo, 'ignorar');
});

test('cópias nunca se sobrescrevem e podem ser listadas', () => {
  const st = storageFalso();
  let n = 0;
  const arm = A.criarArmazem(st, { sufixo: () => String(++n) });
  arm.guardarCopia(A.PREFIXO_NAO_GRAVADO, 'um');
  arm.guardarCopia(A.PREFIXO_NAO_GRAVADO, 'dois');
  assert.deepEqual(arm.listar(A.PREFIXO_NAO_GRAVADO).map(k => st.m.get(k)), ['um', 'dois']);
});


test('aviso de crescimento vem cedo o bastante para caber um backup do mesmo tamanho (P2/ADR 0009)', () => {
  assert.ok(A.AVISO_TAMANHO * 2 + 500_000 < 5_000_000, 'documento + backup anterior + margem cabem no limite comum');
  const pequeno = A.criarArmazem(storageFalso());
  const e = E.vazio();
  assert.equal(pequeno.gravar(e).grande, false);
  // documento pequeno, mas cópias guardadas já ocupam muito: o total também avisa
  const cheio = storageFalso({ 'palacio-backup-anterior': 'x'.repeat(A.AVISO_TOTAL) });
  const arm = A.criarArmazem(cheio);
  e.eventos = Array.from({ length: 5000 }, (_, i) => ({ id: `e${i + 1}`, k: 'tentativa', t: AGORA, q: 'a001-x1', aula: 1, ctx: 'aula', ok: true }));
  const r = arm.gravar(e);
  assert.ok(r.ok && r.bytes > A.AVISO_TAMANHO / 3 && r.bytes < A.AVISO_TAMANHO);
  assert.equal(r.grande, true);
  e.eventos = Array.from({ length: 16000 }, (_, i) => ({ id: `e${i + 1}`, k: 'tentativa', t: AGORA, q: 'a001-x1', aula: 1, ctx: 'aula', ok: true }));
  const r2 = A.criarArmazem(storageFalso()).gravar(e);
  assert.ok(r2.bytes > A.AVISO_TAMANHO && r2.grande, 'só o documento já passou do aviso');
});
