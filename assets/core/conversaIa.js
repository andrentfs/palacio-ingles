/* Palácio do Inglês — conversaIa: a conversa com ChatGPT ou Claude dentro do plano (ADR 0045). Funções puras.
   O site não vê a conversa: usa uma ESTIMATIVA de minutos, que cresce com a prática, e a soma quando a pessoa diz que terminou
   ou importa a avaliação. Só vale para quem marcou a opção no Meu plano. Conta uma vez por dia. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'conversaIa', function (raiz) {
  const dep = n => (typeof module === 'object' && module.exports) ? require(`./${n}.js`) : raiz.Palacio[n];
  const DEGRAUS = [{ de: 0, min: 5 }, { de: 10, min: 10 }, { de: 30, min: 15 }];     // conversas feitas → minutos estimados
  const feitas = estado => (estado.conversaIa && estado.conversaIa.n) || 0;
  const ligada = estado => !!(estado.plano && estado.plano.config.conversa);
  const feitaEm = (estado, dia) => !!estado.conversaIa && estado.conversaIa.ultima === dia;
  /** As três últimas conversas avaliadas tiveram mais erros do que acertos: melhor encurtar do que subir. */
  function dificil(estado) {
    const u = dep('avaliacoes').listar(estado).filter(r => r.dados.modalidade === 'conversacao').slice(-3);
    const soma = k => u.reduce((n, r) => n + r.totais[k], 0);
    return u.length === 3 && soma('erros') > soma('independentes') + soma('assistidos');
  }
  /** Degrau atual (0 a 2). */
  function degrau(estado) {
    const n = feitas(estado), k = DEGRAUS.filter(d => n >= d.de).length - 1;
    return dificil(estado) ? Math.max(0, k - 1) : k;
  }
  /** Minutos estimados de uma conversa. Quem escolheu Conversação no plano ganha 5 a mais. */
  const minutos = estado => DEGRAUS[degrau(estado)].min + (ligada(estado) && estado.plano.config.objetivo === 'fala' ? 5 : 0);
  function tempoDaSessao(estado, dia) {
    const etapa = dep('estudo').atual(estado, dia)?.etapas.find(e => e.tipo === 'ia');
    return ligada(estado) && [5, 10, 15, 20].includes(etapa?.min) ? etapa.min : minutos(estado);
  }
  /** Soma a conversa de hoje no plano. Devolve os minutos somados, ou 0 se a opção está desligada ou o dia já contou. */
  function registrar(estado, dia) {
    if (!ligada(estado) || feitaEm(estado, dia)) return 0;
    const min = tempoDaSessao(estado, dia), d = estado.plano.hoje = dep('plano').dia(estado.plano, dia);
    d.ativo = Math.min(86400, d.ativo + min * 60); d.conversa = Math.min(86400, d.conversa + min * 60);
    estado.conversaIa = { v: 1, n: feitas(estado) + 1, ultima: dia };
    const s = dep('estudo').atual(estado, dia), e = s && s.etapas[s.i];
    if (e && e.tipo === 'ia') e.seg = min * 60;
    return min;
  }
  const valido = c => !!c && typeof c === 'object' && c.v === 1 && Number.isInteger(c.n) && c.n >= 1 && c.n <= 1e6 && typeof c.ultima === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.ultima) && !isNaN(Date.parse(c.ultima));
  return { DEGRAUS, feitas, ligada, feitaEm, dificil, degrau, minutos, tempoDaSessao, registrar, valido };
});
