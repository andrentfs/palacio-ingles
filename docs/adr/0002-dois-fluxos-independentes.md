# 0002 — Fluxo principal sem IA; fluxo com IA opcional

**Status:** Aceito em 06/12/2026.

## Contexto
O aluno precisa de revisão espaçada mesmo sem usar nenhuma IA (ADR 0001, item 8).

## Decisão
- **Fluxo principal:** estudar → praticar → registrar evidências → agendar com FSRS →
  revisar (seção "Revisar hoje") → atualizar o histórico. Funciona inteiro no navegador.
- **Fluxo complementar (F2 e F3, ainda não implementado):** analisar o histórico →
  gerar prompt → copiar → estudar na IA escolhida → importar, se quiser, a avaliação.
  Esse fluxo só lê o que o principal registrou.

## Alternativas descartadas
Colocar a IA no centro do ciclo (o app deixaria de servir a quem não usa IA).

## Consequências
O fluxo principal tem testes próprios e não pode depender de nada do fluxo com IA.
