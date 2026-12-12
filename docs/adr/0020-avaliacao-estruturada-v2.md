# 0020 — Avaliações estruturadas de IA v2

**Status** — Proposto · futuro em 12/12/2026.

## Contexto

Classificar texto livre por palavras limita o diagnóstico de erros parciais.

## Decisão

Projetar um contrato versionado que preserve a leitura da v1. Separar habilidade, tipo de erro, resposta esperada, explicação e aspectos parcialmente corretos. Manter as quatro categorias de resultado atuais para comparação e a origem externa não verificada. Definir limites, validação e exemplos antes de habilitar importações v2.

## Alternativas

Alterar o significado dos resultados v1 invalidaria as comparações históricas.

## Consequências

Depende de testes de compatibilidade e auditoria do importador. A F5 continua lendo o contrato v1.
