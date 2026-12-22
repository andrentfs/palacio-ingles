# 0034 — Palavras da legenda e repetição de frase

**Status** — Implementado localmente em 22/12/2026 (rotas `#palavras`, `#palavras-treino` e `#palavras-livre`,
`assets/core/vocabulario.js`, `assets/core/legenda.js`, `data/dicionario.json`).

## Contexto

O curso ensina regras, mas não dava como guardar uma palavra nova ouvida no vídeo. A legenda já tem horário por frase.

## Decisão

1. **Tocar traduz.** Cada palavra da legenda e dos exemplos é um botão. O vídeo pausa e o cartão abre embaixo da frase.
2. **Dicionário próprio** (`conteudo/dicionario.tsv`, CC BY 4.0) com a forma base de cerca de 2.500 palavras, 96% das
   ocorrências nas legendas. As flexões são resolvidas em código. Sem tradução, aparece a frase traduzida e isso é dito.
3. **Guardar leva a frase junto:** palavra, tradução, frase, vídeo e trecho ficam em `estado.vocab` (até 3.000).
4. **Cartão FSRS por palavra, separado das aulas.** A pergunta é a frase com a palavra escondida. Certa de primeira é Bom, na
   segunda é Difícil, senão Errei. Ouvir o trecho antes de responder conta como ajuda e limita a nota a Difícil. A palavra
   nova entra no dia seguinte. O treino livre não muda datas.
5. **Repetir a frase:** anterior, próxima e repetição em círculo, com a legenda escondida se o aluno quiser ouvir primeiro.

## Alternativas

Dicionário livre pronto (FreeDict, GPL): maior, mas com licença diferente da do projeto e traduções pouco didáticas. Serviço
de tradução: exigiria rede e enviaria o que o aluno lê.

## Consequências e validação

O dicionário precisa crescer com o curso; um teste exige 95% de cobertura. `estado.vocab` é opcional e validado; item estragado
vai para a quarentena sem levar os outros.
