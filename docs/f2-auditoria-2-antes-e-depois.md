# F2 — segunda auditoria independente: evidências antes e depois

SHA auditado: `2dac8fba9db95ba121f79555e0bcb749547f5556`. Dados 100% sintéticos. Nenhum código auditado foi alterado
retroativamente: os checkouts antigos só ganham, para a comparação, os arquivos de teste (harness).

```bash
git worktree add /tmp/aud2 2dac8fba9db95ba121f79555e0bcb749547f5556
node scripts/comparar_auditoria2.js /tmp/aud2     # antes (P1-01 e P3)
node scripts/comparar_auditoria2.js .             # depois (este branch)
cp tests/unit/prompts-auditoria2.test.js /tmp/aud2/tests/unit/ && (cd /tmp/aud2 && node --test tests/unit/prompts-auditoria2.test.js)
cp tests/navegador/{conftest,test_prompts,test_prompts_auditoria1,test_prompts_auditoria2}.py /tmp/aud2/tests/navegador/
(cd /tmp/aud2 && PALACIO_NAVEGADOR=chromium python3 -m pytest tests/navegador/test_prompts_auditoria2.py -q)
```

## P1-01 — a ordem dos eventos migrados

Antes (o id decidia o empate de horário, e a migração dá ids novos maiores que todos os existentes):

    # Raiz: <checkout 2dac8fb>

    ### P1-01 — Codex: 2 erros legados sem id + 4 acertos e9..e12, mesmo instante (passa pela migração real)
      ids: e13 e14 e9 e10 e11 e12
      sequência interna: iiiiee
      linha do prompt: - [lacuna] "My mom went to the store and ___ bought bread.": acerto independente ×4 → erro ×2 (dificuldade recente: o último resultado foi erro)

    ### P1-01 — ids naturais e2/e10 concordando com o array
      ids: e2 e10
      sequência interna: ei
      linha do prompt: - [lacuna] "My mom went to the store and ___ bought bread.": erro ×1 → acerto independente ×1 (recuperação recente, que não prova domínio)

    ### P1-01 — instantes diferentes: erros sem id MAIS ANTIGOS que os acertos
      ids: e10 e11 e9
      sequência interna: eei
      linha do prompt: - [lacuna] "My mom went to the store and ___ bought bread.": erro ×2 → acerto independente ×1 (recuperação recente, que não prova domínio)

    ### P3 — tema "a"×59 + 😀
      comprimento: 60; último code unit: U+D83D; substituto isolado: true

Depois (instante primário; no mesmo instante a ordem só vale quando array e ids concordam; senão, ordem desconhecida):

    # Raiz: <este branch>

    ### P1-01 — Codex: 2 erros legados sem id + 4 acertos e9..e12, mesmo instante (passa pela migração real)
      ids: e13 e14 e9 e10 e11 e12
      sequência interna: {eeiiii}
      linha do prompt: - [lacuna] "My mom went to the store and ___ bought bread.": [ordem desconhecida: erro ×2, acerto independente ×4] (mesmo horário, sem como saber a sequência: não indica recuperação nem dificuldade recente)

    ### P1-01 — ids naturais e2/e10 concordando com o array
      ids: e2 e10
      sequência interna: ei
      linha do prompt: - [lacuna] "My mom went to the store and ___ bought bread.": erro ×1 → acerto independente ×1 (recuperação recente, que não prova domínio)

    ### P1-01 — instantes diferentes: erros sem id MAIS ANTIGOS que os acertos
      ids: e10 e11 e9
      sequência interna: eei
      linha do prompt: - [lacuna] "My mom went to the store and ___ bought bread.": erro ×2 → acerto independente ×1 (recuperação recente, que não prova domínio)

    ### P3 — tema "a"×59 + 😀
      comprimento: 59; último code unit: U+61; substituto isolado: false

Testes: `tests/unit/prompts-auditoria2.test.js` (15; **7 falham no SHA auditado**, os outros 8 já passavam: instantes
diferentes, grupos de um só resultado, idempotência de exportar e importar e a função pura). Cobrem histórico misto
com e sem id, mesmo instante, a migração real (`estado.migrar`), exportar e reimportar, ids naturais `e2`/`e10`, sessões
distintas, ordens ambíguas, trajetória, texto final e prioridade (peso 2: nem recorrente 5 nem recuperação 1).

## P1-02 — a prévia e a consistência entre abas

`tests/navegador/test_prompts_auditoria2.py`: 18 testes. No SHA auditado **12 falham e 6 passam** (os 6 são o caminho normal e
os casos que já eram corretos: cópia e download com revisão consistente, importação abortada, dois cliques sem mudança
externa, `writeText` e contingência sem mudança externa). Medido no Chromium; Firefox e WebKit rodam no Actions. Os que falham
no SHA auditado mostram o defeito pelo conteúdo entregue (área de transferência e arquivo baixado), por exemplo: aviso
suprimido, aba A copia o prompt velho depois de a B confirmar importação ou reset; aviso atrasado; falha de leitura;
aviso que chega durante a conferência. `test_gerar_na_aba_A_atrasada...` também usa a leitura nova `previaRev` (observabilidade).

Garantias e limites estão no ADR 0011, seção "Prévia e abas". Resumo: o conteúdo entregue é o texto gerado do progresso em
memória cuja revisão era a do banco no instante da leitura; **o que já foi copiado ou baixado não pode ser revogado**, e
há uma janela residual (entre o fim da leitura e a entrega) reproduzida em `test_janela_residual_...`.

## P2 — evidência histórica dos testes de guarda

O texto anterior afirmava que os três testes de guarda passavam no SHA `4e8ea86`. Dois deles usavam
`Palacio.depuracao.previa()`, que não existe nesse SHA, então a afirmação **não estava provada pelos arquivos publicados**.
Reexecução, Chromium, `tests/navegador/test_prompts_auditoria1.py`, checkout `4e8ea866c19fd9477d6824f80475e2d76b630fa6`:

| Harness | Passam | Falham | Observação |
|---|---|---|---|
| Original (publicado em `2dac8fb`, 14 testes) | 1 | 13 | 2 dos 3 guardas falham **só** por `previa()` inexistente (incompatibilidade de harness) |
| Compatível com os dois SHAs (15 testes) | 3 | 12 | 11 falhas **de comportamento** + 1 de harness (`test_leitura_interna_da_previa_existe_no_codigo_atual`, que só vale no código atual) |

Os 3 que passam em `4e8ea86` são `test_troca_que_falha_nao_descarta_a_previa`, `test_importacao_recusada_nao_descarta_a_previa`
e `test_mudar_opcoes_descarta_a_previa_sem_aviso_de_progresso`. Os 11 de comportamento que falham no SHA auditado coincidem
com o que o documento da 1ª auditoria dizia ("11 dos 14"). A harness compatível verifica sempre pela tela (`#pr-previa`,
`#pr-texto`, `#pr-desatualizado`, copiar, baixar); a leitura interna (`previa()`), quando existe, é reforço extra, e o teste
dedicado impede que ela seja pulada em silêncio no código atual. Nenhuma asserção foi enfraquecida: as verificações pela tela
já existiam nos mesmos testes, e nenhum código auditado foi modificado.

## P3 — corte Unicode do tema

Antes: `"a"×59 + 😀` virava 60 unidades com o último `U+D83D` (substituto isolado). Depois: 59 unidades, sem substituto isolado.
O corte reutiliza a política de `dados.js` (`cortarSeguro`, novo, e `cortar`, que passa a usá-lo). Limites preservados: tema 60, `citar` 160.
