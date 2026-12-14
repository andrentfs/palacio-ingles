# 0030 — Ditado com trechos curtos dos vídeos das aulas

**Status** — Proposto em 14/12/2026. Ainda não implementado.

## Contexto

O ditado atual ("Ouça e escreva") usa a voz sintética do navegador e só aparece quando há voz
em inglês instalada. Cada aula já tem legendas com horário de início e fim por frase
(`data/legendas/<vídeo>.json`, com inglês e português), e o app já controla o player do YouTube
(`seekTo`, pausa nas paradas, velocidade).

## Decisão

Criar o ditado **com o áudio do professor**:

1. Um script de build escolhe, por aula, até 5 trechos de 4 a 12 palavras e 2 a 8 segundos que
   contenham termos da regra ou dos exemplos. A escolha é determinística, com `id` estável,
   versão e hash ([ADR 0004](0004-ids-permanentes-das-questoes.md)).
2. Só entram trechos de legendas **manuais ou revisadas**. Legenda automática precisa de
   revisão do mantenedor antes de gerar ditado, para o aluno não "corrigir" um erro da máquina.
3. O player toca de `começa` a `termina` e pausa. O aluno ouve até 3 vezes, em 1,0x ou 0,75x.
4. O aluno digita. A conferência palavra a palavra reaproveita a comparação do ditado atual.
   Depois, mostra a frase em inglês e a tradução.
5. A tentativa é gravada como evidência do tipo `ditado`, com a origem `video`.

Sem conexão, o ditado volta a usar a voz sintética existente. As aulas sem legenda (hoje 6 de
264 sem transcrição) ficam de fora.

## Alternativas

Gravar ou extrair o áudio dos vídeos: foge do conteúdo incorporado e cria um problema de
direitos. Reconhecimento de fala para conferir: desnecessário, o aluno digita.

## Consequências e validação

Depende do YouTube estar acessível no momento do ditado, ao contrário da voz sintética. O
conteúdo já está no repositório (texto das legendas) e nada novo vai a terceiros. Testes: o
trecho respeita início e fim, o script é determinístico, nenhum trecho vem de legenda não
revisada, o fallback funciona sem rede.
