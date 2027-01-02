# 0078 — Desafio mensal nas 264 aulas

**Status** — Implementado localmente

## Contexto

A ADR 0066 cobre as 30 primeiras aulas. Alunos mais avançados podem ficar sem pares inéditos elegíveis.

## Decisão

Expandir por lotes de conteúdo revisado até a aula 264, com leitura e produção para cada aula. Preservar IDs e histórico. Manter três aulas distintas e impedir reuso de pares.

## Alternativas

Sortear a mesma frase com palavras trocadas reduz o valor da nova tentativa.

## Consequências e validação

Validar a cobertura por lote, o vínculo com a regra da aula, os gabaritos e a retomada de meses antigos. Exibir indisponibilidade quando o banco acabar.

## Implementação

Os 234 novos pares usam exemplos bilíngues já presentes no curso. A leitura pede a correspondência de sentido e a escrita pede outra frase da mesma aula a partir de blocos embaralhados. O ineditismo vale para o par no desafio. Manter os três primeiros exemplos e suas traduções em ordem estável ou versionar o par ao editar o conteúdo.
