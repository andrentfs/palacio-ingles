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

  /** Referências a treinar, da mais errada para a menos: contador vivo da prática + último resultado errado nas evidências. */
  function pendentes(estado, curso, agora, existe = () => true) {
    const ev = dep('evidencias').construir(estado, curso, agora), m = new Map();
    for (const [ref, n] of Object.entries(estado.erros || {})) if (n > 0 && existe(ref)) m.set(ref, { ref, erros: n, t: (ev.questoes.get(ref) || {}).ultimo ? ev.questoes.get(ref).ultimo.t : '' });
    for (const q of ev.questoes.values()) if (q.situacao === 'erro' && existe(q.id) && !m.has(q.id)) m.set(q.id, { ref: q.id, erros: q.erros, t: q.ultimo ? q.ultimo.t : '' });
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

  return { POR_SESSAO, pendentes, iniciar, atual, responder, avancar };
});
