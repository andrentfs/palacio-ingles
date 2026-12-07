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

  /** Hash curto e estável (FNV-1a) de um texto, para identificar uma configuração. */
  function hashTexto(t) {
    let h = 0x811c9dc5;
    for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0');
  }

  /** JSON estável (chaves ordenadas), para o hash da configuração não depender da ordem. */
  function jsonEstavel(v) {
    if (Array.isArray(v)) return `[${v.map(jsonEstavel).join(',')}]`;
    if (v && typeof v === 'object') return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${jsonEstavel(v[k])}`).join(',')}}`;
    return JSON.stringify(v);
  }

  /**
   * @param lib o global FSRS da ts-fsrs
   * @returns agendador com `revisar(cartao|null, nota, agora, aulaId)`, `modelo` (texto) e
   *          `descricao` {lib, versao, modelo, fuzz, configHash, config}: o suficiente para refazer
   *          cada revisão com a mesma biblioteca e a mesma configuração.
   */
  async function criarAgendador(lib, configGuardada = null) {
    if (!lib || typeof lib.DefaultScheduler !== 'function') throw new Error('biblioteca FSRS ausente ou incompatível');
    // com uma configuração guardada no histórico, o agendador é recriado exatamente com ela
    if (configGuardada && configGuardada.enableFuzz) throw new Error('configuração com fuzz não é reproduzível');
    const sch = await lib.DefaultScheduler(configGuardada ? JSON.parse(JSON.stringify(configGuardada)) : { enableFuzz: false });
    if (configGuardada && jsonEstavel(JSON.parse(JSON.stringify(sch.config || {}))) !== jsonEstavel(configGuardada)) {
      throw new Error('esta versão da biblioteca não reproduz a configuração guardada');
    }
    const NOTAS = { 1: lib.Rating.Again, 2: lib.Rating.Hard, 3: lib.Rating.Good, 4: lib.Rating.Easy };
    const versao = String(lib.FSRSVersion || '').replace(/^v/, '');
    const modelo = `ts-fsrs ${versao}; parâmetros padrão; sem fuzz`;
    const config = JSON.parse(JSON.stringify(sch.config || {}));
    const nomeModelo = (sch.schedulerDefinition && sch.schedulerDefinition.model && sch.schedulerDefinition.model.name) || '';
    const descricao = { lib: 'ts-fsrs', versao, modelo: nomeModelo, fuzz: false, configHash: hashTexto(jsonEstavel(config)), config };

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

    return { revisar, modelo, descricao };
  }

  /** Carrega a cópia local da biblioteca no navegador (uma vez). Nada de CDN. */
  let carregando = null;
  function carregarNoNavegador(doc, base) {
    if (typeof FSRS !== 'undefined') return Promise.resolve(FSRS); // eslint-disable-line no-undef
    if (carregando) return carregando;
    carregando = new Promise((ok, falha) => {
      const s = doc.createElement('script');
      s.src = (base || '') + CAMINHO_LIB;
      // qualquer falha libera uma nova tentativa (nada de guardar uma promessa rejeitada para sempre)
      const desistir = msg => { carregando = null; s.remove(); falha(new Error(msg)); };
      s.onload = () => (typeof FSRS !== 'undefined' ? ok(FSRS) : desistir('a biblioteca FSRS carregou sem definir o objeto FSRS')); // eslint-disable-line no-undef
      s.onerror = () => desistir('não consegui carregar a biblioteca FSRS');
      doc.head.appendChild(s);
    });
    return carregando;
  }

  /**
   * Refaz os cartões a partir do revlog, cada linha com a configuração que ela registrou
   * (fsrs.configs[agendador.configHash]). Linhas antigas sem configuração usam a padrão, com
   * aviso; linha registrada com outra versão da biblioteca é refeita com esta, com aviso.
   * @returns {{cartoes: {[aula]: cartao}, avisos: string[]}}
   */
  async function reconstruir(lib, revlog, configs) {
    const versao = String(lib.FSRSVersion || '').replace(/^v/, '');
    const agendadores = {}, cartoes = {}, avisos = [];
    for (const r of revlog) {
      const a = r.agendador, nome = r.sessao || r.t;
      let ag;
      if (a && a.configHash) {
        const cfg = configs && configs[a.configHash];
        if (!cfg) throw new Error(`${nome}: configuração ${a.configHash} não guardada`);
        if (hashTexto(jsonEstavel(cfg)) !== a.configHash) throw new Error(`${nome}: configuração ${a.configHash} não confere com o hash`);
        if (a.versao && a.versao !== versao) avisos.push(`${nome}: registrada com ts-fsrs ${a.versao}, refeita com ${versao}`);
        ag = agendadores[a.configHash] || (agendadores[a.configHash] = await criarAgendador(lib, cfg));
      } else {
        avisos.push(`${nome}: sem configuração registrada; refeita com a configuração padrão`);
        ag = agendadores._padrao || (agendadores._padrao = await criarAgendador(lib));
      }
      cartoes[r.aula] = (await ag.revisar(cartoes[r.aula] || null, r.nota, new Date(r.t), r.aula)).cartao;
    }
    return { cartoes, avisos };
  }

  return { CAMINHO_LIB, paraJson, paraLib, criarAgendador, reconstruir, carregarNoNavegador, hashTexto, jsonEstavel };
});
