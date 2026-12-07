#!/usr/bin/env node
/* F2 — 2ª auditoria: cenários SINTÉTICOS de P1-01 (ordem de eventos migrados) e P3 (corte Unicode) contra qualquer checkout.
   Uso: node scripts/comparar_auditoria2.js <raiz-do-checkout>   (padrão: este repositório) */
'use strict';
const fs = require('fs'), path = require('path');
const raiz = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const req = n => require(path.join(raiz, 'assets/core', n));
const estado = req('estado.js'), evidencias = req('evidencias.js'), prompts = req('prompts.js'), sessao = req('sessao.js');
const curso = JSON.parse(fs.readFileSync(path.join(raiz, 'data/curso.json'), 'utf8'));
const agora = new Date('2026-12-07T15:00:00.000Z');
const Q = curso.aulas.find(a => a.id === 2).exercicios.find(e => e.tipo === 'lacuna');
const T = '2026-12-03T10:00:00.000Z';
const ev = (c, id, t = T) => { const o = { k: 'tentativa', t, q: Q.id, aula: 2, ctx: 'revisao', n: 1, ok: c !== 'e', assist: false, v: Q.v }; if (id) o.id = id; return o; };
const bruto = eventos => { const e = estado.vazio(); e.aulas[2] = { viu: true, pratica: true, status: 'concluido', data: '2026-12-01', voz: {}, frase: '', veredito: '' }; e.eventos = eventos; e.seq = 12; return JSON.parse(JSON.stringify(e)); };
const migrar = b => estado.migrar(JSON.parse(JSON.stringify(b)), curso.legado, '2026-12-07T12:00:00.000Z').estado;
function mostrar(titulo, e) {
  const q = evidencias.construir(e, curso, agora).questoes.get(Q.id);
  const r = prompts.gerar(e, curso, { modalidade: 'revisao' }, agora);
  const linha = r.texto.split('\n').find(l => l.startsWith('- [lacuna]') && l.includes(Q.id) === false && l.includes('bought bread')) || '';
  console.log(`\n### ${titulo}\n  ids: ${e.eventos.map(x => x.id).join(' ')}\n  sequência interna: ${q.sequencia}\n  linha do prompt: ${linha.slice(0, 230)}`);
}
console.log(`# Raiz: ${raiz}`);
mostrar('P1-01 — Codex: 2 erros legados sem id + 4 acertos e9..e12, mesmo instante (passa pela migração real)', migrar(bruto([ev('e'), ev('e'), ev('i', 'e9'), ev('i', 'e10'), ev('i', 'e11'), ev('i', 'e12')])));
mostrar('P1-01 — ids naturais e2/e10 concordando com o array', migrar(bruto([ev('e', 'e2'), ev('i', 'e10')])));
mostrar('P1-01 — instantes diferentes: erros sem id MAIS ANTIGOS que os acertos', migrar(bruto([ev('e', undefined, '2026-12-01T10:00:00.000Z'), ev('e', undefined, '2026-12-01T10:00:00.000Z'), ev('i', 'e9', '2026-12-02T10:00:00.000Z')])));
const sub = s => /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(s);
const t = sessao.normalizar({ foco: 'tema', tema: 'a'.repeat(59) + '😀' }).config.tema;
console.log(`\n### P3 — tema "a"×59 + 😀\n  comprimento: ${t.length}; último code unit: U+${t.charCodeAt(t.length - 1).toString(16).toUpperCase()}; substituto isolado: ${sub(t)}`);
