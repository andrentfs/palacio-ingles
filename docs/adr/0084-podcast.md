# 0084 — Escuta avançada em episódios curtos

**Status** — Implementado localmente

## Contexto

A escuta atual cobre diálogos curtos. Aulas longas exigem outra estratégia de compreensão.

## Decisão

Pilotar três episódios de até três minutos com voz humana própria ou licenciada, transcrição e perguntas sobre sentido e detalhes. Servir mídia estática sob demanda.

## Alternativas

Gerar todo o episódio com voz sintética pode distorcer prosódia. Hospedagem paga contraria a ADR 0051.

## Consequências e validação

Confirmar licença, tamanho, reprodução em celular, pausa e leitura sem áudio. Não baixar mídia no carregamento inicial.

## Implementação

Três fábulas de Esopo, narradas por Joplin e Alice Elizabeth Still, totalizam cerca de 1,5 MiB. [Fontes e créditos](../../assets/audio/README.md). O player nativo recebe o endereço do MP3 após o clique. Há duas perguntas por episódio. Abrir a transcrição libera as perguntas mesmo quando o áudio falha. O resultado indica se houve apoio do texto, sem inferir que o aluno ouviu cada segundo.
