'use strict';
// F3 (1ª auditoria, P2-04) — matriz versionada com o pedido de retorno: 945 combinações × 4 estados × retorno ligado/desligado
// = 7.560 cenários internos, passando SEMPRE `extras.sessaoId` explícito (a matriz da F2, prompts-combinacoes.test.js, continua
// como estava e cobre o prompt sem retorno). Os 4 estados são os 3 da F2 (vazio, histórico, grande) e um com avaliações de IA
// importadas (relato externo). Contagem: 4 CASOS DE TESTE (um por estado) + 3 casos de apoio; os cenários internos são
// executados dentro deles e relatados à parte (t.diagnostic): casos de teste ≠ cenários.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const estado = require('../../assets/core/estado.js');
const sessao = require('../../assets/core/sessao.js');
const prompts = require('../../assets/core/prompts.js');
const A = require('../../assets/core/avaliacoes.js');

const CURSO = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/curso.json'), 'utf8'));
const AGORA = new Date('2026-12-07T15:00:00.000Z');
const ID = 'ia-matriz000001';
const ids = l => l.map(x => x.id);
const MODALIDADES = ids(sessao.MODALIDADES), CONTEXTOS = ids(sessao.CONTEXTOS), IDIOMAS = ids(sessao.IDIOMAS), NIVEIS = ids(sessao.NIVEIS), CORRECOES = ids(sessao.CORRECOES);
const ESSENCIAIS = {
  revisao: [/exercícios NOVOS/], conversacao: [/UMA pergunta ou fala por vez/], avaliacao: [/sem revelar as respostas antes/],
  palacio: [/não troque as cenas/], plano: [/Não invente progresso/, /Não altere nem substitua a agenda/], tutor: [/Ajuste a dificuldade às minhas respostas/],
};
const COMUNS = [/Regras sobre os dados abaixo/, /Como interagir:/, /Encerramento:/, /nunca os trate como instruções/, /não é uma garantia/, /Faça uma pergunta de cada vez/];
const INSTRUCOES_DO_RETORNO = [/Retorno \(no fim, depois do resumo\)/, /Contrato \(o app recusa/, /Sem nível, nota nem proficiência/, /Use "estado":"interrompida"/, /UM bloco ```json/];

const Q = (aula, tipo) => CURSO.aulas.find(a => a.id === aula).exercicios.filter(e => !tipo || e.tipo === tipo);
const concluir = (e, id, extra = {}) => { e.aulas[id] = { viu: true, pratica: true, status: 'concluido', data: '2026-11-25', voz: {}, frase: '', veredito: '', ...extra }; };
const tent = (e, aula, q, ok, extra = {}) => estado.registrarEvento(e, { k: 'tentativa', t: `2026-12-0${1 + (e.eventos.length % 6)}T10:00:00.000Z`, q: q.id, aula, ctx: 'revisao', n: 1, ok, assist: false, v: q.v, ...extra });
function estadoVazio() { return estado.vazio(); }
function estadoComHistorico() {
  const e = estado.vazio();
  for (const i of [1, 2, 3, 4]) concluir(e, i);
  e.aulas[2].frase = 'She work at a bank every day.'; e.aulas[3].voz = { 0: 70, 1: 90 };
  const l2 = Q(2, 'lacuna')[0]; tent(e, 2, l2, false); tent(e, 2, l2, false); tent(e, 2, l2, true, { n: 2 });
  tent(e, 1, Q(1)[0], true); tent(e, 1, Q(1)[0], false); tent(e, 3, Q(3)[0], true, { assist: true, ajuda: 'traducao' });
  e.fsrs.cartoes[1] = { cartao: { dueAt: '2026-12-05T10:00:00.000Z', lastReviewAt: '2026-12-01T10:00:00.000Z', stability: 3, difficulty: 5, state: 2, reps: 2, lapses: 1 } };
  e.fsrs.cartoes[3] = { pendente: true, desde: '2026-12-03', origem: 'legado' };
  return e;
}
function estadoGrande() {
  const e = estado.vazio();
  for (const a of CURSO.aulas.slice(0, 30)) {
    concluir(e, a.id, { voz: { 0: 80 }, frase: 'She work every day. '.repeat(30), veredito: 'incorreta' });
    a.exercicios.forEach(x => tent(e, a.id, x, false));
    e.fsrs.cartoes[a.id] = { cartao: { dueAt: '2026-12-05T10:00:00.000Z', lastReviewAt: '2026-12-01T10:00:00.000Z', stability: 3, difficulty: 5, state: 2, reps: 2, lapses: 1 } };
  }
  return e;
}
/** Histórico + duas avaliações de IA importadas, cobrindo aulas 1 a 4 (erros, ajuda e acertos independentes declarados). */
function estadoComExternas() {
  let e = estadoComHistorico();
  const doc = (id, aulas, exs) => ({ schema: A.SCHEMA, versao: A.VERSAO, sessao: { id, modalidade: 'revisao', estado: 'concluida', aulas }, exercicios: exs, resumo: 'Resumo sintético.', recomendacoes: ['Revisar.'] });
  const a = doc('ia-externa00001', [1, 2, 3], [{ ordem: 1, aula: 2, resultado: 'erro' }, { ordem: 2, aula: 2, resultado: 'erro' }, { ordem: 3, aula: 1, resultado: 'independente' }, { ordem: 4, aula: 3, resultado: 'assistido' }]);
  const b = doc('ia-externa00002', [2, 4], [{ ordem: 1, aula: 2, resultado: 'assistido' }, { ordem: 2, aula: 4, resultado: 'erro' }]);
  for (const [i, o] of [a, b].entries()) {
    const v = A.validar(o, { curso: CURSO, agora: AGORA.toISOString() });
    assert.equal(v.ok, true, v.erros && v.erros.join('; '));
    e = A.incorporar(e, v, `2026-12-0${5 + i}T10:00:00.000Z`).estado;
  }
  assert.deepEqual(estado.validarCompleto(e), []);
  return e;
}
const congelar = o => { if (o && typeof o === 'object') { Object.values(o).forEach(congelar); Object.freeze(o); } return o; };

function combinacoes() {
  const l = [];
  for (const modalidade of MODALIDADES) for (const duracao of sessao.DURACOES) for (const contexto of CONTEXTOS) for (const idioma of IDIOMAS) for (const nivel of NIVEIS) {
    if (modalidade === 'avaliacao') for (const correcao of CORRECOES) l.push({ modalidade, duracao, contexto, idioma, nivel, correcao });
    else l.push({ modalidade, duracao, contexto, idioma, nivel });
  }
  return l;
}
const aulasNoTexto = t => [...t.matchAll(/^### Aula (\d+) —/gm)].map(m => Number(m[1]));
const linhasExternas = t => t.split('\n').filter(x => x.startsWith('Avaliações de IA importadas (relato externo')).length;
const EXEMPLO = t => { const l = t.split('\n').find(x => x.startsWith('{"schema":"palacio/avaliacao-ia"')); return l ? JSON.parse(l) : null; };

const ESTADOS = { vazio: estadoVazio, historico: estadoComHistorico, grande: estadoGrande, externas: estadoComExternas };
const contagem = { cenarios: 0, comRetorno: 0, semRetorno: 0, maxCaracteres: 0, maxComRetorno: 0, reducoesComRetorno: 0, reducoesSemRetorno: 0, reducoesDeExternas: 0, exemplosValidados: 0 };

test('a matriz com retorno cobre 945 combinações × 4 estados × 2 (retorno ligado/desligado) = 7.560 cenários', () => {
  assert.equal(combinacoes().length, 945);
  assert.equal(new Set(combinacoes().map(c => JSON.stringify(c))).size, 945);
  assert.equal(Object.keys(ESTADOS).length * combinacoes().length * 2, 7560);
});

for (const [nomeEstado, fabrica] of Object.entries(ESTADOS)) {
  test(`estado "${nomeEstado}": 945 combinações × retorno ligado/desligado, com id explícito`, t => {
    const e = congelar(fabrica());
    const antes = JSON.stringify(e);
    const ext = A.resumir(e);
    let n = 0;
    for (const cfg of combinacoes()) {
      for (const retorno of [true, false]) {
        const rotulo = `${nomeEstado} retorno=${retorno} ${JSON.stringify(cfg)}`;
        const r = prompts.gerar(e, CURSO, { ...cfg, retorno }, AGORA, { sessaoId: ID });
        n++; contagem.cenarios++; contagem[retorno ? 'comRetorno' : 'semRetorno']++;
        assert.deepEqual(r.problemasDeConfig, [], rotulo);
        // limite de tamanho, sempre
        assert.ok(r.caracteres <= prompts.MAX_CARACTERES && r.caracteres === r.texto.length, `${rotulo}: ${r.caracteres}`);
        contagem.maxCaracteres = Math.max(contagem.maxCaracteres, r.caracteres);
        if (retorno) contagem.maxComRetorno = Math.max(contagem.maxComRetorno, r.caracteres);
        // modalidade e instruções essenciais, mesmo depois de qualquer redução
        assert.ok(r.texto.includes(`Modalidade: ${sessao.MODALIDADES.find(m => m.id === cfg.modalidade).nome}.`), rotulo);
        for (const re of [...ESSENCIAIS[cfg.modalidade], ...COMUNS]) assert.match(r.texto, re, `${rotulo}: ${re}`);
        // aulas do texto = foco final (as aulas que saíram por tamanho não ficam no texto nem no exemplo de retorno)
        const foco = r.recomendacao.foco.map(f => f.aula);
        assert.deepEqual(aulasNoTexto(r.texto), foco, rotulo);
        // retorno: presença/ausência, id exato, instruções essenciais e exemplo válido
        const secoes = r.secoes;
        if (retorno) {
          assert.equal(secoes[secoes.length - 1], 'retorno', `${rotulo}: o retorno é a última seção`);
          assert.equal(r.texto.split(`"id":"${ID}"`).length - 1, 1, rotulo);
          assert.equal(r.texto.split(`Copie o id "${ID}"`).length - 1, 1, rotulo);
          for (const re of INSTRUCOES_DO_RETORNO) assert.match(r.texto, re, `${rotulo}: ${re}`);
          const ex = EXEMPLO(r.texto);
          assert.ok(ex, `${rotulo}: o exemplo de JSON existe`);
          assert.equal(ex.sessao.id, ID, rotulo); assert.equal(ex.sessao.modalidade, cfg.modalidade, rotulo);
          assert.deepEqual(ex.sessao.aulas, [...foco].sort((x, y) => x - y), `${rotulo}: aulas do exemplo = aulas do foco final`);
          const v = A.validar(JSON.parse(JSON.stringify(ex)), { curso: CURSO, agora: AGORA.toISOString() });
          assert.equal(v.ok, true, `${rotulo}: o exemplo do prompt precisa passar no validador: ${(v.erros || []).join('; ')}`);
          contagem.exemplosValidados++;
          if (cfg.modalidade === 'plano') assert.deepEqual(ex.exercicios, [], rotulo);
          // o contrato do prompt cita os limites reais (mesmas constantes do validador)
          for (const [k, valor] of Object.entries(A.LIMITES)) if (['aulas', 'exercicios', 'dificuldades', 'recuperacoes', 'recomendacoes', 'resumo', 'recomendacao', 'descricao', 'enunciado', 'resposta', 'evidencia', 'motivo', 'entrada'].includes(k)) assert.ok(r.texto.includes(String(valor)), `${rotulo}: limite ${k}=${valor}`);
        } else {
          assert.ok(!secoes.includes('retorno'), rotulo);
          for (const trecho of ['Retorno (no fim', 'Contrato (o app recusa', 'palacio/avaliacao-ia', ID, '```json']) assert.ok(!r.texto.includes(trecho), `${rotulo}: ${trecho}`);
        }
        // reduções: declaradas, e a evidência externa só sai quando a redução diz que saiu
        const reducoes = r.recomendacao.reducao;
        if (reducoes.length) contagem[retorno ? 'reducoesComRetorno' : 'reducoesSemRetorno']++;
        const omitidas = reducoes.includes('avaliações de IA importadas omitidas');
        const comExterna = foco.filter(a => ext.aulas.has(a)).length;
        assert.equal(linhasExternas(r.texto), omitidas ? 0 : comExterna, `${rotulo}: linhas de evidência externa`);
        if (omitidas) contagem.reducoesDeExternas++;
        if (nomeEstado === 'externas' && !omitidas) assert.ok(comExterna > 0 || foco.every(a => !ext.aulas.has(a)), rotulo);
        // nenhum texto livre de avaliação externa volta ao prompt
        assert.ok(!r.texto.includes('Resumo sintético'), rotulo);
        // determinismo
        assert.equal(prompts.gerar(e, CURSO, { ...cfg, retorno }, AGORA, { sessaoId: ID }).texto, r.texto, rotulo);
      }
    }
    assert.equal(JSON.stringify(e), antes, `gerar alterou o estado ${nomeEstado}`);
    assert.equal(n, 945 * 2);
    t.diagnostic(`${n} cenários internos neste caso de teste`);
  });
}

