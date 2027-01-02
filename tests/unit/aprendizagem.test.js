'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../../assets/core/aprendizagem');
const E = require('../../assets/core/estado');
const IA = require('../../assets/core/avaliacoes');
const curso = require('../../data/curso.json');
const modelo = require('../fixtures/avaliacao-ia.json');
const agora = new Date(2026, 11, 11, 15);
const instante = (dia, hora = 10) => new Date(2026, 11, dia, hora).toISOString();
const tentativa = (t, extra) => ({ k: 'tentativa', q: 'a001-x8', v: 1, aula: 1, t, ok: false, ...extra });

function comIA(estado, id, dia) {
  const raw = structuredClone(modelo);
  raw.sessao.id = id;
  raw.dificuldades = [{ aula: 1, descricao: 'Distinguir do e does.' }, { aula: 1, descricao: 'Escolha entre do e does' }];
  raw.recuperacoes = [{ aula: 1, descricao: 'Usou does após orientação.' }];
  raw.exercicios.push({ ordem: 3, aula: 1, resultado: 'nao_avaliado' });
  const v = IA.validar(raw, { curso, agora: instante(dia) });
  assert.ok(v.ok, v.erros.join(' '));
  return IA.incorporar(estado, v, instante(dia)).estado;
}

test('vazio não equivale a desempenho zero e não cria aulas', () => {
  const e = E.vazio(), copia = structuredClone(e);
  const m = A.analisar(e, curso, agora);
  assert.equal(A.taxa(m.app), null);
  assert.equal(m.aulas.length, 0);
  assert.deepEqual(e, copia);
});

test('sete dias locais, ajuda, contestação, pulo e versões seguem a prática', () => {
  const e = E.vazio();
  e.eventos = [tentativa(instante(4, 23)), tentativa(instante(5, 0)), tentativa(instante(6), { ok: true, assist: true }),
    tentativa(instante(7), { contestada: true }), tentativa(instante(8), { v: 9 }),
    tentativa(instante(9), { k: 'pulou', motivo: 'sem-voz' }), tentativa(instante(10), { k: 'pulou', q: 'a001-x9' }),
    tentativa(instante(11, 16)), tentativa(instante(10), { q: 'desconhecida' })];
  const m = A.analisar(e, curso, agora, 7);
  assert.deepEqual(m.app, { independentes: 1, assistidos: 1, erros: 2, naoAvaliados: 0 });
  assert.equal(A.taxa(m.app), 25);
  assert.equal(m.atividade.length, 4);
  assert.equal(m.habilidades[0].nome, 'Do e does');
  assert.equal(m.habilidades[0].recuperadas, 1);
  assert.equal(m.habilidades[0].abertas, 1);
  assert.equal(A.analisar(e, curso, agora, 0).app.erros, 3);
});

test('não inferir recuperação quando duas respostas têm ordem incerta', () => {
  const e = E.vazio();
  e.eventos = [tentativa(instante(9)), tentativa(instante(9), { ok: true })];
  const h = A.analisar(e, curso, agora).habilidades[0];
  assert.equal(h.recuperadas, 0);
  assert.equal(h.abertas, 0);
});

test('sessões de IA têm denominador próprio, recorrência por sessão e exclusão imediata', () => {
  const e = comIA(comIA(E.vazio(), 'ia-aaaaaaaaaaaa', 1), 'ia-bbbbbbbbbbbb', 10);
  e.eventos = [tentativa(instante(9))];
  e.fsrs.cartoes['1'] = { pendente: true, desde: '2026-12-10' };
  e.fsrs.revlog = [{ t: instante(9), aula: 1 }];
  const copia = structuredClone(e);
  const m = A.analisar(e, curso, agora, 30);
  assert.equal(A.taxa(m.ia), 50);
  assert.equal(m.ia.naoAvaliados, 2);
  assert.equal(A.taxa(m.app), 0);
  assert.equal(m.sessoes[0].id, 'ia-bbbbbbbbbbbb');
  assert.equal(m.resumo.disponiveis, 1);
  assert.equal(m.revisoes, 1);
  assert.equal(m.externas.find(h => h.nome === 'Do e does').dificuldades, 2);
  assert.equal(m.externas.find(h => h.nome === 'Do e does').recuperacoes, 2);
  assert.equal(A.analisar(e, curso, agora, 7).sessoes.length, 1);
  const sem = IA.excluir(e, 'ia-bbbbbbbbbbbb').estado;
  assert.equal(A.analisar(sem, curso, agora, 7).externas.length, 0);
  assert.deepEqual(e, copia);
});

test('as categorias vêm de pistas no relato, sem interpretar respostas ou elogios', () => {
  const grupos = evidencia => A.classificarErro({ resultado: 'erro', evidencia }).map(x => x.grupo);
  assert.deepEqual(grupos('Verbo base correto, mas auxiliar escrito incorretamente.'), ['Ortografia']);
  assert.deepEqual(grupos('Erro de interpretação do enunciado.'), ['Interpretação']);
  assert.deepEqual(grupos('Erro de vocabulário.'), ['Vocabulário']);
  assert.deepEqual(grupos('Verbo base correto.'), []);
  assert.deepEqual(grupos('Sem detalhes.'), []);
  assert.deepEqual(A.classificarErro({ resultado: 'erro', resposta: 'do does' }), []);
});

