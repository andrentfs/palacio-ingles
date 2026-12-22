# 0035 — Por onde começar

**Status** — Implementado localmente em 22/12/2026 (rota `#nivelamento`, `assets/core/nivelamento.js`).

## Contexto

Todo aluno começava na aula 1, inclusive quem já sabe o básico.

## Decisão

Usar 32 questões de escolha que já existem, quatro por ambiente. O teste sobe ou desce de ambiente: três certas passam, duas
erradas param. A recomendação é o primeiro ambiente em que faltou base, com as aulas dos erros anteriores para rever.
A escolha é do aluno e fica em `estado.nivelamento.comeco`. O percurso passa a começar ali; as aulas anteriores continuam
abertas e vão para o fim, inclusive no plano.

O teste **não dá nota, nível nem certificado** e as respostas não viram evidência de estudo: o aluno ainda não fez as aulas.

## Consequências e validação

A ordem dos ambientes é temática, não uma escala oficial de dificuldade; o resultado é um ponto de partida, não um diagnóstico.
Testes: questões existentes e do ambiente certo, término garantido e percurso sem aula perdida.
