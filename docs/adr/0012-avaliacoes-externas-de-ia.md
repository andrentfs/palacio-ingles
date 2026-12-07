# 0012 — Avaliações de sessões externas de IA (F3)

**Status:** Proposto em 07/12/2026 (candidato a merge depois de auditoria independente).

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

### 4. Identidade da sessão, duplicidade e conflito
- **Id opaco** `ia-<12 [a-z0-9]>`, sorteado por `crypto.getRandomValues` **fora** do motor puro (em `app.js`, no clique de
  "Gerar prompt") e injetado em `prompts.gerar(estado, curso, config, agora, { sessaoId })`. O motor continua puro e
  determinístico: **mesmo id, mesmo texto**; ids diferentes diferem só no id. O id **não** contém dado pessoal, id de evento,
  aparelho nem o JSON do progresso, e fica guardado com a prévia, para a conferência de prévia velha da F2 gerar o mesmo texto.
- **Gerar o prompt não registra nada.** Uma sessão só passa a existir quando a pessoa importa um retorno e confirma.
- Comparação: o conteúdo normalizado vira uma **forma canônica** (chaves ordenadas), independente da ordem das chaves e dos
  espaços do JSON recebido. Mesmo id + mesma forma = **duplicada** (nada muda, nada é contado de novo). Mesmo id + forma
  diferente = **conflito explícito** (nada muda; a pessoa exclui a anterior e importa a nova, se quiser). Limite de 200
  avaliações guardadas (acima: recusa explícita).

### 5. Persistência e concorrência (sem reimplementar a persistência do ADR 0010)
- **Coleção própria dentro do estado v2**: `avaliacoes: { v: 1, sessoes: { [id]: registro } }`, separada dos eventos nativos.
  Registro: `{ id, importadaEm, origem: "ia-externa", verificada: false, dados, totais, totaisDeclarados, avisos }`.
- **Migração explícita e aditiva** (`estado.completar`, tanto no caminho v2 quanto no v1→v2): a coleção nasce vazia, idempotente.
  **Nenhum dado nativo é tocado** (eventos, FSRS, aulas, vídeos, erros): há teste comparando antes e depois. O número da versão
  do estado continua `2` (campo aditivo, que um site anterior ignoraria); progresso v1, v2 antigo e exportações antigas
  continuam abrindo. Um registro externo adulterado (por exemplo `verificada: true`, totais que não batem) vai para a
  **quarentena** existente sem perder o resto do progresso. Reimportar um progresso antigo (sem a coleção) substitui o estado
  inteiro como qualquer importação de progresso: o anterior fica como cópia, e as avaliações dele voltam com a restauração.
- **`BANCO.atualizar(revEsperada, aplicar)`**: uma só transação `readwrite` (a mesma `transacao` genérica) que lê o principal,
  confere a revisão como `gravar`, chama a função **pura e síncrona** `aplicar(estadoSalvo)` e grava `rev + 1`. A decisão
  (nova, duplicada, conflito, limite) é tomada **sobre o que está salvo**, dentro da transação, e o estado resultante é
  validado por `validarCompleto` antes de gravar; qualquer falha aborta tudo (**sem escrita parcial**).
- **Fluxo da tela** (`#avaliacoes`): entrada (texto ou arquivo) → validação → **prévia** → **confirmação explícita** →
  gravação. Editar o texto depois de conferir descarta a prévia (só se confirma o que foi conferido). Antes de gravar, a aba descarrega o que ainda não salvou; se não conseguir, **não importa**. Depois do commit, só
  a coleção `avaliacoes` é trocada na memória (o resto de `ST`, inclusive mudanças ainda não salvas, fica), a revisão da aba
  avança, a prévia de prompt é descartada e as outras abas são avisadas.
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
`"exercicios":[]`; sem nível, nota ou proficiência; textos curtos sem HTML. **Contagem explícita de trocas** ("Troca N de M",
M da duração configurada) em todas as modalidades menos o plano, preservando "uma pergunta de cada vez". Nas 945 combinações
de configuração × 3 estados continuam valendo o limite de 7.000 caracteres e as instruções essenciais; o pedido de retorno
só entra quando há id. O motor de prompts continua puro.

### 8. Privacidade e limites pedagógicos
- Tudo é local; nada é enviado. Nenhum dado pessoal em código, fixtures ou exemplos (só dados sintéticos). O prompt não leva
  o JSON do progresso, ids de evento, datas exatas nem metadados do aparelho: o único identificador é o id opaco da sessão.
- O **progresso exportado agora inclui `avaliacoes`** (o texto que a IA devolveu e a pessoa importou). É dado da própria
  pessoa, no arquivo dela; quem compartilha o arquivo de progresso compartilha também essas avaliações.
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
