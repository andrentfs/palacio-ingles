# 0053 — Busca local, favoritos e recentes

**Status** — Validado em [c9e733f no GitHub Actions](https://github.com/andrentfs/palacio-ingles/actions/runs/52576135877). Unitários e conteúdo, Chromium, Firefox e WebKit passaram.

## Contexto

Aulas, fala conectada, conversas e sons ficam em telas diferentes.

## Decisão

Oferecer Acervo pelo Palácio e por Mais. Pesquisar títulos, exemplos e contexto sem diferenciar caixa ou acentos. Combinar tipo e situação. Abrir as rotas originais. Guardar apenas identificadores de favoritos e das 30 últimas atividades abertas pelo acervo, sem histórico de consultas.

## Consequências e validação

A coleção acervo é opcional e versionada no progresso. Abrir um item não conclui a atividade. Se os dados de voz falharem, manter aulas e fala conectada disponíveis. Testar filtros, favoritos após recarga, recentes sem repetição e validação do backup.
