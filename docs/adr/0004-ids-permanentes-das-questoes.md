# 0004 — IDs permanentes, versão e hash das questões

**Status:** Aceito em 06/12/2026.

## Contexto
O progresso v1 identificava a questão pela posição (`3:0` = aula 3, exercício 0). Reordenar
ou inserir uma questão apontava o histórico para a questão errada.

## Decisão
- Cada exercício e pausa tem um ID que nunca muda e nunca é reaproveitado
  (`a003-x1`, `a003-p1`), registrado em `conteudo/ids-questoes.tsv`.
- O build reconhece a questão pelo texto dentro da mesma aula e do mesmo tipo:
  igual → mesmo ID; parecido (≥ 70% pelo `difflib`) → mesmo ID; senão → ID novo.
- Ao lado do ID: `versao`, que sobe quando enunciado, resposta, opções ou dica mudam,
  e `hash` desse conteúdo. Tradução, explicação e tempo da pausa são apresentação e não
  mudam a versão.
- Questão removida fica no registro como "removida"; se voltar, recupera o ID.
- O `curso.json` leva o mapa `legado` (posição antiga → ID) para migrar progressos v1.

## Alternativas descartadas
Hash do conteúdo como ID (uma correção de digitação trocaria o ID); manter a posição.

## Consequências
O registro é versionado no git e precisa ser commitado junto com o conteúdo. Cada evento
guarda a versão da questão respondida (`v`), então dá para separar respostas a versões
diferentes de uma mesma questão.
