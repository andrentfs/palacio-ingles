/* Palácio do Inglês — habito: em que dias o aluno estudou, para a sequência (ADR 0033).
   Antes só contava o dia em que uma aula era concluída: quem só revisava perdia a sequência, embora revisar seja
   o que mais fixa. Agora vale qualquer estudo registrado. Função pura. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'habito', function (raiz) {
  const dep = n => (typeof module === 'object' && module.exports) ? require(`./${n}.js`) : raiz.Palacio[n];
  const ESCUTA_MINIMA = 300;    // 5 min de vídeo também contam
  const FALAS_MINIMAS = 5;      // e 5 frases ditas em voz alta, na sombra ou na área Falar (ADR 0039)

  /** Conjunto de dias locais ('YYYY-MM-DD') com estudo registrado. */
  function dias(estado) {
    const tempo = dep('tempo'), s = new Set();
    const marcar = t => { if (typeof t === 'string' && !isNaN(Date.parse(t))) s.add(tempo.diaLocal(t)); };
    for (const a of Object.values(estado.aulas || {})) if (a && a.status === 'concluido' && a.data) s.add(a.data);
    for (const r of (estado.fsrs && estado.fsrs.revlog) || []) marcar(r.t);
    for (const e of estado.eventos || []) if (e && (e.k === 'tentativa' || e.k === 'passeio')) marcar(e.t);
    for (const i of Object.values((estado.vocab && estado.vocab.itens) || {})) if (i && i.ultima) marcar(i.ultima);
    for (const [k, v] of Object.entries((estado.escuta && estado.escuta.dias) || {})) if (v[0] + v[1] >= ESCUTA_MINIMA) s.add(k);
    const sombra = (estado.sombra && estado.sombra.dias) || {}, fala = (estado.fala && estado.fala.dias) || {};
    for (const k of new Set([...Object.keys(sombra), ...Object.keys(fala)])) if ((sombra[k] || 0) + ((fala[k] && fala[k].n) || 0) >= FALAS_MINIMAS) s.add(k);
    return s;
  }

  /** Dias seguidos até hoje. Hoje sem estudo não quebra a sequência: ela ainda pode continuar. */
  function sequencia(conjunto, agora) {
    const tempo = dep('tempo'), d = new Date(agora.getTime());
    d.setHours(12, 0, 0, 0);
    if (!conjunto.has(tempo.diaLocal(d))) d.setDate(d.getDate() - 1);
    let n = 0;
    while (conjunto.has(tempo.diaLocal(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  return { ESCUTA_MINIMA, FALAS_MINIMAS, dias, sequencia };
});
