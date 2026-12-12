# 0013 — Painel de aprendizagem

**Status** — Proposto em 12/12/2026 e implementado na branch da F4.

## Contexto

Uma avaliação externa pode registrar vários erros numa mesma aula. O estudante precisa distinguir o que fez no aplicativo do que uma IA relatou, comparar sessões e encontrar o próximo passo. Os dados têm origens e unidades diferentes. A revisão espaçada continua sob as regras das ADRs 0007 e 0008.

## Decisão

A página `#progresso` calcula uma projeção em memória do progresso v2. Não há gravação, migração, chamada a IA ou envio de respostas. O painel usa o curso local, as evidências existentes, o histórico de avaliações e o relógio recebido por parâmetro. Excluir uma avaliação remove sua contribuição no próximo cálculo.

- **Períodos.** Sete ou trinta dias de calendário local, incluindo hoje, ou todo o histórico até o instante de consulta. Eventos e revisões usam a data do app. Sessões externas usam a data de importação, inclusive para ordenação. O gráfico representa dias com respostas avaliadas, sem atribuir zero aos dias inativos.
- **No aplicativo.** Cada tentativa conta, inclusive as posteriores à primeira. Aplicam-se as regras de evidências da F2 para ajuda, contestação, versão da questão e pulos. Pular por falta de voz não entra no cálculo. Contadores agregados da v1 não viram tentativas. Atribuímos a resposta à aula de origem da questão.
- **Avaliações de IA.** Usamos os totais calculados pelo aplicativo a partir dos exercícios. Não usamos notas, níveis nem totais livres declarados pelo modelo. Duas sessões podem ser selecionadas para examinar o tamanho das amostras, aulas, modalidade, situação e diferença em pontos percentuais. Uma diferença não prova evolução de proficiência.
- **Indicador.** Acertos sem ajuda divididos pela soma de acertos sem ajuda, acertos assistidos e erros, por origem. Itens não avaliados ficam fora do denominador. Sem respostas avaliadas, não há taxa. O arredondamento ocorre apenas na apresentação.
- **Hoje.** A conclusão do curso e a disponibilidade de cartões refletem o estado atual, independentemente do período. Revisões disponíveis têm prioridade. Sem elas, o painel oferece uma aula com erro ainda aberto no período, depois uma aula com erro relatado pela IA e por fim a próxima aula do curso. A sugestão não altera a fila. Preparar um prompt seleciona a aula na tela de Prompts. A geração e a cópia continuam explícitas.
- **Privacidade.** O painel exibe apenas indicadores, nomes do catálogo local e metadados validados. Respostas e observações livres ficam no detalhe original. O painel não acrescenta textos da IA ao gerador de prompts.

## Alternativas descartadas

Uma média entre aplicativo e IA ocultaria a diferença entre as fontes. Gravar totais em uma nova coleção exigiria invalidá-los ao importar, excluir e restaurar o progresso.

## Consequências

O custo de cálculo cresce com o histórico. Os filtros ficam em memória. Material antigo sem versão compatível, sem instante válido ou sem exercício reconhecido pode aparecer no histórico sem entrar nas taxas do app. O mapa é definido na [ADR 0014](0014-mapa-de-habilidades.md).
