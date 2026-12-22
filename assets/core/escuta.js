/* Palácio do Inglês — escuta: tempo de inglês ouvido (ADR 0036). Conta só segundos com o vídeo tocando nesta aba e o
   que o aluno lança à mão. Guarda por dia, em `estado.escuta`. Horas medem exposição, não nível. Funções puras. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'escuta', function (raiz) {
  const MARCOS = [1, 5, 10, 25, 50, 75, 100, 150, 200, 300, 500, 750, 1000];     // horas
  const MAX_DIA = 86400;
  const OBJ = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const INT = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;
  const DIA = k => /^\d{4}-\d{2}-\d{2}$/.test(k) && !isNaN(Date.parse(k));

  const valido = e => OBJ(e) && e.v === 1 && OBJ(e.dias) && Object.entries(e.dias).every(([k, v]) => DIA(k) && Array.isArray(v) && v.length === 2 && v.every(n => INT(n, MAX_DIA)));
  const doDia = (estado, dia) => { const e = estado.escuta ||= { v: 1, dias: {} }; return e.dias[dia] ||= [0, 0]; };

  /** Soma segundos ouvidos no site. */
  function somar(estado, dia, segundos) {
    if (!DIA(dia) || !(segundos > 0)) return;
    const d = doDia(estado, dia); d[0] = Math.min(MAX_DIA, d[0] + Math.round(segundos));
  }
  /** Lança minutos ouvidos fora do site (série, música, conversa). Aceita de 1 a 600. */
  function lancar(estado, dia, minutos) {
    if (!DIA(dia) || !INT(minutos, 600) || minutos < 1) return false;
    const d = doDia(estado, dia); d[1] = Math.min(MAX_DIA, d[1] + minutos * 60); return true;
  }

  /** Totais para a tela. `hoje` é a chave local do dia. */
  function resumo(estado, hoje) {
    const dias = (estado.escuta && estado.escuta.dias) || {};
    let site = 0, fora = 0, semana = 0;
    const ini = Date.parse(hoje + 'T12:00:00Z') - 6 * 864e5;
    for (const [k, [a, b]] of Object.entries(dias)) {
      site += a; fora += b;
      const t = Date.parse(k + 'T12:00:00Z');
      if (t >= ini && k <= hoje) semana += a + b;
    }
    const total = site + fora, horas = total / 3600;
    const proximo = MARCOS.find(m => m > horas) || null, anterior = [...MARCOS].reverse().find(m => m <= horas) || 0;
    return { site, fora, total, semana, hoje: (dias[hoje] || [0, 0]).reduce((x, y) => x + y, 0), proximo, anterior,
      falta: proximo ? proximo * 3600 - total : 0, fracao: proximo ? (horas - anterior) / (proximo - anterior) : 1 };
  }
  /** '2h 05min', '12 min' ou 'menos de 1 min'. */
  function texto(seg) {
    const min = Math.floor(seg / 60);
    if (min < 1) return seg > 0 ? 'menos de 1 min' : '0 min';
    return min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? ` ${String(min % 60).padStart(2, '0')}min` : ''}`;
  }

  return { MARCOS, valido, somar, lancar, resumo, texto };
});
