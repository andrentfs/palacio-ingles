# 0062 — Revisão pedagógica dos exercícios

**Status** — Implementado na branch de desenvolvimento

## Contexto

A primeira auditoria dos 1.588 exercícios encontrou quatro lacunas com uma resposta aceita na dica, uma escolha com intenção implícita e uma questão repetida em duas aulas. Contar essas respostas como evidência de aprendizagem pode distorcer a leitura do progresso.

## Decisão

A suíte de conteúdo do GitHub Actions compara cada dica de lacuna com todas as respostas aceitas, normalizando caixa, espaços, Unicode e apóstrofos. Também identifica exercícios idênticos pela impressão digital da [ADR 0004](0004-ids-permanentes-das-questoes.md). Frases iguais com alternativas diferentes podem avaliar habilidades distintas. Devem ser lidas no contexto.

A revisão editorial exige que o enunciado indique a tarefa sem depender da tradução ou da explicação posterior. Na aula 39, o aluno precisa saber que deve recusar a oferta de chá. Na aula 122, a pergunta sobre experiências usa outro contexto para praticar o particípio de *meet*. As aulas 67, 80, 108 e 132 recebem pistas que não revelam a resposta.

## Histórico e validação

As seis questões mantêm os IDs e passam à versão 2. O histórico anterior permanece intacto. A CI reconstrói o conteúdo em memória e compara os exercícios e o registro de IDs com os arquivos da publicação.

Os testes detectam igualdade textual e divergências entre arquivos. Ambiguidade de sentido, naturalidade e alternativas igualmente válidas ainda exigem revisão humana.
