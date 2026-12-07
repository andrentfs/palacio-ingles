/* Palácio do Inglês — evidencias: o que o progresso realmente registra, por questão e por aula (F2, ADR 0011).
   Só lê. Nunca altera o estado, nunca cria uma aula que não existe, nunca inventa nota ou nível.
   Mantém separado o que são EVENTOS individuais (v2) e o que é CONTAGEM AGREGADA herdada da v1
   (`legado.errosId`): esta não é número de tentativas e fica sempre rotulada como agregada. */
(function (raiz, nome, fabrica) {
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'evidencias', function () {
  const OBJ = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const DIA_MS = 86400000;

  const textoDe = e => e.frase || e.pt || e.en || (Array.isArray(e.palavras) ? e.palavras.join(' ') : '');

  /** Questões do curso (exercícios e pausas do vídeo) indexadas pelo ID permanente. */
  function indiceQuestoes(curso) {
    const q = new Map();
    for (const a of (curso && curso.aulas) || []) {
      for (const e of a.exercicios || []) if (e && e.id) q.set(e.id, { id: e.id, aula: a.id, tipo: e.tipo, v: Number.isInteger(e.v) ? e.v : null, frase: textoDe(e), explica: e.explica || '' });
      for (const p of a.paradas || []) if (p && p.id) q.set(p.id, { id: p.id, aula: a.id, tipo: 'pausa', v: Number.isInteger(p.v) ? p.v : null, frase: p.frase || '', explica: p.explica || '' });
    }
    return q;
  }

  const vazioQ = q => ({
    ...q, eventos: 0, erros: 0, pulos: 0, acertosIndependentes: 0, acertosAssistidos: 0,
    primeirasCertas: 0, primeirasErradas: 0, posteriores: 0, ultimo: null, outraVersao: 0, contestadas: 0, legado: 0,
    sequencia: '',           // resultados em ordem cronológica: 'e' erro (ou pulo), 'i' acerto independente, 'a' acerto assistido
  });

  const NATURAL = /^e(\d+)$/;
  /** Ordem cronológica estável: instante; empate pelo id natural (e2 antes de e10); depois pela posição no array. */
  function ordemEventos(a, b) {
    if (a.ms !== b.ms) return a.ms < b.ms ? -1 : 1;
    if (a.n !== null && b.n !== null && a.n !== b.n) return a.n - b.n;
    if ((a.n === null) !== (b.n === null)) return a.n === null ? 1 : -1;
    if (a.n === null && a.id !== b.id) return a.id < b.id ? -1 : 1;
    return a.i - b.i;
  }

  /** Corridas consecutivas de uma sequência: 'eeiiii' → [{r:'e',n:2},{r:'i',n:4}]. */
  function corridas(sequencia) {
    const c = [];
    for (const r of String(sequencia || '')) { if (c.length && c[c.length - 1].r === r) c[c.length - 1].n++; else c.push({ r, n: 1 }); }
    return c;
  }

  /**
   * @returns {{questoes: Map, aulas: Map, global: object}}
   * aulas: por ID da aula do curso — status, cartão FSRS, revlog, voz, frase do aluno.
   */
  function construir(estado, curso, agora) {
    const e = OBJ(estado) ? estado : {};
    const eventos = Array.isArray(e.eventos) ? e.eventos : [];
    const indice = indiceQuestoes(curso);
    const questoes = new Map([...indice].map(([id, q]) => [id, vazioQ(q)]));
    const baseLegado = OBJ(e.legado) && OBJ(e.legado.errosId) ? e.legado.errosId : {};
    for (const [id, n] of Object.entries(baseLegado)) { const q = questoes.get(id); if (q && Number.isFinite(Number(n)) && Number(n) > 0) q.legado = Number(n); }

    const porAula = new Map();
    const marcas = new Map();                                 // por questão: resultados com instante, para ordenar depois
    let totalEventos = 0;
    for (const [indiceEvento, ev] of eventos.entries()) {
      if (!OBJ(ev)) continue;
      totalEventos++;
      if (Number.isInteger(ev.aula)) { const c = porAula.get(ev.aula) || { eventos: 0, traducao: 0, regra: 0, interrompidas: 0 }; c.eventos++; if (ev.k === 'traducao') c.traducao++; if (ev.k === 'regra') c.regra++; if (ev.k === 'interrompida') c.interrompidas++; porAula.set(ev.aula, c); }
      if (ev.k !== 'tentativa' && ev.k !== 'pulou') continue;
      const q = questoes.get(ev.q);
      if (!q) continue;                                   // questão que não existe mais: fica guardada, fora da análise
      if (ev.v != null && q.v != null && ev.v !== q.v) { q.outraVersao++; continue; }   // outra versão do enunciado
      if (ev.k === 'pulou' && ev.motivo === 'sem-voz') continue;       // sem voz em inglês: não é erro nem acerto
      q.eventos++;
      if (ev.contestada) q.contestadas++;
      let r;
      if (ev.k === 'pulou') { q.pulos++; q.erros++; r = 'e'; }
      else if (ev.ok === false && !ev.contestada) { q.erros++; r = 'e'; }
      else if (ev.ok === true || ev.contestada) { if (ev.assist) { q.acertosAssistidos++; r = 'a'; } else { q.acertosIndependentes++; r = 'i'; } }
      if (ev.k === 'tentativa') { if (ev.n === 1) { if (ev.ok) q.primeirasCertas++; else q.primeirasErradas++; } else if (ev.n > 1) q.posteriores++; }
      if (r) {
        const ms = Date.parse(ev.t);
        const id = typeof ev.id === 'string' ? ev.id : '';
        const nat = NATURAL.exec(id);
        const l = marcas.get(q.id) || []; l.push({ ms: Number.isFinite(ms) ? ms : -Infinity, n: nat ? Number(nat[1]) : null, id, i: indiceEvento, r, t: typeof ev.t === 'string' ? ev.t : '', pulou: ev.k === 'pulou', assist: r === 'a' }); marcas.set(q.id, l);
      }
    }
    for (const [id, l] of marcas) {
      const q = questoes.get(id); l.sort(ordemEventos);
      q.sequencia = l.map(x => x.r).join('');
      const u = l[l.length - 1]; q.ultimo = { t: u.t, ok: u.r !== 'e', assist: u.assist, pulou: u.pulou };
    }

    const cartoes = OBJ(e.fsrs) && OBJ(e.fsrs.cartoes) ? e.fsrs.cartoes : {};
    const revlog = OBJ(e.fsrs) && Array.isArray(e.fsrs.revlog) ? e.fsrs.revlog : [];
    const ms = agora instanceof Date ? agora.getTime() : NaN;
    const aulas = new Map();
    for (const a of (curso && curso.aulas) || []) {
      const s = OBJ(e.aulas) && OBJ(e.aulas[a.id]) ? e.aulas[a.id] : null;   // leitura: nunca cria a aula
      const concluida = !!s && s.status === 'concluido';
      const cont = porAula.get(a.id) || { eventos: 0, traducao: 0, regra: 0, interrompidas: 0 };
      const iniciada = concluida || (!!s && (s.viu || s.pratica || (s.pct > 0))) || cont.eventos > 0;
      const ent = OBJ(cartoes[a.id]) ? cartoes[a.id] : null;
      let fsrs = { situacao: 'sem_cartao' };
      if (ent && ent.pendente) fsrs = { situacao: 'pendente' };
      else if (ent && OBJ(ent.cartao)) {
        const due = Date.parse(ent.cartao.dueAt);
        fsrs = { situacao: Number.isFinite(due) && Number.isFinite(ms) && due <= ms ? 'vencida' : 'agendada', reps: ent.cartao.reps || 0, lapses: ent.cartao.lapses || 0 };
      }
      const linhas = revlog.filter(r => OBJ(r) && r.aula === a.id);
      const ultima = linhas.reduce((m, r) => (!m || String(r.t) > String(m.t) ? r : m), null);
      const voz = s && OBJ(s.voz) ? Object.values(s.voz).filter(x => Number.isFinite(x)) : [];
      let diasDesdeConclusao = null;
      if (concluida && s.data && Number.isFinite(ms)) { const d = Date.parse(s.data + 'T12:00:00'); if (Number.isFinite(d)) diasDesdeConclusao = Math.max(0, Math.round((ms - d) / DIA_MS)); }
      aulas.set(a.id, {
        id: a.id, concluida, iniciada, diasDesdeConclusao, data: concluida ? s.data || '' : '',
        eventos: cont.eventos, traducoesAbertas: cont.traducao, regrasPedidas: cont.regra,
        fsrs, revisoes: linhas.length, ultimaNotaFsrs: ultima && Number.isInteger(ultima.nota) ? ultima.nota : null,
        frase: s && typeof s.frase === 'string' ? s.frase : '', veredito: s && typeof s.veredito === 'string' ? s.veredito : '',
        voz: voz.length ? { exemplos: voz.length, melhor: Math.max(...voz), media: Math.round(voz.reduce((x, y) => x + y, 0) / voz.length) } : null,
      });
    }
    const temLegado = [...questoes.values()].some(q => q.legado > 0);
    const global = {
      aulasNoCurso: aulas.size, concluidas: [...aulas.values()].filter(a => a.concluida).length, iniciadas: [...aulas.values()].filter(a => a.iniciada).length,
      eventos: totalEventos, temEventos: totalEventos > 0, temLegado,
      revisoesFsrs: revlog.length, vencidas: [...aulas.values()].filter(a => a.fsrs.situacao === 'vencida').length,
      pendentes: [...aulas.values()].filter(a => a.fsrs.situacao === 'pendente').length,
    };
    global.semProgresso = global.iniciadas === 0 && !global.temEventos && !global.temLegado;
    return { questoes, aulas, global };
  }

  return { indiceQuestoes, construir, corridas };
});