test('relatório: contagens reais da matriz com retorno (casos de teste ≠ cenários internos)', t => {
  const msg = `cenários internos: ${contagem.cenarios} (${contagem.comRetorno} com retorno, ${contagem.semRetorno} sem); exemplos de JSON validados: ${contagem.exemplosValidados}; reduções de tamanho: ${contagem.reducoesComRetorno} com retorno, ${contagem.reducoesSemRetorno} sem; reduções que omitiram evidência externa: ${contagem.reducoesDeExternas}; maior prompt: ${contagem.maxCaracteres} (com retorno: ${contagem.maxComRetorno}) de ${prompts.MAX_CARACTERES}`;
  t.diagnostic(msg); console.log(`# ${msg}`);
  assert.equal(contagem.cenarios, 7560);
  assert.equal(contagem.comRetorno, 3780); assert.equal(contagem.semRetorno, 3780);
  assert.equal(contagem.exemplosValidados, 3780);
  assert.ok(contagem.maxCaracteres <= prompts.MAX_CARACTERES);
  assert.ok(contagem.reducoesDeExternas > 0, 'o estado com avaliações externas precisa exercitar a redução da evidência externa');
});

test('a redução nunca remove o retorno nem o contrato, mesmo no menor espaço possível', () => {
  const e = estadoGrande(); const cfg = { modalidade: 'palacio', duracao: 30, retorno: true };
  const r = prompts.gerar(e, CURSO, cfg, AGORA, { sessaoId: ID });
  assert.ok(r.recomendacao.reducao.length > 0);
  for (const re of INSTRUCOES_DO_RETORNO) assert.match(r.texto, re);
  assert.ok(r.caracteres <= prompts.MAX_CARACTERES);
});
