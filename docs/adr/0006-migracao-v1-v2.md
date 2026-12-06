# 0006 — Migração do progresso v1 para v2

**Status:** Aceito em 06/12/2026.

## Contexto
Há alunos com progresso v1 no navegador e em exportações copiadas.

## Decisão
- A chave do `localStorage` continua `palacio-ingles-v1`; o formato ganha `"v": 2`.
- Antes de migrar, o texto v1 vai para `palacio-backup-v1`, gravado uma vez só.
  Sem espaço para esse backup: migra em memória, não grava por cima e avisa.
- Os campos das aulas ficam como estavam. As filas em andamento trocam a posição pelo ID.
- Os contadores de erro continuam valendo (chave pelo ID) e o original fica em
  `legado.erros`, como evidência agregada de origem legada.
- Nenhum evento histórico é criado e nenhuma nota retroativa vai para o FSRS: as aulas já
  concluídas ganham um cartão "pendente da primeira avaliação real".
- Migrar de novo não muda nada. Importar aceita v1 e v2.
- Falha na migração: o app usa o progresso como estava e não grava por cima.

## Consequências
Progressos antigos não têm histórico por tentativa; ele começa a existir a partir da v2.
