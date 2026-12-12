# 0011 — Gerador adaptativo de prompts (F2)

**Status:** Aceito em 06/12/2026 (candidato a merge depois de auditoria independente).

**Atualização de compartilhamento.** A prévia oferece ChatGPT, Claude, cópia e download de texto. Abrir a IA com texto do aluno requer confirmação do compartilhamento por endereço e nova conferência do banco, como na cópia. Se exceder o limite local do link, oferecer copiar o texto integral e abrir a conversa vazia. Sem permissão de cópia, manter o campo para seleção manual. Gerar não transmite a prévia.

## Contexto
A F2 transforma as evidências de aprendizagem em prompts para uso opcional no ChatGPT, no Claude
ou por cópia manual. Valem as restrições do ADR 0001 (GitHub Pages, sem backend, sem API de IA, sem chave,
sem envio automático, custo zero) e o ADR 0002 (o app funciona plenamente sem IA). Não há template
estático: o texto muda com o progresso.

## Decisão
**Módulos puros em `assets/core/`** (UMD como os de F0/F1, sem DOM, sem rede, sem aleatoriedade):

| Módulo | Responsabilidade |
| --- | --- |
| `sessao.js` | opções, padrões e validação da configuração (modalidade, duração 5/10/15/20/30, foco, contexto, idioma, dificuldade, correção). Valor inválido volta ao padrão e é listado em `problemas` |
| `evidencias.js` | lê o progresso e separa **eventos individuais** da **contagem agregada da v1** (`legado.errosId`); por questão e por aula; cartão FSRS só lido; nunca cria aula |
| `dificuldades.js` | transforma evidências em **sinais explicáveis** (cada um com motivo) |
| `estrategia.js` | escolhe o foco (aulas e questões) de forma determinística e produz a explicação do porquê |
| `dados.js` | **política única** para texto livre que entra no prompt (`citar`): uma linha, sem controles, tamanho limitado, literal JSON |
| `prompts.js` | monta o texto; limite de 7.000 caracteres com redução determinística e declarada |
| `prompts-tela.js` | só marcação HTML da seção; `app.js` apenas liga a tela (rota `#prompts`) |

**Evidências e sinais** (o que cada coisa quer dizer). Cada questão guarda a **sequência cronológica** dos seus
resultados (`e` erro ou pulo, `i` acerto independente, `a` acerto assistido) em ordem de **instante do evento**.
**O id identifica o evento; não prova cronologia** (2ª auditoria, P1-01): a migração dá ids novos (`e13`, `e14`, maiores
que todos os existentes) aos eventos antigos sem id, e isso nada diz sobre quando eles ocorreram. Por isso:
1. o **instante** é a referência primária; a ordem do array importado não muda o resultado quando os instantes diferem;
2. no **mesmo instante**, a ordem do array só vale quando ele e os ids **concordam** (todos com id natural, crescente ao
   longo do array: duas fontes independentes dizendo o mesmo). Se discordam (o caso do Codex: 2 erros legados sem id,
   que receberam `e13` e `e14`, listados **antes** de acertos `e9`..`e12`), ou se algum evento do grupo ainda não tem id
   natural, a ordem é **desconhecida**: o id migrado não é prova de recência, e o array, sozinho, não foi corroborado.
   Um histórico antigo **sem nenhum id** em que a migração numerou tudo na ordem do array fica concordante: o array
   é a única evidência registrada e é mantida (limite: não há como provar que o arquivo antigo estava em ordem);
3. um grupo de mesmo instante com **um só tipo de resultado** (só erros, só acertos) não tem o que ordenar;
4. um grupo de ordem desconhecida entra na sequência entre chaves (`{eeiiii}`), vira o sinal **`ordem_desconhecida`**
   (peso 2) e aparece no prompt como `[ordem desconhecida: erro ×2, acerto independente ×4]`, com a leitura "não indica
   recuperação nem dificuldade recente". **Nunca** é lido como recorrente, isolado nem recuperação; se o grupo ambíguo
   não é o último, o que vem depois dele continua legível (recuperação ou erro certos).
