/* Palácio do Inglês — adaptador do FSRS. Único arquivo que conversa com a ts-fsrs
   (assets/vendor/ts-fsrs-6.0.1). Trocar de versão ou de modelo muda só aqui (ADR 0005).

   - parâmetros padrão da biblioteca (FSRS-7 na 6.0.1), sem fuzz: mesmo histórico -> mesmas datas;
   - cardId fixo 'aula-<n>' (sem UUID aleatório);
   - cartões e linhas de revlog são guardados como JSON simples; as datas viram texto
     ISO e voltam a ser Date antes de chamar a biblioteca. Nenhum horário é arredondado. */
(function (raiz, nome, fabrica) {
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'fsrs', function () {
  const CAMINHO_LIB = 'assets/vendor/ts-fsrs-6.0.1/ts-fsrs.umd.js';
  const CAMPOS_DATA = ['dueAt', 'lastReviewAt', 'reviewTime'];

  /** Objeto da biblioteca -> JSON simples (datas em ISO). */
  function paraJson(o) {
    const r = {};
    for (const [k, v] of Object.entries(o)) r[k] = v instanceof Date ? v.toISOString() : v;
    return r;
  }

  /** JSON guardado -> objeto aceito pela biblioteca (datas como Date). */
  function paraLib(o) {
    const r = { ...o };
    for (const k of CAMPOS_DATA) if (typeof r[k] === 'string') r[k] = new Date(r[k]);
    return r;
  }

  /**
   * @param lib o global FSRS da ts-fsrs
   * @returns agendador com `revisar(cartao|null, nota, agora, aulaId)` e `modelo`
   */
  async function criarAgendador(lib) {
    if (!lib || typeof lib.DefaultScheduler !== 'function') throw new Error('biblioteca FSRS ausente ou incompatível');
    const sch = await lib.DefaultScheduler({ enableFuzz: false });
    const NOTAS = { 1: lib.Rating.Again, 2: lib.Rating.Hard, 3: lib.Rating.Good, 4: lib.Rating.Easy };
    const modelo = `ts-fsrs ${String(lib.FSRSVersion || '').replace(/^v/, '')}; parâmetros padrão; sem fuzz`;

    /**
     * Aplica uma revisão real. `cartao` null = primeira avaliação (cria o cartão neste instante).
     * @returns {{cartao: object, log: object}} JSON simples, prontos para guardar
     */
    async function revisar(cartao, nota, agora, aulaId) {
      if (!NOTAS[nota]) throw new Error(`nota inválida: ${nota}`);
      if (!(agora instanceof Date) || isNaN(agora)) throw new Error('instante inválido');
      const card = cartao ? paraLib(cartao) : sch.newCard({ now: agora, cardId: `aula-${aulaId}` });
      const r = await sch.review({ card, grade: NOTAS[nota], now: agora });
      return { cartao: paraJson(r.card), log: paraJson(r.revlog) };
    }

    return { revisar, modelo };
  }

  /** Carrega a cópia local da biblioteca no navegador (uma vez). Nada de CDN. */
  let carregando = null;
  function carregarNoNavegador(doc, base) {
    if (typeof FSRS !== 'undefined') return Promise.resolve(FSRS); // eslint-disable-line no-undef
    if (carregando) return carregando;
    carregando = new Promise((ok, falha) => {
      const s = doc.createElement('script');
      s.src = (base || '') + CAMINHO_LIB;
      s.onload = () => (typeof FSRS !== 'undefined' ? ok(FSRS) : falha(new Error('FSRS não definiu o global'))); // eslint-disable-line no-undef
      s.onerror = () => { carregando = null; falha(new Error('não consegui carregar a biblioteca FSRS')); };
      doc.head.appendChild(s);
    });
    return carregando;
  }

  return { CAMINHO_LIB, paraJson, paraLib, criarAgendador, carregarNoNavegador };
});
