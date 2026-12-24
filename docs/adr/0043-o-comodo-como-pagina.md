# 0043 — O cômodo como página

**Status** — Implementado localmente em 24/12/2026. Muda a aparência da [ADR 0032](0032-palacio-vivo.md), não a regra da memória.

## Contexto

O cômodo, que é a ideia central do site, aparecia cinza dentro de uma caixa. Todas as telas usavam a mesma faixa creme com cartões
iguais: os oito ambientes, feitos para serem lugares diferentes, pareciam um só. Método de loci depende de lugares distintos.

## Decisão

- **A página é a parede.** Na página do dia, a parede e o chão desenhados continuam pela largura toda, sem moldura.
- **Cada ambiente tem a sua cor**, forte, em `scripts/build_curso.py`. `vestir()` põe `--amb` e `--amb-chao` na raiz, e fundos, linhas
  e destaques derivam delas. Na aula vale o ambiente da aula; nas outras telas, o do dia atual. O topo das telas termina em um rodapé.
- **Móvel sem aula é desenho a lápis**, branco, em vez de cinza. O CSS troca preenchimento e traço em `.semcor`; o filtro de cor sai. A
  parede e o chão (`.casco`) têm sempre cor. Aprender continua pintando e esquecer continua desbotando.
- **Miniaturas** (`sala.miniSVG`): a aula mostra o seu móvel e os oito ambientes viram uma galeria. Sem máscara nem ids.
- **Botão principal** em tinta escura no tema claro, porque o mel some na parede amarela; no escuro continua mel.
- No celular, Estudar agora vem logo depois do cômodo.

## Consequências

Tinta escura sobre as 8 paredes e os 8 chãos fica acima de 4,5:1, nos dois temas, e há teste para isso. À noite a parede usa o tom do
chão escurecido, porque amarelo escuro vira oliva. Cor de ambiente nova precisa passar no mesmo teste.
