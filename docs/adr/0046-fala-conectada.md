# 0046 — Fala conectada no meio do curso

**Status** — Implementado localmente em 26/12/2026. Fonte: aba "Connected Speech" da planilha, com 37 vídeos.

## Contexto

Nenhuma das 264 aulas era dedicada a connected speech, e é ela que separa quem lê bem de quem entende um nativo. Fazer os 37 vídeos antes
do curso (cerca de 8 horas) travaria quem ainda está no Present Simple.

## Decisão

- **Trilha própria, dentro do curso.** As lições ficam em `conteudo/fala-conectada.txt` e vão para `curso.conectada`. A numeração, os cômodos e o
  progresso das 264 aulas não mudam.
- **Cada lição entra depois de uma aula**, sempre no fim de um dia. As 12 essenciais ficam na primeira metade, perto do assunto (o -S depois do
  Present Simple, o -ED depois do Past simple). 24 aprofundam na segunda. A masterclass de 1h50 é opcional.
- **No máximo uma por dia.** Quem já passou do ponto recebe as de trás uma a uma, espaçadas no plano.
- **A lição:** vídeo, regra ("escreve" e "soa") e 5 ou 6 frases para ouvir, escrever e dizer. "Gonna" e "going to" valem o mesmo. A frase errada volta
  uma vez no fim. Se o vídeo não abrir, o treino funciona sem ele.
- **Aparece em:** página do dia, Falar, Mais, Estudar agora (a partir de 20 minutos), Meu plano e previsão de término.
- **Conversa com IA:** o pedido leva as 5 lições feitas mais recentes e manda a IA usar e pedir essas ligações. Por texto ela não ouve a pronúncia, e o
  pedido diz isso. O contrato da avaliação não mudou.
- As frases das lições feitas entram nas frases de memória.

## Consequências

Coleção nova e opcional `conectada` (`feitas` e `pos`). A previsão do curso cresce com as lições. A coluna "soa" é uma aproximação para brasileiros,
não é transcrição fonética, e não foi revista por um professor.
