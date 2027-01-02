const test = require('node:test'), assert = require('node:assert/strict');
const A = require('../../assets/core/acervo.js'), E = require('../../assets/core/estado.js');
const curso = require('../../data/curso.json'), fala = require('../../data/fala.json');
const itens = A.catalogo(curso, fala, E.vazio(), new Set([1]));

test('acervo cobre as quatro fontes, sem colisão de rotas, inclusive sem dados de voz', () => {
  const base = A.catalogo(curso, null, E.vazio(), new Set());
  assert.equal(base.length, curso.aulas.length + curso.conectada.length);
  assert.equal(itens.length, base.length + fala.conversas.length + fala.sons.length);
  assert.ok(A.valido({ ...A.vazio(), favoritos: itens.map(x => x.id) }));
});

test('termos fora de ordem, acentos, tipo e situação combinados', () => {
  const buscar = (q, tipo, modo) => A.filtrar(itens, A.vazio(), { q, tipo, modo }).map(x => x.id);
  assert.deepEqual(buscar('síMple   Present', 'Aula', 'erros'), ['aula-1']);
  assert.ok(buscar('rotinas habitos', 'Aula').includes('aula-58'));
  assert.ok(buscar('Emma', 'Conversa').includes('falar-conversa-1'));
  assert.deepEqual(buscar('', 'Som', 'erros'), []);
});

test('recentes têm limite, sem duplicação, e favoritos vão para o backup', () => {
  const s = E.vazio(), a = s.acervo = A.vazio();
  for (let i = 1; i <= 31; i++) A.abrir(a, 'aula-' + i);
  A.abrir(a, 'aula-2');
  assert.equal(a.recentes.length, 30);
  assert.ok(!a.recentes.includes('aula-1'));
  assert.deepEqual(A.filtrar(itens, a, { q: '', modo: 'recentes' }).map(x => x.id), a.recentes);
  A.favoritar(a, 'aula-1');
  assert.deepEqual(E.validarCompleto(JSON.parse(JSON.stringify(s))), []);
  assert.deepEqual(A.filtrar(itens, a, { q: '', modo: 'favoritos' }).map(x => x.id), ['aula-1']);
  A.favoritar(a, 'aula-1');
  assert.deepEqual(a.favoritos, []);
  a.recentes.push('javascript:alert(1)');
  assert.ok(E.validarCompleto(s).includes('acervo inválido'));
  assert.equal(A.valido({ ...A.vazio(), favoritos: ['aula-1', 'aula-1'] }), false);
});

test('todas as referências têm tema e indexam regras e vocabulário nas duas línguas', () => {
  const H = require('../../assets/core/habilidades.js');
  for (const aula of curso.aulas) {
    const item = itens.find(x => x.id === 'aula-' + aula.id);
    const termos = [H.tema(aula.id), ...aula.regra.flat(), ...aula.exemplos, ...aula.exemplos_pt,
      ...aula.pronuncia.flatMap(x => [x.en, x.pt])];
    for (const t of termos) assert.ok(t && item.busca.includes(A.norm(t)), aula.id + ' · ' + t);
  }
});
