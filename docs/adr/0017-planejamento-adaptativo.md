# 0017 — Motor de planejamento adaptativo

**Status** — Proposto · implementação local em 12/12/2026.

## Contexto

O tempo disponível precisa comportar revisões, reforço e aprendizagem de conteúdo novo.

## Decisão

A função pura `montar` em `assets/core/plano.js` recebe relógio local, configuração, aulas, progresso, durações e sinais da F4. Priorizar revisões disponíveis, depois reforço de uma dificuldade aberta no app ou, na ausência dela, de uma aula com erros externos nos últimos 30 dias. Identificar a origem. O ritmo leve, regular ou intensivo reserva respectivamente 15, 10 ou 5 minutos de reforço quando há sinal.

Reservar conversa opcional de 10 minutos (15 com foco em fala), limitada a um terço do tempo livre e com mínimo de 5 minutos. A ação abre Prompts, sem envio automático. Em seguida, percorrer aulas pendentes na ordem do curso. Multiplicar a estimativa de fala por dois ou a de escrita por 1,5 conforme o objetivo. Descontar percentual assistido, fração da fila de prática resolvida e etapas concluídas. A liberação de prática continua em 80% ou por confirmação explícita.

Dividir tarefas longas entre blocos e dias. Os intervalos cabem na disponibilidade total. Se o saldo final só comportaria uma pausa, incorporá-lo ao último bloco.

## Alternativas

Uma quantidade fixa de aulas ignora vídeos longos. Alterar a fila FSRS por causa de sugestões externas violaria a ADR 0008.

## Consequências

A agenda orienta o estudo. Não libera etapas, não conclui aulas, não grava notas e não gera novos exercícios. A recuperação direcionada por habilidade fica na ADR 0021.
