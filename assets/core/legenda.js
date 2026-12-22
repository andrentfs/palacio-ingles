/* Palácio do Inglês — legenda: navegar pelas linhas da legenda de uma aula (ADR 0034).
   Cada linha é [aparece, começa, termina, inglês, português, [de, até]?] (data/legendas/<vídeo>.json). Funções puras. */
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
  /* Alguns vídeos têm um tempo só para um bloco com várias frases: ali o começo e o fim de cada uma são palpite, e a linha
     traz [de, até] no fim (scripts/build_legendas.py). Quem toca áudio usa estes limites, senão corta a fala no meio. */
  const TOL = 0.06;
  const deCerto = l => l[5] ? Math.min(l[1], l[5][0]) : l[1], ateCerto = l => l[5] ? Math.max(l[2], l[5][1]) : l[2];
  /** Linhas, ou grupos de até 3 seguidas, com começo e fim certos: [aparece, começa, termina, inglês, português]. */
  function exatos(linhas) {
    const out = [];
    linhas.forEach((a, i) => {
      if (deCerto(a) < a[1] - TOL) return;
      for (let j = i; j < Math.min(i + 3, linhas.length); j++) {
        if (ateCerto(linhas[j]) > linhas[j][2] + TOL) continue;
        const g = linhas.slice(i, j + 1); out.push([a[0], a[1], linhas[j][2], g.map(l => l[3]).join(' '), g.map(l => l[4]).filter(Boolean).join(' ')]); return;
      }
    });
    return out;
  }
  /** Trecho para repetir a linha `i`: começa um pouco antes, termina logo depois. Com tempo de palpite, toca o bloco inteiro. */
  function trecho(linhas, i) {
    const l = linhas[i];
    return l ? { ini: Math.max(0, deCerto(l) - 0.15), fim: ateCerto(l) + 0.3 } : null;
  }
  /** Linha vizinha: a partir da linha tocada (ou da última que passou), sem sair da lista. */
  function vizinha(linhas, t, passo) {
    if (!linhas.length) return -1;
    const k = Math.max(0, indice(linhas, t));
    return Math.max(0, Math.min(linhas.length - 1, k + passo));
  }

  const dep = n => (typeof module === 'object' && module.exports) ? require(`./${n}.js`) : raiz.Palacio[n];
  const COBERTURA = 0.75, MIN_PALAVRAS = 3;
  /**
   * Onde o professor diz esta frase. Só vale se ele diz, em seguida, pelo menos 3 palavras e 75% dela, com a resposta dentro:
   * uma frase apenas parecida ensinaria a coisa errada com a etiqueta "voz do professor".
   * `frase` pode ter ___ no lugar de `resposta`; sem ___, a frase inteira é a resposta.
   * @returns {{ini, fim, en, cobre}|null} `en` é o que se ouve no trecho.
   */
  function fala(linhas, frase, resposta = '') {
    const norm = t => dep('sombra').norm(t).split(' ').filter(Boolean);
    const [antes, depois] = String(frase).includes('___') ? String(frase).split('___') : [null, null];
    const a = antes === null ? [] : norm(antes), r = antes === null ? norm(frase) : norm(resposta), f = [...a, ...r, ...(antes === null ? [] : norm(depois))];
    if (f.length < MIN_PALAVRAS || !r.length) return null;
    const t = [], dono = []; linhas.forEach((l, i) => norm(l[3]).forEach(w => { t.push(w); dono.push(i); }));
    const precisa = Math.max(MIN_PALAVRAS, Math.ceil(f.length * COBERTURA)), de = a.length, ate = a.length + r.length;
    let melhor = null, ant = new Array(f.length + 1).fill(0);
    for (let i = 0; i < t.length; i++) {
      const at = new Array(f.length + 1).fill(0);
      for (let j = 0; j < f.length; j++) {
        if (t[i] !== f[j]) continue;
        const n = at[j + 1] = ant[j] + 1;                       // maior sequência igual que termina aqui
        if (n < precisa || (melhor && n <= melhor.n)) continue;
        if (antes !== null && (j + 1 - n > de || j + 1 < ate)) continue;   // a resposta tem de estar dentro
        melhor = { n, x: dono[i - n + 1], y: dono[i] };
      }
      ant = at;
    }
    if (!melhor || melhor.y - melhor.x > 2) return null;
    const x = linhas[melhor.x], y = linhas[melhor.y];
    const ini = deCerto(x), fim = ateCerto(y); if (fim - ini > 18) return null;
    return { ini: Math.max(0, +(ini - 0.3).toFixed(2)), fim: +(fim + 0.4).toFixed(2), en: linhas.slice(melhor.x, melhor.y + 1).map(l => l[3]).join(' '), cobre: melhor.n / f.length };
  }

  /** As frases certas de uma questão, com a resposta no lugar: [[frase, resposta], ...]. Pergunta sem frase em inglês devolve []. */
  function frases(e) {
    const rs = [].concat(e.resposta || []);
    if (e.tipo === 'lacuna' || e.tipo === 'escolha') return String(e.frase).includes('___') ? rs.map(r => [e.frase, r]) : [];
    if (e.tipo === 'ordem') return [[e.palavras.join(' '), '']];
    if (e.tipo === 'ditado') return [[e.en, '']];
    return e.tipo === 'erro' || e.tipo === 'traduzir' ? rs.map(r => [r, '']) : [];
  }
  /** O trecho em que o professor diz a frase da questão (a mais completa), ou null. */
  const doExercicio = (linhas, e) => frases(e).map(f => fala(linhas, ...f)).filter(Boolean).sort((a, b) => b.cobre - a.cobre)[0] || null;

  return { indice, visivel, trecho, vizinha, exatos, fala, frases, doExercicio };
});
