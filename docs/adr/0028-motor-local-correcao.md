# 0028 — Motor local de correção de frases

**Status** — Implementado localmente em 12/12/2026. Substitui a autoavaliação da [ADR 0022](0022-correcao-contextual.md) e mantém sua opção de análise externa.

## Contexto

Uma frase pode conter as palavras pedidas e ainda ter erro de ordem ou conjugação. O aluno que está aprendendo não deveria ter que escolher se acertou. Uma IA externa continua opcional pela ADR 0002.

## Decisão

**Verificar resposta** executa regras locais sem enviar texto. O motor reconhece alguns erros frequentes de auxiliar e verbo base. Nas aulas 1 a 6 verifica também requisitos explícitos e alguns padrões completos por tarefa. Na aula 1 o enunciado pede uma declaração negativa. Uma pergunta negativa não satisfaz essa tarefa mesmo se estiver gramaticalmente correta.

- **Estrutura correta** exige correspondência com uma construção inteira conhecida. Não atribuir naturalidade, fluência ou domínio.
- **Incorreta** bloqueia a fala e oferece orientação, exemplo quando disponível e nova tentativa. Uma análise externa positiva em conflito com um erro detectado não libera o avanço.
- **Verificação parcial** permite recorrer à IA ou continuar sem avaliação. A segunda opção libera a fala e retira a tarefa da previsão de tempo, sem somar acerto.
- **Correção externa** permanece identificada como não verificada. Aceitar resultado correto ou pouco natural se coerente com os critérios. Uma análise mais profunda da mesma tentativa atualiza a classificação sem duplicar a tentativa.

Registrar a origem e o uso de ajuda no progresso local. Depois de receber uma dica corretiva, a próxima resposta aceita conta como assistida. Repetir o último modelo consultado também conta como ajuda, inclusive após recarregar. Uma nova resposta aceita localmente sem ajuda depois de uma dificuldade no período indica recuperação. Manter as autoavaliações antigas identificadas como tal. Preservar eventos de exercícios, percentuais de acerto e histórico FSRS.

## Alternativas

Atribuir acerto pela presença de termos ignora a sintaxe. Exigir avaliação remota para toda frase impediria continuar offline.

## Consequências e testes

O catálogo é incremental. Construções livres ou fora da cobertura frequentemente ficam sem avaliação. Cada ampliação requer testes de acerto, erro e incerteza. Verificar a ordem interrogativa, o verbo flexionado, a persistência da ajuda, a repetição do modelo, a edição depois da avaliação, a origem no painel e a passagem sem acerto.
