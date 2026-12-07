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
- **Decisões editoriais (revisto depois da segunda auditoria, B7):** o arquivo inteiro é
  validado antes de qualquer gravação. O build para, sem gravar nada, quando há:
  - linha repetida;
  - aula, tipo, hash ou decisão inválidos;
  - um ID de outra aula ou de outro tipo;
  - dois hashes apontando para o mesmo ID.

  `novo` dá o **mesmo** ID em todos os builds seguintes: no build seguinte, a questão nova já
  tem registro com o mesmo conteúdo, e o reconhecimento por conteúdo completo vale também
  para ela.
- **Build atômico:** `scripts/build_curso.py` gera tudo em memória (legendas, `curso.json`,
  registro de IDs) e só grava depois de todas as validações, cada arquivo por um temporário
  trocado de uma vez. Um build inválido não publica nada pela metade.
- **Mudança pedagogicamente significativa** (o que a questão pede mudou, não só a redação):
  a equipe decide `novo` em `ids-decisoes.tsv` e a questão ganha um ID novo. O histórico do
  aluno fica no ID antigo, que passa a "removida", e não é atribuído ao conteúdo novo.
  Mudança menor no mesmo ID sobe a versão; os eventos guardam a versão respondida, e a
  escolha das questões só conta erros da versão atual (ADR 0003).
- O `curso.json` leva o mapa `legado` (posição antiga → ID) para migrar progressos v1.

## Alternativas descartadas
Hash do conteúdo como ID (uma correção de digitação trocaria o ID); manter a posição.

## Consequências
O registro é versionado no git e precisa ser commitado junto com o conteúdo. Cada evento
guarda a versão da questão respondida (`v`), então dá para separar respostas a versões
diferentes de uma mesma questão.
