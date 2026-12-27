# 0049 — Legenda clicável na Fala conectada

**Status** — Implementado localmente em 26/12/2026. Continua o [ADR 0046](0046-fala-conectada.md).

## Decisão

- A lição usa a mesma legenda das aulas (ADR 0034): acompanha a fala, cada palavra é tocável (tradução, som e guardar para revisar), e há frase
  anterior, próxima e repetir na voz do professor.
- As legendas passam pela mesma conversão das aulas, em `scripts/build_curso.py`. A lição que tem legenda leva `legenda: true`; sem ela, vale a do YouTube.
- A palavra guardada na trilha fica sem aula do curso, com o vídeo e o trecho de origem.
- A aula 159 passou para o vídeo novo da planilha, com 3 perguntas.

## Limites

18 das 37 lições têm legenda, incluindo as 12 essenciais. Faltam 19, e também as aulas 164, 241 e 255, que esperam o download. As legendas da trilha
ainda não têm tradução em português. Várias são automáticas do YouTube, sem pontuação e com erros de reconhecimento.
