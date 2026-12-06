# 0007 — Da resposta para a nota FSRS

**Status:** Aceito em 06/12/2026 como **decisão de engenharia, a avaliar com dados reais**.
Não é resultado científico; o mapeamento deve ser revisto com o `revlog` dos alunos.

## Decisão
Implementada em `assets/core/classificar.js` e `assets/core/revisao.js`.

**Antes das perguntas:** o aluno vê só o ponto do palácio e o título da aula. Cena e regra
aparecem no fim. Explicações das questões também ficam para o fim.

**Por questão** (até 2 tentativas):

| Situação | Resultado | Peso |
| --- | --- | --- |
| Acertou de primeira, sem ajuda | independente | 1 |
| Errou, acertou na 2ª sem ajuda | autocorrigida | 0,5 |
| Acertou depois de abrir a tradução ou ver a regra | assistida | 0 |
| Errou, pediu ajuda, acertou | corrigida_apos_ajuda | 0 |
| Errou as 2 | errada | 0 |
| Pulou | pulada | 0 |
| Sem resolução (saiu no meio) | pendente | — |

**Por cartão:** alguma pendente → sem nota; todas independentes → Bom (3); soma dos pesos
≥ metade das questões → Difícil (2); senão → Errei (1). Fácil (4) não é dada automaticamente.

**Quando revisar:** cartão já avaliado, no horário exato que o FSRS marcou; aula concluída,
a partir do dia local seguinte (revisar minutos depois de estudar não mede retenção).
Até 10 cartões por sessão, os vencidos primeiro.

**Uma atualização por revisão:** a nota vai uma vez ao FSRS quando todas as questões estão
resolvidas. O cartão volta no mesmo dia só se o próprio FSRS marcar (reaprendizagem).
Sessão começada num dia e não terminada expira no dia seguinte: as tentativas ficam como
evidência, o cartão não recebe nota.

**Questões escolhidas:** 3 da aula, tipos diferentes primeiro, as mais erradas e as vistas
há mais tempo antes, as de produção (traduzir, corrigir, completar) antes das de escolha.
Sem áudio no aparelho, o ditado sai.

## O que avaliar com dados
Se "Bom" com 3 de 3 prevê bem a próxima revisão; se o peso 0,5 da autocorreção faz sentido;
se faltam "Fácil" e um tempo de resposta; se 3 questões bastam.
