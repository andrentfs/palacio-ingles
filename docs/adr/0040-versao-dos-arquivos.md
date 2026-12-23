# 0040 — Versão no endereço dos arquivos

**Status** — Implementado localmente em 22/12/2026 (`scripts/versionar.js`, `assets/core/versao.js`).

## Contexto

O GitHub Pages deixa o navegador guardar cada arquivo por 10 minutos, contados separadamente. Logo após publicar a área Falar, o André
clicou em "Falar" e caiu no Palácio: a página era nova, mas o `app.js` guardado era o antigo e não conhecia a rota.

## Decisão

O `index.html` pede cada script e estilo com um resumo do conteúdo no endereço (`assets/app.js?v=…`), e os arquivos de `data/` levam um
resumo do conjunto. Mudou o arquivo, mudou o endereço, e o navegador busca o novo. `node scripts/versionar.js` escreve as versões; um
teste de unidade falha se alguém esquecer de rodar.

## Alternativas

Service worker: resolveria e daria uso sem internet, mas guarda a página inteira e, com defeito, prende o aluno em uma versão velha. O
app instalável também não é para agora. Uma versão única para tudo: obrigaria a baixar tudo de novo a cada mudança.

## Consequências

O `index.html` ainda pode demorar até 10 minutos para atualizar; nesse intervalo o aluno vê o site antigo inteiro, não uma mistura.
Toda mudança em `assets/` ou `data/` muda também o `index.html`, e ramos paralelos podem conflitar ali: basta rodar o script de novo.
