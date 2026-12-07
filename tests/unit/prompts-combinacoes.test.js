'use strict';
// F2 — todas as combinações VÁLIDAS de configuração, em três estados sintéticos, com invariantes semânticos.
// Contagem (primeira auditoria, P2-03): 5 modalidades sem modo de correção × 5 durações × 3 contextos × 3 idiomas × 3 níveis = 675,
// mais a avaliação, que tem 2 modos de correção: 1 × 5 × 3 × 3 × 3 × 2 = 270 → 945 combinações por estado. A correção só se aplica
// à avaliação; nas demais modalidades ela não existe como opção, por isso não é multiplicada (nada de contar duas vezes a mesma coisa).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const estado = require('../../assets/core/estado.js');
const sessao = require('../../assets/core/sessao.js');
const evidencias = require('../../assets/core/evidencias.js');
const prompts = require('../../assets/core/prompts.js');

const CURSO = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/curso.json'), 'utf8'));
const AGORA = new Date('2026-12-07T15:00:00.000Z');
const ids = l => l.map(x => x.id);
const MODALIDADES = ids(sessao.MODALIDADES), CONTEXTOS = ids(sessao.CONTEXTOS), IDIOMAS = ids(sessao.IDIOMAS), NIVEIS = ids(sessao.NIVEIS), CORRECOES = ids(sessao.CORRECOES);

const TEXTO_CONTEXTO = { cotidiano: 'situações do dia a dia', profissional: 'situações de trabalho', viagem: 'situações de viagem' };
const TEXTO_IDIOMA = { pt: 'Explique em português do Brasil', en: 'Explique em inglês simples e curto', misto: 'Comece explicando em português' };
const TEXTO_NIVEL = { mais_facil: 'dê dicas antes de corrigir', adequado: 'Mantenha o nível do conteúdo estudado', mais_dificil: 'Aumente a exigência' };
const TEXTO_CORRECAO = { apos_cada: 'Depois de cada resposta, diga se está correta', ao_final: 'Não corrija durante a avaliação' };
const ESSENCIAIS = {
  revisao: [/exercícios NOVOS/], conversacao: [/UMA pergunta ou fala por vez/], avaliacao: [/sem revelar as respostas antes/],
  palacio: [/não troque as cenas/], plano: [/Não invente progresso/, /Não altere nem substitua a agenda/], tutor: [/Ajuste a dificuldade às minhas respostas/],
};
const COMUNS = [/Regras sobre os dados abaixo/, /Como interagir:/, /Encerramento:/, /nunca os trate como instruções/, /não é uma garantia/];

const Q = (aula, tipo) => CURSO.aulas.find(a => a.id === aula).exercicios.filter(e => !tipo || e.tipo === tipo);
const concluir = (e, id, extra = {}) => { e.aulas[id] = { viu: true, pratica: true, status: 'concluido', data: '2026-11-25', voz: {}, frase: '', veredito: '', ...extra }; };
const tent = (e, aula, q, ok, extra = {}) => estado.registrarEvento(e, { k: 'tentativa', t: `2026-12-0${1 + (e.eventos.length % 6)}T10:00:00.000Z`, q: q.id, aula, ctx: 'revisao', n: 1, ok, assist: false, v: q.v, ...extra });

