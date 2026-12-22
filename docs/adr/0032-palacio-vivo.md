# 0032 — Palácio vivo: o cômodo mostra a memória

**Status** — Implementado localmente em 22/12/2026 (`assets/core/sala.js`, `assets/core/forca.js`, `data/simbolos.json`).

## Contexto

O palácio é o que diferencia o curso, mas era só um menu ilustrado: o desenho ficava igual antes e depois de aprender, a cena
de cada aula era um parágrafo e o Passeio era um formulário. A técnica depende de lugar e imagem, e o site mostrava texto.

## Decisão

1. **A cor é a memória.** O cômodo aparece sem cor. Aula concluída pinta o móvel dela. A cor perde brilho conforme a revisão
   se aproxima e desbota quando ela vence. O brilho vem do cartão FSRS que já existe (vencimento e última revisão).
   É uma escala visual: não é probabilidade de lembrar, nota nem nível.
2. **Um símbolo por âncora.** `conteudo/simbolos.txt` tem um emoji para cada âncora das 264 aulas. No móvel de uma aula feita
   aparecem os símbolos no lugar do título: olhar o cômodo já pede para lembrar.
3. **Minha cena.** O aluno pode trocar a cena e os símbolos pelos dele (`aulas[n].minhaCena`, até 600 caracteres, e
   `aulas[n].simbolos`, até 4). Fica no progresso exportável e nunca vai para prompts.
4. **Passeio no cômodo.** A câmera anda de móvel em móvel. Antes de lembrar, só o lugar. "Ver só os símbolos" é uma dica
   intermediária e grava `pista: true` na evidência. As regras da [ADR 0029](0029-passeio-pelo-palacio.md) não mudam.
5. **Mapa da memória** na Revisão: 264 quadrados com a mesma escala de cor.

O movimento explica algo (o móvel é pintado, a câmera anda) ou não existe. Com movimento reduzido, tudo aparece parado.

## Alternativas

Ilustrar cada cena: 264 desenhos, sem orçamento e com risco de estilo inconsistente. Mostrar a probabilidade de lembrar do
FSRS: um número preciso demais para algo que o aluno deve só perceber.

## Consequências e validação

O desenho é feito duas vezes (com e sem cor) e recortado por máscara; é SVG estático, sem imagem para baixar. Emoji muda de
aparência entre aparelhos. Testes: níveis e brilho com relógio fixo, câmera sempre dentro do desenho, ids únicos,
um símbolo por âncora e texto do curso escapado.
