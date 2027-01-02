# 0080 — Comparação da mesma fala

**Status** — Implementado localmente

## Contexto

A transcrição do navegador não mede pronúncia de forma confiável.

## Decisão

Permitir duas gravações voluntárias do mesmo trecho, reproduzidas em sequência na mesma visita. Descartar ao sair e oferecer exclusão imediata. Mostrar texto e autoavaliação opcional.

## Alternativas

Persistir áudio bruto nos backups aumentaria tamanho e risco de exposição.

## Consequências e validação

Testar microfone negado, interrupção e descarte dos recursos. Sem envio de áudio ou nota automática.

## Implementação

Em Repetir com o professor, um diálogo isolado usa MediaRecorder sem abrir o reconhecimento de fala. A gravação termina em até 30 segundos. Fechar o diálogo ou trocar de rota libera o microfone e descarta o áudio e a escolha opcional.
