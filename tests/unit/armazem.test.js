// Persistência: backup, migração ao carregar, falhas de escrita e recuperação.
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

function storageFalso(inicial = {}, { cota = Infinity, falhaEm = null } = {}) {
  const m = new Map(Object.entries(inicial));
  return {
    m,
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem(k, v) {
      if (falhaEm && falhaEm(k)) { const e = new Error('cheio'); e.name = 'QuotaExceededError'; throw e; }
      const total = [...m.entries()].filter(([x]) => x !== k).reduce((s, [, x]) => s + x.length, 0) + v.length;
      if (total > cota) { const e = new Error('cheio'); e.name = 'QuotaExceededError'; throw e; }
      m.set(k, String(v));
    },
    removeItem: k => m.delete(k),
  };
}

test('primeiro acesso: estado vazio v2', () => {
  const r = A.carregar(A.criarArmazem(storageFalso()), E, curso.legado, AGORA);
  assert.equal(r.origem, 'novo');
  assert.equal(r.estado.v, 2);
});

test('v1: guarda o texto original no backup antes de migrar, uma vez só', () => {
  const st = storageFalso({ [A.CHAVE]: textoV1 });
  const arm = A.criarArmazem(st);
  const r = A.carregar(arm, E, curso.legado, AGORA);
  assert.equal(r.migrou, true);
  assert.equal(r.gravarBloqueado, null);
  assert.equal(st.getItem(A.BACKUP_V1), textoV1);
  assert.equal(arm.gravar(r.estado).ok, true);
  // segundo carregamento: já é v2, o backup v1 continua intacto
  const r2 = A.carregar(arm, E, curso.legado, '2026-12-07T10:00:00.000Z');
  assert.equal(r2.migrou, false);
  assert.deepEqual(r2.estado, r.estado);
  assert.equal(st.getItem(A.BACKUP_V1), textoV1);
});

test('backup v1 não é sobrescrito se uma v1 diferente aparecer depois (ex.: importada)', () => {
  const st = storageFalso({ [A.CHAVE]: textoV1, [A.BACKUP_V1]: '{"aulas":{}}' });
  A.carregar(A.criarArmazem(st), E, curso.legado, AGORA);
  assert.equal(st.getItem(A.BACKUP_V1), '{"aulas":{}}');
});

test('sem espaço para o backup v1: migra em memória mas proíbe gravar por cima', () => {
  const st = storageFalso({ [A.CHAVE]: textoV1 }, { falhaEm: k => k === A.BACKUP_V1 });
  const r = A.carregar(A.criarArmazem(st), E, curso.legado, AGORA);
  assert.equal(r.gravarBloqueado, 'backup');
  assert.equal(st.getItem(A.CHAVE), textoV1, 'o original não pode ter sido tocado');
  assert.ok(r.avisos.some(a => /exporte/.test(a)));
});

test('gravar com o armazenamento cheio devolve o motivo, sem lançar erro', () => {
  const st = storageFalso({}, { cota: 50 });
  const arm = A.criarArmazem(st);
  const r = arm.gravar({ texto: 'x'.repeat(100) });
  assert.deepEqual([r.ok, r.motivo], [false, 'cota']);
});

test('armazenamento indisponível (modo privado, bloqueado): gravar informa', () => {
  assert.equal(A.criarArmazem(null).gravar({}).motivo, 'indisponivel');
  const arm = A.criarArmazem({ getItem() { throw new Error('x'); }, setItem() { const e = new Error('n'); e.name = 'SecurityError'; throw e; }, removeItem() {} });
  assert.equal(arm.lerBruto(), null);
  assert.equal(arm.gravar({}).motivo, 'indisponivel');
});

test('principal ilegível: guarda o texto e restaura a cópia anterior', () => {
  const anterior = JSON.stringify({ ...E.vazio(), aulas: { '5': { status: 'concluido' } } });
  const st = storageFalso({ [A.CHAVE]: '{quebrado', [A.BACKUP_ANTERIOR]: anterior });
  const r = A.carregar(A.criarArmazem(st), E, curso.legado, AGORA);
  assert.equal(r.origem, 'backup');
  assert.equal(r.estado.aulas['5'].status, 'concluido');
  assert.equal(st.getItem(A.CORROMPIDO), '{quebrado');
});

test('principal ilegível e sem cópia: começa vazio, mas não descarta o texto', () => {
  const st = storageFalso({ [A.CHAVE]: 'lixo' });
  const r = A.carregar(A.criarArmazem(st), E, curso.legado, AGORA);
  assert.equal(r.origem, 'vazio-apos-falha');
  assert.equal(st.getItem(A.CORROMPIDO), 'lixo');
  assert.ok(r.avisos.length);
});

test('falha na migração: devolve o progresso como estava e bloqueia a gravação', () => {
  const quebrado = { ...E, migrar() { throw new Error('bug'); } };
  const st = storageFalso({ [A.CHAVE]: textoV1 });
  const r = A.carregar(A.criarArmazem(st), quebrado, curso.legado, AGORA);
  assert.equal(r.gravarBloqueado, 'migracao');
  assert.deepEqual(r.estado, JSON.parse(textoV1));
  assert.equal(st.getItem(A.CHAVE), textoV1);
});
