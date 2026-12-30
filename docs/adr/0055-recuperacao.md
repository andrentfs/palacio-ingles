# 0055 — Recuperação em dias diferentes

**Status** — Piloto ampliado na [ADR 0064](0064-variacoes.md) na branch de desenvolvimento

## Contexto

Acertar depois de ver a resposta pode indicar apenas lembrança imediata.

## Decisão

No Treino existente, contar a primeira resposta independente em três dias locais distintos desde o último erro. Reduzir pistas e usar uma variação revisada da regra no fim. Se faltar variação, deixar a confirmação pendente. Não alterar o FSRS.

## Consequências e validação

Testar erro seguido de acerto no mesmo dia, mudança de dia, ajuda, nova falha e saída da fila de recuperação. Recuperação indica desempenho nesse treino.

## Piloto

Sete lacunas das aulas 1 a 6 têm variações revisadas. As demais questões mantêm o treino habitual até receberem variações. O primeiro acerto é na lacuna original. No segundo dia, o aluno escreve a frase inteira sem dica. No terceiro, reconstrói uma frase inédita com a mesma regra e uma indicação do sentido ou verbo pedido.

A etapa fica na tentativa local de treino. Apenas a primeira resposta do dia para a questão pode avançar a sequência. Contestações ficam fora da contagem. Ao terminar a rodada, o item volta em outro dia até completar três acertos. O histórico anterior continua disponível e o FSRS mantém sua agenda.
