/* Palácio do Inglês — nivelamento: por qual ambiente começar (ADR 0035).
   Sobe ou desce pelos 8 ambientes com questões que já existem no curso. Diz por onde começar; não dá nível, nota nem
   certificado. As respostas não viram evidência de estudo: o aluno ainda não fez aquelas aulas. Funções puras. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'nivelamento', function (raiz) {
  // quatro questões por ambiente, dos temas que mais separam quem já sabe de quem precisa da aula
  const QUESTOES = Object.freeze([
    ['a001-x8', 'a005-x2', 'a022-x2', 'a025-x2'],
    ['a045-x2', 'a047-x2', 'a064-x2', 'a066-x2'],
    ['a087-x2', 'a088-x2', 'a085-x2', 'a090-x2'],
    ['a107-x2', 'a111-x2', 'a112-x2', 'a132-x2'],
    ['a148-x2', 'a150-x2', 'a154-x2', 'a175-x2'],
    ['a192-x2', 'a193-x2', 'a194-x2', 'a196-x2'],
    ['a215-x2', 'a217-x2', 'a232-x2', 'a235-x2'],
    ['a253-x2', 'a255-x2', 'a257-x2', 'a259-x2'],
  ]);
  const PASSA = 3, FALHA = 2;                    // passa com 3 certas; para com 2 erradas
  const INICIO = Object.freeze({ pouco: 2, bastante: 4 });

  const novo = partida => ({ ambiente: INICIO[partida] || 2, respostas: [], passou: [], falhou: [] });
  const doAmbiente = (s, n) => s.respostas.filter(r => r.ambiente === n);

  /** Próxima questão, ou null quando já dá para recomendar. */
  function proxima(s) {
    if (s.fim) return null;
    return { ambiente: s.ambiente, q: QUESTOES[s.ambiente - 1][doAmbiente(s, s.ambiente).length] };
  }
  function responder(s, ok) {
    const p = proxima(s);
    if (!p) return s;
    s.respostas.push({ ambiente: p.ambiente, q: p.q, ok: !!ok });
    const d = doAmbiente(s, p.ambiente), certas = d.filter(r => r.ok).length, erradas = d.length - certas;
    if (certas >= PASSA) { s.passou.push(p.ambiente); if (p.ambiente === 8 || s.falhou.includes(p.ambiente + 1)) s.fim = true; else s.ambiente = p.ambiente + 1; }
    else if (erradas >= FALHA) { s.falhou.push(p.ambiente); if (p.ambiente === 1 || s.passou.includes(p.ambiente - 1)) s.fim = true; else s.ambiente = p.ambiente - 1; }
    return s;
  }
  /** Ambiente recomendado: o primeiro em que faltou base. Quem passou em todos começa pelo último. */
  function recomendado(s) {
    if (!s.fim) return null;
    return s.falhou.length ? Math.min(...s.falhou) : 8;
  }
  /** Aulas das questões erradas em ambientes que ele vai pular: valem uma visita. */
  function reforcar(s, aulaDa) {
    const r = recomendado(s);
    return [...new Set(s.respostas.filter(x => !x.ok && x.ambiente < r).map(x => aulaDa(x.q)))];
  }

  /** Aulas a partir do começo escolhido; as anteriores vão para o fim, sem sumir. */
  function ordenar(aulas, comeco) {
    const i = aulas.findIndex(a => a.id === comeco);
    return i > 0 ? [...aulas.slice(i), ...aulas.slice(0, i)] : aulas;
  }
  const valido = n => !!n && typeof n === 'object' && !Array.isArray(n) && n.v === 1 && Number.isInteger(n.comeco) && n.comeco >= 1 && typeof n.t === 'string' && !isNaN(Date.parse(n.t));

  return { QUESTOES, PASSA, FALHA, novo, proxima, responder, recomendado, reforcar, ordenar, valido };
});
