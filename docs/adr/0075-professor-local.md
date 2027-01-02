# 0075 — Professor adaptativo local

**Status** — Implementado localmente

## Contexto

O mapa agrupa erros, mas o aluno ainda precisava escolher o que reforçar.

## Decisão

Cruzar as questões ainda erradas dos últimos 30 dias com a fila disponível. Escolher o primeiro tema do mapa com ao menos duas questões distintas elegíveis. Desconsiderar pulos como último resultado. Priorizar essas questões no treino e sua aula no reforço do plano.

## Alternativas

Uma avaliação de voz ou uma sugestão externa isolada seria uma evidência fraca para esse diagnóstico.

## Consequências e validação

Sem evidência suficiente, preservar a seleção normal. Não atribuir nível ou domínio. Testar repetições da mesma questão, recuperação e ausência de dados.
