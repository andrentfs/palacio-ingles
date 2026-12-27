# 0049 — Legenda clicável na Fala conectada

**Status** — Implementado localmente em 26/12/2026. Continua o [ADR 0046](0046-fala-conectada.md).

## Decisão

- A lição usa a mesma legenda das aulas (ADR 0034): acompanha a fala, cada palavra é tocável (tradução, som e guardar para revisar), e há frase
  anterior, próxima e repetir na voz do professor.
- As legendas passam pela mesma conversão das aulas, em `scripts/build_curso.py`. A lição que tem legenda leva `legenda: true`; sem ela, vale a do YouTube.
- A palavra guardada na trilha fica sem aula do curso, com o vídeo e o trecho de origem.
- A aula 159 passou para o vídeo novo da planilha, com 3 perguntas.

## Limites

As 37 lições têm legenda. As 12 essenciais (aulas 5 a 140) têm também a faixa de tradução em português, igual à das aulas; as outras 25 ainda não.
Várias legendas são automáticas do YouTube, sem pontuação e com erros de reconhecimento: a tradução segue o que é dito, não o erro da legenda.
A marca ">>" de troca de pessoa é retirada das legendas.

A frase escolhida em "Próxima frase" fica à vista até o vídeo chegar nela, também nas aulas: num bloco com um tempo só, o trecho começa em frases anteriores.
