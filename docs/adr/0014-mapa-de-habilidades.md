# 0014 — Mapa de habilidades e categorias de erro

**Status** — Proposto em 12/12/2026 e implementado na branch da F4.

## Contexto

O contrato externo v1 identifica aula e resultado, mas pode omitir a questão e não possui uma taxonomia de erros. Um item incorreto pode conter vários elementos corretos. Associar todo erro de tradução à gramática produziria diagnósticos sem fundamento.

## Decisão

O mapa distingue dois tipos de evidência.

### Respostas no aplicativo

A habilidade descreve o assunto da questão. Para a versão 1 das questões mapeadas da primeira aula, o catálogo usa o ID permanente para distinguir terceira pessoa, negativa com doesn’t e perguntas com do ou does. Para as demais, usa o tema da aula quando reconhecido ou o próprio título. A cobertura detalhada é incremental. O tema não determina por que o estudante errou.

Duas ou mais tentativas incorretas no tema indicam repetição. A recuperação exige acerto posterior na mesma questão, segundo a ordem e a situação calculadas pela F2. A indicação separa acertos independentes e assistidos. Sem ordem confiável não se afirma recuperação. Esses sinais se restringem ao período escolhido.

### Relatos externos

O catálogo local em `assets/core/aprendizagem.js` associa expressões em português a temas de gramática, ortografia, interpretação e vocabulário. A correspondência ignora acentos e caixa. A identificação é uma **sugestão**, sem reclassificar o resultado original.

As fontes são as dificuldades e recuperações declaradas e os trechos com sinais de erro na evidência de exercícios incorretos. Não se interpretam a resposta bruta, as recomendações ou o resumo. Trechos de elogio são filtrados. Um exercício pode ter várias categorias ou ficar sem classificação. A mesma habilidade citada várias vezes conta uma única vez por sessão em cada coluna. Recorrência externa exige pelo menos duas sessões com dificuldade no tema. Uma recuperação relatada permanece separada, mesmo dentro da sessão que registra o erro.

## Alternativas descartadas

Exigir o contrato v2 impediria aproveitar avaliações antigas. Usar um serviço externo acrescentaria custo e exporia dados. Tratar um acerto parcial como acerto independente mudaria a avaliação sem autorização.

## Consequências

A correspondência por palavras pode perder sinônimos, confundir negações e não captar contexto. O painel não atribui gravidade, proficiência ou domínio, não muda notas FSRS e não transforma uma sugestão em evidência nativa. A evolução para classificações estruturadas fica para uma decisão posterior.
