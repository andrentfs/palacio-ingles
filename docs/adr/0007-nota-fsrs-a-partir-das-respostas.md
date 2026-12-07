# 0007 — Da resposta para a nota FSRS

**Status:** Aceito em 06/12/2026, revisto no mesmo dia depois da primeira auditoria (A6) e da
segunda (B6), como **decisão de engenharia, a avaliar com dados reais**. Não é resultado
científico.

## Contexto
A primeira versão dava **Difícil** a um cartão com uma questão errada ou pulada (bastava somar
metade dos pontos). No FSRS, Difícil (Hard) significa **recuperou, com dificuldade**: tratar
uma falha como Difícil esconde um lapso e espaça a próxima revisão demais.

## Decisão
Implementada em `assets/core/classificar.js` e `assets/core/revisao.js`.

**Semântica das notas:** Errei (Again) = não recuperou; Difícil (Hard) = recuperou com
dificuldade; Bom (Good) = recuperou; Fácil (Easy) = recuperou sem esforço.

**Unidade avaliada:** o cartão de uma aula, com até 3 questões dela. **Critério de sucesso:**
todas as questões respondidas certo, sem a regra revelada antes e sem erro deixado sem correção.

**Antes das perguntas:** o aluno vê só o ponto do palácio e o título da aula. Cena, regra e
explicações aparecem no fim.

**Por questão** (até 2 tentativas; cada tentativa guarda a ajuda mais forte usada antes dela):

| Situação | Resultado | Conta como |
| --- | --- | --- |
| Acertou de primeira, sem ajuda | independente | sucesso |
| Errou, soube só que errou, acertou na 2ª sem ajuda | autocorrecao | sucesso com esforço |
| Acertou com a tradução da frase aberta | com_traducao | **falha** (revisto, B6) |
| Acertou depois de ver a regra | regra_revelada | falha |
| Errou, abriu ajuda, acertou | corrigida_com_ajuda | falha |
| Errou as 2 | errada | falha |
| Pulou | pulada | falha |
| Sem resolução (saiu no meio) | pendente | sem nota |

**Por cartão:** alguma pendente → sem nota; alguma falha → **Errei (1)**; alguma autocorreção →
**Difícil (2)**; todas independentes → **Bom (3)**.

**Ajuda que revela o alvo (revisto depois da segunda auditoria, B6).** A tradução da frase
entrega o sentido que o aluno deveria recuperar. Acertar com ela aberta é desempenho assistido,
não recuperação, e não pode virar Difícil. Avaliei duas políticas:
- **Again** (adotada): simples, conservadora e sem estado novo. O cartão volta logo, e a
  evidência da tentativa assistida fica registrada (`ajuda: 'traducao'`).
- **Reapresentar sem ajuda no fim da sessão:** mede recuperação de verdade, mas logo depois de
  ver a resposta. Isso também não é recuperação espaçada, e exige mais estado na sessão.

A regra revelada já era falha. A autocorreção continua sendo Difícil, porque o aluno só soube
que errou: nenhuma informação do alvo foi mostrada. **Fácil (4)** nunca é dada
automaticamente: falta uma medida de facilidade.

"Recuperação com esforço" medida por tempo de resposta não entra na nota: não há limite
validado. O tempo pode ser analisado depois a partir dos eventos.

Registros antigos com só `assistida: true` (antes desta revisão) são lidos como regra revelada,
a leitura mais conservadora.

**Efeito verificado no FSRS real** (`tests/unit/classificar.test.js`, cartão já em revisão):
uma questão errada → lapso, estado Relearning, estabilidade menor e reaprendizagem no mesmo dia;
autocorreção → sem lapso, intervalo menor que o de Bom e de pelo menos 1 dia.

**Quando revisar:** cartão já avaliado, no horário exato que o FSRS marcou; aula concluída,
a partir do dia local seguinte (revisar minutos depois de estudar não mede retenção).
Até 10 cartões por sessão, os vencidos primeiro.

**Uma atualização por revisão:** a nota vai uma vez ao FSRS quando todas as questões estão
resolvidas; cada sessão tem id e vira no máximo uma linha do `revlog`. O cartão volta no mesmo
dia só se o próprio FSRS marcar (reaprendizagem). Sessão começada num dia e não terminada
expira no seguinte; sessão cujas questões sumiram do curso é encerrada. Nos dois casos as
tentativas ficam como evidência e o cartão não recebe nota.

**Questões escolhidas:** 3 da aula, tipos diferentes primeiro, as mais erradas e as vistas
há mais tempo antes, as de produção (traduzir, corrigir, completar) antes das de escolha.
Sem áudio no aparelho, o ditado sai.

## Consequências
Um cartão por aula fica mais severo: uma questão errada entre três faz a aula inteira voltar
à reaprendizagem. É a escolha conservadora para o MVP.

## O que avaliar com dados
Se Bom com 3 de 3 prevê bem a próxima revisão; se Errei por uma questão em três é severo
demais (talvez o cartão por aula deva virar cartão por conceito); se a tradução deve contar
como esforço ou como falha; se faltam Fácil e um tempo de resposta; se 3 questões bastam.
