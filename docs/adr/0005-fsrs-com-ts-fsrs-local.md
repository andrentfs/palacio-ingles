# 0005 — FSRS pela ts-fsrs 6.0.1 copiada no repositório

**Status:** Aceito em 06/12/2026.

## Contexto
A revisão espaçada precisa rodar no navegador, sem CDN nem serviço (ADR 0001). Uma prova
de conceito em 06/12/2026 mostrou a ts-fsrs funcionando a partir de um arquivo local.

## Decisão
- `assets/vendor/ts-fsrs-6.0.1/ts-fsrs.umd.js`: o `dist/index.umd.js` do pacote npm, sem
  alteração, com as licenças MIT (ts-fsrs) e BSD-3 (srs-kit, embutida no arquivo) e o
  SHA-256 em `ORIGEM.md`, conferido por teste.
- Só `assets/core/fsrs.js` conversa com a biblioteca.
- Um cartão por aula, `cardId` fixo `aula-<n>`, parâmetros padrão (FSRS-7 nesta versão),
  sem fuzz: o mesmo histórico dá sempre os mesmos horários.
- Os horários calculados são guardados exatos (ISO-8601); a tela só agrupa por dia.
- A biblioteca é carregada só quando a revisão precisa (196 KB, cerca de 40 KB comprimido).

## Alternativas descartadas
fsrs.js (FSRS v4, sem atualização desde jan/2024); fsrs-browser (WebAssembly com threads,
que costumam exigir cabeçalhos que o GitHub Pages não envia — guardado para treinar
parâmetros no futuro); um agendador próprio de caixas.

## Consequências
Atualizar a biblioteca é manual e de propósito (a v6 já mudou a API). Treinar parâmetros
próprios fica para quando o `revlog` tiver volume; o `revlog` completo é guardado para isso.
