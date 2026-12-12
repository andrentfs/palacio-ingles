# 0020 — Avaliações estruturadas de IA v2

**Status** — Implementado localmente em 12/12/2026. Complementa as ADRs 0012 e 0014.

## Contexto

Uma resposta pode combinar erro de auxiliar com uso correto do verbo. Classificar uma explicação inteira por palavras-chave pode transformar um elogio em dificuldade.

## Decisão

Gerar prompts com o contrato `palacio/avaliacao-ia` na versão 2. Aceitar também a versão 1 sem reescrever registros anteriores. Os limites e a política de texto da ADR 0012 valem para as duas versões. A versão 2 acrescenta os campos abaixo a cada exercício.

| Campo | Limite em unidades UTF-16 | Regra |
| --- | --- | --- |
| `habilidade` | 80 | Obrigatório em erros |
| `tipoErro` | Categoria fechada | Obrigatório exclusivamente em erros. Gramática, Ortografia, Interpretação, Vocabulário ou Outro |
| `explicacao` | 240 | Obrigatória em erros |
| `esperada` | 200 | Resposta sugerida opcional |
| `acertoParcial` | 160 | Opcional, exclusivo de erros |

Manter as quatro categorias de resultado, os totais calculados localmente e a origem externa não verificada. Um acerto parcial continua contando como erro. A análise externa não cria tentativas nem altera cartões FSRS. Para os erros v2, o mapa externo usa a categoria e a habilidade declaradas. As descrições livres e os exercícios v1 continuam com a classificação por palavras-chave.

## Alternativas

Reclassificar sessões antigas exigiria inferir o que a IA não informou. Mantemos a tabela v1 e mostramos a v2 por exercício, com leitura em uma coluna no celular.

## Consequências e validação

Os dados normalizados da v2 guardam `dados.versao`. Sua ausência identifica registros v1. A restauração revalida cada contrato. Atualizar o app antes de abrir backups que contenham sessões v2 em outro aparelho.

Os testes cobrem contratos inválidos, totais, prévia, persistência, cópia de segurança e isolamento do progresso local. O [exemplo v2](../../tests/fixtures/avaliacao-ia-v2.json) inclui uma pergunta no plural.
