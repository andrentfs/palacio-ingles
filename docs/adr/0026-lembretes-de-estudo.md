# 0026 — Lembretes de estudo e revisão

**Status** — Proposto em 12/12/2026.

## Contexto

Os horários dos avisos devem acompanhar a agenda real e respeitar dias de descanso.

## Decisão

Começar com lembretes dentro do aplicativo usando a mesma projeção das ADRs 0017–0019. Permitir ativar e cancelar separadamente avisos de estudo e revisão. Respeitar fuso local, folgas, meta excepcional e horários de silêncio. Deduplicar por dispositivo, dia e atividade. Recalcular após alterações e evitar avisos de tarefas concluídas.

Notificações com o app fechado ficam condicionadas a suporte do dispositivo e decisão específica sobre serviço de push, assinaturas, retenção e custo. A ADR 0027 autoriza apenas sincronização. Solicitar permissão do sistema somente após ação explícita. Nunca incluir frases ou resultados pessoais na tela bloqueada.

## Alternativas

Um temporizador de página não garante execução com o aplicativo fechado.

## Consequências e validação

Validar recusa, revogação, mudança de fuso, rotina alterada, ausência de rede e múltiplas abas. O estudo permanece acessível sem permissões.
