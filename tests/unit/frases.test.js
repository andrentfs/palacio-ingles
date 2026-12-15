// Frases do aluno na revisão (ADR 0031): elegibilidade, lacuna e vaga no cartão.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Fr = require('../../assets/core/frases.js');
const R = require('../../assets/core/revisao.js');
const E = require('../../assets/core/estado.js');

const RAIZ = path.resolve(__dirname, '../..');
const curso = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/curso.json'), 'utf8'));
const aula1 = curso.aulas.find(a => a.id === 1);
// horários locais: o intervalo conta dias de calendário do aparelho (o teste vale em qualquer fuso)
const OK = { frase: "He doesn't study every day", veredito: 'correta', correcoes: [{ t: new Date(2026, 11, 10, 12).toISOString(), origem: 'local', motivo: 'ok', assistida: false }] };
const em = (d, h = 12) => new Date(2026, 11, d, h);

test('a palavra escondida é a primeira da frase que aparece na regra da aula', () => {
  assert.equal(Fr.palavraAlvo("He doesn't study every day", aula1), "doesn't");
  assert.equal(Fr.palavraAlvo('She teaches English at night', aula1), 'teaches');
});

test('sem palavra da regra, escolhe a mais longa que sirva; frase curta demais não vira lacuna', () => {
  assert.equal(Fr.palavraAlvo('My brother plays football every Sunday', { regra: [], exemplos: [] }), 'football');
  assert.equal(Fr.palavraAlvo('I am here', aula1), null);                 // 3 palavras: curta demais
  assert.equal(Fr.palavraAlvo('He is a it', { regra: [], exemplos: [] }), null);
});

test('mascarar troca só a palavra inteira, mantendo maiúsculas e o resto', () => {
  assert.equal(Fr.mascarar("He doesn't study every day", "doesn't"), 'He ___ study every day');
  assert.equal(Fr.mascarar('He studies. Study hard', 'study'), 'He studies. ___ hard');
  assert.equal(Fr.mascarar('She works', 'work'), null);                  // "work" não é palavra inteira em "works"
  assert.equal(Fr.mascarar('He doesn’t go', "doesn't"), 'He ___ go');    // apóstrofo tipográfico
});

test('só uma frase aprovada e sem ajuda gera exercício', () => {
  assert.ok(Fr.exercicio(aula1, OK));
  const sem = v => Fr.exercicio(aula1, { ...OK, ...v });
  assert.equal(sem({ veredito: 'pouco_natural' }), null);
  assert.equal(sem({ veredito: 'incorreta' }), null);
  assert.equal(sem({ veredito: '' }), null);
  assert.equal(sem({ veredito: 'nao_avaliada' }), null);
  assert.equal(sem({ frase: '   ' }), null);
  assert.equal(sem({ correcoes: [] }), null);
  assert.equal(sem({ correcoes: [{ ...OK.correcoes[0], assistida: true }] }), null);
  assert.equal(sem({ correcoes: [{ ...OK.correcoes[0], motivo: 'rever' }] }), null);
  assert.equal(Fr.exercicio(aula1, undefined), null);
});

test('o exercício é uma lacuna comum, com a frase do aluno na explicação e versão pelo texto', () => {
  const ex = Fr.exercicio(aula1, OK);
  assert.equal(ex.tipo, 'lacuna');
  assert.equal(ex.frase, 'He ___ study every day');
  assert.deepEqual(ex.resposta, ["doesn't"]);
  assert.match(ex.explica, /He doesn't study every day/);
  assert.ok(Number.isInteger(ex.v) && ex.v > 0);
  assert.notEqual(Fr.exercicio(aula1, { ...OK, frase: "She doesn't study every day" }).v, ex.v);
});

test('intervalo mínimo: antes de 3 dias de calendário a frase não volta', () => {
  assert.equal(Fr.elegivel(aula1, OK, em(11)), false);
  assert.equal(Fr.elegivel(aula1, OK, em(12)), false);
  assert.equal(Fr.elegivel(aula1, OK, em(13, 0)), true);   // dia 10 → dia 13: 3 dias
  assert.equal(Fr.elegivel(aula1, OK, em(20)), true);
  assert.equal(Fr.elegivel(aula1, { ...OK, veredito: 'incorreta' }, em(20)), false);
});

test('referência virtual: F:<aula>', () => {
  assert.equal(Fr.ref(7), 'F:7');
  assert.equal(Fr.aulaDe('F:7'), 7);
  assert.equal(Fr.aulaDe('C:7'), null);
  assert.equal(Fr.aulaDe('F:x'), null);
  assert.equal(Fr.aulaDe(undefined), null);
});

test('na revisão a frase ocupa uma das vagas do cartão, sem criar vaga extra', () => {
  const e = E.vazio();
  const normal = R.escolherQuestoes(aula1, e);
  assert.equal(normal.length, R.QUESTOES_POR_CARTAO);
  const com = R.escolherQuestoes(aula1, e, { extra: 'F:1' });
  assert.equal(com.length, R.QUESTOES_POR_CARTAO);
  assert.ok(com.includes('F:1'));
  assert.deepEqual(com.filter(x => x !== 'F:1'), normal.slice(0, R.QUESTOES_POR_CARTAO - 1));
  assert.deepEqual(R.escolherQuestoes(aula1, e, { extra: 'F:1' }), com);          // determinístico
  const poucas = R.escolherQuestoes({ ...aula1, exercicios: aula1.exercicios.slice(0, 1), paradas: [] }, e, { extra: 'F:1' });
  assert.deepEqual(poucas.length, 2);                                              // havia espaço: entra além da única questão
});
