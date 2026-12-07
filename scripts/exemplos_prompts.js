#!/usr/bin/env node
/* Gera docs/f2-exemplos-de-prompts.md: um prompt por modalidade para um progresso SINTÉTICO.
   Uso: node scripts/exemplos_prompts.js > docs/f2-exemplos-de-prompts.md */
'use strict';
const fs = require('fs'), path = require('path');
const estado = require('../assets/core/estado.js'), prompts = require('../assets/core/prompts.js'), sessao = require('../assets/core/sessao.js');
const curso = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/curso.json'), 'utf8'));
const e = estado.vazio();
for (const i of [1, 2, 3]) e.aulas[i] = { viu: true, pratica: true, status: 'concluido', data: `2026-12-0${i}`, voz: {}, frase: '', veredito: '' };
e.aulas[2].frase = 'She work at a bank every day.'; e.aulas[2].veredito = 'incorreta'; e.aulas[3].voz = { 0: 70, 1: 90 };
const Q = (a, t) => curso.aulas.find(x => x.id === a).exercicios.filter(x => x.tipo === t)[0];
const ev = (aula, q, ok, extra = {}) => estado.registrarEvento(e, { k: 'tentativa', t: '2026-12-04T10:00:00.000Z', q: q.id, aula, ctx: 'revisao', n: 1, ok, assist: false, v: q.v, ...extra });
ev(2, Q(2, 'lacuna'), false); ev(2, Q(2, 'lacuna'), false); ev(2, Q(2, 'lacuna'), true, { n: 2 });
ev(3, Q(3, 'escolha'), true, { assist: true, ajuda: 'traducao' });
e.fsrs.cartoes[1] = { cartao: { dueAt: '2026-12-05T10:00:00.000Z', lastReviewAt: '2026-12-01T10:00:00.000Z', stability: 3, difficulty: 5, state: 2, reps: 2, lapses: 1 } };
e.fsrs.cartoes[3] = { pendente: true, desde: '2026-12-03', origem: 'legado' };
const agora = new Date('2026-12-07T15:00:00.000Z');
let out = '# Exemplos de prompts da F2\n\nGerados por `node scripts/exemplos_prompts.js` com um progresso **sintético** (aulas 1 a 3 concluídas; 3 erros e 1 acerto na aula 2; um acerto só com ajuda na aula 3; uma revisão vencida e uma pendente). Nenhum dado real.\n';
for (const m of sessao.MODALIDADES) {
  const r = prompts.gerar(e, curso, { modalidade: m.id, duracao: 10, contexto: m.id === 'conversacao' ? 'viagem' : 'cotidiano' }, agora);
  out += `\n## ${m.nome}\n\nConfiguração: 10 minutos${m.id === 'conversacao' ? ', contexto viagem' : ''}. ${r.caracteres} caracteres.\n\n\`\`\`text\n${r.texto}\n\`\`\`\n`;
}
process.stdout.write(out);
