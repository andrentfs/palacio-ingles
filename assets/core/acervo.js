/* ADR 0053. Só os identificadores vão para o backup. */
(function (raiz, criar) {
  const m = criar(typeof module === 'object' && module.exports ? require('./habilidades.js') : raiz.Palacio.habilidades);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio ||= {}).acervo = m;
})(globalThis, function (habilidades) {
  const vazio = () => ({ v: 1, favoritos: [], recentes: [] });
  const lista = (a, max) => Array.isArray(a) && a.length <= max && new Set(a).size === a.length &&
    a.every(id => typeof id === 'string' && id.length <= 60 && /^(?:(?:aula|conectada|falar-conversa)-\d+|falar-som-\w+)$/.test(id));
  const valido = a => !!a && a.v === 1 && lista(a.favoritos, 1500) && lista(a.recentes, 30);
  function abrir(a, id) {
    a.recentes = [id, ...a.recentes.filter(x => x !== id)].slice(0, 30);
  }
  function favoritar(a, id) {
    const i = a.favoritos.indexOf(id);
    if (i >= 0) a.favoritos.splice(i, 1);
    else if (a.favoritos.length < 1500) a.favoritos.push(id);
    else return false;
    return true;
  }
  const norm = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’‘]/g, "'").trim();
  function catalogo(curso, fala, estado, erros) {
    const itens = [];
    function add(id, tipo, titulo, detalhe, feito, termos, erro = false) {
      const busca = norm([tipo, titulo, detalhe, ...termos].join(' '));
      itens.push({ id, tipo, titulo, detalhe, feito: !!feito, busca, erro });
    }
    for (const l of curso.aulas) {
      add('aula-' + l.id, 'Aula', l.titulo, 'Aula ' + l.id + ' · ' + l.movel,
        estado.aulas[l.id]?.status === 'concluido', [habilidades.tema(l.id), l.foco, ...(l.regra || []).flat(), ...(l.pronuncia || []).flatMap(x => [x.en, x.pt]), ...l.exemplos, ...(l.exemplos_pt || [])], erros.has(l.id));
    }
    for (const l of curso.conectada || []) {
      add('conectada-' + l.id, 'Fala conectada', l.titulo, 'Fala conectada · ' + l.cod,
        estado.conectada?.feitas[l.id], l.frases.flatMap(f => [f.en, f.pt, f.som]));
    }
    for (const c of fala?.conversas || []) {
      add('falar-conversa-' + c.id, 'Conversa', c.titulo, 'Conversa · ' + c.nome,
        estado.fala?.conversas[c.id], [c.sei, c.quem, ...c.turnos.flatMap(t => [t.en, t.pt, ...t.modelos])]);
    }
    for (const s of fala?.sons || []) {
      const x = estado.fala?.sons[s.id];
      add('falar-som-' + s.id, 'Som', s.titulo, 'Som do inglês', x && x.ouvir + x.dizer >= 8,
        [...s.palavras.flat(), ...s.frase, s.trava]);
    }
    return itens;
  }
  function filtrar(itens, a, { q, tipo, modo }) {
    const termos = norm(q).split(/\s+/);
    const lista = itens.filter(x => (!tipo || x.tipo === tipo) && termos.every(t => x.busca.includes(t)) &&
      (!modo || (modo === 'feitos' && x.feito) || (modo === 'pendentes' && !x.feito) ||
       (modo === 'erros' && x.erro) || (modo === 'favoritos' && a.favoritos.includes(x.id)) ||
       (modo === 'recentes' && a.recentes.includes(x.id))));
    if (modo === 'recentes') lista.sort((x, y) => a.recentes.indexOf(x.id) - a.recentes.indexOf(y.id));
    return lista;
  }
  function pessoais(e, q) {
    const itens = [];
    function incluir(id, detalhe, titulo) {
      itens.push({ id, detalhe, titulo, busca: norm(titulo) });
    }
    for (const x of Object.values(e.vocab?.itens || {})) incluir('palavras', 'Palavra salva', x.forma + ' · ' + x.pt);
    for (const t of e.inicio?.notas || []) incluir('caderno', 'Caderno', t);
    for (const [dia,x] of Object.entries(e.diario?.itens || {}))
      incluir('diario-' + dia, 'Diário · ' + dia, [x.original, x.reescrita].filter(Boolean).join(' · '));
    return filtrar(itens, vazio(), { q });
  }
  return { norm, pessoais, vazio, valido, abrir, favoritar, catalogo, filtrar };
});
