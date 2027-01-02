/* ADRs 0069–0072. Preferências e prática opcionais no backup local. */
(function (raiz, criar) {
  const node = typeof module === 'object' && module.exports;
  const m = criar(node ? require('./tempo.js') : raiz.Palacio.tempo);
  if (node) module.exports = m;
  else raiz.Palacio.inicio = m;
})(globalThis, function (tempo) {
  const areas = {
    ouvido: 'Laboratório auditivo', situacoes: 'Simulador', caderno: 'Caderno', viagem: 'Inglês de viagem',
    blocos: 'Blocos de linguagem', cotidiano: 'Inglês da vida real', pronuncia: 'Pronúncia', semanal: 'Professor semanal'
  };
  const rotas = { 'falar-historia-1': 'Histórias com escolhas', 'falar-episodio-1': 'Escuta avançada', ...areas, acervo: 'Acervo', diario: 'Diário', sombra: 'Sombra', simulado: 'Simulado de 10 minutos', desafio: 'Desafio mensal', conectada: 'Fala conectada' };
  const vazio = () => ({ v: 1, avancado: false, atalhos: Object.keys(areas).slice(0, 4), notas: [] });
  const metas = { falar: 'Conversar', ouvido: 'Ouvir', diario: 'Escrever', treino: 'Corrigir erros', revisao: 'Revisar', blocos: 'Praticar blocos', pronuncia: 'Pronúncia' };
  const texto = (x, max) => typeof x === 'string' && x.length <= max && !!x.trim();
  const planoValido = p => !!p && p.schema === 'palacio/semana-1' && Array.isArray(p.dias) && p.dias.length === 7 &&
    (p.reserva === undefined || (p.reserva && Number.isInteger(p.reserva.indice) && p.reserva.indice >= 0 && p.reserva.indice < 7 &&
      typeof p.reserva.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.reserva.data) &&
      Number.isInteger(p.reserva.seg) && p.reserva.seg >= 0 && p.reserva.seg <= 5400)) &&
    p.dias.every(d => d && typeof d.atividade === 'string' && Object.hasOwn(metas, d.atividade) &&
      Number.isInteger(d.minutos) && d.minutos >= 5 && d.minutos <= 90 && texto(d.meta, 200) && typeof d.feito === 'boolean');
  function importar(raw) {
    if (typeof raw !== 'string' || raw.length > 15000) return null;
    try {
      const { schema, dias } = JSON.parse(raw);
      const p = { schema, dias: dias.map(({ atividade, minutos, meta }) => ({ atividade, minutos, meta, feito: false })) };
      return planoValido(p) ? p : null;
    } catch { return null; }
  }
  function valido(b) {
    return !!b && b.v === 1 && typeof b.avancado === 'boolean' && Array.isArray(b.atalhos) &&
      b.atalhos.length <= 5 && new Set(b.atalhos).size === b.atalhos.length &&
      b.atalhos.every(k => typeof k === 'string' && Object.hasOwn(rotas, k)) &&
      Array.isArray(b.notas) && b.notas.length <= 200 && b.notas.every(t => texto(t, 1000)) &&
      (b.plano === undefined || planoValido(b.plano));
  }
  function reserva(e, hoje) {
    const p = e.inicio?.plano, r = p?.reserva;
    if (!e.plano || !r || r.data !== hoje) return null;
    const d = p.dias[r.indice];
    if (d.feito || d.atividade === 'revisao' || r.seg >= d.minutos * 60) return null;
    return { atividade: d.atividade, min: d.minutos - Math.floor(r.seg / 60), meta: d.meta };
  }
  function comparar(e, agora) {
    const semanas = [0, 1].map(() => ({ aulas: 0, minutos: 0, tentativas: 0, acertos: 0 }));
    function periodo(data) {
      if (!data || !Number.isFinite(Date.parse(data)) || Date.parse(data) > agora.getTime()) return;
      const n = tempo.diasDeCalendario(data, agora);
      if (n >= 0) return semanas[Math.floor(n / 7)];
    }
    for (const a of Object.values(e.aulas)) {
      const s = periodo(a.data && a.data + 'T00:00:00');
      if (s && a.status === 'concluido') s.aulas++;
    }
    for (const [dia, x] of Object.entries(e.estudo?.dias || {})) {
      const s = periodo(dia + 'T00:00:00');
      if (s) s.minutos += x.min;
    }
    for (const x of e.eventos) {
      const s = periodo(x.t);
      if (s && x.k === 'tentativa' && x.n === 1 && !x.contestada && !x.assist && typeof x.ok === 'boolean') {
        s.tentativas++;
        if (x.ok) s.acertos++;
      }
    }
    return { atual: semanas[0], anterior: semanas[1] };
  }
  return { reserva, areas, rotas, vazio, valido, comparar, importar, metas };
});
