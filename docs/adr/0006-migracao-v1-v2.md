# 0006 — Migração do progresso v1 para v2

**Status:** Aceito em 06/12/2026.

## Contexto
Há alunos com progresso v1 no navegador e em exportações copiadas.

## Decisão
- O progresso migrado vai para uma chave nova, `palacio-ingles-v2` (revisto pelo ADR 0009
  depois da auditoria: gravar v2 na chave v1 apagava o que uma aba antiga gravasse depois).
  A chave `palacio-ingles-v1` passa a ser só lida.
- Antes de migrar, o texto v1 vai para `palacio-backup-v1`, gravado uma vez só.
  Sem espaço para esse backup: migra em memória, não grava e avisa.
- Se o v1 mudar depois da migração (aba antiga ainda aberta), o app avisa e oferece baixar,
  usar o v1 novo (com backup do atual) ou ignorar.
- Os campos das aulas ficam como estavam. As filas em andamento trocam a posição pelo ID.
- Os contadores de erro continuam valendo (chave pelo ID) e o original fica em
  `legado.erros`, como evidência agregada de origem legada. `legado.errosId` guarda esses
  erros já com IDs: é a linha de base que a revisão soma aos eventos (sem contar duas vezes
  o mesmo erro).
- As apostas nas pausas do vídeo passam a ser guardadas pelo ID da pausa
  (`apostasId`, `reveladasId`); o mapa original fica como estava.
- Nenhum evento histórico é criado e nenhuma nota retroativa vai para o FSRS: as aulas já
  concluídas ganham um cartão "pendente da primeira avaliação real".
- Migrar de novo não muda nada. Importar aceita v1 e v2.
- Falha na migração ou versão futura: o app usa o progresso como estava, entra em modo
  bloqueado (não grava) e oferece baixar o texto original.

## Consequências
Progressos antigos não têm histórico por tentativa; ele começa a existir a partir da v2.
