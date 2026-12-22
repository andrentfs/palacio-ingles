# 0036 — Horas de inglês ouvido

**Status** — Implementado localmente em 22/12/2026 (`assets/core/escuta.js`, painel em `#progresso`).

## Decisão

Somar os segundos com o vídeo da aula tocando nesta aba e visível, por dia, em `estado.escuta`. O aluno pode somar minutos
ouvidos fora do site (1 a 600). A tela mostra o total, os últimos 7 dias e quanto falta para o próximo marco. Horas medem
exposição: a tela não associa marco a nível de inglês.

Funciona sem o plano ativado e não substitui o tempo de estudo da [ADR 0015](0015-duracoes-e-tempo-ativo.md).

## Consequências e validação

Grava a cada 30 segundos, junto com o progresso. O minuto lançado à mão não é verificável e fica guardado em separado.
