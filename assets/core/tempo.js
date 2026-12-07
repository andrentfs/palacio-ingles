/* Palácio do Inglês — tempo: datas locais e instantes, sem DOM.
   Instantes são guardados em ISO-8601 UTC (o horário exato, nunca arredondado).
   "Dia local" é a data no fuso do aparelho do aluno e serve só para agrupar na tela
   e para decidir se uma aula concluída "hoje" já pode ser revisada. */
(function (raiz, nome, fabrica) {
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'tempo', function () {
  const dois = n => String(n).padStart(2, '0');

  /** 'YYYY-MM-DD' no fuso local do aparelho. Aceita Date, ISO ou milissegundos. */
  function diaLocal(x) {
    const d = x instanceof Date ? x : new Date(x);
    if (isNaN(d)) throw new Error(`data inválida: ${x}`);
    return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
  }

  /** Instante em ISO-8601 UTC com milissegundos. */
  function iso(x) {
    const d = x instanceof Date ? x : new Date(x);
    if (isNaN(d)) throw new Error(`data inválida: ${x}`);
    return d.toISOString();
  }

  /** Diferença em dias de calendário local entre dois instantes (b - a). */
  function diasDeCalendario(a, b) {
    const [ya, ma, da] = diaLocal(a).split('-').map(Number);
    const [yb, mb, db] = diaLocal(b).split('-').map(Number);
    return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 864e5);
  }

  return { diaLocal, iso, diasDeCalendario };
});
