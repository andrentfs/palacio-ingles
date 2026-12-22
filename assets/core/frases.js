/* Palácio do Inglês — frases: a frase que o aluno escreveu volta na revisão como lacuna (ADR 0031).
   Funções puras. Só volta uma frase APROVADA (veredito 'correta', sem ajuda de modelo) e depois
   de um intervalo mínimo. Frase não verificada, pouco natural ou incorreta nunca volta. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'frases', function (raiz) {
  const dep = n => (typeof module === 'object' && module.exports) ? require(`./${n}.js`) : raiz.Palacio[n];

  const DIAS_MINIMOS = 3;
  const PREFIXO = 'F:';
  // palavras que não servem de lacuna: pronomes, artigos e verbos de ligação muito comuns
  const POUCO_UTEIS = new Set(['i', 'you', 'he', 'she', 'it', 'we', 'they', 'a', 'an', 'the', 'is', 'am', 'are', 'my', 'your', 'his', 'her', 'to', 'of', 'and']);

  const ref = aulaId => `${PREFIXO}${aulaId}`;
  const aulaDe = r => (typeof r === 'string' && r.startsWith(PREFIXO) && /^\d+$/.test(r.slice(2))) ? +r.slice(2) : null;

  const normalizar = t => String(t).replace(/[’‘ʼ`]/g, "'");
  const palavras = t => normalizar(t).match(/[A-Za-z]+(?:'[A-Za-z]+)?/g) || [];
  /** Número inteiro estável do texto (identifica a versão da frase). */
  function hash32(txt) { let h = 2166136261; for (const c of String(txt)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) % 2147483646 + 1; }

  /** Palavras da regra e dos exemplos da aula, minúsculas. */
  function vocabularioDaAula(aula) {
    const txt = [...(aula.regra || []).flat(), ...(aula.exemplos || [])].join(' ').toLowerCase();
    return new Set(palavras(txt));
  }

  /** A palavra escondida: a primeira da frase que aparece na regra/exemplos da aula; senão a mais longa útil. */
  function palavraAlvo(frase, aula) {
    const ws = palavras(frase);
    if (ws.length < 4) return null;           // frase curta demais: a lacuna não teria contexto
    const vocab = vocabularioDaAula(aula);
    const util = w => !POUCO_UTEIS.has(w.toLowerCase());
    const daRegra = ws.find(w => util(w) && vocab.has(w.toLowerCase()));
    if (daRegra) return daRegra;
    const longas = ws.filter(w => util(w) && w.length >= 4).sort((a, b) => b.length - a.length || ws.indexOf(a) - ws.indexOf(b));
    return longas[0] || null;
  }

  /** Troca a primeira ocorrência da palavra (inteira) por ___. */
  function mascarar(frase, alvo) {
    const f = String(frase);
    const re = new RegExp(`(^|[^A-Za-z'’])(${alvo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]")})(?![A-Za-z'’])`, 'i');
    const m = re.exec(f);
    if (!m) return null;
    const ini = m.index + m[1].length;
    return f.slice(0, ini) + '___' + f.slice(ini + m[2].length);
  }

  /** Última correção da frase, se for uma aprovação limpa; senão null. */
  function aprovacao(s) {
    if (!s || typeof s.frase !== 'string' || !s.frase.trim()) return null;
    if (s.veredito !== 'correta') return null;
    const c = Array.isArray(s.correcoes) && s.correcoes.length ? s.correcoes[s.correcoes.length - 1] : null;
    if (!c || c.motivo !== 'ok' || c.assistida === true) return null;
    return c;
  }

  /** O exercício de lacuna feito da frase do aluno (sem checar o intervalo). null se não der para montar. */
  function exercicio(aula, s) {
    if (!aprovacao(s)) return null;
    const frase = s.frase.trim();
    const alvo = palavraAlvo(frase, aula);
    if (!alvo) return null;
    const mask = mascarar(frase, alvo);
    if (!mask) return null;
    const sem = alvo.replace(/’/g, "'");
    return {
      tipo: 'lacuna', frase: mask, dica: 'sua frase desta aula', resposta: sem === alvo ? [alvo] : [alvo, sem],
      explica: `Esta é a frase que você escreveu e acertou na aula: “${frase}”.`, v: hash32(frase), origem: 'frase-do-aluno',
    };
  }

  /** A frase pode entrar numa revisão agora? Aprovada, com exercício montável e passados os dias mínimos. */
  function elegivel(aula, s, agora) {
    const c = aprovacao(s);
    if (!c || !exercicio(aula, s)) return false;
    return dep('tempo').diasDeCalendario(c.t, agora) >= DIAS_MINIMOS;
  }

  return { DIAS_MINIMOS, PREFIXO, ref, aulaDe, palavraAlvo, mascarar, aprovacao, exercicio, elegivel, hash32 };
});
