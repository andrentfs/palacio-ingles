# 0056 — Treinar erros de uma avaliação externa

**Status** — Implementado localmente · CI pendente

## Contexto

Os relatórios importados identificam dificuldades específicas.

## Decisão

Permitir selecionar erros nos detalhes e revisar um pedido com exemplos novos. Usar somente os itens escolhidos, tratar o texto importado como dados e pedir nova sessão no formato v2. Aceitar relatórios v1 sem inventar campos ausentes.

## Consequências e validação

Testar seleção parcial, sessão duplicada e comparação com ajuda separada. Manter resultados externos fora da recuperação local e evitar contagem dupla no plano.