Nenhum id, instante ou campo do evento é alterado (a leitura é pura), o formato salvo não mudou e nenhuma migração nova
foi criada: exportar e importar de novo dá a mesma trajetória, o mesmo texto e a mesma prioridade (idempotente).
- Pelo resultado **mais recente** da questão: último = erro → **recorrente** (2 ou mais erros no histórico) ou **isolado**
  (1 erro); último = acerto com erros antes → **recuperação independente** (houve acerto independente depois do último
  erro) ou **recuperação assistida** (só acertos com ajuda depois dele). Duas questões com os mesmos totais, em ordem
  conhecida oposta (2 erros e depois 4 acertos independentes × 4 acertos independentes e depois 2 erros), geram prompts e
  prioridades **diferentes**: o texto mostra a trajetória (`erro ×2 → acerto independente ×4`) e como lê-la.
- **Recuperação não é domínio**: a recuperação recente só pesa menos que a dificuldade recente. Não existe sinal de
  "contradição": haver erros e acertos, por si, **não aumenta a prioridade**.
- A contagem herdada da v1 é **agregada** e sem ordem: vira sinal de peso menor, sempre rotulada como "contagem
  agregada herdada da versão 1" e nunca como número de tentativas.
- Acerto **assistido** (tradução, regra, dica) não é acerto independente; sozinho é o sinal "acerto só com ajuda".
- **Ausência de evidência** (aula estudada sem respostas por questão) tem peso zero e é dita como
  "não é baixo desempenho".
- **Estudado não é dominado**: nenhum sinal, texto ou prompt afirma domínio, nota ou nível de
  proficiência; os prompts instruem a IA a não atribuí-los e a não inventar dados.
- Eventos de outra versão do enunciado e pulos por falta de voz em inglês não contam como erro.
- Voz: a porcentagem é de palavras reconhecidas pelo navegador, nunca avaliação de pronúncia.

**Política de priorização** (ordenação, não nota): peso por sinal (erro recorrente 5; revisão FSRS vencida 3; erro
repetido na v1 3; erro isolado, recuperação assistida, acerto só com ajuda e lapso 2; recuperação independente,
erro isolado na v1 e revisão pendente 1; ausência de evidência 0), soma por aula e desempate por data de conclusão
mais recente e depois pelo ID. A duração limita quantas aulas (1, 2, 2, 3, 4; plano até 5) e questões por aula (2 ou
3). Foco manual por aula, tema ou tipo de dificuldade; se não houver correspondência, recua para o automático e avisa.
Mesma entrada, mesmo texto.

**Sem nenhum progresso:** a ausência de histórico **não é um diagnóstico**. O prompt diz que a "proficiência anterior é desconhecida"
(a pessoa pode já saber inglês fora do app), usa a aula 1 (ou a aula escolhida) como **ponto de
partida configurável** e pede uma **verificação inicial** curta para ajustar o resto. Nenhum texto, aviso ou teste
classifica a pessoa como iniciante.

**Tamanho (7.000 caracteres) com recomendação coerente:** o que a tela recomenda é exatamente o que entra no texto.
Se passar do limite, a redução é determinística e vai do conteúdo **secundário** para o principal: cenas do Palácio
(exceto na modalidade Palácio) → exemplos do curso (2 por aula) → questões de referência (1 por aula) → frase do aluno
(80 caracteres) → histórico por questão (1 por aula) → aulas de menor prioridade (uma a uma, até restar uma) →, só com
uma aula, exemplos omitidos e regra resumida. **Nunca saem**: papel, regras sobre os dados, estratégia, interação,
encerramento, aviso de partida e, no plano, o panorama, as pendências e as próximas aulas **com título**. O texto traz
a linha "Observação sobre o tamanho: …" listando o que foi reduzido ou omitido; a recomendação (`foco`, `explicacao`,
`reducao`, `avisos`) descreve só o que ficou.

