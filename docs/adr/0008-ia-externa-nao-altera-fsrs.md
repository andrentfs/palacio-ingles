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


**Implementação (F3):** a importação de avaliações externas está no [ADR 0012](0012-avaliacoes-externas-de-ia.md); ela não cria cartões nem altera nota, vencimento, estabilidade, dificuldade ou revlog, e há testes que comparam o FSRS antes e depois.
