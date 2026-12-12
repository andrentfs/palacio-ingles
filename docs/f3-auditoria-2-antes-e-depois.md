# F3 — segunda auditoria da ADR 0012

Em 11/12/2026, a auditoria examinou a versão `6fab9ee` do [PR 4](https://github.com/andrentfs/palacio-ingles/pull/4).
A reprodução local usou a integração com as traduções da main em `c9ec1a9`.
Os testes utilizam dados sintéticos e não fazem chamadas a modelos de IA.

| Caso | Antes | Depois |
| --- | --- | --- |
| P1 — confirmação na fila | Confirmar A e conferir B enquanto a fila está ocupada podia salvar B sem autorização. | A tarefa só começa se a prévia e o progresso ainda forem os do clique. B exige um novo clique. |
| P2 — arquivo atrasado | O resultado de uma leitura anterior reaparecia após limpar, editar ou escolher outro arquivo. | Cada ação invalida a leitura anterior, inclusive em caso de erro. |
| P2 — limite da coleção | A prévia esquecia a chave da sessão e os separadores. Um caso com 3.000.019 caracteres passou na prévia e foi barrado ao persistir. | A prévia mede a coleção completa. O teste aceita exatamente o limite e rejeita um caractere acima, sem alterar o estado. |

## Reproduzir

Na raiz da cópia de trabalho, com as versões de pytest e Playwright do workflow de testes, execute os comandos abaixo.
Para comparar, use os mesmos testes e a mesma fixture contra os arquivos de aplicação de `c9ec1a9` em uma cópia separada.

```sh
node --test tests/unit/avaliacoes.test.js
python -m pytest -q tests/navegador/test_avaliacoes_auditoria2.py
```

Na versão anterior, falharam o teste de fronteira e os quatro cenários de navegador. As esperas
são controladas pelo teste, sem depender da velocidade do disco. A reprodução demonstra o problema,
sem estimar sua frequência no uso diário.

## Teste manual

Em um perfil de navegador separado, abra `#avaliacoes`, escolha
[avaliacao-ia.json](../tests/fixtures/avaliacao-ia.json) e confira a prévia. O histórico deve continuar vazio
até a confirmação. Depois de importar, recarregue a página e verifique a presença de uma sessão.
Excluir a sessão remove sua influência nos próximos prompts. Verifique que nenhum cartão ou evento de estudo
foi criado. A exportação de progresso inclui todas as avaliações ainda presentes no histórico.

## Resultados locais

| Suíte | Resultado |
| --- | --- |
| Node 22, testes unitários | 182 de 182 |
| pytest, conteúdo | 21 de 21 |
| Chromium no macOS | 215 de 215 |
| Firefox no Linux local | 215 de 215 |
| WebKit no Linux local | 215 de 215 |

São 418 casos distintos, com 848 execuções ao contar os 215 casos de navegador em cada motor.
A tabela registra as rodadas completas aprovadas. Após ajustes na espera pela URL, os quatro casos afetados
foram repetidos em Chromium e Firefox. O Firefox também repetiu os 12 casos de arquivo, foco e layout afetados
pelos ajustes finais. WebKit e Firefox usaram Linux local com Playwright 1.63.0. O Firefox do macOS falhou ao abrir
o perfil temporário antes de executar os testes.

Na execução adicional do WebKit no macOS, passaram 214 de 215 casos na rodada anterior ao diagnóstico.
Em `test_P2_ajuda_na_pratica_vale_so_para_aquela_tentativa`, a consulta ao progresso salvo retornou
`None` depois da resposta. O teste passou em duas repetições isoladas, em rodadas anteriores e nos
demais ambientes da tabela. A causa da leitura vazia permanece em aberto. Não foi possível concluir
que houve perda de progresso. O teste mantém a exigência de consultar os eventos persistidos.

## Reteste da leitura no WebKit do macOS

Após a rodada de 214/215, a consulta de diagnóstico passou a distinguir banco indisponível,
falha de leitura, registro ausente e leitura bem-sucedida. O teste mostra o motivo, a revisão
e o estado da fila quando a leitura falha. A consulta faz uma única leitura do IndexedDB.
O aplicativo mantém o mesmo mecanismo de gravação e a mesma interface de `depuracao.salvo()`.

A suíte completa do WebKit no macOS passou nos 218 casos, incluindo os três novos testes de
diagnóstico. Em dez perfis descartáveis do WebKit, o histórico de eventos antes e depois de
recarregar a página foi idêntico. Essa comparação foi incorporada ao teste da ajuda e executada
junto com os três testes de diagnóstico em Chromium e WebKit no macOS e Firefox no Linux.
Os quatro casos passaram nos três motores. A falha original não voltou a ocorrer e sua causa
continua indeterminada.

Para repetir a verificação com o motor instalado, defina `PALACIO_NAVEGADOR` como
`chromium`, `webkit` ou `firefox` e execute o comando abaixo.

```sh
python -m pytest -q tests/navegador/test_diagnostico.py tests/navegador/test_auditoria.py::test_P2_ajuda_na_pratica_vale_so_para_aquela_tentativa
```
