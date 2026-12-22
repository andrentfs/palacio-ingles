# 0038 — Sombra: repetir com o professor

**Status** — Implementado localmente em 22/12/2026 (`assets/core/sombra.js`, `assets/sombra.js`, `#sombra` e `#sombra-N`).
Veio da área Falar do Palácio do Espanhol, a pedido do André.

## Contexto

A etapa Falar da aula repete quatro exemplos com a voz do navegador. Ritmo e entonação se aprendem imitando gente falando, e o
curso já tem os vídeos e as legendas com tempo.

## Decisão

- O aluno ouve uma frase do vídeo da aula, repete no microfone e vê quais palavras foram entendidas. Duas barras comparam o tempo
  dele com o do professor.
- Até 6 frases por aula: as do ditado ([ADR 0030](0030-ditado-com-trechos-do-video.md)) e, para completar, frases inteiras e curtas
  da legenda que mostram a regra. São 195 aulas com a voz do professor. Nas outras 69 a legenda automática não separa as frases;
  ali a voz do navegador lê os exemplos, e a tela diz isso.
- O player só aparece enquanto toca. Parado, sai da página e o móvel da aula ocupa o lugar, como na
  [ADR 0037](0037-player-dentro-das-regras.md).
- A comparação abre contrações, escreve números por extenso e aceita palavras que soam igual. Vale a melhor hipótese do reconhecedor.
- Cada palavra da frase é um botão: tocar fala só ela, tocar de novo fala devagar, com a tradução do dicionário ao lado. É a voz do
  navegador, porque a legenda não marca o tempo de cada palavra em todos os vídeos.
- Onde o navegador permite, o aluno também se ouve. A gravação fica na memória da aba e some na frase seguinte.
- Sem reconhecimento de fala, ele grava e compara de ouvido, ou escreve o que disse.

## Consequências

`estado.sombra` é opcional: guarda a contagem por dia e, por aula, quantas frases e o melhor resultado. Entra no backup e é validado.
Não cria evidência nem muda a agenda do FSRS: o reconhecedor erra, e pronunciar não é saber a regra. Cinco frases num dia contam para
a sequência. A porcentagem diz o que foi entendido, não é nota de sotaque. No Chrome, a fala passa pelo serviço do Google, e a tela avisa.

## Validação

Testes de unidade e de navegador com player e microfone falsos. Vídeo e microfone reais não foram testados no ambiente de desenvolvimento.
