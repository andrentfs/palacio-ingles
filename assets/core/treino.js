/* Palácio do Inglês — treino: sessão curta só com o que o aluno errou (ADR 0033).
   Escolhe questões do curso, controla a rodada e nada mais. A tentativa vira evidência com ctx 'treino'; o cartão FSRS e
   a agenda não mudam (treinar o erro minutos depois não mede retenção, ADR 0007). Funções puras. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'treino', function (raiz) {
  const dep = n => (typeof module === 'object' && module.exports) ? require(`./${n}.js`) : raiz.Palacio[n];
  const POR_SESSAO = 10;

  // As variações são revisadas junto com a frase original. A primeira fase é a lacuna da aula.
  const variacoes = new Map([
    ['a001-x1', ['My dad ___ the train to work.', 'take', 'takes']],
    ['a001-x7', ['She ___ math on Mondays.', 'teach', 'teaches']],
    ['a002-x1', ['My sister is tired, so ___ is going to bed.', 'ela', 'she']],
    ['a003-x1', ['He ate ___ orange after lunch.', 'um ou uma', 'an']],
    ['a004-x1', ['They live ___ Toronto.', 'em', 'in']],
    ['a005-x1', ['The festival takes place ___ July.', 'em', 'in']],
    ['a006-x1', ['I called him, ___ he did not answer.', 'mas', 'but']]
  ]);

  function recuperacoes(estado) {
    const mapa = new Map(), diaLocal = dep('tempo').diaLocal;
    for (const ev of estado.eventos || []) {
      if (ev?.k !== 'tentativa' || ev.contestada || !variacoes.has(ev.q) || !Number.isFinite(Date.parse(ev.t))) continue;
      const dia = diaLocal(ev.t);
      const r = mapa.get(ev.q) || { dias: 0, ultimo: '', ativa: false };
      const primeira = dia !== r.ultimo;
      r.ultimo = dia;
      if (ev.ctx === 'treino' && ev.etapaRecuperacao) r.ativa = true;
      if (!ev.ok) r.dias = 0;
      else if (primeira && ev.ctx === 'treino' && ev.n === 1 && !ev.assist &&
               ev.etapaRecuperacao === r.dias + 1 && r.dias < 3) r.dias++;
      mapa.set(ev.q, r);
    }
    return mapa;
  }

  function preparar(e, dias) {
    const variante = variacoes.get(e.id);
    if (!variante || e.tipo !== 'lacuna' || !dias) return e;
    const [frase, dica, resposta] = variante;
    const nova = dias === 2;
    const alvo = nova ? frase : e.frase;
    return { ...e, tipo: 'traduzir', reconstruir: true, pt: alvo + (nova ? ' (' + dica + ')' : ''),
      resposta: (nova ? [resposta] : e.resposta).map(r => alvo.replace('___', r)),
      explica: nova ? 'Confira a frase completa e a palavra que entrou na lacuna.' : e.explica };
  }

  /** Referências a treinar, da mais errada para a menos: contador vivo da prática + último resultado errado nas evidências. */
  function pendentes(estado, curso, agora, existe = () => true) {
    const ev = dep('evidencias').construir(estado, curso, agora), m = new Map();
    for (const [ref, n] of Object.entries(estado.erros || {})) if (n > 0 && existe(ref)) m.set(ref, { ref, erros: n, t: (ev.questoes.get(ref) || {}).ultimo ? ev.questoes.get(ref).ultimo.t : '' });
    for (const q of ev.questoes.values()) if (q.situacao === 'erro' && existe(q.id) && !m.has(q.id)) m.set(q.id, { ref: q.id, erros: q.erros, t: q.ultimo ? q.ultimo.t : '' });
    const hoje = dep('tempo').diaLocal(agora);
    for (const [ref, r] of recuperacoes(estado)) {
      if (!r.ativa || !existe(ref)) continue;
      if (r.dias >= 3 || r.ultimo === hoje) m.delete(ref);
      else if (!m.has(ref)) m.set(ref, { ref, erros: 0, t: r.ultimo });
    }
    return [...m.values()].sort((a, b) => b.erros - a.erros || a.t.localeCompare(b.t) || a.ref.localeCompare(b.ref));
  }

  const iniciar = (refs, id) => ({ id, fila: refs.slice(0, POR_SESSAO), base: Math.min(refs.length, POR_SESSAO), pos: 0, primeira: 0, erradas: [] });
  const atual = s => s.fila[s.pos] || null;
  /** Registra a resposta. Errada volta no fim da rodada, no máximo duas vezes. */
  function responder(s, ok) {
    const ref = atual(s), vezes = s.fila.slice(0, s.pos + 1).filter(r => r === ref).length;
    if (ok) { if (vezes === 1) s.primeira++; }
    else { if (!s.erradas.includes(ref)) s.erradas.push(ref); if (vezes < 3) s.fila.push(ref); }
    return vezes;
  }
  const avancar = s => { s.pos++; return atual(s); };

  return { POR_SESSAO, recuperacoes, preparar, temVariacao: ref => variacoes.has(ref), pendentes, iniciar, atual, responder, avancar };
});