test('relatório sintético: 1 de 8, quatro categorias, sem falsa recorrência', () => {
  const raw = require('../fixtures/avaliacao-habilidades.json');
  const v = IA.validar(raw, { curso, agora: instante(10) });
  assert.ok(v.ok, v.erros.join(' '));
  const e = IA.incorporar(E.vazio(), v, instante(10)).estado;
  const m = A.analisar(e, curso, agora);
  assert.equal(A.taxa(m.ia), 12.5);
  assert.equal(m.ia.erros, 7);
  assert.deepEqual(new Set(m.externas.map(h => h.grupo)), new Set(['Gramática', 'Ortografia', 'Vocabulário', 'Interpretação']));
  assert.ok(m.externas.every(h => h.dificuldades <= 1));
  assert.equal(m.resumo.total, 0);
  assert.equal(A.avaliados(m.app), 0);
});

test('F6: no mapa externo o diagnóstico v2 prevalece sobre as palavras da evidência', () => {
  const doc = require('../fixtures/avaliacao-ia-v2.json');
  const v = IA.validar(doc, { curso, agora: agora.toISOString() });
  assert.equal(v.ok, true, v.erros.join());
  const r = IA.montarRegistro(v, agora.toISOString());
  const erro = r.dados.exercicios[0];
  erro.evidencia = 'Ortografia incorreta.';
  assert.deepEqual(A.classificarErro(erro), [{ grupo:'Gramática', nome:'Do e does' }]);
  r.dados.exercicios.push({ ...erro, ordem: 2 }, { ...erro, ordem: 3, tipoErro: 'Interpretação' });
  const temas = A.mapaExterno([r]);
  assert.deepEqual(temas.map(x => [x.grupo, x.dificuldades]), [['Gramática', 1], ['Interpretação', 1]]);
});

test('mensal separa ajuda, zero e ausência na virada do ano sem expor textos', () => {
  const s = E.vazio(), jan = new Date(2027, 0, 1, 12);
  s.eventos.push(tentativa(instante(31), { ctx: 'aula', n: 1 }),
    tentativa(instante(31), { ctx: 'aula', n: 2, ok: true }),
    tentativa(jan.toISOString(), { ctx: 'treino', n: 1, assist: true, ok: true }));
  s.diario = { v: 1, itens: { '2026-12-31': { aula: 1, original: 'SEGREDO' } } };
  const m = A.mensal(s, jan);
  assert.deepEqual(m.meses, ['2026-12', '2027-01']);
  assert.match(m.resumo, /Aula · 0\/1 . —/);
  assert.match(m.resumo, /Com ajuda · — . 1\/1/);
  assert.ok(!m.resumo.includes('SEGREDO'));
});

test('cada aula tem um único tema e o mapa agrupa aulas relacionadas', () => {
  const H = require('../../assets/core/habilidades');
  const ids = H.grupos.flatMap(([, ...aulas]) => aulas).sort((a, b) => a - b);
  assert.deepEqual(ids, curso.aulas.map(a => a.id));
  const e = E.vazio();
  for (const id of [19, 58]) {
    const x = curso.aulas[id - 1].exercicios[0];
    e.eventos.push(tentativa(instante(8), { id: 'e' + id, aula: id, q: x.id, v: x.v, n: 1, ctx: 'aula' }));
  }
  const h = A.analisar(e, curso, agora).habilidades[0];
  assert.equal(h.nome, 'Falar de hábitos e rotinas');
  assert.deepEqual(h.aulas, [19, 58]);
});

test('pendências por tema contam aulas distintas e acompanham o período e a recuperação', () => {
  const e = E.vazio();
  function registrar(id, dia, ok) {
    const x = curso.aulas[id - 1].exercicios[0];
    e.eventos.push(tentativa(instante(dia), { aula: id, q: x.id, v: x.v, ok, n: 1, ctx: 'aula', id: 'e' + (e.eventos.length + 1) }));
  }
  const pendentes = periodo => A.analisar(e, curso, agora, periodo).habilidades[0].pendentes;
  registrar(19, 1, false);
  registrar(19, 2, false);
  assert.deepEqual(pendentes(), [19]);
  registrar(58, 8, false);
  assert.deepEqual(pendentes(), [19, 58]);
  assert.deepEqual(pendentes(7), [58]);
  registrar(58, 10, true);
  assert.deepEqual(pendentes(), [19]);
});

test('o foco exige dois erros distintos ainda praticáveis e sai após recuperação', () => {
  const e = E.vazio(), fila = [{ref:'a001-x8'}, {ref:'a001-x9'}];
  const foco = () => A.recomendar(A.analisar(e, curso, agora).habilidades, fila);
  assert.equal(foco(), null);
  e.eventos.push(tentativa(instante(1)),tentativa(instante(2)));
  assert.equal(foco(), null);
  e.eventos.push(tentativa(instante(3), { q:'a001-x9', k:'pulou' }));
  assert.equal(foco(), null);
  e.eventos.push(tentativa(instante(4), { q:'a001-x9' }));
  assert.equal(foco().nome, 'Do e does');
  assert.equal(A.recomendar(A.analisar(e, curso, agora).habilidades, fila.slice(1)), null);
  e.eventos.push(tentativa(instante(5), { ok:true }));
  assert.equal(foco(), null);
});
