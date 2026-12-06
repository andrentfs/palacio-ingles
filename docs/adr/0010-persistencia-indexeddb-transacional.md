# 0010 — Progresso no IndexedDB, com transações e controle de concorrência

**Status:** Aceito em 06/12/2026, depois da segunda auditoria independente (SHA auditado
`0972053`); confirmado pela terceira (`519b1fa`), que aprovou o object store único para o MVP
e pediu as correções de recuperação registradas abaixo. **Substitui o ADR 0009** (localStorage com revisão e detecção de conflito
depois do fato).

## Contexto
A segunda auditoria reprovou o branch por dois P0:
1. **Concorrência entre abas.** No localStorage, duas abas podiam ler a mesma revisão e
   gravar uma por cima da outra. A detecção pelo evento `storage` acontecia depois da
   gravação e dependia de a outra aba estar aberta para recebê-lo. O teste
   `test_B1_alteracao_confirmada_nao_e_perdida_por_aba_atrasada` reproduz a perda de uma
   conclusão já confirmada.
2. **Backup e restauração.** Restaurar, importar e apagar gravavam primeiro o backup e
   depois o principal, em duas operações. Se a segunda falhasse, o backup que estava sendo
   restaurado já tinha sido sobrescrito (`test_B2_*`).

O localStorage não tem transações. Nenhuma ordem de gravações resolve os dois casos.

## Decisão
**IndexedDB nativo do navegador**, sem biblioteca, como única fonte de verdade do progresso.

### Abordagem escolhida: A (um object store, documento inteiro)
Banco `palacio-ingles`, versão 1, object store `registros` com chaves de texto:

| Chave | Conteúdo |
| --- | --- |
| `principal` | `{formato: 'palacio/idb1', rev, autor, gravadoEm, estado}` |
| `backup-anterior` | `{salvoEm, motivo, rev, estado}`: o estado antes da última troca inteira |
| `meta` | `{migracao: {de, em}, legado: {v1, v2}}`: hashes dos textos legados já vistos |
| `copia:<tipo>:<id>` | `{nome, tipo, salvoEm, texto}`: textos preservados exatamente como estavam |

Tipos de cópia: `nao-gravado` (conflito), `corrompido`, `legado-v1`, `legado-v2`,
`legado-backup`, `legado-copia`.

### Por que não B (stores separados para eventos, cartões, revlog...)
- **Atomicidade e concorrência:** A já resolve tudo com uma transação sobre um store. B
  exigiria transações sobre vários stores e um contador de revisão separado, com as mesmas
  garantias e mais pontos de falha.
- **Volume e desempenho:** o estado medido fica em ~130 caracteres por evento e ~1,5 mil
  por linha do revlog. Um ano de uso intenso (~20 mil eventos, ~1.500 revisões) dá perto de
  5 MB. Medido no Chromium desta máquina de teste (desktop, não um celular), mediana de 5
  gravações do documento inteiro:

  | Volume | Tamanho do estado | Gravação |
  | --- | --- | --- |
  | 2 mil eventos, 150 revisões (semanas de uso) | 0,4 M caracteres | 3,6 ms |
  | 20 mil eventos, 1.500 revisões (~1 ano intenso) | 4,5 M caracteres | 34 ms |
  | 40 mil eventos, 3.000 revisões | 9,0 M caracteres | 63 ms |

  Com a fila coalescendo chamadas seguidas, o custo aparece uma vez por ação e fora da
  interação. B só compensa quando gravar o documento inteiro ficar caro.
- **Migração e reconstrução:** o formato do estado (`estado.js`) não muda. Exportar,
  importar, validar e reconstruir o FSRS continuam operando sobre o mesmo objeto.
- **Critério para revisitar** (passar eventos e revlog para stores próprios, com índice):
  estado acima de 5 MB (o app avisa) ou gravação acima de 50 ms em aparelho real.

### Invariantes transacionais
1. Toda gravação é **uma** transação `readwrite` que lê `principal`, confere que `rev` é
   a revisão que a aba conhece e grava `rev + 1`. A leitura, a validação e a escrita
   acontecem na mesma transação. Revisão diferente: a transação é abortada (`conflito`) e
   nada muda.
2. O IndexedDB serializa transações `readwrite` sobrepostas no mesmo store, inclusive entre
   abas. Duas abas que partem da mesma revisão nunca confirmam as duas. Teste com 2 conexões
   simultâneas e com 40 gravadores concorrentes: nenhuma atualização perdida.
3. **Trocas inteiras** (importar, apagar, usar uma cópia ou o progresso de uma aba antiga):
   o principal atual vira `backup-anterior` e o novo vira `principal`, na mesma transação.
4. **Restaurar** troca principal e backup de lugar na mesma transação. O backup só deixa de
   ser backup se a troca inteira for confirmada, e aí o estado anterior vira o backup.
5. Dentro da transação só há pedidos ao próprio IndexedDB e código síncrono. O cálculo do
   FSRS acontece antes, e o resultado é revalidado (época do progresso, id da sessão,
   versão das questões, sessão ainda não aplicada) antes de entrar na fila de gravação.
6. Sucesso é anunciado só depois do `complete` da transação: conclusão de aula, resultado
   da revisão, importação, restauração e apagar.
7. Aborto, falha, cota ou aba fechada antes do commit: o IndexedDB descarta a transação
   inteira e o último estado confirmado continua como estava.