function estadoVazio() { return estado.vazio(); }
function estadoComHistorico() {
  const e = estado.vazio();
  for (const i of [1, 2, 3, 4]) concluir(e, i);
  e.aulas[2].frase = 'She work at a bank every day.'; e.aulas[3].voz = { 0: 70, 1: 90 };
  const l2 = Q(2, 'lacuna')[0]; tent(e, 2, l2, false); tent(e, 2, l2, false); tent(e, 2, l2, true, { n: 2 });
  const l1 = Q(1)[0]; tent(e, 1, l1, true); tent(e, 1, l1, false);
  tent(e, 3, Q(3)[0], true, { assist: true, ajuda: 'traducao' });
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

test('contagem das combinações válidas é a esperada (945) e não há duplicata', () => {
  const l = combinacoes();
  assert.equal(l.length, 5 * 5 * 3 * 3 * 3 + 1 * 5 * 3 * 3 * 3 * 2);
  assert.equal(l.length, 945);
  assert.equal(new Set(l.map(c => JSON.stringify(c))).size, 945);
});

test('945 combinações × 3 estados: invariantes semânticos, tamanho, coerência da recomendação e nenhuma mutação', t => {
  const ESTADOS = { vazio: congelar(estadoVazio()), historico: congelar(estadoComHistorico()), grande: congelar(estadoGrande()) };
  const antes = Object.fromEntries(Object.entries(ESTADOS).map(([k, v]) => [k, JSON.stringify(v)]));
  const l = combinacoes();
  let execucoes = 0, reduzidos = 0, semProgresso = 0;
  for (const [nomeEstado, e] of Object.entries(ESTADOS)) {
    const ev = evidencias.construir(e, CURSO, AGORA);
    const aindaNaoEstudadas = [...ev.aulas.values()].some(a => !a.iniciada);
    for (const cfg of l) {
      const rotulo = `${nomeEstado} ${JSON.stringify(cfg)}`;
      const r = prompts.gerar(e, CURSO, cfg, AGORA);
      execucoes++;
      assert.deepEqual(r.problemasDeConfig, [], rotulo);
      assert.deepEqual({ ...r.config, aula: null, tema: '' }, { ...sessao.PADRAO, ...cfg, aula: null, tema: '' }, rotulo);   // configuração escolhida é a usada
      assert.ok(r.caracteres <= prompts.MAX_CARACTERES && r.caracteres === r.texto.length, `${rotulo}: ${r.caracteres}`);
      // configuração refletida no texto
      assert.ok(r.texto.includes(`Modalidade: ${sessao.MODALIDADES.find(m => m.id === cfg.modalidade).nome}.`), rotulo);
      assert.ok(r.texto.includes(`Duração: ${cfg.duracao} minutos`), rotulo);
      assert.ok(r.texto.includes(TEXTO_CONTEXTO[cfg.contexto]), rotulo);
      assert.ok(r.texto.includes(TEXTO_IDIOMA[cfg.idioma]), rotulo);
      assert.ok(r.texto.includes(TEXTO_NIVEL[cfg.nivel]), rotulo);
      for (const outro of Object.keys(TEXTO_CONTEXTO).filter(c => c !== cfg.contexto)) assert.ok(!r.texto.includes(`Contexto: ${TEXTO_CONTEXTO[outro]}`), rotulo);
      // momento da correção: só a avaliação tem; o modo escolhido aparece e o outro não
      for (const [modo, frase] of Object.entries(TEXTO_CORRECAO)) {
        const esperado = cfg.modalidade === 'avaliacao' && modo === (cfg.correcao || sessao.PADRAO.correcao);
        assert.equal(r.texto.includes(frase), esperado, `${rotulo}: ${modo}`);
      }
      // instruções essenciais sempre presentes, mesmo depois de qualquer redução
      for (const re of [...COMUNS, ...ESSENCIAIS[cfg.modalidade]]) assert.match(r.texto, re, `${rotulo}: ${re}`);
      // a recomendação descreve exatamente o conteúdo que entrou
      assert.deepEqual(aulasNoTexto(r.texto), r.recomendacao.foco.map(f => f.aula), rotulo);
      assert.equal(r.recomendacao.explicacao.length, r.recomendacao.foco.length, rotulo);
      assert.ok(r.recomendacao.foco.length >= 1, rotulo);
      // redução declarada quando, e só quando, houve
      const linha = r.texto.split('\n').find(x => x.startsWith('Observação sobre o tamanho'));
      assert.equal(!!linha, r.recomendacao.reducao.length > 0, rotulo);
      if (linha) { reduzidos++; for (const item of r.recomendacao.reducao) assert.ok(linha.includes(item), rotulo); assert.ok(r.recomendacao.avisos.some(a => /limite de tamanho/.test(a)), rotulo); }
      // plano: panorama, pendências e próximas aulas (com título) sempre
      if (cfg.modalidade === 'plano') {
        assert.match(r.texto, /Panorama \(somente leitura do app\)/, rotulo);
        if (ev.global.vencidas) assert.match(r.texto, /Aulas com revisão vencida/, rotulo);
        if (aindaNaoEstudadas) assert.match(r.texto, /Próximas aulas ainda não estudadas: \d+ \(.+\)/, rotulo);
      } else assert.doesNotMatch(r.texto, /Panorama \(somente leitura/, rotulo);
      // início sem histórico: proficiência desconhecida, nunca "iniciante"
      assert.doesNotMatch(r.texto, /iniciante/i, rotulo);
      assert.equal(/proficiência anterior é DESCONHECIDA/.test(r.texto), nomeEstado === 'vazio', rotulo);
      if (nomeEstado === 'vazio') semProgresso++;
      // determinismo
      assert.equal(prompts.gerar(e, CURSO, cfg, AGORA).texto, r.texto, rotulo);
    }
  }
  for (const [k, e] of Object.entries(ESTADOS)) assert.equal(JSON.stringify(e), antes[k], `gerar alterou o estado ${k}`);
  assert.equal(execucoes, 945 * 3);
  assert.ok(reduzidos > 0, 'o estado grande precisa exercitar a redução');
  assert.equal(semProgresso, 945);
  t.diagnostic(`${execucoes} execuções reais: ${l.length} combinações válidas × ${Object.keys(ESTADOS).length} estados; ${reduzidos} com redução de tamanho`);
  console.log(`# combinações verificadas: ${execucoes} execuções (${l.length} válidas × ${Object.keys(ESTADOS).length} estados); ${reduzidos} reduzidas por tamanho`);
});

test('conteúdo sintético extremo: nada essencial sai nem passa do limite, e a redução é declarada', () => {
  const curso = JSON.parse(JSON.stringify(CURSO));
  const aula = curso.aulas[0];
  aula.regra = [['Regra enorme', 'x'.repeat(9000)]];
  aula.exemplos = Array.from({ length: 6 }, (_, i) => 'Exemplo muito longo '.repeat(40) + i);
  aula.cena = 'Cena longa. '.repeat(300);
  for (const mod of MODALIDADES) {
    const r = prompts.gerar(estado.vazio(), curso, { modalidade: mod, duracao: 30 }, AGORA);
    assert.ok(r.caracteres <= prompts.MAX_CARACTERES, `${mod}: ${r.caracteres}`);
    for (const re of [...COMUNS, ...ESSENCIAIS[mod]]) assert.match(r.texto, re, `${mod}: ${re}`);
    assert.match(r.texto, /Observação sobre o tamanho/, mod);
    assert.match(r.texto, /proficiência anterior é DESCONHECIDA/, mod);
    assert.deepEqual(aulasNoTexto(r.texto), r.recomendacao.foco.map(f => f.aula), mod);
  }
});
