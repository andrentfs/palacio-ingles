# 0037 — Player do YouTube sem nada por cima

**Status** — Implementado localmente em 22/12/2026. Substitui a capa, o botão transparente e a legenda sobre o vídeo.

## Contexto

As regras do YouTube proíbem [elementos na frente do player](https://developers.google.com/youtube/terms/required-minimum-functionality)
e [exigir outra ação além do play](https://developers.google.com/youtube/terms/developer-policies). O site punha por cima a
legenda, uma capa que escondia o título e os vídeos sugeridos e um botão do tamanho do vídeo.

## Decisão

- Nada fica sobre o player. Legenda, tradução, perguntas e consulta de palavra ficam embaixo.
- Os controles são os do YouTube. Só o botão de tela cheia do player é desligado (`fs: 0`, parâmetro oficial), porque a tela
  cheia do site mantém legenda e perguntas à vista.
- As pausas com pergunta podem ser desligadas, e dar play sempre continua o vídeo, sem precisar responder nem pular.
- Trechos (revisão, palavras e ditado) tocam em um player pequeno e visível. Nunca só o áudio.

## Consequências

Ao pausar, o YouTube pode mostrar título e "Mais vídeos". É o preço de seguir a regra. Esta é a leitura do mantenedor, não um
parecer jurídico. As legendas e traduções dos vídeos continuam sendo de terceiros.
