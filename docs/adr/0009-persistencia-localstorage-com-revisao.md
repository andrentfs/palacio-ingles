# 0009 — Persistência no localStorage com revisão, autor e detecção de conflito

**Status:** Substituído pelo [ADR 0010](0010-persistencia-indexeddb-transacional.md) em 06/12/2026. A segunda
auditoria reproduziu a perda de dados que este desenho só detectava depois do fato.
Mantido como registro histórico.

~~Aceito em 06/12/2026, depois da auditoria independente de F0/F1 (achados A1, A2, A3).~~
Complementa o ADR 0003 e revisa a parte de chaves do ADR 0006.

## Contexto
A auditoria mostrou que o progresso podia ser perdido em silêncio: duas abas gravavam por
cima uma da outra, uma aba da versão anterior aberta durante a migração continuava gravando,
uma leitura que falhava era tratada como "sem progresso" e um documento inválido era
substituído por um estado vazio. O app é estático (GitHub Pages), sem servidor: tudo fica no
navegador do aluno.

## Decisão
- **Chaves.** O documento atual fica em `palacio-ingles-v2`, num envelope
  `{formato: 'palacio/2', rev, autor, gravadoEm, v1Visto, estado}`. A chave
  `palacio-ingles-v1` passa a ser só lida pela versão nova; uma aba antiga continua
  gravando lá sem apagar nada da v2, e a versão nova avisa quando o v1 mudar depois da
  migração (baixar, usar ou ignorar).
- **Gravação síncrona com revisão.** Cada gravação relê o documento, confere se a revisão é
  a que a aba conhece e grava `rev + 1` com o identificador da aba, tudo na mesma tarefa.
  Revisão diferente: não grava e a aba entra em modo de conflito (guarda o que só ela tinha
  em `palacio-nao-gravado-*` e oferece recarregar e baixar).
- **Detecção depois do fato.** O localStorage não é transacional entre processos: duas abas
  ainda podem gravar a mesma revisão quase juntas. O evento `storage` mostra a gravação da
  outra aba; mesma revisão com outro autor = a gravação desta aba foi coberta, e ela entra
  em conflito do mesmo jeito. Nada se perde em silêncio, mas o aluno pode ter de escolher.
- **Os oito casos de leitura e gravação** são distintos (chave ausente, falha de leitura,
  documento inválido, parcialmente recuperável, versão incompatível, falha de escrita,
  falha de backup, limite de espaço). Em todos que não são "ausente" ou "ok", o texto
  original é preservado (`palacio-corrompido-*`) e pode ser baixado como arquivo; a página
  entra em modo bloqueado e não grava por cima. Itens inválidos de um documento legível vão
  para `quarentena`, sem descarte.
- **Importar, restaurar e apagar** validam tudo antes, fazem backup do estado atual
  (`palacio-backup-anterior`) e só trocam o estado na memória depois de a gravação ser
  confirmada. Falha de backup cancela a operação.
- **Operações assíncronas** (FSRS, carregamento) carregam a "época" do progresso e o
  identificador da sessão; se o progresso foi trocado no meio, o resultado é descartado.
- **Aviso de crescimento.** O aviso aparece com o documento acima de 1,5 milhão de
  caracteres ou com tudo o que é do Palácio acima de 3 milhões. O limite comum do
  localStorage é ~5 milhões de caracteres por site, e um backup do mesmo tamanho precisa
  caber. Medidas atuais: ~130 caracteres por evento, ~1,5 mil por linha do revlog.

## Alternativas avaliadas
- **Web Locks em volta da gravação.** Testado e removido: a gravação vira assíncrona, o
  estado pode mudar entre pedir o lock e gravar, recarregar a página durante a espera perde
  a gravação, e o lock não torna o localStorage transacional entre processos. Gerou um teste
  intermitente.
- **IndexedDB agora.** Daria transações de verdade (`readwrite` serializa gravações na mesma
  base) e muito mais espaço, mas a API é assíncrona: o `save()` do app, o fluxo de
  importação e todos os testes de persistência mudariam, e uma aba da versão anterior
  continuaria no localStorage. O ganho real hoje é pequeno para um documento que, pelas
  medidas acima, fica abaixo de 1 MB por anos de uso normal.
- **BroadcastChannel para coordenar abas.** Ajuda a avisar, não impede a corrida; o evento
  `storage` já cobre o aviso.

## Quando migrar para IndexedDB (critérios)
Migrar quando acontecer qualquer um destes:
1. um progresso real exportado passar de 1 MB, ou o aviso de crescimento aparecer para
   alunos reais;
2. houver relato de falha por limite de espaço;
3. o app precisar guardar áudio gravado ou outro conteúdo binário;
4. o conflito entre abas aparecer com frequência no uso real.
A troca fica concentrada em `assets/core/armazem.js` e no `save()` do app; a migração lê a
chave v2 do localStorage, grava no IndexedDB e mantém a chave antiga como backup.

## Consequências
- O aluno pode ver um aviso de conflito ao usar duas abas ao mesmo tempo; nenhum dado é
  descartado sem ele decidir.
- As cópias guardadas (`palacio-corrompido-*`, `palacio-nao-gravado-*`) ocupam espaço até o
  aluno descartá-las na página de revisão.
- Não houve validação em aparelho físico: os testes usam Chromium com Playwright.
  Firefox e WebKit não puderam ser instalados no ambiente de teste.
