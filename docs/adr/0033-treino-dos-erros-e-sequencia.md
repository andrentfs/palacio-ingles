# 0033 — Treino dos erros e sequência que conta revisão

**Status** — Implementado localmente em 22/12/2026 (rota `#treino`, `assets/core/treino.js`, `assets/core/habito.js`).

## Contexto

"Pontos fracos" listava até 12 erros sem deixar praticar. E a sequência de dias só contava aula concluída: quem passava o dia
revisando, que é o que mais fixa, perdia a sequência.

## Decisão

- **Treino:** até 10 questões que o aluno errou, da mais errada para a menos. Fontes: o contador vivo da prática e as questões
  cujo último resultado é erro. Errada volta no fim da rodada, no máximo duas vezes.
- A tentativa é evidência com `ctx: 'treino'`. **O cartão FSRS e a agenda não mudam** (ADR 0007): acertar minutos depois de
  errar não mede retenção. Acerto de primeira abate um do contador, como na prática.
- **Sequência:** conta qualquer dia com aula concluída, revisão, tentativa, passeio, palavra revisada ou 5 minutos de vídeo.
- Depois da resposta, na revisão e no treino, o aluno ouve a frase certa. "Voz do professor" só aparece quando ele diz aquela
  frase na aula, comparada palavra por palavra na legenda. Com pelo menos 75% dela, o botão diz "frase parecida". Nos outros casos,
  que são a grande maioria (só 63 de 1.514 questões têm trecho), quem lê é a voz do navegador. Antes valia qualquer linha com
  palavras em comum, e o trecho saía errado. No fim do trecho o player sai da tela e um
  painel com "Repetir" e "Devagar" fica no lugar ([ADR 0037](0037-player-dentro-das-regras.md)).

Cobre parte da [ADR 0021](0021-treino-direcionado.md); sessões por habilidade continuam propostas.

## Consequências e validação

O treino depende só do que já está no curso. Testes: ordem e união das fontes, fim garantido da rodada e agenda intacta.
