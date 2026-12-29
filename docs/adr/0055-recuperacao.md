# 0055 — Recuperação em dias diferentes

**Status** — Proposto

## Contexto

Acertar depois de ver a resposta pode indicar apenas lembrança imediata.

## Decisão

No Treino existente, contar a primeira resposta independente em três dias locais distintos desde o último erro. Reduzir pistas e usar uma variação revisada da regra no fim. Se faltar variação, deixar a confirmação pendente. Não alterar o FSRS.

## Consequências e validação

Testar erro seguido de acerto no mesmo dia, mudança de dia, ajuda, nova falha e saída da fila de recuperação. Recuperação indica desempenho nesse treino.
