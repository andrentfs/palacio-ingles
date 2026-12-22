# 0025 — Navegação no celular

**Status** — Implementado localmente em 22/12/2026: barra inferior com Palácio, Revisão, Palavras, Progresso e Mais. Palavras entrou no lugar de Aulas porque o Palácio já é o percurso.

## Contexto

Em telas estreitas o cabeçalho compete com a área de estudo.

## Decisão

Oferecer navegação inferior com Início, Aulas, Revisão, Progresso e Mais. Início mostra a rotina ativa ou o Palácio. Aulas abre o percurso. Mais mantém acesso a Meu plano, Prompts, Avaliações de IA e configurações. Reutilizar as rotas atuais. Respeitar áreas seguras, teclado e tela cheia. Preservar foco visível, texto ampliado, alvos de toque e preferência por movimento reduzido.

## Alternativas

Uma interface inteira separada aumentaria o risco de divergência de comportamento.

## Consequências e validação

Testar de 320 px até tablets, em ambas as orientações, com teclado, leitor de tela, vídeo e formulários. Nenhum controle pode ficar encoberto.
