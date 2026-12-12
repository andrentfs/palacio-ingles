# 0016 — Preferências de estudo e disponibilidade semanal

**Status** — Proposto · implementação local em 12/12/2026.

## Contexto

Uma meta fixa de aulas por dia atende mal quem alterna dias longos e curtos.

## Decisão

O plano é opcional. Usar o campo `plano` versão 1 no progresso v2. Incluir configuração, totais de hoje e medições por aula no mesmo IndexedDB, exportação, restauração e controle de conflitos. Validar na importação e preservar um plano inválido já salvo em quarentena. A ausência do campo mantém o fluxo antigo.

O aluno escolhe minutos por dia da semana (0 para folga, máximo 720, pelo menos um dia ativo), horário inicial local, blocos de 25, 50 ou 90 minutos, pausas de 0, 5, 10 ou 15 minutos, velocidade entre 1× e 2× em passos de 0,25, objetivo, ritmo e conversa opcional. Sugerir 180 minutos de segunda a sábado às 19h, blocos de 50 e pausas de 10. Simular antes de salvar. Permitir ajustar apenas hoje e desativar o plano com confirmação.

Na aula, o seletor do vídeo começa com a velocidade do plano, ou 1× sem plano ativo. Ao escolher uma taxa diferente da planejada, pedir confirmação e explicar o impacto no cronograma. Cancelar preserva a taxa atual. Confirmar altera somente o player aberto. Exibir a taxa efetiva, sinalizar recusas e permitir voltar à taxa planejada quando disponível. A configuração semanal só muda em **Editar rotina**.

## Alternativas

Gravar uma segunda cópia no localStorage separaria a rotina do backup e das regras de concorrência.

## Consequências

A desativação remove configuração e medições do plano. O progresso pedagógico permanece. O horário é uma referência para organizar os blocos, sem alarmes ou integração com calendário externo.
