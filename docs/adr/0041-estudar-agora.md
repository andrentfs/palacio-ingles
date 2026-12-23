# 0041 — Estudar agora: a sessão guiada

**Status** — Implementado localmente em 22/12/2026 (botão na página do palácio e no Meu plano).

## Contexto

O site tem revisão, aulas, palavras, erros, conversas, frases, passeio e ditado. Quem abre com 20 minutos precisa decidir por onde
começar, e decidir gasta a vontade de estudar. O plano organiza a semana, mas não conduz de uma tela à outra.

## Decisão

Um botão, **Estudar agora**, com 10, 20 ou 40 minutos. `assets/core/estudo.js` monta as etapas, nesta ordem:

1. **Lembrar:** até um terço do tempo no que está desbotando; sem revisão, as palavras ou as questões erradas.
2. **Aprender:** a próxima aula, com o tempo que sobra. Se ela não cabe, continua na próxima sessão. Em 10 minutos só entra quando não
   há o que lembrar.
3. **Falar:** uma conversa ou 6 frases de memória; a partir de 20 minutos, também a tarefa da aula dita em voz alta
   (`#falar-minuto-aula-N`): falar da própria vida com a regra que acabou de aprender.
4. **Fechar:** em 40 minutos, um passeio.

`assets/estudar.js` põe uma barra sobre as telas que já existem. A sessão **só conduz**: não corrige, não agenda e não marca nada. Uma
etapa termina quando o estado mostra que terminou (revisões gravadas, aula concluída, conversa registrada). Nada muda de tela sozinho: a
pessoa toca em Próxima. Pode pular, sair para outra tela e voltar, recarregar ou encerrar; a sessão vale até o fim do dia. O relógio conta
só com a pessoa presente (vídeo tocando ou ação nos últimos 90 segundos). No celular a barra ocupa o lugar do menu; no computador fica
sob o topo, para não cobrir a legenda do vídeo.

A tela final lista o que foi treinado e quando volta, o que ficou para depois e o que vem amanhã.

**Inglês para TI:** 10 conversas (daily, incidente, suporte, revisão de código, arquitetura, migração, prazo, pós-incidente e duas de
entrevista de SRE) em `conteudo/conversas-ti.txt`, com `trilha: "ti"`. Só entram na sessão de quem marca a opção, e aí alternam com as do
dia a dia, que são graduadas do fácil ao difícil.

**Não perder o progresso:** sem servidor, o progresso vive no navegador. O site lembra de baixar uma cópia quando a última tem mais de 7
dias, e gera um lembrete diário em iCalendar para o calendário da própria pessoa.

## Alternativas

- Avançar sozinho ao terminar a etapa: tira a pessoa do resultado que ela está lendo.
- Notificação do navegador: sem servidor nem aplicativo instalado, só funciona com a aba aberta.
- Uma tela própria com tudo dentro: duplicaria revisão, aula e conversa.

## Consequências

`estado.estudo` é opcional, entra no backup e é validado: tempo escolhido, sessão em curso, sessões e minutos por dia, data da última
cópia e hora do lembrete. O site sabe que gerou a cópia e o lembrete, não que a pessoa guardou o arquivo. Os minutos de cada etapa são
estimativas, exceto os da aula, que usam a duração do vídeo e o ritmo medido. As conversas de TI foram escritas com IA e ainda não foram
revisadas por um professor de inglês.
