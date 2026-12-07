# 0008 — Avaliação de IA externa não altera o FSRS

**Status:** Aceito em 06/12/2026; passa a valer com a importação (F3).

## Contexto
Avaliações feitas por IA externa são evidência não verificada: a concordância de modelos
de linguagem com avaliadores humanos ainda é instável.

## Decisão
O resultado importado de uma IA fica no histórico de sessões e alimenta o próximo prompt.
Ele não cria revisão FSRS, não muda datas e pode ser apagado.

## Consequências
A agenda depende só do que o aluno fez dentro do app.
