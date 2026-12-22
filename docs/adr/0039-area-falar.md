# 0039 — Área Falar

**Status** — Implementado localmente em 22/12/2026 (`#falar`). Veio do Palácio do Espanhol, a pedido do André.

## Contexto

O curso ensina a entender. Falar era só repetir: os exemplos da aula e a [Sombra](0038-sombra.md). Para falar, o aluno precisa
responder sem roteiro, buscar a frase na memória e não travar. O site não tem servidor nem chave de IA.

## Decisão

Uma área **Falar**, com uma missão por dia de uns 15 minutos:

- **Conversas** (`#falar-conversa-N`): 30 situações, da mais fácil à mais difícil, com 6 falas do aluno cada. A resposta vale quando
  cumpre o objetivo, por palavras-chave com alternativas, e não por ser igual ao modelo. Repetir a pergunta não vale. Estrelas: 1 por
  concluir, 2 sem ver respostas, 3 sem ver respostas e só de ouvido.
- **Frases de memória** (`#falar-frases`): lê em português e diz em inglês. Vêm das aulas concluídas e das conversas feitas, com
  intervalos de 1, 3, 7, 16, 35 e 80 dias. É um baralho separado do FSRS: dizer a frase e saber a regra são coisas diferentes.
- **Sons** (`#falar-som-id`): 14 sons difíceis para brasileiros, primeiro ouvindo pares, depois dizendo.
- **Um minuto falando** (`#falar-minuto-N`): 60 segundos sem parar, depois 45 e 30 com as mesmas ideias. Mede palavras por minuto.
- **Portinglês** (`assets/core/portingles.js`): aponta os erros mais comuns de quem pensa em português, como "I have 30 years". Só entra
  o que está sempre errado. Não achar erro não quer dizer que a frase está certa, e a tela diz isso.

A Sombra fica dentro da área e soma na mesma meta: 20 falas por dia. Cinco falas contam para a sequência. No celular, Falar entra na
barra de baixo no lugar de Palavras, que passa para "Mais".

O reconhecimento de fala é do navegador (Chrome) e erra: o aluno sempre pode dizer que o microfone errou, ou escrever. O conteúdo fica
em `conteudo/conversas-*.txt`, `sons.txt` e `temas.txt`; `node scripts/build_fala.js` gera `data/fala.json` com a mesma regra que o site
usa para aceitar respostas, e para se um modelo não passar pelas próprias chaves.

## Alternativas

Conversa livre com IA dentro do site: exigiria servidor e chave paga. Fica como opção, por prompt copiado. Nota de pronúncia: o
navegador só devolve texto, então o site diz o que foi entendido e não dá nota de sotaque.

## Consequências

`estado.fala` é opcional: guarda contagens, datas e intervalos, entra no backup e é validado. O áudio não é guardado. No Chrome, a fala
passa pelo serviço do Google, e a tela avisa. O conteúdo foi escrito com IA e ainda não foi revisado por um professor de inglês.

## Validação

Testes de unidade e de navegador com voz e microfone falsos. Os alarmes do portinglês foram conferidos contra 45.920 linhas de legenda.
Microfone real não foi testado no ambiente de desenvolvimento.
