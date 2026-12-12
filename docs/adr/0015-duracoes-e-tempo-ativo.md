# 0015 — Duração dos vídeos e tempo de estudo ativo

**Status** — Proposto · implementação local em 12/12/2026.

## Contexto

As 264 aulas usam 247 vídeos. Consultar o player em cada previsão exigiria carregar aulas que o aluno ainda não abriu.

## Decisão

O catálogo local `assets/core/duracoes.js` guarda segundos por ID. Em 12/12/2026, 235 durações vieram dos metadados e do player do YouTube. Para 12 vídeos sem confirmação usamos o fim da última legenda local arredondado para cima. Na aula 260, substituímos o vídeo indisponível por [Learn How to Describe People in English](https://www.youtube.com/watch?v=Rlowca4wxYk), de 7min14s. O trecho sobre pessoas excêntricas começa aos 2min20s. A agenda identifica essas exceções. Ao trocar um vídeo, conferir a duração e atualizar o catálogo e as exceções no mesmo commit.

Com o plano ativo, contabilizar segundos de reprodução em aba visível e de interação nas etapas de prática, produção de frase, fala e revisão. Parar após 90 segundos sem interação fora do vídeo. Descartar saltos de relógio superiores a cinco segundos. Salvar no mecanismo transacional existente, a cada 30 segundos ativos e nas gravações normais. Guardar totais por aula e etapa, sem histórico de teclas ou movimentos.

Usar o tempo das etapas concluídas de pelo menos 30 segundos, suavizado com três amostras iniciais. Para o vídeo, estimar o fator de tempo observado em relação ao catálogo e aceitar fatores de 0,75 a 2. Para prática, frase e fala, partir de 10, 4 e 3 minutos. A previsão de revisão começa em 4 minutos por cartão disponível.

## Alternativas

Uma média única ignora a duração dos vídeos. Cronometrar uma aba aberta incluiria boa parte das interrupções.

## Consequências

A medição é aproximada. Fechar a aba antes de salvar pode perder segundos. Estudo fora do app depende de confirmação manual. O player pode recusar a velocidade solicitada. A granularidade atual é por etapa, sem médias por tipo de exercício.
