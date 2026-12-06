# 0003 — Evidências só acrescentadas; persistência isolada

**Status:** Aceito em 06/12/2026.

## Contexto
O histórico do aluno é a base de tudo o que vem depois (agenda, prompts, painel).
Antes, o app guardava só um contador de erros que diminuía a cada acerto e a última frase.

## Decisão
- `eventos` (cada tentativa, pulo, pedido de regra, sessão interrompida) e `fsrs.revlog`
  (cada revisão, com o cartão antes e depois) só recebem novas linhas. Nada é apagado nem
  resumido sem o aluno pedir. A única alteração permitida é marcar uma tentativa como
  `contestada` quando o aluno diz que a resposta dele também estava certa.
- Os cartões FSRS em `fsrs.cartoes` são um cache: podem ser refeitos reaplicando o `revlog`.
- A persistência fica em `assets/core/armazem.js`, que recebe o `storage`. Hoje é o
  `localStorage`; trocar por IndexedDB muda só esse arquivo.
- Falha de escrita nunca é silenciosa: o app mostra um aviso fixo e pede para exportar.
  Antes de importar ou apagar, o estado atual vai para uma cópia (`palacio-backup-anterior`).

## Alternativas descartadas
Guardar um "perfil" consolidado (duas verdades); cortar eventos antigos ao chegar num limite.

## Consequências
O tamanho cresce com o uso: cerca de 125 bytes por evento e 700 por linha do `revlog`. Ao chegar perto do limite do
navegador (5 MB em geral), o aviso aparece e o aluno exporta; a migração para IndexedDB
é a saída planejada, não o descarte.
