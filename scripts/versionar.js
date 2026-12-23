#!/usr/bin/env node
/* Põe no index.html a versão de cada arquivo do site (ADR 0040): assets/app.js?v=<resumo do conteúdo>.
   Quando o arquivo muda, o endereço muda, e o navegador busca o novo em vez de usar o que guardou.

    node scripts/versionar.js              # atualiza o index.html
    node scripts/versionar.js --verifica   # só confere (os testes rodam isto)

   Rode depois de mudar qualquer coisa em assets/ ou data/, por último. */
const fs = require('node:fs'), path = require('node:path'), { createHash } = require('node:crypto');
const args = process.argv.slice(2), i = args.indexOf('--raiz'), RAIZ = i >= 0 ? path.resolve(args[i + 1]) : path.join(__dirname, '..');
const resumo = partes => { const h = createHash('sha256'); for (const p of partes) h.update(p); return h.digest('hex').slice(0, 10); };
const ler = f => fs.readFileSync(path.join(RAIZ, f));
const lista = dir => fs.readdirSync(path.join(RAIZ, dir), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))
  .flatMap(e => (e.isDirectory() ? lista(`${dir}/${e.name}`) : e.name.endsWith('.json') ? [`${dir}/${e.name}`] : []));

const alvo = path.join(RAIZ, 'index.html'), antes = fs.readFileSync(alvo, 'utf8');
const depois = antes
  .replace(/((?:<script src|<link rel="stylesheet" href)=")(assets\/[^"?]+)(?:\?v=[^"]*)?"/g, (_, a, f) => `${a}${f}?v=${resumo([ler(f)])}"`)
  .replace(/(<meta name="versao-dados" content=")[^"]*"/, (_, a) => `${a}${resumo(lista('data').flatMap(f => [f, ler(f)]))}"`);
if (!/name="versao-dados" content="[0-9a-f]{10}"/.test(depois)) { console.error('index.html sem <meta name="versao-dados">'); process.exit(1); }
if (args.includes('--verifica')) {
  if (depois !== antes) { console.error('index.html com versão antiga dos arquivos: rode node scripts/versionar.js'); process.exit(1); }
} else { if (depois !== antes) fs.writeFileSync(alvo, depois); console.log(depois === antes ? 'já estava em dia' : 'index.html atualizado'); }
