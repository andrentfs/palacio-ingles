/* Palácio do Inglês — forca: o quanto cada aula está viva na memória, para o cômodo mostrar (ADR 0032).
   Só LÊ o cartão da aula. O brilho é uma escala visual tirada da agenda do FSRS (quanto falta para a revisão
   vencer); não é probabilidade de lembrar, nota nem nível de inglês. Função pura: o relógio entra por argumento. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'forca', function (raiz) {
  const dep = n => (typeof module === 'object' && module.exports) ? require(`./${n}.js`) : raiz.Palacio[n];
  const DIA = 864e5, FORTE_DIAS = 21;
  const NOME = Object.freeze({ vazia: 'ainda sem aula', nova: 'tinta fresca', apagando: 'desbotando', firme: 'firme', forte: 'bem guardada' });
  const limitar = (x, a, b) => Math.max(a, Math.min(b, x));

  /**
   * @param entrada estado.fsrs.cartoes[aula] (ou undefined)
   * @returns {{nivel: 'vazia'|'nova'|'apagando'|'firme'|'forte', brilho: number}} brilho de 0 (sem cor) a 1
   */
  function de(entrada, agora) {
    if (!entrada) return { nivel: 'vazia', brilho: 0 };
    const tempo = dep('tempo');
    if (entrada.pendente) {
      const hoje = tempo.diaLocal(agora);
      if (entrada.desde && entrada.desde >= hoje) return { nivel: 'nova', brilho: 1 };
      const dias = entrada.desde ? Math.max(1, tempo.diasDeCalendario(entrada.desde + 'T12:00:00', agora)) : 1;
      return { nivel: 'apagando', brilho: limitar(0.62 - 0.05 * (dias - 1), 0.28, 0.62) };
    }
    const c = entrada.cartao;
    if (!c || !c.dueAt) return { nivel: 'vazia', brilho: 0 };
    const fim = Date.parse(c.dueAt), ini = c.lastReviewAt ? Date.parse(c.lastReviewAt) : fim - DIA, t = agora.getTime();
    const prazo = Math.max(DIA / 24, fim - ini), usado = (t - ini) / prazo;
    if (t >= fim) return { nivel: 'apagando', brilho: limitar(0.55 - 0.15 * (usado - 1), 0.25, 0.55) };
    return { nivel: prazo >= FORTE_DIAS * DIA ? 'forte' : 'firme', brilho: limitar(1 - 0.3 * limitar(usado, 0, 1), 0.7, 1) };
  }

  /** Contagem por nível de uma lista de aulas. */
  function contar(estado, ids, agora) {
    const r = { vazia: 0, nova: 0, apagando: 0, firme: 0, forte: 0 };
    for (const id of ids) r[de(estado.fsrs.cartoes[id], agora).nivel]++;
    return r;
  }

  return { NOME, FORTE_DIAS, de, contar };
});
