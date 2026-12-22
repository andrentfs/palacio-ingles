# 0030 — Ditado com trechos curtos dos vídeos das aulas

**Status** — Implementado localmente em 14/12/2026 (rota `#ditado`, `assets/core/ditados.js`, `scripts/build_ditados.py`, `data/ditados.json`).

## Contexto

O ditado atual ("Ouça e escreva") usa a voz sintética do navegador e só aparece quando há voz
em inglês instalada. Cada aula já tem legendas com horário de início e fim por frase
(`data/legendas/<vídeo>.json`, com inglês e português), e o app já controla o player do YouTube
(`seekTo`, pausa nas paradas, velocidade).

## Decisão

Criar o ditado **com o áudio do professor**:

1. Um script de build escolhe, por aula, até 5 trechos de 4 a 12 palavras e 2 a 8 segundos que
   contenham pelo menos um termo da regra ou dos exemplos. O resultado fica em `data/ditados.json`, carregado só quando o aluno abre o ditado. A escolha é determinística, com `id` estável,
   versão e hash ([ADR 0004](0004-ids-permanentes-das-questoes.md)).
2. Só entram trechos de legendas **manuais ou revisadas**. Legenda automática só entra se a aula
   estiver listada em `conteudo/ditados-revisados.txt` (revisão do mantenedor), para o aluno não "corrigir" um erro da máquina.
3. O player toca de `começa` a `termina` e pausa. O aluno ouve até 3 vezes, em 1,0x ou 0,75x.
4. O aluno digita. A conferência palavra a palavra reaproveita a comparação do ditado atual.
   Depois, mostra a frase em inglês e a tradução.
5. A tentativa é gravada como evidência `tentativa` com `ctx: 'ditado-video'` e `origem: 'video'`.
   O ditado é um **modo à parte**: não entra na nota FSRS, não gera revlog e não mexe no mapa de habilidades.

Sem conexão (ou se o vídeo não carregar), o ditado usa a voz sintética existente, com `origem: 'voz'`; sem as duas coisas, avisa que não está disponível. As aulas sem legenda (hoje 6 de
264 sem transcrição) ficam de fora.

## Alternativas

Gravar ou extrair o áudio dos vídeos: foge do conteúdo incorporado e cria um problema de
direitos. Reconhecimento de fala para conferir: desnecessário, o aluno digita.

## Consequências e validação

Depende do YouTube estar acessível no momento do ditado, ao contrário da voz sintética. O
conteúdo já está no repositório (texto das legendas) e nada novo vai a terceiros. Testes: o
trecho respeita início e fim, o script é determinístico, nenhum trecho vem de legenda não
revisada, o fallback funciona sem rede.

## Revisão de 22/12/2026: a fala saía cortada

O André avisou que um trecho parava antes de "apricots". Muitas legendas dão um tempo só para um bloco com várias frases, e o site
dividia esse tempo pelo tamanho das palavras. Dos 753 trechos, 461 tinham começo ou fim por palpite.

- `data/legendas` passou a marcar essas linhas com `[de, até]`, os limites que a legenda garante.
- O ditado e a Sombra ([ADR 0038](0038-sombra.md)) usam primeiro frases ou blocos inteiros com tempo certo. Só quando faltam, usam
  frases com até 3,5 s de fala a mais de cada lado. O trecho toca inteiro, e o ditado diz quantas palavras escrever e a partir de qual.
- Repetir a linha na aula, as palavras guardadas e a voz do professor na revisão tocam o bloco inteiro.
- São 682 trechos em 160 aulas, 281 deles com fala a mais. O player para no segundo certo e sai da tela quando está parado.
