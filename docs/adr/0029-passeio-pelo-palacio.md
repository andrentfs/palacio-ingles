# 0029 — Passeio pelo Palácio: recuperação livre pelas âncoras

**Status** — Implementado localmente em 14/12/2026 (rota `#passeio`, `assets/core/passeio.js`).

## Contexto

Lembrar sem ver a resposta fixa mais que reconhecê-la entre opções. Hoje a revisão do palácio
(`tipo: 'cena'`) pergunta "o que está ancorado no ponto N?" com alternativas, o que é
reconhecimento. A [ADR 0007](0007-nota-fsrs-a-partir-das-respostas.md) já esconde cena e regra
antes das perguntas, e cada aula tem três âncoras curtas (por exemplo, "Segurança DOESN'T") e
uma cena. Essas âncoras ainda não funcionam como pista de recuperação.

## Decisão

Criar o modo **Passeio**: o aluno percorre, na ordem do palácio, os pontos de um dia ou os
cartões vencidos.

1. **Lugar → regra.** Aparecem só o ambiente e o móvel ("Sua Casa · Porta de entrada"). O aluno
   tenta lembrar a regra e um exemplo, em voz alta ou digitando, e só então toca em **Mostrar**
   (âncoras, cena, regra, exemplos).
2. **Âncora → regra.** Aparece uma âncora isolada e o aluno diz de que aula se trata e qual é a regra.
3. Depois de mostrar, o aluno marca Errei, Difícil, Bom ou Fácil.

A nota é **autoavaliação**. É gravada como evidência de origem `autoavaliacao`, separada das
questões verificadas ([ADR 0003](0003-evidencias-e-persistencia.md)). A nota efetiva vale no máximo
**Bom**. Na implementação, o Passeio **só grava a evidência `passeio`** e **não altera o cartão FSRS**: a
agenda continua vindo só das questões verificadas. O limite é uma decisão de
engenharia, a revisar com dados (como a ADR 0007).

Sem IA e sem envio de texto: o texto digitado é um rascunho que **nem é salvo** (some ao trocar de passo).
O roteiro (até 10 pontos) usa os cartões vencidos; sem vencidos, o dia atual; sem isso, as últimas aulas estudadas.
O atalho fica no painel "Revisar hoje".

## Alternativas

Manter só a múltipla escolha. Conferir a resposta livre por palavras-chave: as regras são
textos muito variados, então fica fora da primeira versão. Pedir a uma IA que avalie a resposta
livre contraria as ADRs [0001](0001-restricoes-arquiteturais.md) e [0008](0008-ia-externa-nao-altera-fsrs.md).

## Consequências e validação

Autoavaliação tende a ser otimista; o teto em Bom e a presença das questões verificadas
limitam esse efeito. Testes: ordem dos pontos, seleção dos vencidos, nota nunca acima de Bom,
nenhuma requisição externa, uso só por teclado. Comparar a retenção em 7 e 30 dias, no próprio
histórico local, das aulas revisadas com e sem Passeio.
