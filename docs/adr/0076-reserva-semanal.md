# 0076 — Reserva opcional do Professor semanal

**Status** — Implementado localmente

## Contexto

A lista da ADR 0072 ficava separada da agenda. Copiar a semana inteira poderia substituir prioridades do aluno.

## Decisão

Após confirmação, permitir uma reserva por dia local. Deduzir do saldo após revisões e antes das novas aulas. A atividade de revisão já está no FSRS. Manter os limites de duração e a lista de rotas permitidas da importação. Guardar índice, data e segundos usados no plano semanal local.

## Alternativas

Aceitar automaticamente o JSON daria ao serviço externo poder sobre a agenda.

## Consequências e validação

A reserva vence no fim do dia, pode ser retirada ou trocada e não altera uma sessão em andamento. A tela Meu plano mostra os minutos que couberam. Testar folga, uso parcial, fechamento, expiração e backup antigo.
