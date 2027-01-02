# 0083 — Imersão progressiva

**Status** — Implementado localmente

## Contexto

Alunos precisam de quantidades diferentes de suporte em português.

## Decisão

Pilotar a ocultação gradual de traduções em conversas e histórias. Deixar o aluno selecionar o grau de apoio e revelar texto a qualquer momento. Preservar instruções de segurança e acessibilidade.

## Alternativas

Retirar o apoio por número de aulas concluídas confundiria conclusão com domínio.

## Consequências e validação

Validar reversão, uso com teclado e registro explícito da ajuda. Comparar respostas independentes em atividades equivalentes.

## Implementação

A preferência é compartilhada entre conversas e histórias. O padrão mostra o inglês. As outras opções mostram a tradução junto ou priorizam o áudio. Ao concluir uma conversa, o resumo compara turnos sem apoio com a tentativa anterior da mesma conversa e mesma extensão. Só fica guardada uma sequência de indicadores de ajuda por conversa. O resultado não mede pronúncia. Nas histórias e fábulas, o uso do texto marca a tentativa inteira como assistida.
