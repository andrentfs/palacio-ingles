/* Palácio do Inglês — estudo: a sessão guiada do botão "Estudar agora" (ADR 0041). Funções puras.
   - montar: escolhe as etapas que cabem no tempo, nesta ordem: lembrar → aprender → falar → fechar;
   - progresso: diz, só olhando o estado, se cada etapa já foi feita. Nada é marcado à mão nem inventado;
   - registro do dia, cópia do progresso e lembrete para o calendário.
   A sessão só conduz: quem decide o que vence é o FSRS, e quem corrige são as telas que já existem. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'estudo', function (raiz) {
  const dep = n => (typeof module === 'object' && module.exports) ? require(`./${n}.js`) : raiz.Palacio[n];
  const TEMPOS = [10, 20, 40], PADRAO = 20, TIPOS = ['revisar', 'palavras', 'treino', 'aula', 'conversa', 'frases', 'vida', 'passeio', 'ia', 'conectada'];
  const MIN = { get revisar() { return dep('plano').MIN_REVISAO; }, palavra: 0.5, erro: 0.5 };       // minutos por aula revista, por palavra e por questão
  const AULA_MINIMA = 6, META_FRASES = 6, DIAS_COPIA = 7;
  const tempoValido = n => Number.isInteger(n) && n >= 10 && n <= 90;
  const teto = (n, max) => Math.max(0, Math.min(n, max));

  /**
   * As etapas de uma sessão.
   * d: { minutos, revisar, palavras, erros, aulas: [{ id, min }], frases, conversa: id | null, passeio: nº de passos, vida: bool, ia: minutos, conectada: { id, min } | null }
   *   `aulas` são as próximas, em ordem, e `min` é o que falta de cada uma; `vida` diz se já existe uma aula estudada para falar dela;
   *   `ia` é a estimativa da conversa com IA de hoje (0 sem a opção no plano, ou já feita). Ela fecha a sessão e, nas curtas, toma o lugar das outras falas.
   */
  function montar(d) {
    const T = tempoValido(d.minutos) ? d.minutos : PADRAO, out = [], aulas = d.aulas || (d.aula ? [d.aula] : []);
    const por = (tipo, min, extra = {}) => { out.push({ tipo, min: Math.max(1, Math.round(min)), seg: 0, ...extra }); };
    const usado = () => out.reduce((n, e) => n + e.min, 0);
    // 1. lembrar: até um terço do tempo no que está desbotando; sem revisão, as palavras ou os erros
    const cabe = Math.max(1, Math.min(10, Math.floor(T / 3 / MIN.revisar)));
    if (d.revisar) { const n = teto(d.revisar, cabe); por('revisar', n * MIN.revisar, { n }); }
    else if (d.palavras) { const n = teto(d.palavras, 10); por('palavras', n * MIN.palavra, { n }); }
    else if (d.erros) { const n = teto(d.erros, 6); por('treino', n * MIN.erro, { n }); }
    // 2 a 4: o fim é reservado antes, para a aula ocupar o que sobra
    const ia = T >= 20 ? Math.min(d.ia || 0, 5 * Math.floor(T / 15)) : 0, curta = ia && T < 40;
    const falar = curta ? null : d.frases >= META_FRASES && (T < 20 || T >= 40) ? 'frases' : d.conversa ? 'conversa' : null;
    const cheia = !!d.conectada && ia > 0;                          // lição do dia e conversa com IA: o resto encolhe para caber aula
    const duas = !cheia && T >= 45 && falar === 'frases' && d.conversa;      // sessão longa: frases e conversa
    const fala = duas ? 8 : falar ? 4 : 0, vida = T >= 20 && !curta && d.vida ? 2 : 0, passeio = !cheia && T >= 40 && d.passeio ? 3 : 0;
    let resto = T - usado() - fala - vida - passeio - ia;
    // fala conectada: a lição do dia vem antes da aula. Em sessão curta ela ocupa o lugar da aula; na longa, até metade do tempo
    if (T >= 20 && d.conectada && resto >= AULA_MINIMA) {
      const min = Math.min(d.conectada.min, T < 40 ? resto : Math.min(Math.floor(T / 2), resto - AULA_MINIMA >= AULA_MINIMA ? resto - AULA_MINIMA : resto));
      por('conectada', min, { lic: d.conectada.id, continua: d.conectada.min > min }); resto -= min;
    }
    const so = T < 20 && !out.length;                              // 10 minutos sem nada a lembrar: vale começar a aula
    for (const a of aulas) {
      if (resto < (so ? 1 : AULA_MINIMA)) break;
      const min = Math.min(resto, Math.max(1, a.min));
      por('aula', min, { aula: a.id, continua: a.min > resto }); resto -= min;
    }
    if (falar === 'frases') por('frases', 4, { n: META_FRASES }); 
    if (falar === 'conversa' || duas) por('conversa', 4, { conversa: d.conversa });
    if (vida) por('vida', vida);
    if (passeio) por('passeio', passeio, { n: Math.min(5, d.passeio) });
    if (ia) por('ia', ia);
    // sobrou tempo (sem aula, por exemplo): o que ainda dá para reforçar
    const tem = t => out.some(e => e.tipo === t), sobra = () => T - usado();
    if (sobra() >= 3 && !tem('palavras') && d.palavras) { const n = teto(d.palavras, Math.min(10, Math.floor(sobra() / MIN.palavra))); inserir('palavras', n * MIN.palavra, { n }); }
    if (sobra() >= 3 && !tem('treino') && d.erros) { const n = teto(d.erros, Math.min(10, Math.floor(sobra() / MIN.erro))); inserir('treino', n * MIN.erro, { n }); }
    if (sobra() >= 3 && !tem('passeio') && d.passeio) por('passeio', 3, { n: Math.min(5, d.passeio) });
    if (ia) out.push(...out.splice(out.findIndex(e => e.tipo === 'ia'), 1));      // a conversa com IA é sempre a última
    return out;
    function inserir(tipo, min, extra) { por(tipo, min, extra); const e = out.pop(), k = out.findIndex(x => !['revisar', 'palavras', 'treino'].includes(x.tipo)); out.splice(k < 0 ? out.length : k, 0, e); }
  }

  // Troca minutos da última aula por erros locais, sem deslocar revisão ou IA.
  function reforcar(etapas, erros) {
    if (!erros || etapas.some(e => e.tipo === 'treino')) return null;
    const i = etapas.findLastIndex(e => e.tipo === 'aula');
    if (i < 0) return null;
    const n = Math.min(erros, 6, Math.floor((etapas[i].min - AULA_MINIMA) / MIN.erro));
    if (n < 1) return null;
    const min = Math.ceil(n * MIN.erro), nova = etapas.map(e => ({ ...e }));
    nova[i].min -= min;
    nova[i].continua = true;
    nova.splice(nova.findIndex(e => e.tipo === 'aula'), 0, { tipo: 'treino', n, min, seg: 0 });
    return nova;
  }

  /**
   * O que o plano do dia oferece no Estudar agora (ADR 0044). d: { meta, usado, bloco } em minutos.
   * `sessao` é um bloco do plano, ou só o que falta; sem nada a cumprir, voltam os tempos comuns.
   */
  function doPlano({ meta, usado, bloco }) {
    const falta = Math.max(0, meta - usado);
    if (!falta) return { falta: 0, sessao: null, opcoes: TEMPOS };
    const sessao = Math.max(10, Math.min(bloco, falta));
    return { falta, sessao, opcoes: [...new Set([10, 20, sessao])].sort((a, b) => a - b).filter(n => n <= Math.max(10, falta)) };
  }

  /* ---------- o que já foi feito ---------- */
  const lista = o => Object.values(o || {});
  /** Contadores que só crescem; a etapa guarda o valor de quando a sessão começou. */
  function contar(estado, tipo) {
    if (tipo === 'palavras') return lista(dep('vocabulario').itens(estado)).reduce((n, i) => n + (i.n || 0), 0);
    if (tipo === 'frases') return lista(estado.fala && estado.fala.cartoes).reduce((n, c) => n + c.n, 0);
    if (tipo === 'conversa') return lista(estado.fala && estado.fala.conversas).reduce((n, c) => n + c.n, 0);
    if (tipo === 'ia') return dep('conversaIa').feitas(estado);
    if (tipo === 'revisar') return estado.fsrs.revlog.length;
    return 0;
  }
  const desde = (evs, t0, ok) => evs.filter(e => e.t >= t0 && ok(e)).length;
  /** { feito, meta, ok } de uma etapa da sessão `s`. */
  function progresso(estado, s, e) {
    const base = (s.base && s.base[e.tipo]) || 0, meta = e.n || 1;
    const feito = e.tipo === 'aula' ? +!!(estado.aulas[e.aula] && estado.aulas[e.aula].status === 'concluido')
      : e.tipo === 'vida' ? desde((estado.fala && estado.fala.minutos) || [], s.inicio, m => m.tema > 1000)
      : e.tipo === 'treino' ? desde(estado.eventos, s.inicio, x => x.k === 'tentativa' && x.ctx === 'treino')
      : e.tipo === 'passeio' ? desde(estado.eventos, s.inicio, x => x.k === 'passeio')
      : e.tipo === 'conectada' ? +!!(estado.conectada && estado.conectada.feitas[e.lic] && estado.conectada.feitas[e.lic].t >= s.inicio)
      : contar(estado, e.tipo) - base;
    return { feito: Math.max(0, Math.min(feito, meta)), meta, ok: feito >= meta };
  }

  /* ---------- sessão ---------- */
  const vazia = () => ({ v: 1, minutos: PADRAO, atual: null, dias: {} });
  const de = estado => (estado.estudo && valido(estado.estudo) ? estado.estudo : (estado.estudo = vazia()));
  function comecar(estado, minutos, etapas, dia, agora) {
    const s = de(estado), base = {}; for (const t of ['revisar', 'palavras', 'frases', 'conversa', 'ia']) base[t] = contar(estado, t);
    s.minutos = minutos;
    return (s.atual = { inicio: agora, dia, minutos, i: 0, etapas, base, antes: { aulas: concluidas(estado), falas: dep('fala').doDia(estado, dia).n } });
  }
  /** A sessão em curso, se for de hoje. A de ontem não continua: o que venceu já mudou. */
  const atual = (estado, dia) => { const a = estado.estudo && estado.estudo.atual; return a && a.dia === dia ? a : null; };
  const concluidas = estado => lista(estado.aulas).filter(a => a && a.status === 'concluido').length;
  const segundos = s => s.etapas.reduce((n, e) => n + e.seg, 0);
  /** Encerra e devolve o resumo. Sessão de menos de 1 minuto e sem nada feito não entra na conta do dia. */
  function encerrar(estado, dia) {
    const s = de(estado).atual; if (!s) return null;
    const etapas = s.etapas.map(e => ({ ...e, ...progresso(estado, s, e) })), min = Math.round(segundos(s) / 60);
    const r = { dia: s.dia, minutos: min, pedido: s.minutos, etapas, revisadas: contar(estado, 'revisar') - s.base.revisar, palavras: contar(estado, 'palavras') - s.base.palavras,
      aulas: concluidas(estado) - s.antes.aulas, falas: Math.max(0, dep('fala').doDia(estado, s.dia).n - s.antes.falas) };
    r.fez = etapas.some(e => e.feito) || r.revisadas > 0 || r.falas > 0 || min >= 1;
    if (r.fez) { const d = (estado.estudo.dias[s.dia] ||= { n: 0, min: 0 }); d.n++; d.min += min; }
    estado.estudo.atual = null;
    return r;
  }

  /* ---------- cópia e lembrete ---------- */
  /** Pede cópia quando há o que perder e a última tem mais de 7 dias (ou nunca houve). */
  function pedeCopia(estado, agora) {
    if (concluidas(estado) < 1) return false;
    const c = estado.estudo && estado.estudo.copia;
    return !c || Date.parse(agora) - Date.parse(c) > DIAS_COPIA * 864e5;
  }
  const dois = n => String(n).padStart(2, '0');
  /** Evento diário em formato iCalendar, no horário local de quem abrir. `hora` em "19:30". */
  function lembrete({ hora, minutos, url, agora }) {
    const [h, m] = hora.split(':').map(Number), d = new Date(agora), dia = `${d.getFullYear()}${dois(d.getMonth() + 1)}${dois(d.getDate())}`;
    const selo = d.toISOString().replace(/[-:]|\.\d+/g, '');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Palacio do Ingles//Lembrete//PT', 'BEGIN:VEVENT', `UID:palacio-ingles-${selo}@andrentfs.github.io`, `DTSTAMP:${selo}`,
      `DTSTART:${dia}T${dois(h)}${dois(m)}00`, `DURATION:PT${minutos}M`, 'RRULE:FREQ=DAILY', `SUMMARY:Palácio do Inglês: ${minutos} minutos`, `DESCRIPTION:Abra e toque em Estudar agora: ${url}`, `URL:${url}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', 'DESCRIPTION:Palácio do Inglês', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].map(l => l.replace(/(.{60})(?=.)/gu, '$1\r\n ')).join('\r\n');
  }

  /* ---------- validação ---------- */
  const OBJ = x => !!x && typeof x === 'object' && !Array.isArray(x), INT = (n, max = 1e6) => Number.isInteger(n) && n >= 0 && n <= max;
  const DIA = k => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && !isNaN(Date.parse(k)), ISO = t => typeof t === 'string' && !isNaN(Date.parse(t));
  const etapaValida = e => OBJ(e) && TIPOS.includes(e.tipo) && INT(e.min, 720) && INT(e.seg, 86400) && (e.n === undefined || INT(e.n)) && (e.aula === undefined || INT(e.aula)) && (e.conversa === undefined || INT(e.conversa)) && (e.lic === undefined || INT(e.lic));
  function valido(s) {
    if (!OBJ(s) || s.v !== 1 || !tempoValido(s.minutos) || !OBJ(s.dias)) return false;
    if (!Object.entries(s.dias).every(([k, d]) => DIA(k) && OBJ(d) && INT(d.n) && INT(d.min))) return false;
    if (s.copia !== undefined && !ISO(s.copia)) return false;
    if (s.lembrete !== undefined && !/^\d{2}:\d{2}$/.test(s.lembrete)) return false;
    const a = s.atual;
    return a === null || (OBJ(a) && ISO(a.inicio) && DIA(a.dia) && INT(a.minutos, 720) && Array.isArray(a.etapas) && a.etapas.length > 0 && a.etapas.every(etapaValida)
      && INT(a.i) && a.i < a.etapas.length && OBJ(a.base) && Object.values(a.base).every(n => INT(n)) && OBJ(a.antes) && INT(a.antes.aulas) && INT(a.antes.falas));
  }

  return { TEMPOS, PADRAO, TIPOS, META_FRASES, montar, reforcar, doPlano, contar, progresso, vazia, de, comecar, atual, segundos, encerrar, pedeCopia, lembrete, valido };
});
