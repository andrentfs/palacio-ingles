/* Palácio do Inglês — estado: formato do progresso (v2), migração da v1 e registro de evidências.
   Funções puras: recebem objetos e devolvem objetos novos ou alteram só o que recebem
   explicitamente. Sem DOM e sem localStorage (isso fica em armazem.js).

   Regras da migração v1 -> v2 (ADR 0008):
   - nada do progresso antigo é apagado; os campos das aulas ficam como estavam;
   - os contadores de erro continuam valendo, com as chaves trocadas pelo ID permanente,
     e o original fica guardado em `legado.erros` como evidência agregada de origem legada;
   - nenhum evento histórico é inventado: `eventos` começa vazio;
   - aulas já concluídas ganham um cartão FSRS "pendente de primeira avaliação real",
     sem nota retroativa;
   - migrar duas vezes dá o mesmo resultado. */
(function (raiz, nome, fabrica) {
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'estado', function () {
  const VERSAO = 2;
  const clonar = o => JSON.parse(JSON.stringify(o));

  function vazio() {
    return { v: VERSAO, aulas: {}, videos: {}, erros: {}, eventos: [], fsrs: { cartoes: {}, revlog: [] }, revisaoAtual: null };
  }

  /** 'v2', 'v1' ou 'invalido', sem lançar erro. */
  function versaoDe(bruto) {
    if (!bruto || typeof bruto !== 'object' || !bruto.aulas || typeof bruto.aulas !== 'object' || Array.isArray(bruto.aulas)) return 'invalido';
    if (bruto.v === undefined) return 'v1';
    if (bruto.v === VERSAO) return 'v2';
    return 'invalido';
  }

  /** Preenche campos que faltam num estado v2 (por exemplo, exportado por uma versão futura incompleta). */
  function completar(e) {
    e.videos = e.videos && typeof e.videos === 'object' ? e.videos : {};
    e.erros = e.erros && typeof e.erros === 'object' ? e.erros : {};
    e.eventos = Array.isArray(e.eventos) ? e.eventos : [];
    e.fsrs = e.fsrs && typeof e.fsrs === 'object' ? e.fsrs : {};
    e.fsrs.cartoes = e.fsrs.cartoes && typeof e.fsrs.cartoes === 'object' ? e.fsrs.cartoes : {};
    e.fsrs.revlog = Array.isArray(e.fsrs.revlog) ? e.fsrs.revlog : [];
    if (e.revisaoAtual === undefined) e.revisaoAtual = null;
    return e;
  }

  /**
   * Migra qualquer progresso aceito para a v2. Não altera `bruto`.
   * @param bruto progresso lido (v1 ou v2)
   * @param legadoMapa curso.legado: referência posicional antiga -> ID permanente
   * @param agoraIso instante da migração
   * @returns {{estado, migrou: boolean, avisos: string[]}}
   */
  function migrar(bruto, legadoMapa, agoraIso) {
    const versao = versaoDe(bruto);
    if (versao === 'invalido') throw new Error('progresso inválido: precisa ter "aulas" e uma versão conhecida');
    const e = clonar(bruto);
    if (versao === 'v2') return { estado: completar(e), migrou: false, avisos: [] };

    const mapa = legadoMapa || {};
    const avisos = [];
    const trocar = ref => (typeof ref === 'string' && Object.prototype.hasOwnProperty.call(mapa, ref)) ? mapa[ref] : ref;

    const errosOriginais = bruto.erros && typeof bruto.erros === 'object' ? bruto.erros : {};
    const erros = {};
    for (const [ref, n] of Object.entries(errosOriginais)) {
      const id = trocar(ref);
      if (id === ref && !/^C:\d+$/.test(ref)) avisos.push(`erro sem questão correspondente, mantido como está: ${ref}`);
      erros[id] = (erros[id] || 0) + (Number(n) || 0);
    }
    e.erros = erros;
    for (const a of Object.values(e.aulas)) {
      if (!a || typeof a !== 'object') continue;
      if (Array.isArray(a.fila)) a.fila = a.fila.map(trocar);
      if (Array.isArray(a.erradas)) a.erradas = a.erradas.map(trocar);
    }
    e.legado = { origem: 'v1', migradoEm: agoraIso, erros: clonar(errosOriginais) };
    e.videos = e.videos && typeof e.videos === 'object' ? e.videos : {};
    e.eventos = [];
    e.fsrs = { cartoes: {}, revlog: [] };
    for (const [id, a] of Object.entries(e.aulas)) {
      if (a && a.status === 'concluido') e.fsrs.cartoes[id] = { pendente: true, desde: a.data || null, origem: 'legado' };
    }
    e.revisaoAtual = null;
    e.v = VERSAO;
    return { estado: e, migrou: true, avisos };
  }

  /** Problemas estruturais de um estado v2 (lista vazia = ok). */
  function validar(e) {
    const p = [];
    if (!e || typeof e !== 'object') return ['não é um objeto'];
    if (e.v !== VERSAO) p.push(`versão ${e.v}, esperada ${VERSAO}`);
    if (!e.aulas || typeof e.aulas !== 'object' || Array.isArray(e.aulas)) p.push('aulas ausente');
    if (!Array.isArray(e.eventos)) p.push('eventos não é lista');
    if (!e.fsrs || typeof e.fsrs.cartoes !== 'object' || !Array.isArray(e.fsrs.revlog)) p.push('fsrs incompleto');
    for (const ev of e.eventos || []) if (!ev || typeof ev.t !== 'string' || typeof ev.k !== 'string') { p.push('evento sem t/k'); break; }
    return p;
  }

  const TIPOS_EVENTO = new Set(['tentativa', 'pulou', 'regra', 'interrompida']);
  /** Acrescenta um evento de evidência (nunca apaga nem resume os anteriores). */
  function registrarEvento(e, ev) {
    if (!ev || !TIPOS_EVENTO.has(ev.k)) throw new Error(`evento desconhecido: ${ev && ev.k}`);
    if (typeof ev.t !== 'string') throw new Error('evento sem instante');
    e.eventos.push(ev);
    return ev;
  }

  /** Ao concluir uma aula: cria o cartão pendente de primeira avaliação, se ainda não existe. */
  function marcarParaRevisao(e, aulaId, diaConclusao) {
    const k = String(aulaId);
    if (!e.fsrs.cartoes[k]) e.fsrs.cartoes[k] = { pendente: true, desde: diaConclusao, origem: 'aula' };
    return e.fsrs.cartoes[k];
  }

  return { VERSAO, vazio, versaoDe, completar, migrar, validar, registrarEvento, marcarParaRevisao };
});
