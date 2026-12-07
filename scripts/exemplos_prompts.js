#!/usr/bin/env node
/* Gera docs/f2-exemplos-de-prompts.md: um prompt por modalidade para um progresso SINTÉTICO.
   Uso: node scripts/exemplos_prompts.js > docs/f2-exemplos-de-prompts.md */
'use strict';
const fs = require('fs'), path = require('path');
const estado = require('../assets/core/estado.js'), evidencias = require('../assets/core/evidencias.js'), prompts = require('../assets/core/prompts.js'), sessao = require('../assets/core/sessao.js');
const curso = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/curso.json'), 'utf8'));
const e = estado.vazio();
for (const i of [1, 2, 3]) e.aulas[i] = { viu: true, pratica: true, status: 'concluido', data: `2026-12-0${i}`, voz: {}, frase: '', veredito: '' };
e.aulas[2].frase = 'She work at a bank every day.'; e.aulas[2].veredito = 'incorreta'; e.aulas[3].voz = { 0: 70, 1: 90 };
const Q = (a, t) => curso.aulas.find(x => x.id === a).exercicios.filter(x => x.tipo === t)[0];
const ev = (aula, q, ok, extra = {}) => estado.registrarEvento(e, { k: 'tentativa', t: '2026-12-04T10:00:00.000Z', q: q.id, aula, ctx: 'revisao', n: 1, ok, assist: false, v: q.v, ...extra });
ev(2, Q(2, 'lacuna'), false); ev(2, Q(2, 'lacuna'), false); ev(2, Q(2, 'lacuna'), true, { n: 2 });
ev(3, Q(3, 'escolha'), true, { assist: true, ajuda: 'traducao' });
// aula 1: um acerto independente e, DEPOIS, um erro (dificuldade recente), em dia posterior ao das demais respostas
estado.registrarEvento(e, { k: 'tentativa', t: '2026-12-03T10:00:00.000Z', q: Q(1, 'escolha').id, aula: 1, ctx: 'revisao', n: 1, ok: true, assist: false, v: Q(1, 'escolha').v });
estado.registrarEvento(e, { k: 'tentativa', t: '2026-12-04T11:00:00.000Z', q: Q(1, 'escolha').id, aula: 1, ctx: 'revisao', n: 1, ok: false, assist: false, v: Q(1, 'escolha').v });
e.fsrs.cartoes[1] = { cartao: { dueAt: '2026-12-05T10:00:00.000Z', lastReviewAt: '2026-12-01T10:00:00.000Z', stability: 3, difficulty: 5, state: 2, reps: 2, lapses: 1 } };
e.fsrs.cartoes[3] = { pendente: true, desde: '2026-12-03', origem: 'legado' };
const agora = new Date('2026-12-07T15:00:00.000Z');
const agoraEv = evidencias.construir(e, curso, agora);
const ROT = { e: 'erro', i: 'acerto independente', a: 'acerto com ajuda' };
// a descrição vem dos próprios dados da fixture: não há como ela divergir do que foi registrado
const trajetorias = [...agoraEv.questoes.values()].filter(q => q.sequencia).sort((a, b) => a.aula - b.aula || a.id.localeCompare(b.id))
  .map(q => `aula ${q.aula}, ${q.tipo}: ${evidencias.corridas(q.sequencia).map(c => `${ROT[c.r]} ×${c.n}`).join(' → ')}`).join('; ');
let out = `# Exemplos de prompts da F2\n\nGerados por \`node scripts/exemplos_prompts.js\` com um progresso **sintético** (aulas 1 a 3 concluídas). Trajetórias registradas, do resultado mais antigo ao mais recente: ${trajetorias}. Uma revisão espaçada vencida (aula 1) e uma primeira revisão pendente (aula 3). Nenhum dado pessoal.\n`;
for (const m of sessao.MODALIDADES) {
  const r = prompts.gerar(e, curso, { modalidade: m.id, duracao: 10, contexto: m.id === 'conversacao' ? 'viagem' : 'cotidiano' }, agora);
  out += `\n## ${m.nome}\n\nConfiguração: 10 minutos${m.id === 'conversacao' ? ', contexto viagem' : ''}. ${r.caracteres} caracteres.\n\n\`\`\`text\n${r.texto}\n\`\`\`\n`;
}
// sem nenhum progresso: a proficiência anterior é desconhecida (não é "iniciante")
{
  const r = prompts.gerar(estado.vazio(), curso, { modalidade: 'revisao', duracao: 10 }, agora);
  out += `\n## Sem progresso registrado (Revisão de dificuldades)\n\nConfiguração: 10 minutos. ${r.caracteres} caracteres.\n\n\`\`\`text\n${r.texto}\n\`\`\`\n`;
}
process.stdout.write(out);
