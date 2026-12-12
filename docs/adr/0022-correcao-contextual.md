# 0022 — Correção contextual de frases

**Status** — Proposto em 12/12/2026 e implementado na branch local.

A [ADR 0028](0028-motor-local-correcao.md) substitui a autoavaliação manual descrita abaixo por uma verificação local com três resultados possíveis.

## Contexto

Uma afirmativa gramaticalmente correta não satisfaz um pedido de negativa. A etapa Sua frase precisa separar o cumprimento da tarefa da gramática e da naturalidade.

## Decisão

Manter autoavaliação e cópia manual. Conferir localmente a presença de estruturas explicitamente exigidas em tarefas catalogadas. Na primeira aula exigir he ou she e a contração doesn’t. Nas aulas 2 a 6 verificar os pronomes, artigos, preposições ou conectivos indicados pelo enunciado. As demais usam o enunciado completo no prompt e a conferência do aluno. Aceitar apóstrofo reto ou tipográfico. Ausência bloqueia o avanço e produz uma orientação específica. Presença não prova que a frase está correta. Preservar conclusões e vereditos antigos até que o aluno edite a frase.

Gerar no navegador um prompt que identifica aula e frase, pede análise de tarefa, gramática e naturalidade, uma explicação em português, um exemplo e uma dica da cena. Tratar a frase como dado. Para abrir com Claude ou ChatGPT, oferecer compartilhamento opcional com confirmação por clique. Explicar que o texto irá no endereço, poderá ficar no histórico e poderá ser enviado automaticamente. Montar o endereço somente depois da confirmação. A simples geração, cópia e download continuam sem dados na URL. O envio opcional da prévia da ADR 0011 exige a mesma confirmação e conferência de atualidade. Se o link for longo ou o provedor ignorar o preenchimento, manter a cópia manual.

Permitir colar JSON e verificar tamanho, esquema, aula, correspondência literal da frase e coerência do veredito. Tratar todo texto como externo e exibir como texto simples. Editar a frase invalida o resultado e impede aplicar uma resposta atrasada. Oferecer nova tentativa sem mostrar o modelo. Registrar dificuldades de produção separadamente dos resultados dos exercícios. Não alterar FSRS, taxas de acerto ou inferir domínio.

## Alternativas

Obrigar acesso à IA quebraria a ADR 0002. Aceitar apenas o veredito não detecta uma correção de outra frase.

## Consequências e validação

Cobrir o caminho manual, dados adversos, cancelamento do envio, conflito de tarefa, resposta atrasada, reescrita e recuperação sem dupla contagem. O compartilhamento por URL é uma exceção explícita e opcional à proteção B8. Nunca incluir o progresso completo ou dados além da prévia que o aluno selecionou.
