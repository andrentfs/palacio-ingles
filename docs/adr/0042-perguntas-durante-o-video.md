# 0042 — Perguntas durante o vídeo em todas as aulas

**Status** — Implementado localmente em 23/12/2026.

## Contexto

As aulas 1 a 35 pausavam o vídeo para o aluno apostar no que o professor ia dizer. Tentar lembrar antes de ouvir ajuda a guardar, e a
pausa impede de assistir no automático. As outras 229 aulas não tinham perguntas.

## Decisão

Duas ou três perguntas em cada aula com legenda: 638 novas, em 219 aulas, lidas a partir da legenda de cada vídeo. Dez aulas não têm
legenda (90, 92, 113, 127, 143, 174, 179, 189, 221 e 260) e ficam sem perguntas, porque o tempo e a resposta seriam palpite.

- A pergunta é em português e fala do que vem a seguir **naquele vídeo**, não do tema em geral. Alguns vídeos tratam de outro assunto;
  a pergunta segue o vídeo.
- A pausa cai antes do começo **certo** da fala que responde. Quando a legenda só dá o tempo de um bloco, vale o começo do bloco
  ([ADR 0030](0030-ditado-com-trechos-do-video.md)). A legenda da resposta só aparece depois da pausa.
- `scripts/perguntas_video.py` mostra os trechos de cada legenda e grava a linha `Q:` com os tempos, a partir do número da linha. Recusa
  pausas coladas, resposta que demora mais de 60 segundos e linha que não existe.
- As pausas novas levam `~` (`Q: ~1:14.3 > 1:32.3`): caem entre duas linhas e não recortam a legenda. Assim nenhuma tradução se perde.
- A posição da resposta certa varia.

## Alternativas

Gerar perguntas por modelo, no navegador: exigiria chave e servidor, e ninguém conferiria o texto. Usar os exercícios da aula: já
aparecem na etapa Praticar e não têm relação com o momento do vídeo.

## Consequências

As perguntas novas entram na prática (até duas por aula) e na revisão, como as anteriores. O conteúdo foi escrito com IA a partir das
legendas e não foi revisado por um professor de inglês; as legendas automáticas têm erros. Quem não quer pausas desliga na própria aula.
