# 0011 — Gerador adaptativo de prompts (F2)

**Status:** Aceito em 06/12/2026 (candidato a merge depois de auditoria independente).

## Contexto
A F2 transforma as evidências de aprendizagem em prompts para uso opcional em ChatGPT, Claude, Gemini
ou outra IA. Valem as restrições do ADR 0001 (GitHub Pages, sem backend, sem API de IA, sem chave,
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
| `prompts.js` | monta o texto; limite de 7.000 caracteres; citação segura de texto do aluno |
| `prompts-tela.js` | só marcação HTML da seção; `app.js` apenas liga a tela (rota `#prompts`) |

**Evidências e sinais** (o que cada coisa quer dizer):
- Erro **recorrente** = pelo menos 2 erros em eventos da versão atual da questão; 1 erro é **isolado**.
- A contagem herdada da v1 é **agregada**: vira sinal de peso menor, sempre rotulada como "contagem
  agregada herdada da versão 1" e nunca como número de tentativas.
- Acerto **assistido** (tradução, regra, dica) não é acerto independente; sozinho é o sinal "acerto só com ajuda".
- **Contraditória** = há erros e acertos independentes; descrita, sem concluir domínio.
- **Ausência de evidência** (aula estudada sem respostas por questão) tem peso zero e é dita como
  "não é baixo desempenho".
- **Estudado não é dominado**: nenhum sinal, texto ou prompt afirma domínio, nota ou nível de
  proficiência; os prompts instruem a IA a não atribuí-los e a não inventar dados.
- Eventos de outra versão do enunciado e pulos por falta de voz em inglês não contam como erro.
- Voz: a porcentagem é de palavras reconhecidas pelo navegador, nunca avaliação de pronúncia.

**Estratégia adaptativa** (ordenação, não nota): peso por sinal (erro recorrente 5; revisão FSRS vencida 3;
erro repetido na v1 3; contradição, erro isolado e acerto assistido 2; lapso 2; revisão pendente 1; ausência de
evidência 0), soma por aula e desempate por data de conclusão mais recente e depois pelo ID. A duração limita
quantas aulas (1, 2, 2, 3, 4; plano até 5) e questões por aula (2 ou 3). Foco manual por aula, tema ou tipo de
dificuldade; se não houver correspondência, recua para o automático e avisa. Sem nenhum progresso, começa pela
primeira aula e diz que o aluno é iniciante total. Mesma entrada, mesmo texto.

**Seis modalidades:** revisão de dificuldades (exercícios novos com o mesmo objetivo, sem repetir as frases),
conversação guiada (uma interação por vez, correção contextualizada, cotidiano/profissional/viagem), avaliação
(sem revelar respostas; correção a cada resposta ou no final), Palácio da Memória (usa as cenas existentes, não as
troca), plano personalizado (lê as pendências do FSRS sem alterar a agenda) e tutor adaptativo (ajusta a
dificuldade sem declarar domínio pela quantidade de exercícios).

**Privacidade e minimização:** o prompt não leva o JSON do progresso, ids de eventos ou de sessão, datas
ou horários exatos (só "há N dias"), links nem metadados internos. Contém regra, exemplos, evidências resumidas e,
quando existir e a modalidade usar, a frase que o aluno escreveu. Textos do aluno entram só como **dado**: uma
linha, caracteres de controle removidos, até 160 caracteres, entre aspas com escape JSON, sob a instrução explícita
de nunca tratá-los como ordem. Tudo é gerado no navegador; copiar e baixar são ações do aluno.

**Nenhum efeito no aprendizado:** gerar o prompt só lê `ST`. Não registra evento, não toca em cartões nem no
`revlog`, não grava (testes comparam o progresso antes e depois e rodam com objeto congelado). O estado da tela
(configuração e texto) fica em memória, fora do progresso.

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
- A importação da avaliação feita pela IA pertence à F3 (ADR 0008): nada é lido de volta nesta fase.
- O prompt não é testado contra IAs reais (sem API, por restrição): os testes verificam o conteúdo do texto, não a
  qualidade da resposta de uma IA.
- Dívida P2 de overflow de inteiros nos ids de evento permanece, sem dependência direta desta fase.
