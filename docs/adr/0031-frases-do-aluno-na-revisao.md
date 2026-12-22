# 0031 — Frases do aluno voltam na revisão

**Status** — Implementado localmente em 14/12/2026, **só a forma de lacuna** (`assets/core/frases.js`). A variação (he → they) fica adiada.

## Contexto

Em "Sua frase" o aluno escreve uma frase por aula, e ela fica guardada no progresso. Uma frase
própria costuma ser mais memorável que uma frase pronta, mas hoje ela não reaparece. Reapresentar
uma frase **errada** reforçaria o erro.

## Decisão

Uma frase só é **elegível** se estiver aprovada: "estrutura correta" pelo motor local
([ADR 0028](0028-motor-local-correcao.md)), ou correta por análise externa sem conflito com o
motor. Frases sem verificação e incorretas nunca voltam.

A frase elegível volta em uma revisão posterior, no mínimo 3 dias de calendário depois da última correção. Forma implementada:

1. **Lacuna:** a palavra-alvo da própria frase fica escondida.
2. **Variação (adiada, não implementada):** pedir a mesma frase com outro sujeito (por exemplo, he → they). Quando o motor
   não tiver regra para conferir, a resposta é de autoverificação, indicada como tal.

A frase ocupa a última vaga do cartão da aula, pela referência virtual `F:<aula>` (a lacuna muda de versão quando a frase muda). Na implementação, "aprovada" é veredito `correta` e última correção `ok`, sem ajuda externa. ([ADR 0007](0007-nota-fsrs-a-partir-das-respostas.md)),
sem criar cartões novos. A evidência registra a tentativa de origem.

## Alternativas

Gerar exercícios novos a partir da frase com IA contraria as ADRs 0001 e 0008. Reapresentar
qualquer frase salva memorizaria erros.

## Consequências e validação

A frase é texto pessoal. Ela segue as regras de privacidade da [ADR 0027](0027-sincronizacao-workers-d1.md):
fica no aparelho e só entra na sincronização se o aluno ativá-la. Testes: frase não verificada
não é oferecida, o intervalo mínimo é respeitado, a lacuna aceita a resposta correta,
a autoverificação não conta como acerto verificado.
