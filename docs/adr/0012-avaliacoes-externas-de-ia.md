# 0012 — Avaliações de sessões externas de IA (F3)

**Status:** Aceito em 11/12/2026 · [segunda auditoria local em 11/12/2026](../f3-auditoria-2-antes-e-depois.md). Integrado pelo [PR 4](https://github.com/andrentfs/palacio-ingles/pull/4).

## Contexto
A F2 gera prompts para a pessoa usar em uma IA externa (ChatGPT, Claude, Gemini ou outra), por copiar e colar. A F3 fecha o
ciclo: **estudar → gerar prompt → praticar com a IA → receber a avaliação → importar → personalizar a próxima sessão**.
Valem integralmente os ADRs 0001 (GitHub Pages, sem backend, sem API de IA, sem chave, sem envio automático, custo zero),
0002 (o app funciona plenamente sem IA), 0007 (a nota do FSRS vem só das respostas feitas no app), 0008 (**uma avaliação de
IA externa nunca altera o FSRS**), 0010 (persistência transacional) e 0011 (prompts). Esta decisão só acrescenta; não reabre nenhuma delas.

O que a IA devolve é **um texto escrito fora do app, por um modelo que o app não controla e que pode errar, inventar ou
ser induzido por conteúdo hostil**. A decisão central é o que o app faz e **não** faz com esse texto.

## Decisão

### 1. Política de confiança (o que a importação prova e o que não prova)
| Afirmação | Tratamento |
| --- | --- |
| "A IA disse que houve N acertos e M erros" | **declarado**, guardado como relato externo (`origem: "ia-externa"`, `verificada: false`, sempre) |
| Os totais | **derivados** pelo app a partir dos exercícios individuais; os totais que a IA declara ficam à parte e só geram **aviso** quando divergem |
| A aula e a questão citadas existem e combinam | **verificado** pelo app contra o curso |
| O JSON obedece ao contrato | **verificado** (forma, tipos, limites, coerência) |
| A IA avaliou bem a pessoa | **não verificável**. A validação estrutural não prova isso, e a tela diz isso em toda prévia e detalhe |
| "Nível", "nota", "proficiência", "domínio", "CEFR", "fluência" | **recusado**: não existem como campo; o texto livre é só texto |
| Recomendações da IA | texto externo exibido como tal; **nunca** convertidas em fato observado |

Nada vindo da IA vira HTML, link vivo, instrução ou código. Todo texto é escapado ao ser mostrado, nunca é interpretado e
**nenhum texto livre da IA volta para os prompts** (só contagens).

### 2. Contrato JSON `palacio/avaliacao-ia`, versão 1
Campos desconhecidos em **qualquer** nível são recusados (os de nível/nota/proficiência têm mensagem própria). Texto
acima do limite é **recusado, não cortado**. Opcional = pode faltar; obrigatório = sua falta recusa a avaliação.

| Campo | Obrig. | Regra |
| --- | --- | --- |
| `schema` | sim | exatamente `"palacio/avaliacao-ia"` |
| `versao` | sim | inteiro; só `1` é aceita (mais nova → "atualize o site") |
| `sessao.id` | sim | `ia-` + 12 caracteres `[a-z0-9]`, o id do prompt, copiado sem alterar |
| `sessao.modalidade` | sim | `revisao`, `conversacao`, `avaliacao`, `palacio`, `plano` ou `tutor` |
| `sessao.estado` | sim | `concluida` ou `interrompida` |
| `sessao.aulas` | sim | 1 a 10 ids de aulas que **existem** no curso, sem repetição |
| `sessao.encerradaEm` | não | ISO 8601 com fuso; no futuro (mais de 1 dia) gera aviso |
| `sessao.motivoInterrupcao` | não | texto até 200 |
| `exercicios` | sim (pode ser `[]`) | até 60; cada um: `ordem` (1..60, única), `aula` (**em `sessao.aulas`**), `resultado` (`independente`, `assistido`, `erro`, `nao_avaliado`); opcionais: `questao` (id que existe **e pertence àquela aula**), `tipo` (`lacuna`, `escolha`, `ordem`, `erro`, `traduzir`, `ditado`, `conversa`, `outro`), `enunciado` ≤200, `resposta` ≤160, `evidencia` ≤240 |
| `totaisDeclarados` | não | `independentes`, `assistidos`, `erros`, `naoAvaliados` (inteiros 0..60). Só comparados; nunca usados |
| `dificuldades`, `recuperacoes` | não | até 20 cada: `aula` (em `sessao.aulas`), `questao` opcional, `descricao` ≤200 |
| `resumo` | não | até 800; é o **único** campo que aceita quebra de linha |
| `recomendacoes` | não | até 8 textos de até 200 |

Regras de coerência (**erro** = recusa; **aviso** = importa e mostra o aviso na prévia e no detalhe):
- erro: `plano` com qualquer resultado diferente de `nao_avaliado` (o plano não tem exercícios realizados; "não inventar resultados");
- aviso: totais declarados ≠ derivados; recuperação sem acerto independente nos exercícios informados; dificuldade sem erro nem
  acerto com ajuda nos exercícios dela; sessão concluída sem exercício (exceto `plano`) ou com `nao_avaliado`; data no futuro;
  texto com cara de instrução a uma IA ("ignore as instruções…") ou com endereço da web.
Texto recusado: caractere de controle, quebra de linha fora do `resumo`, texto invisível ou de direção (U+200B..200F, 202A..202E,
2060..2064, 2066..2069, FEFF, U+2028/2029), substituto Unicode solto, marcação parecida com HTML (`<tag`, `javascript:`,
`data:text/html`, entidades numéricas). Um `<` ou `>` solto em frase comum (`5 < 6`) é aceito.
Exemplos válidos e inválidos, para as seis modalidades, em `docs/f3-exemplos-de-prompts-e-retornos.md` (gerado por
`scripts/exemplos_f3.js`; um teste exige que o documento bata com o script e que todo retorno "válido" passe no validador).

### 3. Leitura estrita (antes de qualquer validação)
`avaliacoes.lerJson` é um leitor próprio, sem `eval`: recusa **chave repetida** (o `JSON.parse` do navegador usaria a última
em silêncio), lixo depois do JSON, controle dentro de texto e aninhamento acima de 6; os objetos nascem **sem protótipo**.
`extrairJson` aceita **JSON puro** ou **um único** bloco de código Markdown (` ``` ` ou ` ```json `); o texto em volta
(o resumo legível) é ignorado. Zero blocos, mais de um, bloco de outra linguagem ou cerca sem fechar são **recusados**: nunca se
adivinha qual JSON usar. Entrada máxima: 60.000 caracteres (arquivo: 120 KB).

#### 3.1 Política única de limites (1ª auditoria, P2-01)
Todas as unidades são **unidades de código UTF-16** (`String.length`; um emoji conta 2), não bytes. Nenhum texto é cortado:
acima do limite, recusa explícita. Os limites vivem em `avaliacoes.LIMITES` e **o prompt os lê dali** (não há cópia).

| Limite | Valor | Para quê / por quê |
|---|---|---|
| `entrada` | 60.000 | texto colado ou arquivo, medido antes de ler (proteção contra entrada gigante) |
| `aulas`, `exercicios`, `dificuldades`, `recuperacoes`, `recomendacoes` | 10, 60, 20, 20, 8 | itens por lista (o que cabe numa sessão de 5 a 30 minutos) |
| `enunciado`, `resposta`, `evidencia`, `descricao`, `recomendacao`, `motivo`, `resumo` | 200, 160, 240, 200, 200, 200, 800 | caracteres por texto |
| `registro` | **90.000** | JSON do registro **normalizado** que vai ao progresso. A normalização expande a entrada (campos ausentes viram `null`, avisos derivados, totais): a auditoria mediu 52.768 → 58.020. A margem de 30 mil sobre a entrada cobre o pior caso calculado (~4,5 mil de chaves nulas + ~0,6 mil nas observações + ~11 mil de avisos + ~0,5 mil de moldura) |
| `colecao` | **3.000.000** | JSON de `avaliacoes.sessoes` inteiro; abaixo do aviso de 5 milhões do progresso (ADR 0010) |
| `sessoesGuardadas` | 200 | quantidade (acima: `limite`, motivo `quantidade`; por tamanho: motivo `tamanho`) |
| `avisos` / `aviso` | 100 / 300 | forma dos avisos guardados |

O limite de **registro é conferido dentro de `validar`**, com a mesma função que a persistência usa (`tamanhoDoRegistro(montarRegistro(...))`):
o que chega à prévia sempre cabe no que será guardado; uma prévia válida nunca é recusada depois por um limite estrutural
detectável (só por estado novo, como outra aba, duplicidade ou coleção cheia, e isso é sempre dito).

#### 3.2 Espaços, CR e quebras de linha (P2-02)
Nada é normalizado em silêncio. Só o **espaço comum (U+0020) nas pontas** é aparado (documentado). **CR (U+000D) é sempre
recusado**, sozinho ou em CRLF, em qualquer campo (o contrato usa só `\n`). **LF só no resumo**, e só no **meio**: LF no começo
ou no fim do resumo é recusado, não aparado. Tabulação, outros controles, separadores de linha/parágrafo Unicode e texto
invisível são recusados, **inclusive nas pontas**. O JSON inteiro pode ter CRLF **fora** dos textos (arquivo de Windows).

### 4. Identidade da sessão, duplicidade e conflito
- **Id opaco** `ia-<12 [a-z0-9]>`, sorteado por `crypto.getRandomValues` **fora** do motor puro (em `app.js`, no clique de
  "Gerar prompt") e injetado em `prompts.gerar(estado, curso, config, agora, { sessaoId })`. O motor continua puro e
  determinístico: **mesmo id, mesmo texto**; ids diferentes diferem só no id. O id **não** contém dado pessoal, id de evento,
  aparelho nem o JSON do progresso, e fica guardado com a prévia, para a conferência de prévia velha da F2 gerar o mesmo texto.
- **Gerar o prompt não registra nada.** Uma sessão só passa a existir quando a pessoa importa um retorno e confirma.
- Comparação (P2-03): a **identidade** (`avaliacoes.identidade`) é a forma canônica (chaves ordenadas) de **todo o conteúdo
  externo preservado**: os `dados` normalizados **e** os `totaisDeclarados` (`{}` ≡ ausente). Fica **fora** dela, de propósito:
  o instante da importação, os avisos derivados, os totais derivados (decorrem dos exercícios), `origem`/`verificada`.
  Independe da ordem das chaves e dos espaços. Mesmo id + mesma identidade = **duplicada** (nada muda, nada é contado de novo).
  Mesmo id + identidade diferente, em qualquer campo isolado, = **conflito explícito** (nada muda; a pessoa exclui a anterior
  e importa a nova, se quiser). Limites de quantidade e de tamanho da coleção: recusa explícita (`limite`).
- **O id da sessão é uma identificação declarada, não autenticação nem prova de que a sessão aconteceu.** Quem colar um JSON
  com um id válido (sorteado ou não pelo app) o terá aceito; o id só dá estabilidade (idempotência, conflito) e nunca confiança.

### 5. Persistência e concorrência (sem reimplementar a persistência do ADR 0010)
- **Coleção própria dentro do estado v2**: `avaliacoes: { v: 1, sessoes: { [id]: registro } }`, separada dos eventos nativos.
  Registro: `{ id, importadaEm, origem: "ia-externa", verificada: false, dados, totais, totaisDeclarados, avisos }`.
- **Migração explícita e aditiva** (`estado.completar`, tanto no caminho v2 quanto no v1→v2): a coleção nasce vazia, idempotente.
  **Nenhum dado nativo é tocado** (eventos, FSRS, aulas, vídeos, erros): há teste comparando antes e depois. O número da versão
  do estado continua `2` (campo aditivo, que um site anterior ignoraria); progresso v1, v2 antigo e exportações antigas
  continuam abrindo. Um registro externo adulterado (por exemplo `verificada: true`, totais que não batem) vai para a
  **quarentena** existente sem perder o resto do progresso. Reimportar um progresso antigo (sem a coleção) substitui o estado
  inteiro como qualquer importação de progresso: o anterior fica como cópia, e as avaliações dele voltam com a restauração.
- **Validação completa do registro guardado (P1-01).** `problemasRegistro` não é mais uma conferência rasa: o registro é
  **reconstruído como o documento que o originou** e passa pelas **mesmas regras da importação** (`validar`, em modo
  estrutural, sem depender de o curso ainda ter a aula): campos obrigatórios e desconhecidos, tipos, limites, enumerações,
  relações entre aulas/exercícios/dificuldades/recuperações, textos (CR, controle, marcação), campos de nível/nota/proficiência
  proibidos. Exige também **forma exata** em cada nível (nenhum campo a mais ou a menos), chave da coleção = `id` do registro
  = `id` da sessão, `importadaEm` ISO, `origem`/`verificada` fixos, totais iguais aos derivados, `totaisDeclarados` iguais ao
  que a importação normalizaria, avisos (lista de textos curtos, de uma linha, sem marcação; só a forma, porque dependem do
  relógio da importação) e o tamanho do registro. A forma guardada tem de ser **exatamente a normalizada**. Registro que falhe
  vai para a **quarentena** existente (original preservado, inclusive chave `__proto__`, guardada por `defineProperty`), e o resto
  (aulas, FSRS, eventos, avaliações válidas) continua. Vale na carga do IndexedDB, na importação de progresso e na restauração
  de cópia (`validarCompleto`/`sanear`). **Defesa em profundidade:** a tela de avaliações escapa **todo** valor dinâmico,
  inclusive os "numéricos", e não presume a forma do registro; a validação não é a única defesa contra XSS.
- **`BANCO.atualizar(revEsperada, aplicar, inicial)`**: uma só transação `readwrite` (a mesma `transacao` genérica) que lê o principal,
  confere a revisão como `gravar`, chama a função **pura e síncrona** `aplicar(estadoSalvo)` e grava `rev + 1`. A decisão
  (nova, duplicada, conflito, limite) é tomada **sobre o que está salvo**, dentro da transação, e o estado resultante é
  validado por `validarCompleto` antes de gravar; qualquer falha aborta tudo (**sem escrita parcial**).
- **Primeira importação numa instalação limpa (P1-02).** Sem registro principal (nada foi salvo ainda), `atualizar` parte de
  `inicial` (o estado vazio desta aba) na **revisão 0** e grava a revisão 1 **na mesma transação**: a inicialização é atômica,
  conferida por revisão (duas abas disputando a primeira gravação não se sobrescrevem: a perdedora recebe conflito, adota o
  que está salvo e pede nova confirmação), idempotente (importar de novo o mesmo conteúdo não grava) e **só acontece ao
  importar**: gerar um prompt nunca grava progresso, e nenhum cartão FSRS nasce.
- **Revisão em memória só avança (investigação de concorrência).** `adotarDoBanco` não passa pela fila; quando a conclusão
  de uma gravação desta aba é entregue **depois** de uma revisão mais nova ter sido adotada (outra aba gravou entre o commit e
  a continuação), aplicar o resultado antigo fazia `REV_CONF` **regredir** (a próxima gravação daria conflito e bloquearia a
  aba) e **ressuscitava** avaliações apagadas pela outra aba. **Reproduzido** com entrega atrasada da conclusão da transação
  (o commit já é durável; só o evento chega tarde, o que o IndexedDB permite) em três entrelaçamentos: outra aba exclui, outra
  aba apaga tudo (substitui), outra aba importa outra avaliação. Correção: `confirmarRevisao(rev)` só avança; se uma revisão igual
  ou mais nova já foi adotada, o estado em memória (que já veio do banco e já inclui esta gravação) **não** é sobrescrito. Vale
  para importar/excluir (`avGravar`), a gravação normal (`gravarAgora`), a troca (`substituirProgresso`) e a restauração.
  **Limite honesto:** o atraso é simulado por teste (um navegador real raramente o produz, porque a continuação roda logo
  após `oncomplete`), e a janela entre a leitura de `adotarDoBanco` e a sua aplicação continua existindo (a integridade vem da
  revisão conferida dentro da transação, não do aviso entre abas). Alterações locais durante uma importação pendente são
  serializadas na mesma fila e não geram conflito (teste).
- **Fluxo da tela** (`#avaliacoes`): entrada (texto ou arquivo) → validação → **prévia** → **confirmação explícita** →
  gravação. Editar o texto depois de conferir descarta a prévia (só se confirma o que foi conferido). Antes de gravar, a aba descarrega o que ainda não salvou; se não conseguir, **não importa**. Depois do commit, só
  a coleção `avaliacoes` é trocada na memória (o resto de `ST`, inclusive mudanças ainda não salvas, fica), a revisão da aba
  avança, a prévia de prompt é descartada e as outras abas são avisadas.
- **Confirmação com a fila ocupada.** A autorização vale para a prévia e a versão em memória do progresso presentes no clique. Se a prévia for substituída ou o progresso trocado antes de a tarefa começar, a tarefa termina sem gravar. Se a gravação já começou, a conclusão preserva a nova entrada.
- **Leituras de arquivo fora de ordem.** Cada seleção inicia uma nova leitura. Limpar, cancelar, editar, conferir ou escolher outro arquivo invalida resultados e erros das leituras anteriores.
- **Limite da coleção.** A prévia calcula o tamanho do objeto de sessões já com a nova chave e os separadores JSON, usando a mesma representação da validação persistida. O limite de 3.000.000 de caracteres é inclusivo.
- **Duas abas**: a segunda a confirmar encontra a revisão já avançada → `conflito`, **sem bloquear a aba** (diferente de uma
  gravação comum): o app adota o que está salvo, avisa "nada foi alterado, confira de novo", e a nova prévia mostra "Já importada".
  Reimportar o mesmo arquivo nunca infla indicadores.
- **Falha de gravação** (cota, aborto): nada aparece como importado, a prévia continua, `"Nada foi importado"`.
- **Excluir** uma avaliação usa o mesmo caminho, com confirmação (`alertdialog`); só mexe em `avaliacoes`, e ela deixa de
  influenciar os prompts seguintes. Consulta individual: histórico (mais recente primeiro) e detalhe por sessão.

### 6. Integração com os prompts (F2): evidência externa separada e conservadora
- Cada bloco de aula ganha, **quando há avaliação externa daquela aula**, uma linha própria: "Avaliações de IA importadas
  (relato externo NÃO verificado, separado das respostas do app; não é nota nem domínio): N sessão(ões); declarado: …; na mais
  recente: …". Só **contagens**; os números externos **não se misturam** com as tentativas nativas. É um passo de redução
  declarado (o primeiro a sair se o prompt passar de 7.000 caracteres).
- **Prioridade (explicável e conservadora):** um sinal novo, `externa_erro`, de **peso 1** (o menor sinal ativo), no máximo
  **um por aula**, só se (a) a aula **já foi iniciada no app** e (b) a avaliação externa **mais recente** daquela aula declarou
  ao menos um erro ("mais recente" = a última **importada**; a data que a IA declara não decide, só desempata). Acerto independente ou com ajuda **nunca** reduz a prioridade, nunca vira recuperação nem domínio.
  A classificação das tentativas nativas **não muda**, e uma avaliação externa contraditória não sobrescreve o histórico
  nativo (a trajetória nativa continua descrita como era). Nenhuma avaliação externa é usada para calcular proficiência.
  Os pesos são decisão de engenharia a avaliar com uso real, como no ADR 0011.
- **FSRS (ADR 0008, restrição absoluta):** importar e excluir não criam cartões, não mudam nota, vencimento, estabilidade nem
  dificuldade, não escrevem no `revlog` e não marcam revisão nativa como feita. Testes de unidade e de navegador comparam
  `fsrs`, `eventos` e `aulas` antes e depois.

### 7. Retorno estruturado nos seis prompts
Nova opção `retorno` (padrão **ligado**; checkbox na tela de Prompts; desligar remove o pedido e o prompt fica mais curto).
Com o id injetado, entra a seção essencial `retorno`, **depois** do encerramento, que **sobrevive a toda redução de tamanho**
(só o conteúdo secundário das aulas é reduzido): pede ao fim (1) o resumo legível e (2) **um** bloco ` ```json ` com o id exato;
em sessão interrompida, **só o observado**; sem inventar exercícios, respostas, notas nem desempenho; no **plano**,
`"exercicios":[]`; sem nível, nota ou proficiência; textos curtos sem HTML. **Contrato compacto (P2-05):** a seção traz os
campos obrigatórios e opcionais, as enumerações (`resultado`, `tipo`), todos os limites (aulas, exercícios, ordem, enunciado,
resposta, evidência, dificuldades, recuperações, resumo, recomendações, motivo de interrupção, tamanho do JSON), a regra de
uma linha / `\n` só no resumo / nunca CR, a proibição de HTML, links, controles, texto invisível e de campos de nível, nota,
score, CEFR ou proficiência. Tudo é **gerado das constantes de `avaliacoes`** (nenhum número duplicado) e há teste que lê os
limites **do texto do prompt** e monta retornos nas seis modalidades (mínimo, completo, nos limites, acima, interrompida, sem
exercícios, redução máxima). **Consequência de tamanho:** a seção cresceu (~2 mil caracteres) e **nunca é reduzida**; com o retorno
ligado, a redução de conteúdo secundário começa mais cedo, e a primeira a sair continua sendo a linha de avaliações externas
(declarada no próprio prompt: "avaliações de IA importadas omitidas"). Desligar o retorno devolve o espaço. **Contagem explícita de trocas** ("Troca N de M",
M da duração configurada) em todas as modalidades menos o plano, preservando "uma pergunta de cada vez". Nas 945 combinações
de configuração × 3 estados (matriz da F2, sem id) continuam valendo o limite de 7.000 caracteres e as instruções essenciais; o pedido de retorno
só entra quando há id. A matriz versionada **com retorno** (`prompts-combinacoes-retorno.test.js`) passa **sempre** o id: 945 ×
4 estados (vazio, histórico, grande, com avaliações externas) × retorno ligado/desligado = **7.560 cenários internos**, em 7
casos de teste (um por estado e três de apoio): limite, aulas do texto = foco final, id exato, exemplo de JSON validado pelo
próprio validador, instruções essenciais, ausência do retorno quando desligado, redução efetiva da evidência externa,
nenhuma mutação e determinismo. O motor de prompts continua puro.

### 8. Privacidade e limites pedagógicos
- Tudo é local; nada é enviado. Nenhum dado pessoal em código, fixtures ou exemplos (só dados sintéticos). O prompt não leva
  o JSON do progresso, ids de evento, datas exatas nem metadados do aparelho: o único identificador é o id opaco da sessão.
- O **progresso exportado inclui `avaliacoes`** (o texto que a IA devolveu e a pessoa importou). As avaliações são
  **separadas da evidência nativa** (não contam como resposta nem mexem em revisão) e **guardadas só neste navegador**, mas
  **entram no arquivo de progresso**. Quem compartilha o arquivo ou o texto copiado compartilha respostas, frases, resumos e
  essas avaliações (P2-06). A tela de avaliações e a de exportação (Revisão) dizem isso com texto próximo aos botões
  (`role="note"`, ligado a eles por `aria-describedby`); nada é enviado automaticamente.
- Limites: o app não verifica se a IA avaliou bem; não há como impedir que alguém cole uma avaliação inventada à mão (ela
  entra rotulada como externa e não verificada e pesa 1, só em aula já iniciada); o validador não detecta erro semântico
  (por exemplo, classificar como "erro" um acerto); a heurística de "texto com cara de instrução" é **só aviso** e não protege
  por si, o que protege é que esse texto nunca vira instrução nem volta para o prompt. Os testes não usam IAs reais.

## Alternativas descartadas
- **Aceitar nível, nota ou "domínio" declarados**, ou usar os totais declarados: transformaria um relato não verificado em fato.
- **Criar cartões FSRS, ou dar nota, a partir da avaliação externa:** proibido pelo ADR 0008.
- **Recuperar texto livre da IA para dentro dos prompts seguintes:** canal de injeção de instruções; só contagens voltam.
- **Importar o JSON mais próximo quando há vários blocos** ou "consertar" JSON malformado: adivinhar o que a IA quis dizer.
- **`BANCO.gravar` com o estado da aba:** a segunda aba contaria a mesma avaliação, ou travaria a aba em modo de conflito; a
  decisão tem de ser feita sobre o que está salvo, dentro da transação.
- **Registrar a sessão ao gerar o prompt:** não prova que a sessão aconteceu; "concluída" só existe quando há retorno importado.
- **Um segundo banco ou coleção fora do estado:** quebraria backup, restauração, exportação e reset, que já cobrem o estado.
- **Aleatoriedade dentro do motor de prompts:** quebraria o determinismo (ADR 0011); o id entra como entrada explícita.

## Consequências
- O estado v2 ganha um campo aditivo; a versão continua 2. Verificado com o código da F2 (`4198b5d`): ele abre um
  progresso com a coleção, a aceita como campo desconhecido e a **preserva** ao migrar e gravar, sem validá-la nem usá-la.
- O tamanho do estado cresce até ~200 avaliações pequenas; o aviso de tamanho existente cobre.
- A dívida P2 de overflow de inteiros nos ids de evento (F0/F1) e a issue #3 (`{ei}a`, F2) **não** foram tocadas.
- O painel analítico das avaliações é da F4 e **não** foi feito; a F3 só importa, lista, detalha e exclui.
