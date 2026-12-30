# 0065 — Compreensão oral nos 40 diálogos

**Status** — Implementado na branch de desenvolvimento

## Contexto

A área Falar oferecia perguntas de compreensão apenas nas cinco primeiras conversas.

## Decisão

Uma pergunta com três alternativas por diálogo usa as falas e respostas-modelo. A tela destaca o primeiro diálogo pendente e permite escolher outro. Após responder, seguir para o próximo pendente em ordem circular. Depois de todos respondidos, repetir em sequência.

## Consequências e validação

O contador inclui todas as respostas. Preservar separadamente primeira e última tentativa, leitura com apoio e escuta incompleta, conforme a ADR 0054. Verificar cobertura, backup e navegação do último para o primeiro diálogo.