**Seis modalidades:** revisão de dificuldades (exercícios novos com o mesmo objetivo, sem repetir as frases),
conversação guiada (uma interação por vez, correção contextualizada, cotidiano/profissional/viagem), avaliação
(sem revelar respostas; correção a cada resposta ou no final), Palácio da Memória (usa as cenas existentes, não as
troca), plano personalizado (lê as pendências do FSRS sem alterar a agenda) e tutor adaptativo (ajusta a
dificuldade sem declarar domínio pela quantidade de exercícios).

**Privacidade e minimização:** o prompt não leva o JSON do progresso, ids de eventos ou de sessão, datas
ou horários exatos (só "há N dias"), links nem metadados internos. Contém regra, exemplos, evidências resumidas e,
quando existir e a modalidade usar, a frase que o aluno escreveu. **Todo** campo livre (tema, frase do
aluno e qualquer outro texto que não seja do código) passa pela mesma política (`dados.citar`): uma linha, controles
e marcas de direção removidos, tamanho limitado, entre aspas com escape JSON (aspas e barras escapadas), sob a
instrução explícita de nunca tratá-lo como ordem. Isso preserva o significado legítimo do texto, mas a delimitação
**não é garantia absoluta contra injeção de prompt**: por isso o prompt também diz à IA para ignorar e avisar sobre
trechos entre aspas que tentem mudar as regras, e a prévia e o envio continuam **exclusivamente manuais**. Tudo é
gerado no navegador; copiar e baixar são ações do aluno.

**Nenhum efeito no aprendizado:** gerar o prompt só lê `ST`. Não registra evento, não toca em cartões nem no
`revlog`, não grava (testes comparam o progresso antes e depois e rodam com objeto congelado). O estado da tela
(configuração e texto) fica em memória, fora do progresso.

**Prévia nunca velha (P1-03):** a prévia fica em memória (`PR.texto`) junto com as opções usadas. Ela é descartada, com
aviso visível e anunciado, em duas camadas: (1) **logo depois** de a troca do progresso ser confirmada (importar,
apagar, restaurar a cópia anterior, adotar o que outra aba salvou) — se a gravação falha nada muda e a prévia
continua valendo; (2) ao mostrar, copiar ou baixar, o texto é gerado de novo com as mesmas opções e comparado com a
prévia, o que cobre qualquer outra mudança nas evidências (estudo, revisão) e o virar do dia ("há N dias"). Prévia
inválida **nunca** é copiada nem baixada: é preciso gerar de novo. Mudar uma opção descarta a prévia sem aviso.
Mesmo com o foco em um campo preenchido (redesenho adiado) a prévia velha sai da tela.

**Prévia e abas (2ª auditoria, P1-02).** Uma aba pode ficar para trás sem receber aviso (BroadcastChannel e
`visibilitychange` só atualizam a tela; o aviso pode chegar tarde ou nunca). Por isso gerar, copiar e baixar **não
dependem de aviso**: cada um faz uma **leitura transacional do banco** (`BANCO.ler`, a mesma leitura consistente da
sincronização, sem redesenhar a persistência) e compara a revisão salva com a revisão que a aba tem (`REV_CONF`); a prévia
guarda a revisão de onde saiu (`PR.rev`). Além disso o texto é gerado de novo e comparado (camada 2 acima).
- **Divergiu** (outra aba confirmou importação, reset ou restauração): a prévia é descartada e roda o fluxo normal
  de sincronização (`adotarDoBanco`); se a aba tem alterações pendentes e não pode adotar, a prévia é descartada do mesmo jeito.
  Nada velho é copiado, baixado ou mostrado na caixa de contingência. Gerar com a aba atrasada sincroniza antes.
- **Falha de leitura:** nada é entregue e nenhum prompt é gerado; a prévia existente **não** é descartada (nada indica que
  esteja errada) e a pessoa é avisada.
