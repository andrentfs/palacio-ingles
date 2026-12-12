# 0023 — Instalação como aplicativo web

**Status** — Proposto em 12/12/2026.

## Contexto

O aluno precisa iniciar o Palácio pelo ícone do celular e continuar acessando os mesmos links do site.

## Decisão

Publicar manifesto, ícones locais com versões comuns e adaptáveis e identidade visual do Palácio. Usar escopo e início relativos à raiz da aplicação no subcaminho do GitHub Pages. Preservar navegação por hash e abertura do plano conforme a ADR 0018. Oferecer instruções por plataforma e só mostrar instalação direta quando disponível. A instalação é opcional e independe da conta da ADR 0027.

## Alternativas

Aplicativos nativos separados duplicariam manutenção e publicação.

## Consequências e validação

Validar no Chrome para Android e Safari para iPhone, inclusive abertura por ícone, rotação, remoção e reinstalação. Orientar o aluno a exportar o progresso antes de trocar de ambiente. A instalação não garante transferência dos dados.
