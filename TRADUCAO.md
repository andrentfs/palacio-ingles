# Tradução das legendas (PT-BR)

Para qualquer modelo que continue este trabalho no chat.

## Ciclo
1. `python3 scripts/trad_lote.py proximo --n 60`
2. Traduza as linhas numeradas e salve um array JSON em `/tmp/lote.json` (com a ferramenta Write).
3. `python3 scripts/trad_lote.py grava <video> /tmp/lote.json`
4. Ao terminar cada semana (ou a cada ~10 vídeos): rode o build e faça commit local.
   `python3 scripts/build_curso.py /mnt/user-data/uploads/2fe6b1af-plano_estudos_ingles_264_aulas-v2.csv`
   **Não faça push** sem o André dizer "pode enviar".

## Regras
- Português do Brasil natural, frase de legenda, uma tradução por linha, na mesma ordem.
- Nunca junte nem divida linhas, e não puxe para uma linha o que vem na seguinte:
  os cortes coincidem com as pausas de pergunta.
- Antes do tempo de uma pausa, a tradução não pode entregar a resposta (veja a lista "PAUSAS").
- Palavra ou estrutura que o professor está ensinando fica em inglês;
  se ajudar, ponha o sentido entre parênteses: "a recliner (poltrona reclinável)".
- Legenda automática tem erros: traduza o que o professor quis dizer.
- Música, ruído ou linha vazia: "…".
