# 0001 — Restrições arquiteturais definitivas

**Status:** Aceito em 06/12/2026, definido pelo mantenedor.

Parcialmente substituído em 12/12/2026 pela [ADR 0027](0027-sincronizacao-workers-d1.md). A exceção aos itens 2, 3 e 7 vale apenas para a sincronização opcional. O modo local permanece como padrão.

## Contexto
O Palácio do Inglês é open source, gratuito e não tem orçamento para infraestrutura
nem para inteligência artificial. Qualquer custo recorrente, chave ou serviço externo
põe o projeto em risco de sair do ar ou de cobrar do aluno.

## Decisão
São inegociáveis:

1. Custo operacional zero para o mantenedor, em hospedagem e em processamento.
2. Hospedagem exclusivamente no GitHub Pages.
3. Nenhum backend e nenhum banco de dados remoto.
4. Nenhuma integração direta com APIs de IA e nenhuma chave de API.
5. Nenhum serviço pago e nenhuma assinatura obrigatória.
6. Nenhuma dependência obrigatória de fornecedor externo em produção, inclusive CDN:
   bibliotecas de terceiros ficam copiadas no repositório, com versão fixa e licença ao lado.
7. Processamento e dados do aluno exclusivamente no navegador.
8. A IA é complementar e opcional: o app gera prompts autossuficientes, o aluno copia e
   usa a IA que quiser. Nenhuma funcionalidade essencial depende de IA.

## Fora do escopo desta restrição
Ferramentas usadas só por quem desenvolve (Python do build, npm para baixar uma
biblioteca, Docker, Playwright e Node para testes) não são infraestrutura de produção;
o site publicado não depende delas. Os vídeos do YouTube e as fontes do Google já eram
conteúdo incorporado antes desta decisão: se faltarem, a revisão continua funcionando.

## Alternativas descartadas
Firebase para login e sincronização; chamadas a APIs de IA com chave do aluno;
bibliotecas por CDN.

## Consequências
O progresso fica preso ao navegador; levar para outro aparelho é exportar e importar.
Toda proposta nova é conferida contra esta lista primeiro. Os testes em navegador
falham se a página pedir um domínio externo que não estava na lista acima.
