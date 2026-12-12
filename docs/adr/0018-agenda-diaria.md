# 0018 — Agenda diária e calendário

**Status** — Proposto · implementação local em 12/12/2026.

## Contexto

O aluno precisa reconhecer a próxima atividade e o tempo restante sem montar uma lista à mão.

## Decisão

Exibir `#plano` na navegação. Após adesão, abrir a agenda quando não houver rota explícita. Manter `#palacio` e links diretos existentes. Mostrar hoje e os seis próximos dias, folgas, horários, duração e atividades divididas. Datas usam calendário local, com indicação de horários após meia-noite. Dias futuros são previsões.

A ação principal abre a revisão, uma aula na etapa permitida ou a preparação de uma conversa. Retomar vídeo incompleto perto do primeiro trecho não visto. Permitir confirmar pausas e atividades opcionais. Ao concluir uma aula com a rotina ativa voltar ao plano.

## Alternativas

Uma agenda gravada com datas absolutas ficaria desatualizada após importar progresso ou adiantar atividades.

## Consequências

O calendário é calculado ao abrir a tela. O aluno pode continuar fora da agenda e escolher outra aula pelo Palácio. Confirmar uma atividade opcional contabiliza o tempo estimado, sem criar evidência de aprendizagem.