- **Mudança externa abortada** (importação que falhou ou foi recusada): nenhuma revisão mudou, a prévia continua valendo.
- **Concorrência na própria conferência:** depois da leitura assíncrona, a ação só segue se a prévia ainda é a mesma
  (`PR.texto`), a revisão lida ainda é a da aba e o texto ainda sai igual do progresso em memória; se um aviso fez a aba
  adotar o progresso novo durante a conferência, a entrega é cancelada. Duas ações simultâneas entregam o mesmo texto
  conferido ou nenhum.
- **Área de transferência:** o Safari perde a ativação do usuário ao atravessar a leitura assíncrona. Por isso `copiar`
  chama `navigator.clipboard.write` **dentro do clique** com um `ClipboardItem` cujo texto é uma promessa; a promessa é
  resolvida com o texto conferido ou rejeitada (nada chega à área de transferência). Sem `ClipboardItem`, ou se `write`
  for recusado, usa `writeText` e, por fim, a caixa de contingência, sempre com o texto conferido. O download (âncora com
  `blob:`) não depende dessa ativação.
- **Garantias:** o conteúdo entregue é o texto gerado do progresso em memória que, no instante da leitura, tinha a mesma
  revisão do banco. A geração e o compartilhamento só leem: não gravam eventos nem tocam o FSRS; o motor de prompts
  continua uma função pura.
- **Janela residual (não eliminável):** entre o fim da leitura e a entrega (microtarefas) outra aba ainda pode confirmar
  uma troca; o IndexedDB não oferece ligar a leitura à entrega na área de transferência. Nesse caso o texto conferido (que
  era o salvo no momento da leitura) é entregue, **não há como revogar o que já foi copiado ou baixado**, e a ação seguinte
  é barrada. Há um teste que reproduz essa janela. Uma aba que nunca adota o progresso (alterações pendentes, bloqueio por
  conflito) também só tem a prévia descartada, sem sincronizar.

**Interface:** seção `#prompts` (modalidade, configuração, recomendação com o porquê, geração, prévia legível,
copiar e baixar `.txt`). Copiar usa a contingência já existente: se o clipboard falha, aparece uma caixa de texto
selecionável; a prévia também é selecionável. Teclado, rótulos, tema claro/escuro e celular cobertos por teste.

## Alternativas descartadas
- Templates estáticos por modalidade: não se adaptam ao progresso.
- Incluir o progresso (ou eventos) no prompt "para a IA decidir": vaza dados, estoura o contexto e transfere
  para a IA uma decisão que o app consegue explicar.
- Calcular "nível" ou "domínio": não há validação; ver ADR 0007.
- Aleatoriedade para variar os prompts: quebra o determinismo e a explicabilidade.
- Biblioteca de templates ou framework: sem necessidade concreta.

## Consequências
- Os sinais e pesos são **decisão de engenharia** a avaliar com uso real, como o mapeamento do ADR 0007.
- A importação da avaliação feita pela IA pertence à F3 (ADR 0008): nada é lido de volta nesta fase. **Atualização (F3, ADR 0012):**
  o motor ganhou a opção `retorno`, o id opaco de sessão injetado como entrada explícita (`gerar(..., { sessaoId })`, continua
  puro), a seção essencial `retorno`, a contagem de trocas e a linha de avaliação externa por aula (com o sinal `externa_erro`,
  peso 1). Sem id, o texto é o mesmo da F2 exceto pela contagem de trocas.
- O prompt não é testado contra IAs reais (sem API, por restrição): os testes verificam o conteúdo do texto, não a
  qualidade da resposta de uma IA.
- Dívida P2 de overflow de inteiros nos ids de evento permanece, sem dependência direta desta fase.
- Ordem desconhecida é uma **perda de informação aceita**: o texto diz isso em vez de inventar uma trajetória. Só
  acontece com eventos de mesmo instante exato e resultados diferentes cuja ordem o arquivo não sustenta.
