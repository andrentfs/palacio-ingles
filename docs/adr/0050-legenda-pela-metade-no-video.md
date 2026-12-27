# 0050 — Legenda com metade dentro do vídeo

**Status** — Proposto em 27/12/2026, a pedido do André. Substitui, só para a legenda, o "nada por cima" da [ADR 0037](0037-player-dentro-das-regras.md).

## Decisão

- A caixa preta da legenda sobe metade da altura dela e entra no pé do vídeo, nas aulas e na Fala conectada. A tradução e os botões sobem junto.
- Com o mouse no vídeo, a legenda desce e libera os controles do YouTube. Ela só volta quando o mouse sai do bloco inteiro.
- No celular não há mouse: ao tocar no player, ela desce por 4 segundos.
- Com o vídeo parado, o painel do site reserva o espaço da legenda. Na pergunta, a legenda fica embaixo.

## Risco aceito

As regras do YouTube proíbem elementos na frente do player, e a ADR 0037 tinha tirado a legenda de lá por isso. A legenda cobre uma faixa do pé do vídeo
enquanto ele toca. Para voltar atrás, basta trocar a margem de `.vleg` por `8px` em `assets/style.css`.
