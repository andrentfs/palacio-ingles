# 0024 — Uso offline e atualização segura

**Status** — Proposto em 12/12/2026.

## Contexto

O aluno precisa estudar e revisar durante interrupções de rede sem misturar código e conteúdo de versões distintas.

## Decisão

Registrar um service worker restrito ao escopo da ADR 0023. Preparar caches próprios e versionados do aplicativo, curso e dependências locais, incluindo FSRS. Ativar a nova versão somente após verificar o conjunto completo. Avisar sobre atualização e aguardar o fim da atividade e das gravações pendentes. Preservar a versão em uso pelas abas abertas. Remover somente caches obsoletos do Palácio.

Manter progresso no IndexedDB da ADR 0010. Excluir API, dados pessoais, URLs de prompts, YouTube e IA do cache. Avisar quando uma função precisar de rede. Oferecer estudo do material local e revisão sem declarar um vídeo assistido automaticamente.

## Alternativas

Forçar recarga ou cachear todas as requisições compromete progresso e privacidade.

## Consequências e validação

Testar instalação interrompida, falta de espaço, reinício sem rede, múltiplas abas, atualização com rascunho, versão incompatível e recuperação sem apagar dados.
