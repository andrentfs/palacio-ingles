/* Palácio do Inglês — ditados: ditado com trechos curtos dos vídeos das aulas (ADR 0030).
   Funções puras. Os trechos vêm de data/ditados.json (gerado por scripts/build_ditados.py). A tentativa
   é gravada como evidência 'tentativa' com ctx 'ditado-video'; ela não altera cartão FSRS nem revlog. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'ditados', function (raiz) {
  const dep = n => (typeof module === 'object' && module.exports) ? require(`./${n}.js`) : raiz.Palacio[n];

  const CTX = 'ditado-video';
  const POR_SESSAO = 5;
  const VELOCIDADES = [1, 0.75];
  const MAX_OUVIDAS = 3;

  const aulaDe = ref => { const m = /^D:(\d+):\d+$/.exec(String(ref)); return m ? +m[1] : null; };

  /** Último resultado conhecido por trecho: { n: tentativas, ok: última foi certa, t: instante da última }. */
  function historico(estado) {
    const h = new Map();
    for (const e of estado.eventos || []) {
      if (!e || e.k !== 'tentativa' || e.ctx !== CTX || typeof e.q !== 'string') continue;
      const x = h.get(e.q) || { n: 0, ok: false, t: '' };
      x.n++; x.ok = !!e.ok; x.t = e.t;
      h.set(e.q, x);
    }
    return h;
  }

  const jaEstudada = (estado, id) => dep('passeio').jaEstudada(estado, id);

  /**
   * Trechos desta sessão, de aulas que o aluno já estudou. Primeiro os nunca tentados, depois os
   * que ele errou da última vez, depois os acertados há mais tempo. Desempate pelo ID (determinístico).
   * `aulasIds` restringe as aulas (por exemplo, uma só); sem ele, todas as estudadas.
   */
  function escolher({ ditados, estado, aulasIds = null, limite = POR_SESSAO }) {
    const hist = historico(estado), pool = [];
    for (const [aula, lista] of Object.entries((ditados && ditados.aulas) || {})) {
      const id = +aula;
      if (aulasIds && !aulasIds.includes(id)) continue;
      if (!jaEstudada(estado, id)) continue;
      for (const t of lista) pool.push({ ...t, aula: id });
    }
    const grupo = t => { const h = hist.get(t.id); return !h ? 0 : !h.ok ? 1 : 2; };
    pool.sort((a, b) => grupo(a) - grupo(b)
      || ((hist.get(a.id) || {}).t || '').localeCompare((hist.get(b.id) || {}).t || '')
      || a.aula - b.aula || a.id.localeCompare(b.id));
    // no máximo 2 trechos por aula, para a sessão não ficar presa a um assunto
    const porAula = {}, saida = [];
    for (const t of pool) {
      if ((porAula[t.aula] = (porAula[t.aula] || 0) + 1) > 2) continue;
      saida.push(t);
      if (saida.length >= limite) break;
    }
    return saida;
  }

  /** Que parte escrever quando o trecho tem fala a mais: quantas palavras e qual é a primeira. */
  const parte = en => { const ws = String(en).split(/\s+/).filter(w => /[A-Za-z0-9]/.test(w)); return { n: ws.length, primeira: (ws[0] || '').replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '') }; };

  /** O trecho ainda é o mesmo do curso atual? (a versão é o hash do texto em inglês) */
  const versaoAtual = (trecho, hash32) => trecho.v === hash32(trecho.en);

  /** Grava a tentativa. `ok` vem da comparação feita pela tela (mesma regra do ditado por voz sintética). */
  function registrar(estado, trecho, { ok, ouvidas, velocidade, sessao, origem = 'video' }, agoraIso) {
    const ev = { k: 'tentativa', t: agoraIso, q: trecho.id, aula: trecho.aula, ctx: CTX, origem: origem === 'voz' ? 'voz' : 'video', n: (historico(estado).get(trecho.id) || { n: 0 }).n + 1,
      ok: !!ok, assist: false, v: trecho.v, ouvidas: ouvidas | 0, velocidade };
    if (sessao) ev.sessao = sessao;
    return dep('estado').registrarEvento(estado, ev);
  }

  return { CTX, POR_SESSAO, VELOCIDADES, MAX_OUVIDAS, aulaDe, historico, escolher, parte, versaoAtual, registrar };
});
