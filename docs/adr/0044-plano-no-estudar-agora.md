# 0044 — O plano dentro do Estudar agora

**Status** — Implementado localmente em 24/12/2026. Liga a sessão guiada ([ADR 0041](0041-estudar-agora.md)) ao Meu plano.

## Contexto

Quem reservava 180 minutos por dia no Meu plano encontrava 10, 20 e 40 no Estudar agora, sem ver quanto do dia faltava.

## Decisão

- Com plano, a opção marcada é **um bloco dele** (25, 50 ou 90 minutos), ou só o que falta do dia. 10 e 20 continuam. Sem plano, em dia
  de descanso ou com o dia cumprido, voltam 10, 20 e 40.
- A sessão longa pode levar mais de uma aula, na ordem, e junta frases e conversa.
- O bloco mostra **quanto falta hoje**, a **previsão de terminar o curso** e, se mudar, a data caso hoje passe em branco. O tom é de
  informação, não de ameaça: o plano sempre se refaz a partir do que existe.
- A data vem do mesmo cálculo da página do plano. A de "se hoje não der" é o mesmo cálculo com o dia encerrado agora.
- Depois de dias de estudo sem abrir, um aviso diz que o plano já foi refeito.
- No fim do bloco, a sugestão é a pausa e o próximo bloco. O tempo entre os dois conta como intervalo, até o tamanho combinado.
- **Correção:** conversa, palavras, treino, passeio, sombra e ditado passam a somar no tempo do dia. Antes só aula e revisão somavam.

## Consequências

Nenhum dado novo. `estudo.minutos` aceita de 10 a 90. A previsão anda por dia inteiro: perder um dia pode não mudar a data, e nesse caso a
tela não inventa uma perda.
