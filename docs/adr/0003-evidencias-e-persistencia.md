# 0003 — Evidências só acrescentadas; persistência isolada

**Status:** Aceito em 06/12/2026.

## Contexto
O histórico do aluno é a base de tudo o que vem depois (agenda, prompts, painel).
Antes, o app guardava só um contador de erros que diminuía a cada acerto e a última frase.

## Decisão
- `eventos` (cada tentativa, pulo, pedido de regra, sessão interrompida) e `fsrs.revlog`
  (cada revisão, com o cartão antes e depois) só recebem novas linhas. Nada é apagado nem
  resumido sem o aluno pedir. A única alteração permitida é marcar uma tentativa como
  `contestada` quando o aluno diz que a resposta dele também estava certa.
- Os cartões FSRS em `fsrs.cartoes` são um cache: podem ser refeitos reaplicando o `revlog`
  (há teste que faz isso). Cada linha do `revlog` leva (revisto depois da auditoria, A8):
  `sessao`; `eventos` (IDs das evidências daquela sessão, que também levam `sessao`);
  `questoes` com a versão respondida (`{id, v}`); `tentativas`, `pulos`, `resultados` e
  `regraVista`; `nota`; `inicio` e `t` (início da sessão e instante real da revisão);
  `cartaoAntes`, `antes` (log da biblioteca) e `depois`; e `agendador`
  `{lib, versao, modelo, fuzz, configHash}`. A configuração completa fica uma vez só em
  `fsrs.configs[configHash]`.
- **Reconstrução** (`fsrs.reconstruir`, revisto depois da segunda auditoria): cada linha é
  refeita com a configuração que ela registrou, não com a atual. Teste com duas
  configurações no mesmo histórico. Configuração ausente ou com hash que não confere: a
  reconstrução para, nada é refeito em silêncio. Linha registrada com outra versão da
  biblioteca é refeita com a atual e avisada. Linhas antigas, sem configuração, usam a
  padrão e também são avisadas.
- **Validação antes da normalização (terceira auditoria):** campo presente com tipo errado
  recusa o documento com o motivo (por exemplo, `eventos` como objeto). Campo ausente de um
  formato histórico é aceito e completado. Nada é trocado por uma lista ou objeto vazio em
  silêncio.
- **Eventos antigos sem `id`** recebem um na migração: determinístico, na ordem da lista, a
  partir do maior id existente. Os ids existentes, os vínculos do revlog e o conteúdo dos
  eventos não mudam, e rodar de novo não muda nada. Todo progresso aceito continua
  exportável, reimportável e restaurável (testes de ida e volta para v1, v2 antigo, eventos
  com e sem id, cópias, backup e progresso da versão IndexedDB).
- Cartão e revlog são comparados pelo valor (JSON canônico), não pela ordem das chaves.
- A sessão guarda a versão de cada questão ao começar. Se o catálogo mudar no meio (questão
  removida ou com versão nova), a sessão é interrompida (`interrompida`, motivo `catalogo`):
  a evidência fica, mas não vira nota para o conteúdo novo.
- A persistência fica no IndexedDB (`assets/core/banco.js`), com transações e controle de
  concorrência (ADR 0010). `assets/core/armazem.js` passou a ser só o leitor do formato
  antigo no localStorage, usado na migração.
- Falha de escrita nunca é silenciosa: o app mostra um aviso fixo e pede para exportar.
  Antes de importar ou apagar, o estado atual vai para uma cópia (`palacio-backup-anterior`).

## Alternativas descartadas
Guardar um "perfil" consolidado (duas verdades); cortar eventos antigos ao chegar num limite.

## Consequências
O tamanho cresce com o uso: cerca de 130 bytes por evento e 1,5 kB por linha do `revlog`. Ao chegar perto do limite do
navegador (5 MB em geral), o aviso aparece e o aluno exporta; a migração para IndexedDB
é a saída planejada, não o descarte.
