# 0054 — Voz na aula e compreensão oral

**Status** — Implementado localmente · CI pendente

## Contexto

A leitura em voz alta e os minutos ouvidos não medem compreensão de um diálogo.

## Decisão

Compartilhar seleção de voz e hipóteses do reconhecimento com Falar. Oferecer ditado editável e fala de memória. Pilotar perguntas revisadas em diálogos existentes com transcrição recolhida e controles de pausa.

## Consequências e validação

Contar a fala uma vez. Separar primeira resposta sem apoio de repetição, transcrição consultada e áudio incompleto. Sem áudio, oferecer leitura e excluir a tentativa da métrica de escuta.
