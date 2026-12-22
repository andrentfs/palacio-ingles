/* Palácio do Inglês — legenda: navegar pelas linhas da legenda de uma aula (ADR 0034).
   Cada linha é [aparece, começa, termina, inglês, português] (data/legendas/<vídeo>.json). Funções puras. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'legenda', function (raiz) {
  const FOLGA = 0.5;

  /** Índice da linha em `t`. Com `limite` (instante de uma pausa), nada que venha depois dele aparece. */
  function indice(linhas, t, limite = null) {
    let lo = 0, hi = linhas.length - 1, k = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (linhas[m][0] <= t) { k = m; lo = m + 1; } else hi = m - 1; }
    while (k >= 0 && limite != null && linhas[k][1] >= limite - 0.05) k--;
    return k;
  }
  /** Linha visível em `t`, ou null no silêncio. Parado numa pausa, a linha anterior a ela continua à vista. */
  function visivel(linhas, t, limite = null) {
    const k = indice(linhas, t, limite);
    if (k < 0) return null;
    return t < linhas[k][2] + FOLGA || (limite != null && t - linhas[k][1] < 20) ? { i: k, linha: linhas[k] } : null;
  }
  /** Trecho para repetir a linha `i`: começa um pouco antes, termina logo depois. */
  function trecho(linhas, i) {
    const l = linhas[i];
    return l ? { ini: Math.max(0, l[1] - 0.15), fim: l[2] + 0.2 } : null;
  }
  /** Linha vizinha: a partir da linha tocada (ou da última que passou), sem sair da lista. */
  function vizinha(linhas, t, passo) {
    if (!linhas.length) return -1;
    const k = Math.max(0, indice(linhas, t));
    return Math.max(0, Math.min(linhas.length - 1, k + passo));
  }


  const VAZIAS = new Set('a an the to of in on at is are am was were be been i you he she it we they my your his her our their this that and or but so do does did not no yes for with from as if there here what how who when where why will would can could have has had just very really okay ok um uh word words say use sentence example verb now let us know go going get want like one two more than'.split(' '));
  const palavras = t => (String(t).toLowerCase().replace(/[’‘]/g, "'").match(/[a-z]+(?:'[a-z]+)?/g) || []).filter(w => !VAZIAS.has(w));
  /** Linha da aula que melhor mostra `alvo` (a resposta) na voz do professor; `apoio` (regra, exemplos) desempata. -1 se nada bate. */
  function melhorLinha(linhas, alvo, apoio = '') {
    const a = new Set(palavras(alvo)), b = new Set(palavras(apoio));
    let melhor = -1, nota = 0;
    linhas.forEach((l, i) => {
      const ws = palavras(l[3]), dur = l[2] - l[1]; if (!ws.length || dur < 1 || dur > 12) return;
      const u = new Set(ws); let na = 0, nb = 0;
      for (const w of u) { if (a.has(w)) na++; else if (b.has(w)) nb++; }
      if (!na && nb < 2) return;                             // uma palavra solta em comum não faz dela um exemplo
      const n = (3 * na + nb) / Math.sqrt(4 + u.size) + (dur >= 2 && dur <= 7 ? .05 : 0);
      if (n > nota + 1e-9) { nota = n; melhor = i; }
    });
    return melhor;
  }

  return { indice, visivel, trecho, vizinha, melhorLinha };
});