8. **Conflito:** a aba não grava por cima. Guarda o estado dela como cópia `nao-gravado`
   (importável sem edição), para de gravar e oferece recarregar ou baixar.
9. `BroadcastChannel` e `visibilitychange` só atualizam a tela de outras abas. Não
   participam da garantia de integridade: com eles bloqueados, o conflito continua sendo
   detectado pela transação.
10. Uma fila por aba serializa as operações dela. Várias chamadas de `save()` seguidas
    viram uma gravação do estado mais recente.

### Migração das versões anteriores
- Na primeira abertura, se o banco não tem `principal`, o app lê o localStorage sem
  escrever nele:
  - `palacio-ingles-v1` e o envelope `palacio-ingles-v2`;
  - `palacio-backup-v1` e `palacio-backup-anterior`;
  - as cópias `palacio-corrompido-*` e `palacio-nao-gravado-*`.
- Valida tudo com o mesmo leitor e as mesmas regras de antes (`armazem.carregar`), migra o
  estado e grava numa única transação: o principal, uma cópia exata de cada texto original,
  o backup anterior e os hashes dos legados.
- **Idempotente:** a transação só grava se ainda não houver principal. Duas abas migrando
  ao mesmo tempo geram um progresso só (teste).
- Depois da migração, o app relê o principal para confirmar que ele pode ser lido.
- **Os originais no localStorage não são apagados**, nem depois da migração. Ocupam pouco e
  continuam disponíveis para recuperação manual.
- **Aba antiga aberta** (v1 ou v2, ainda gravando no localStorage): o app compara o texto
  legado com o hash guardado em `meta`. No carregamento, no evento `storage` e quando a aba
  volta a ficar visível, se mudou, avisa e oferece baixar, usar (troca inteira com backup)
  ou ignorar. Nada é mesclado nem sobrescrito em silêncio.
- Não inventa evidências, datas nem notas: o que veio do v1 continua como evidência
  agregada (`legado`).
- Falha na migração (cota, aborto): modo bloqueado, nada gravado, originais intactos. A
  próxima abertura tenta de novo.

### Revisto depois da terceira auditoria (SHA auditado `519b1fa`)
- **Inventário antes de decidir:** a migração lê todas as fontes legadas antes de concluir
  que não há progresso:
  - v1 e envelope v2;
  - `palacio-backup-v1` e `palacio-backup-anterior`;
  - `palacio-corrompido-*` e `palacio-nao-gravado-*`.

  Uma leitura que falha bloqueia a migração sem gravar nada. Ela não é tratada como
  "não existe".
- **Só backup ou cópias, sem principal:** a migração grava um principal vazio junto com o
  backup e as cópias, e avisa que há algo para restaurar.
- **Originais disponíveis antes de qualquer conversão:** os textos brutos podem ser baixados
  byte a byte em todos os caminhos de erro. Um envelope cujo corpo não é progresso é tratado
  como documento ilegível.
- **Legado aplicado:** versão, texto e hash do legado escolhido são capturados no clique. O
  hash aplicado é gravado em `meta` na mesma transação da troca, e só esse hash. Uma versão
  que chega durante o commit continua pendente e volta a ser apresentada. Troca abortada não
  marca nada.
- **Conflito:** a tela distingue três situações:
  - cópia guardada;
  - cópia que falhou (os dados estão só nesta aba);
  - download solicitado (o app não tem como confirmar se o arquivo foi salvo).

  Com a cópia falhada, o foco vai para o download, e a aba oferece nova tentativa de guardar
  a cópia. Recarregar só aparece como ação principal quando a cópia existe.

### Banco indisponível
Sem IndexedDB (navegador antigo, política do navegador, banco travado por outra aba), o app
**não usa o localStorage como reserva**. Mostra o progresso que existir em modo de leitura,
avisa que nada será salvo e oferece baixar os textos originais e o estado da aba.

### localStorage, depois desta decisão
Só para:
- ler o progresso das versões anteriores (migração e aviso de aba antiga);
- a preferência de tema (não crítica).

## Alternativas avaliadas
- **Manter o localStorage com revisão (ADR 0009):** não resolve a corrida, só a detecta
  depois.
- **Web Locks + localStorage:** testado e descartado no ciclo anterior. Não é transacional,
  e a espera pelo lock cria perda ao recarregar.
- **Biblioteca sobre IndexedDB (idb, Dexie):** dependência nova sem necessidade. O uso aqui
  cabe em ~200 linhas de API nativa (`assets/core/banco.js`).
- **Abordagem B:** ver acima.

## Consequências
- Gravações passam a ser assíncronas. A tela usa a cópia de trabalho (`ST`), e o que é
  anunciado como salvo está no banco.
- Se a aba for fechada nos milissegundos entre uma ação e o commit da gravação dela, essa
  ação se perde. O estado confirmado anterior fica inteiro.
- **O IndexedDB não protege** contra limpar os dados do navegador, apagar o perfil, a
  política de despejo de armazenamento do navegador ou perder o aparelho. Exportar ou
  baixar o progresso continua sendo a cópia portátil, e o app oferece isso em todos os
  modos.
- **Testes:**
  - executados em Chromium real (Playwright), com o IndexedDB real;
  - as falhas de cota e aborto são simuladas por injeção em `IDBObjectStore.put` (o
    navegador não foi levado ao limite de espaço);
  - Firefox e WebKit não puderam ser instalados no ambiente de teste;
  - não houve teste em aparelho físico.
