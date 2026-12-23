#!/usr/bin/env node
/* Monta data/fala.json (ADR 0039): conversas, sons e temas da área Falar. Em JavaScript para usar a mesma regra do site.

    node scripts/build_fala.js            # gera
    node scripts/build_fala.js --verifica # confere se está em dia

conteudo/conversas-*.txt
    # <número> | <título em inglês> [| trilha]     trilha "ti": fica na seção Inglês para TI
    P: nome | quem é (português) | f ou m
    S: situação
    O: o que a pessoa passa a saber fazer
    N: fala do personagem | tradução
    T: objetivo em português | chaves | resposta-modelo || outra resposta
  As chaves são grupos separados por ";" (todos precisam aparecer); dentro do grupo, "/" separa alternativas.
  "apple*" aceita o começo da palavra; "num:6" pede ao menos 6 algarismos ou números falados.
  Toda resposta-modelo tem de passar pelas próprias chaves: o script para se alguma não passar.

conteudo/sons.txt    # id | título | erro comum ; C: como fazer ; D: pares ; P: palavras ; F: frase ; L: trava-língua
conteudo/temas.txt   número | pergunta | tradução | começos de frase */
const fs = require('node:fs'), path = require('node:path');
const RAIZ = path.join(__dirname, '..'), F = require('../assets/core/fala.js');
const ler = f => fs.readFileSync(path.join(RAIZ, 'conteudo', f), 'utf8');
const falha = m => { console.error(m); process.exit(1); };
const partes = (t, s) => t.split(s).map(x => x.trim());

function conversas() {
  const out = []; let cur = null;
  for (const arq of fs.readdirSync(path.join(RAIZ, 'conteudo')).filter(f => /^conversas-.*\.txt$/.test(f)).sort()) {
    ler(arq).split('\n').forEach((ln, i) => {
      const onde = `${arq}:${i + 1}`; if (!ln.trim()) return;
      if (ln.startsWith('# ')) { const [n, t, trilha] = partes(ln.slice(2), '|'); out.push(cur = { id: +n, titulo: t, ...(trilha ? { trilha } : {}), turnos: [] }); return; }
      const k = ln[0], v = ln.slice(2).trim();
      if (k === 'P') { const [nome, quem, voz] = partes(v, '|'); if (!/^[fm]$/.test(voz)) falha(`${onde}: voz`); Object.assign(cur, { nome, quem, voz }); }
      else if (k === 'S') cur.situacao = v;
      else if (k === 'O') cur.sei = v;
      else if (k === 'N') { const [en, pt] = partes(v, '|'); if (!en || !pt) falha(`${onde}: esperado "inglês | português"`); cur.turnos.push({ en, pt }); }
      else if (k === 'T') {
        const p = v.split(' | '); if (p.length !== 3) falha(`${onde}: T precisa de objetivo | chaves | modelo`);
        const chaves = partes(p[1], ';').map(g => partes(g, '/').map(a => a.startsWith('num:') ? a : F.norm(a) + (a.endsWith('*') ? '*' : '')));
        if (chaves.flat().some(a => !a || a === '*')) falha(`${onde}: chave vazia`);
        const modelos = partes(p[2], '||'), t = cur.turnos.at(-1); if (t.meta) falha(`${onde}: duas respostas seguidas`);
        for (const m of modelos) for (const g of chaves) if (!g.some(a => F.temChave(a, m))) falha(`${onde}: o modelo "${m}" não passa pela chave ${g.join('/')}`);
        Object.assign(t, { meta: p[0].trim(), chaves, modelos });
      } else falha(`${onde}: linha desconhecida`);
    });
  }
  out.forEach((c, i) => {
    if (c.id !== i + 1) falha('conversas fora de ordem');
    for (const k of ['nome', 'situacao', 'sei']) if (!c[k]) falha(`conversa ${c.id}: falta ${k}`);
    if (c.turnos.length < 5 || !c.turnos.every(t => t.meta)) falha(`conversa ${c.id}: turnos incompletos`);
  });
  return out;
}
function sons() {
  return ler('sons.txt').trim().split(/\n(?=# )/).map(b => {
    const ls = b.trim().split('\n'), [id, titulo, erro] = partes(ls[0].slice(2), '|');
    const c = Object.fromEntries(ls.slice(1).filter(l => l.trim()).map(l => [l[0], l.slice(2).trim()]));
    const s = { id, titulo, erro, como: c.C, pares: partes(c.D, ';').map(x => partes(x, '/')), palavras: partes(c.P, ';').map(x => partes(x, '=')), frase: partes(c.F, '='), trava: c.L };
    if (!s.como || !s.trava || s.palavras.length !== 5 || s.frase.length !== 2 || [...s.pares, ...s.palavras].some(p => p.length !== 2)) falha(`som ${id}: incompleto`);
    return s;
  });
}
const temas = () => ler('temas.txt').trim().split('\n').map(l => { const [n, en, pt, d] = partes(l, '|'); return { id: +n, en, pt, comecos: partes(d, ';') }; });

const d = { v: 1, conversas: conversas(), sons: sons(), temas: temas() }, txt = JSON.stringify(d) + '\n', alvo = path.join(RAIZ, 'data', 'fala.json');
if (process.argv.includes('--verifica')) { if (!fs.existsSync(alvo) || fs.readFileSync(alvo, 'utf8') !== txt) falha('data/fala.json está desatualizado: rode node scripts/build_fala.js'); }
else { fs.writeFileSync(alvo, txt); console.log(`ok: ${d.conversas.length} conversas (${d.conversas.reduce((n, c) => n + c.turnos.length, 0)} falas suas), ${d.sons.length} sons, ${d.temas.length} temas; ${txt.length >> 10} kB`); }
