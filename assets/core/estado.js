/* Palácio do Inglês — estado: formato do progresso (v2), migração da v1 e registro de evidências.
   Funções puras: recebem objetos e devolvem objetos novos ou alteram só o que recebem
   explicitamente. Sem DOM e sem localStorage (isso fica em armazem.js).

   Regras da migração v1 -> v2 (ADR 0006):
   - nada do progresso antigo é apagado; os campos das aulas ficam como estavam;
   - os contadores de erro continuam valendo, com as chaves trocadas pelo ID permanente,
     e o original fica guardado em `legado.erros` como evidência agregada de origem legada;
   - nenhum evento histórico é inventado: `eventos` começa vazio;
   - aulas já concluídas ganham um cartão FSRS "pendente de primeira avaliação real",
     sem nota retroativa;
   - migrar duas vezes dá o mesmo resultado. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'estado', function (raiz) {
  const VERSAO = 2;
  // avaliações externas (F3, ADR 0012): carregadas só quando precisam validar a coleção
  const avaliacoes = () => (typeof module === 'object' && module.exports) ? require('./avaliacoes.js') : raiz.Palacio.avaliacoes;
  // coleções opcionais acrescentadas depois (ADRs 0034 a 0036, 0038, 0039, 0041, 0045 e 0046): ausentes até o primeiro uso; presentes, são validadas pelo próprio módulo
  const COLECOES = { imersao: 'imersao', simulado: 'simulado', inicio: 'inicio', desafio: 'desafio', diario: 'diario', acervo: 'acervo', vocab: 'vocabulario', escuta: 'escuta', nivelamento: 'nivelamento', sombra: 'sombra', fala: 'fala', estudo: 'estudo', conversaIa: 'conversaIa', conectada: 'conectada' };
  const modulo = n => (typeof module === 'object' && module.exports) ? require(`./${n}.js`) : raiz.Palacio[n];
  const colecoesInvalidas = e => Object.keys(COLECOES).filter(k => k in e && !modulo(COLECOES[k]).valido(e[k]));
  const planoValido = p => (typeof module === 'object' && module.exports ? require('./plano.js') : raiz.Palacio.plano).valido(p);
  const clonar = o => JSON.parse(JSON.stringify(o));

  function vazio() {
    return { v: VERSAO, aulas: {}, videos: {}, erros: {}, eventos: [], fsrs: { cartoes: {}, revlog: [] }, revisaoAtual: null, avaliacoes: { v: 1, sessoes: {} } };
  }

  /** 'v2', 'v1', 'futura' (salvo por uma versão mais nova do site) ou 'invalido', sem lançar erro. */
  function versaoDe(bruto) {
    if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return 'invalido';
    if (typeof bruto.v === 'number' && Number.isInteger(bruto.v) && bruto.v > VERSAO) return 'futura';
    if (!bruto.aulas || typeof bruto.aulas !== 'object' || Array.isArray(bruto.aulas)) return 'invalido';
    if (bruto.v === undefined) return 'v1';
    if (bruto.v === VERSAO) return 'v2';
    return 'invalido';
  }

  /** Apostas das pausas do vídeo: guardadas pela posição na v1; passam a valer pelo ID da pausa.
      O registro original fica como estava. Idempotente. */
  function ligarApostas(e, mapa) {
    for (const [k, a] of Object.entries(e.aulas)) {
      if (!a || typeof a !== 'object' || a.apostasId) continue;
      if (!a.apostas || typeof a.apostas !== 'object') continue;
      const porId = {}, revId = [];
      const reveladas = Array.isArray(a.reveladas) ? a.reveladas : Object.keys(a.apostas).map(Number);
      for (const [i, v] of Object.entries(a.apostas)) { const id = mapa[`P:${k}:${i}`]; if (id) porId[id] = v; }
      for (const i of reveladas) { const id = mapa[`P:${k}:${i}`]; if (id && !revId.includes(id)) revId.push(id); }
      a.apostasId = porId; a.reveladasId = revId;
    }
  }

  /**
   * Campos PRESENTES com tipo errado, no documento como chegou (antes de qualquer conversão).
   * Ausente é aceito (formatos históricos não tinham todos os campos) e preenchido depois por
   * `completar`; presente e inválido nunca é trocado por uma lista ou objeto vazio em silêncio.
   */
  function problemasBrutos(b) {
    const p = [], tem = (o, k) => o && Object.prototype.hasOwnProperty.call(o, k);
    const LISTA = x => Array.isArray(x), OBJETO = x => !!x && typeof x === 'object' && !Array.isArray(x);
    const campo = (o, k, ok, nome, oque) => { if (tem(o, k) && !ok(o[k])) p.push(`${nome} deveria ser ${oque}`); };
    campo(b, 'aulas', OBJETO, 'aulas', 'um objeto');
    campo(b, 'videos', OBJETO, 'videos', 'um objeto');
    campo(b, 'erros', OBJETO, 'erros', 'um objeto');
    campo(b, 'eventos', LISTA, 'eventos', 'uma lista');
    campo(b, 'fsrs', OBJETO, 'fsrs', 'um objeto');
    if (OBJETO(b.fsrs)) {
      campo(b.fsrs, 'cartoes', OBJETO, 'fsrs.cartoes', 'um objeto');
      campo(b.fsrs, 'revlog', LISTA, 'fsrs.revlog', 'uma lista');
      campo(b.fsrs, 'configs', OBJETO, 'fsrs.configs', 'um objeto');
    }
    campo(b, 'revisaoAtual', x => x === null || OBJETO(x), 'revisaoAtual', 'nula ou um objeto');
    campo(b, 'quarentena', OBJETO, 'quarentena', 'um objeto');
    campo(b, 'avaliacoes', OBJETO, 'avaliacoes', 'um objeto');
    if (OBJETO(b.avaliacoes)) { campo(b.avaliacoes, 'v', x => x === 1, 'avaliacoes.v', 'o número 1'); campo(b.avaliacoes, 'sessoes', OBJETO, 'avaliacoes.sessoes', 'um objeto'); }
    campo(b, 'legado', OBJETO, 'legado', 'um objeto');
    campo(b, 'seq', x => Number.isInteger(x) && x >= 0, 'seq', 'um inteiro');
    campo(b, 'pausaRevisao', x => x === null || OBJETO(x), 'pausaRevisao', 'nula ou um objeto');
    return p;
  }

  /**
   * Eventos de versões anteriores sem `id` recebem um, determinístico: na ordem da lista, a partir
   * do maior id já usado. Os ids existentes não mudam (os vínculos do revlog continuam valendo), o
   * conteúdo do evento não muda, nenhum evento é criado. Rodar de novo não muda nada (idempotente).
   */
  function idsDosEventos(e) {
    if (!Array.isArray(e.eventos)) return;
    let maior = 0;
    for (const x of e.eventos) { const m = x && typeof x.id === 'string' && /^e(\d+)$/.exec(x.id); if (m) maior = Math.max(maior, +m[1]); }
    for (const x of e.eventos) if (x && typeof x === 'object' && x.id === undefined) x.id = `e${++maior}`;
    if (maior && (!Number.isInteger(e.seq) || e.seq < maior)) e.seq = maior;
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
    // F3 — migração explícita e aditiva (ADR 0012): a coleção de avaliações externas nasce vazia; nada mais muda
    if (!e.avaliacoes || typeof e.avaliacoes !== 'object') e.avaliacoes = { v: 1, sessoes: {} };
    else if (!e.avaliacoes.sessoes || typeof e.avaliacoes.sessoes !== 'object' || Array.isArray(e.avaliacoes.sessoes)) e.avaliacoes.sessoes = {};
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
    if (versao === 'futura') throw new Error(`progresso salvo por uma versão mais nova do site (v${bruto.v})`);
    // valida o documento como chegou, antes de normalizar (segunda/terceira auditoria, P1-04)
    const brutos = problemasBrutos(bruto);
    if (brutos.length) throw new Error(`campos inválidos: ${brutos.join('; ')}`);
    const e = clonar(bruto);
    const mapa = legadoMapa || {};
    if (versao === 'v2') { completar(e); idsDosEventos(e); ligarApostas(e, mapa); return { estado: e, migrou: false, avisos: [] }; }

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
    // errosId: os erros legados já com IDs, a linha de base que não tem eventos (a revisão soma
    // esta base aos eventos; `e.erros` continua sendo o contador vivo da prática)
    e.legado = { origem: 'v1', migradoEm: agoraIso, erros: clonar(errosOriginais), errosId: clonar(erros) };
    e.videos = e.videos && typeof e.videos === 'object' ? e.videos : {};
    e.eventos = [];
    e.fsrs = { cartoes: {}, revlog: [] };
    for (const [id, a] of Object.entries(e.aulas)) {
      if (a && a.status === 'concluido') e.fsrs.cartoes[id] = { pendente: true, desde: a.data || null, origem: 'legado' };
    }
    e.revisaoAtual = null;
    e.avaliacoes = { v: 1, sessoes: {} };
    e.v = VERSAO;
    ligarApostas(e, mapa);
    return { estado: e, migrou: true, avisos };
  }

  /** Problemas estruturais de um estado v2 (lista vazia = ok). */
  function validar(e) {
    const p = [];
    if (!e || typeof e !== 'object') return ['não é um objeto'];
    if ('plano' in e && !planoValido(e.plano)) p.push('plano inválido');
    for (const k of colecoesInvalidas(e)) p.push(`${k} inválido`);
    if (e.v !== VERSAO) p.push(`versão ${e.v}, esperada ${VERSAO}`);
    if (!e.aulas || typeof e.aulas !== 'object' || Array.isArray(e.aulas)) p.push('aulas ausente');
    if (!Array.isArray(e.eventos)) p.push('eventos não é lista');
    if (!e.fsrs || typeof e.fsrs.cartoes !== 'object' || !Array.isArray(e.fsrs.revlog)) p.push('fsrs incompleto');
    for (const ev of e.eventos || []) if (!ev || typeof ev.t !== 'string' || typeof ev.k !== 'string') { p.push('evento sem t/k'); break; }
    return p;
  }

  const TIPOS_EVENTO = new Set(['tentativa', 'pulou', 'regra', 'traducao', 'interrompida', 'passeio']);   // 'passeio': autoavaliação do Passeio (ADR 0029)
  /** Acrescenta um evento de evidência (nunca apaga nem resume os anteriores) e devolve-o com `id`. */
  function registrarEvento(e, ev) {
    if (!ev || !TIPOS_EVENTO.has(ev.k)) throw new Error(`evento desconhecido: ${ev && ev.k}`);
    if (!ISO(ev.t)) throw new Error('evento sem instante válido');
    // o id nunca repete: parte do maior já usado (um progresso importado pode não ter `seq`)
    const maior = e.eventos.reduce((m, x) => { const n = x && /^e(\d+)$/.exec(x.id); return n ? Math.max(m, +n[1]) : m; }, 0);
    e.seq = Math.max(Number.isInteger(e.seq) ? e.seq : e.eventos.length, maior) + 1;
    const comId = { ...ev, id: `e${e.seq}` };
    e.eventos.push(comId);
    return comId;
  }

  /* ---------- validação completa e saneamento ----------
     validarCompleto: para importar (qualquer problema recusa a importação inteira).
     sanear: para abrir o que já está salvo (os itens com problema vão para `quarentena`,
     continuam guardados e saem do fluxo ativo; nada é descartado). */
  const ISO = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(x) && !isNaN(Date.parse(x));
  const DIA = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !isNaN(Date.parse(x));
  const INT = (n, min = 0) => Number.isInteger(n) && n >= min;
  const OBJ = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const NUM = x => typeof x === 'number' && isFinite(x);
  const idValido = k => /^[1-9]\d{0,4}$/.test(k);

  function problemasAula(a) {
    if (!OBJ(a)) return ['não é um objeto'];
    const p = [], tipo = (c, ok) => { if (a[c] !== undefined && !ok(a[c])) p.push(`campo ${c} inválido`); };
    for (const c of ['viu', 'pratica']) tipo(c, x => typeof x === 'boolean');
    for (const c of ['seen', 'frase', 'veredito']) tipo(c, x => typeof x === 'string');
    tipo('pct', x => NUM(x) && x >= 0); tipo('pos', x => INT(x)); tipo('primeira', x => INT(x));
    tipo('status', x => x === 'pendente' || x === 'concluido');
    tipo('data', x => x === '' || DIA(x));
    tipo('fila', x => x === null || (Array.isArray(x) && x.every(r => typeof r === 'string')));
    tipo('ajudaVista', x => Array.isArray(x) && x.every(r => typeof r === 'string'));
    tipo('erradas', x => Array.isArray(x) && x.every(r => typeof r === 'string'));
    tipo('voz', x => OBJ(x) && Object.values(x).every(NUM));
    tipo('apostas', x => OBJ(x) && Object.values(x).every(v => typeof v === 'string'));
    tipo('apostasId', x => OBJ(x) && Object.values(x).every(v => typeof v === 'string'));
    tipo('reveladas', x => Array.isArray(x) && x.every(i => INT(Number(i))));
    tipo('reveladasId', x => Array.isArray(x) && x.every(i => typeof i === 'string'));
    tipo('modeloFrase', x => typeof x === 'string' && x.length<=1200);
    tipo('ajudaFrase', x => typeof x === 'boolean');
    tipo('correcoes', x => Array.isArray(x) && x.every(r => OBJ(r) && ISO(r.t) &&
      (r.assistida === undefined || typeof r.assistida==='boolean') &&
      ['manual','ia','local'].includes(r.origem) && ['tarefa','gramatica','naturalidade','rever','ok','sem_avaliacao'].includes(r.motivo)));
    tipo('ai', x => x === null || OBJ(x));
    tipo('minhaCena', x => typeof x === 'string' && x.length <= 600);
    tipo('simbolos', x => Array.isArray(x) && x.length <= 6 && x.every(r => typeof r === 'string' && r.length > 0 && r.length <= 16));
    return p;
  }
  function problemasEvento(ev) {
    if (!OBJ(ev)) return ['não é um objeto'];
    const p = [];
    if (!TIPOS_EVENTO.has(ev.k)) p.push(`tipo ${ev.k} desconhecido`);
    if (!ISO(ev.t)) p.push('instante inválido');
    if (ev.aula !== undefined && !INT(ev.aula, 1)) p.push('aula inválida');
    if ((ev.k === 'tentativa' || ev.k === 'pulou' || ev.k === 'traducao') && typeof ev.q !== 'string') p.push('sem questão');
    if (ev.k === 'tentativa' && typeof ev.ok !== 'boolean') p.push('sem acerto');
    if (ev.k === 'passeio') {
      if (!INT(ev.aula, 1)) p.push('passeio sem aula');
      if (ev.formato !== 'lugar' && ev.formato !== 'ancora') p.push('formato do passeio inválido');
      if (!INT(ev.marcada, 1) || ev.marcada > 4) p.push('marca do passeio inválida');
      if (!INT(ev.nota, 1) || ev.nota > 3) p.push('nota do passeio inválida');
    }
    return p;
  }
  function problemasCartao(c) {
    if (!OBJ(c)) return ['não é um objeto'];
    if (c.pendente === true) return c.desde === null || c.desde === undefined || DIA(c.desde) ? [] : ['data de conclusão inválida'];
    const k = c.cartao, p = [];
    if (!OBJ(k)) return ['sem cartão'];
    if (!ISO(k.dueAt)) p.push('vencimento inválido');
    if (k.lastReviewAt != null && !ISO(k.lastReviewAt)) p.push('última revisão inválida');
    if (!NUM(k.stability) || k.stability < 0) p.push('estabilidade inválida');
    if (!NUM(k.difficulty)) p.push('dificuldade inválida');
    if (!INT(k.state) || k.state > 3) p.push('estado inválido');
    for (const c2 of ['reps', 'lapses']) if (k[c2] !== undefined && !INT(k[c2])) p.push(`${c2} inválido`);
    return p;
  }
  function problemasRevlog(r) {
    if (!OBJ(r)) return ['não é um objeto'];
    const p = [];
    if (!INT(r.aula, 1)) p.push('aula inválida');
    if (!ISO(r.t)) p.push('instante inválido');
    if (![1, 2, 3, 4].includes(r.nota)) p.push('nota inválida');
    return p;
  }
  /* JSON com as chaves ordenadas: compara objetos pelos valores, não pela ordem das chaves. */
  const canonico = x => Array.isArray(x) ? `[${x.map(canonico).join(',')}]` : (x && typeof x === 'object' ? `{${Object.keys(x).sort().map(k => `${JSON.stringify(k)}:${canonico(x[k])}`).join(',')}}` : JSON.stringify(x));
  /* Hash do JSON canônico (o mesmo de fsrs.js), para conferir a configuração. */
  function hashConfig(v) {
    const t = canonico(v); let h = 0x811c9dc5;
    for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0');
  }

  /** Vínculos entre eventos, sessões, revlog, configurações e cartões (segunda auditoria, B19). */
  function problemasVinculos(e) {
    const p = [], eventos = Array.isArray(e.eventos) ? e.eventos.filter(OBJ) : [];
    const porId = new Map();
    const comId = eventos.filter(ev => ev.id !== undefined);
    if (comId.length && comId.length !== eventos.length) p.push('eventos: alguns têm id e outros não');
    // ids únicos; a ordem não é exigida, porque eventos antigos sem id recebem ids depois dos já
    // existentes (idsDosEventos) e a lista continua na ordem em que os eventos aconteceram
    let anterior = 0;
    for (const ev of comId) {
      const m = typeof ev.id === 'string' && /^e(\d+)$/.exec(ev.id);
      if (!m) { p.push(`eventos: id ${String(ev.id).slice(0, 20)} inválido`); continue; }
      if (porId.has(ev.id)) p.push(`eventos: id ${ev.id} repetido`);
      porId.set(ev.id, ev); anterior = Math.max(anterior, +m[1]);
      if (ev.v !== undefined && ev.v !== null && !INT(ev.v, 1)) p.push(`eventos: ${ev.id} com versão inválida`);
      if (ev.sessao !== undefined && typeof ev.sessao !== 'string') p.push(`eventos: ${ev.id} com sessão inválida`);
    }
    if (Number.isInteger(e.seq) && e.seq < anterior) p.push('seq menor que o maior id de evento');
    const fs = OBJ(e.fsrs) ? e.fsrs : {}, revlog = Array.isArray(fs.revlog) ? fs.revlog.filter(OBJ) : [];
    const sessoes = new Set(), ultimo = {};
    revlog.forEach((r, i) => {
      const onde = `fsrs.revlog[${i}]`;
      if (r.sessao !== undefined) {
        if (typeof r.sessao !== 'string' || !r.sessao) p.push(`${onde}: sessão inválida`);
        else if (sessoes.has(r.sessao)) p.push(`${onde}: sessão ${r.sessao} aplicada duas vezes`);
        else sessoes.add(r.sessao);
      }
      if (r.eventos !== undefined) {
        if (!Array.isArray(r.eventos)) p.push(`${onde}: eventos não é lista`);
        else for (const id of r.eventos) {
          const ev = porId.get(id);
          if (!ev) p.push(`${onde}: cita o evento ${String(id).slice(0, 20)}, que não existe`);
          else if (ev.sessao !== undefined && ev.sessao !== r.sessao) p.push(`${onde}: o evento ${id} é de outra sessão`);
          else if (ev.aula !== undefined && ev.aula !== r.aula) p.push(`${onde}: o evento ${id} é de outra aula`);
        }
      }
      if (r.questoes !== undefined) {
        if (!Array.isArray(r.questoes)) p.push(`${onde}: questões não é lista`);
        else for (const q of r.questoes) {
          const id = OBJ(q) ? q.id : q, v = OBJ(q) ? q.v : null;
          if (typeof id !== 'string') p.push(`${onde}: questão sem id`);
          if (v !== null && v !== undefined && !INT(v, 1)) p.push(`${onde}: questão ${id} com versão inválida`);
        }
      }
      if (r.agendador !== undefined && r.agendador !== null) {
        const a = r.agendador;
        if (!OBJ(a) || typeof a.versao !== 'string' || typeof a.configHash !== 'string') p.push(`${onde}: agendador incompleto`);
        else {
          const cfg = OBJ(fs.configs) ? fs.configs[a.configHash] : undefined;
          if (!OBJ(cfg)) p.push(`${onde}: configuração ${a.configHash} não guardada`);
          else if (hashConfig(cfg) !== a.configHash) p.push(`${onde}: configuração ${a.configHash} não confere com o hash`);
        }
      }
      if (INT(r.aula, 1) && OBJ(r.depois) && ISO(r.t) && (!ultimo[r.aula] || r.t >= ultimo[r.aula].t)) ultimo[r.aula] = r;
    });
    if (OBJ(fs.configs)) for (const [h, c] of Object.entries(fs.configs)) if (!OBJ(c) || hashConfig(c) !== h) p.push(`fsrs.configs.${h}: não confere com o hash`);
    // o cartão é um cache do revlog: precisa ser o resultado da última revisão daquela aula
    const cartoes = OBJ(fs.cartoes) ? fs.cartoes : {};
    for (const [aula, r] of Object.entries(ultimo)) {
      const c = cartoes[aula];
      if (!OBJ(c) || !OBJ(c.cartao)) p.push(`fsrs.cartoes.${aula}: falta o cartão da última revisão`);
      else if (canonico(c.cartao) !== canonico(r.depois)) p.push(`fsrs.cartoes.${aula}: diferente do resultado da última revisão`);
    }
    if (OBJ(e.revisaoAtual) && e.revisaoAtual.id && sessoes.has(e.revisaoAtual.id)) p.push('revisaoAtual: sessão já aplicada no revlog');
    return p;
  }

  function problemasSessao(x) {
    if (x === null || x === undefined) return [];
    if (!OBJ(x)) return ['não é um objeto'];
    const p = [];
    if (!INT(x.aula, 1)) p.push('aula inválida');
    if (!Array.isArray(x.questoes) || !x.questoes.length || !x.questoes.every(q => typeof q === 'string')) p.push('questões inválidas');
    else if (!OBJ(x.regs) || !x.questoes.every(q => OBJ(x.regs[q]) && Array.isArray(x.regs[q].tentativas) && x.regs[q].tentativas.every(t => OBJ(t) && typeof t.ok === 'boolean'))) p.push('respostas inválidas');
    if (!ISO(x.iniciada)) p.push('início inválido');
    return p;
  }

  /** Lista de problemas (texto com o caminho). Vazia = pode importar. */
  function validarCompleto(e) {
    const p = [];
    if (!OBJ(e)) return ['o progresso não é um objeto'];
    if ('plano' in e && !planoValido(e.plano)) p.push('plano inválido');
    for (const k of colecoesInvalidas(e)) p.push(`${k} inválido`);
    if (e.v !== VERSAO) p.push(`versão ${e.v}`);
    if (!OBJ(e.aulas)) p.push('aulas ausente'); else for (const [k, a] of Object.entries(e.aulas)) {
      if (!idValido(k)) p.push(`aulas.${k}: número de aula inválido`);
      for (const x of problemasAula(a)) p.push(`aulas.${k}: ${x}`);
    }
    if (!OBJ(e.erros) || !Object.values(e.erros).every(n => INT(n))) p.push('erros: contadores inválidos');
    if (e.videos !== undefined && !OBJ(e.videos)) p.push('videos inválido');
    if (!Array.isArray(e.eventos)) p.push('eventos não é lista'); else e.eventos.forEach((ev, i) => problemasEvento(ev).forEach(x => p.push(`eventos[${i}]: ${x}`)));
    if (!OBJ(e.fsrs) || !OBJ(e.fsrs.cartoes) || !Array.isArray(e.fsrs.revlog)) p.push('fsrs incompleto');
    else {
      for (const [k, c] of Object.entries(e.fsrs.cartoes)) { if (!idValido(k)) p.push(`fsrs.cartoes.${k}: aula inválida`); problemasCartao(c).forEach(x => p.push(`fsrs.cartoes.${k}: ${x}`)); }
      e.fsrs.revlog.forEach((r, i) => problemasRevlog(r).forEach(x => p.push(`fsrs.revlog[${i}]: ${x}`)));
      if (e.fsrs.configs !== undefined && !OBJ(e.fsrs.configs)) p.push('fsrs.configs inválido');
    }
    problemasSessao(e.revisaoAtual).forEach(x => p.push(`revisaoAtual: ${x}`));
    avaliacoes().problemas(e).forEach(x => p.push(x));
    if (e.pausaRevisao !== undefined && e.pausaRevisao !== null && !(OBJ(e.pausaRevisao) && DIA(e.pausaRevisao.dia) && INT(e.pausaRevisao.base))) p.push('pausaRevisao inválida');
    if (!p.length) p.push(...problemasVinculos(e));
    return p;
  }

  /** Separa em `quarentena` o que não passa na validação; o resto segue. Nada é apagado. */
  function sanear(e0) {
    const e = completar(clonar(e0));
    const q = OBJ(e.quarentena) ? e.quarentena : {};
    const problemas = [];
    const guardar = (onde, chave, valor, motivo) => {
      problemas.push(`${onde}${chave !== null ? '.' + chave : ''}: ${motivo}`);
      if (chave === null) (q[onde] = Array.isArray(q[onde]) ? q[onde] : []).push(valor);
      else {
        const caixa = (q[onde] = OBJ(q[onde]) ? q[onde] : {});
        // defineProperty: uma chave como "__proto__" vira propriedade própria (e fica guardada) em vez de trocar o protótipo;
        // se a chave já está na quarentena, a anterior é preservada e esta ganha um sufixo (nada é sobrescrito)
        let k = String(chave), n = 1;
        while (Object.prototype.hasOwnProperty.call(caixa, k)) k = `${chave}#${++n}`;
        Object.defineProperty(caixa, k, { value: valor, enumerable: true, writable: true, configurable: true });
      }
    };
    if ('plano' in e && !planoValido(e.plano)) {
      guardar('plano', null, e.plano, 'rotina ou tempos inválidos');
      delete e.plano;
    }
    if (OBJ(e.vocab) && e.vocab.v === 1 && OBJ(e.vocab.itens)) {     // uma palavra estragada não leva as outras junto
      const V = modulo('vocabulario');
      for (const [k, i] of Object.entries(e.vocab.itens)) if (!V.chaveValida(k) || !V.itemValido(i)) { guardar('vocab', k, i, 'palavra inválida'); delete e.vocab.itens[k]; }
    }
    for (const k of colecoesInvalidas(e)) { guardar(k === 'vocab' ? 'vocabulario' : k, null, e[k], 'conteúdo inválido'); delete e[k]; }
    for (const [k, a] of Object.entries(e.aulas)) {
      const x = idValido(k) ? problemasAula(a) : ['número de aula inválido'];
      if (x.length) { guardar('aulas', k, a, x.join(', ')); delete e.aulas[k]; }
    }
    for (const [k, n] of Object.entries(e.erros)) if (!INT(n)) { guardar('erros', k, n, 'contador inválido'); delete e.erros[k]; }
    e.eventos = e.eventos.filter(ev => { const x = problemasEvento(ev); if (x.length) guardar('eventos', null, ev, x.join(', ')); return !x.length; });
    for (const [k, c] of Object.entries(e.fsrs.cartoes)) {
      const x = idValido(k) ? problemasCartao(c) : ['aula inválida'];
      if (x.length) { guardar('cartoes', k, c, x.join(', ')); delete e.fsrs.cartoes[k]; }
    }
    e.fsrs.revlog = e.fsrs.revlog.filter(r => { const x = problemasRevlog(r); if (x.length) guardar('revlog', null, r, x.join(', ')); return !x.length; });
    if (OBJ(e.avaliacoes) && OBJ(e.avaliacoes.sessoes)) {
      for (const [k, r] of Object.entries(e.avaliacoes.sessoes)) {
        const x = avaliacoes().problemasRegistro(r, k);
        if (x.length) { guardar('avaliacoes', k, r, x.join(', ')); delete e.avaliacoes.sessoes[k]; }
      }
    }
    const xs = problemasSessao(e.revisaoAtual);
    if (xs.length) { guardar('sessoes', null, e.revisaoAtual, xs.join(', ')); e.revisaoAtual = null; }
    if (problemas.length || OBJ(e.quarentena)) e.quarentena = q;
    return { estado: e, problemas };
  }

  /** Ao concluir uma aula: cria o cartão pendente de primeira avaliação, se ainda não existe. */
  function marcarParaRevisao(e, aulaId, diaConclusao) {
    const k = String(aulaId);
    if (!e.fsrs.cartoes[k]) e.fsrs.cartoes[k] = { pendente: true, desde: diaConclusao, origem: 'aula' };
    return e.fsrs.cartoes[k];
  }

  return { VERSAO, vazio, versaoDe, completar, migrar, validar, validarCompleto, problemasBrutos, problemasVinculos, hashConfig, sanear, registrarEvento, marcarParaRevisao, ISO };
});
