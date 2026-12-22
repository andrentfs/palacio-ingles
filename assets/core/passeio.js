/* Palácio do Inglês — passeio: percorrer o palácio lembrando a regra pela pista (ADR 0029).
   Funções puras. O Passeio grava só evidência de AUTOAVALIAÇÃO ('passeio'); ele não muda cartão
   FSRS, datas nem nota de questão verificada (ADR 0007). Nada do que o aluno digita é gravado. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'passeio', function (raiz) {
  const dep = n => (typeof module === 'object' && module.exports) ? require(`./${n}.js`) : raiz.Palacio[n];

  const MARCAS = { errei: 1, dificil: 2, bom: 3, facil: 4 };
  const TETO = 3;                 // autoavaliação nunca vale mais que "Bom"
  const FORMATOS = ['lugar', 'ancora'];
  const LIMITE = 10;

  const marcaValida = n => Number.isInteger(n) && n >= 1 && n <= 4;
  /** O que a autoavaliação vale no registro: no máximo Bom. */
  const notaEfetiva = n => { if (!marcaValida(n)) throw new Error(`marca inválida: ${n}`); return Math.min(n, TETO); };

  /** Quantas vezes a aula já foi percorrida: gira a âncora mostrada (sem repetir a mesma de cara). */
  const rodadas = (estado, aulaId) => (estado.eventos || []).filter(e => e && e.k === 'passeio' && e.aula === aulaId).length;

  /**
   * Monta o roteiro, na ordem do palácio (ID da aula crescente).
   * - `dia`: aulas daquele dia que o aluno já concluiu (ou que já têm cartão de revisão);
   * - sem `dia`: as aulas de `vencidas` (IDs de aulas com revisão disponível).
   * Os formatos se alternam: lugar → regra, âncora → regra, ...
   */
  function escolher({ aulas, estado, dia = null, vencidas = [], limite = LIMITE }) {
    const porId = new Map(aulas.map(a => [a.id, a]));
    let ids;
    if (dia != null) {
      ids = aulas.filter(a => a.dia === dia && jaEstudada(estado, a.id)).map(a => a.id);
    } else {
      ids = [...new Set(vencidas)].filter(id => porId.has(id));
    }
    ids.sort((a, b) => a - b);
    return ids.slice(0, limite).map((id, i) => {
      const a = porId.get(id), n = (a.ancoras || []).length;
      const formato = FORMATOS[i % FORMATOS.length];
      return { aula: id, formato, ancora: n ? (id + rodadas(estado, id)) % n : 0 };
    });
  }

  function jaEstudada(estado, id) {
    const s = estado.aulas && estado.aulas[id];
    const c = estado.fsrs && estado.fsrs.cartoes && estado.fsrs.cartoes[id];
    return !!((s && s.status === 'concluido') || c);
  }

  /** Pista do passo: o que aparece ANTES de o aluno tentar lembrar. `ambiente(aula)` dá o nome do ambiente. */
  function pista(passo, aula, ambiente) {
    if (passo.formato === 'ancora') return { formato: 'ancora', texto: (aula.ancoras || [])[passo.ancora] || aula.titulo };
    return { formato: 'lugar', texto: `${ambiente(aula)} · ${aula.movel}` };
  }

  /** Grava a autoavaliação como evidência. Não toca em cartões nem no revlog. */
  function registrar(estado, passo, marcada, agoraIso, sessao, comPista = false) {
    const ev = { k: 'passeio', t: agoraIso, aula: passo.aula, formato: passo.formato, marcada, nota: notaEfetiva(marcada), origem: 'autoavaliacao' };
    if (passo.formato === 'ancora') ev.ancora = passo.ancora;
    if (comPista) ev.pista = true;                     // abriu os símbolos antes de lembrar (ADR 0032)
    if (sessao) ev.sessao = sessao;
    return dep('estado').registrarEvento(estado, ev);
  }

  /** Contagem por marca (para a tela final). */
  function resumo(marcas) {
    const r = { errei: 0, dificil: 0, bom: 0, facil: 0, total: marcas.length };
    for (const m of marcas) for (const [k, v] of Object.entries(MARCAS)) if (v === m) r[k]++;
    return r;
  }

  return { MARCAS, TETO, FORMATOS, LIMITE, marcaValida, notaEfetiva, rodadas, escolher, jaEstudada, pista, registrar, resumo };
});
