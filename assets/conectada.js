/* Palácio do Inglês — tela da fala conectada (ADR 0046): a lista da trilha e a lição (vídeo, regra e treino).
   Voz, microfone e meta de falas são os da área Falar. O player some quando pausa, como nas aulas: em pausa, o YouTube mostra outros vídeos.
   Se o vídeo não abrir, o treino continua funcionando. */
(window.Palacio = window.Palacio || {}).telaConectada = function criar(ctx) {
  const { $, esc, ICON, toast, anunciar, app } = ctx, C = window.Palacio.conectada, F = window.Palacio.fala;
  const ST = () => ctx.estado(), curso = () => ctx.curso(), agora = () => new Date().toISOString();
  const rota = l => `conectada-${l.id}`;
  let L = null;                                       // a lição aberta

  /* ---------- lista ---------- */
  function lista() {
    const ls = C.licoes(curso()), vez = C.daVez(ST(), curso(), ctx.hoje()), n = ls.filter(l => C.feita(ST(), l.id)).length;
    const grupos = [['Primeira metade do curso', 'As ligações que mais aparecem na fala.', ls.filter(l => l.depois && l.depois <= 140)], ['Segunda metade', 'Os detalhes, o ritmo e a escuta em velocidade real.', ls.filter(l => l.depois > 140)], ['Quando quiser', 'Aula longa, para revisar no fim.', ls.filter(l => !l.depois)]];
    const item = l => { const f = C.feita(ST(), l.id); return `<li><a class="cn-item${f ? ' ok' : ''}${l === vez ? ' hoje' : ''}" href="#${rota(l)}"><span class="badge">${f ? '✓' : l.id > 10 ? l.id - 10 : `V${l.id}`}</span><span><b>${esc(l.titulo)}</b><span class="muted small">${esc(l.regras[0].join(' → '))}</span></span><span class="small muted cn-quando">${f ? 'feita' : l === vez ? '<b class="tag">hoje</b>' : l.depois ? `depois da aula ${l.depois}` : `${Math.round(l.seg / 60)} min`}</span></a></li>`; };
    app.innerHTML = `<section class="band hero"><div class="wrap"><a class="fl-voltar" href="#falar">← Falar</a><h1>Fala conectada</h1>
        <p class="lead">Por que você lê e entende, mas o nativo parece engolir as palavras? Porque ele liga, encurta e troca sons. Aqui você aprende a ouvir isso e a fazer igual.</p>
        <p><b>${n} de ${ls.length}</b> lições feitas. Elas aparecem no meio do curso, no máximo uma por dia. Você também pode abrir qualquer uma agora.</p>
        <div class="row">${vez ? `<a class="btn" href="#${rota(vez)}">Lição de hoje: ${esc(vez.titulo)}</a>` : ''}<a class="btn ghost" href="#prompts">Treinar com a IA</a></div></div></section>
      <section class="band"><div class="wrap cn-lista">${grupos.map(([t, d, g]) => `<h2>${t}</h2><p class="muted">${d}</p><ul>${g.map(item).join('')}</ul>`).join('')}</div></section>`;
  }

  /* ---------- lição ---------- */
  const capa = () => L.erro ? `<p>Este vídeo não abriu aqui. O treino funciona sem ele.</p>${fora('btn ghost')}`
    : `<button class="btn honey" data-act="cn-tocar" ${L.pronto ? '' : 'disabled'}>${ICON.play} ${!L.pronto ? 'Carregando o vídeo…' : L.tocou || L.de ? 'Continuar o vídeo' : 'Assistir'}</button><span class="small">${esc(L.l.canal)} · ${Math.max(1, Math.round(L.l.seg / 60))} min</span>`;
  const fora = (c = 'small') => `<a class="${c}" href="https://www.youtube.com/watch?v=${L.l.video}" target="_blank" rel="noopener noreferrer">Abrir no YouTube</a>`;
  function licao() {
    const l = L.l;
    app.innerHTML = `<section class="band cn"><div class="wrap">
      <a class="fl-voltar" href="#conectada">← Fala conectada</a><h1 id="cn-t" tabindex="-1">${esc(l.titulo)}</h1>
      <div class="cn-duas"><div><div class="sb-palco" id="cn-palco"><div class="sb-video"><div id="cn-yt"></div></div><div class="sb-capa cn-capa" id="cn-capa">${capa()}</div></div>
          <p class="small muted">${fora()}</p>
          <div class="panel cn-regra"><p>${esc(l.como)}</p><table><thead><tr><th scope="col">Escreve</th><th scope="col">Soa</th></tr></thead><tbody>${l.regras.map(([a, b]) => `<tr><td lang="en">${esc(a)}</td><td><b>${esc(b)}</b></td></tr>`).join('')}</tbody></table>
            <p class="small muted">O ə é um “â” bem fraquinho. A escrita do som é aproximada: quem manda é o ouvido.</p></div></div>
        <div class="cn-lado"><div class="panel" id="cn-treino"></div>
          <div class="panel"><h2>Treinar esta lição com a IA</h2><p>O prompt já leva a regra e as frases daqui. A IA pergunta, você responde, e no fim vocês conversam usando essas ligações.</p>${ctx.botoesIA(l.id)}</div></div></div></div></section>`;
    treino(); player();
  }
  function pintarCapa() { const c = $('#cn-capa'); if (!c || !L) return; $('#cn-palco').classList.toggle('tocando', L.tocando); c.innerHTML = L.tocando ? '' : capa(); }
  async function player() {
    const eu = L, cair = () => { if (L !== eu) return; eu.erro = true; eu.tocando = false; pintarCapa(); };
    if (ctx.noArtefato()) return cair();
    try { await ctx.ytPronto(); } catch (e) { return cair(); }
    if (L !== eu || !$('#cn-yt')) return;
    let espera = 0;
    eu.player = new window.YT.Player('cn-yt', { videoId: eu.l.video, width: '100%', height: '100%', playerVars: { rel: 0, controls: 1, fs: 0, playsinline: 1, cc_load_policy: 1, cc_lang_pref: 'en', hl: 'pt-BR', start: eu.de, origin: location.origin },
      events: { onReady: e => { if (L !== eu) return; eu.pronto = true; const v = ctx.velocidade(); if (v !== 1) try { e.target.setPlaybackRate(v); } catch (x) { /* sem suporte */ } pintarCapa(); }, onError: cair,
        onStateChange: e => { if (L !== eu) return; clearTimeout(espera);
          if (e.data === 1) { eu.tocando = eu.tocou = true; calar(); return pintarCapa(); }
          if (e.data === 2 || e.data === 0) espera = setTimeout(() => { if (L !== eu) return; eu.tocando = false; guardar(); pintarCapa(); }, 350); } } });     // arrastar a barra também pausa por um instante
    eu.rel = setInterval(() => { if (eu.tocando && !document.hidden) { ctx.ouviu(1); if (++eu.seg % 15 === 0) guardar(); } }, 1000);
  }
  function guardar() { if (!L || !L.player || !L.tocou) return; try { const t = L.player.getCurrentTime(), d = L.player.getDuration(); C.guardarPos(ST(), L.l.id, d && t > d - 5 ? 0 : t); ctx.gravarSilencioso(); } catch (e) { /* saiu */ } }
  const parar = () => { if (L && L.tocando) try { L.player.pauseVideo(); } catch (e) { /* saiu */ } };
  const calar = () => { try { speechSynthesis.cancel(); } catch (e) { /* sem voz */ } };

  /* ---------- treino: ouvir e escrever, depois dizer ---------- */
  const T = () => L.fila[L.i];
  function treino(foco) {
    const box = $('#cn-treino'); if (!box) return;
    if (L.i >= L.fila.length) return fim(box);
    const x = T(), r = L.res, mic = ctx.falar().temMic();
    box.innerHTML = `<div class="pbar"><span><b>Treino</b></span><span class="small muted">Frase ${L.i + 1} de ${L.fila.length}</span></div><div class="meter"><i style="width:${Math.round(L.i / L.fila.length * 100)}%"></i></div>
      ${!r ? `<h2>Ouça e escreva</h2><p class="muted">Escreva a frase completa, do jeito normal.</p>
        <div class="row"><button class="btn ghost" data-act="cn-ouvir">${ICON.play} Ouvir</button><button class="btn ghost" data-act="cn-lento">Devagar</button></div>
        <form id="cn-form"><label class="sr-only" for="cn-texto">O que você ouviu, em inglês</label><input id="cn-texto" class="wide" lang="en" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Escreva o que ouviu">
          <div class="row"><button class="btn honey" type="submit">Conferir</button><button class="fl-link" type="button" data-act="cn-ver">Não sei, me mostra</button></div></form>`
      : `<div class="fb ${r.ok ? 'ok' : 'no'}" id="cn-res"><b>${r.ok ? 'Isso.' : r.viu ? 'É esta:' : 'Quase.'}</b> ${r.ok || r.viu ? '' : `Você escreveu: <span lang="en">“${esc(r.dito)}”</span>`}</div>
        <p class="cn-frase" lang="en">${esc(x.en)}</p><p class="cn-som"><span class="small muted">soa</span> <b>${esc(x.som)}</b></p><p class="muted">${esc(x.pt)}</p>
        <div class="row"><button class="btn ghost" data-act="cn-ouvir">${ICON.play} Ouvir</button><button class="btn ghost" data-act="cn-lento">Devagar</button></div>
        <h2>Agora diga, sem parar entre as palavras</h2>
        ${L.dita ? `<p role="status"><b>${L.dita.score >= 80 ? 'Boa.' : 'Mais uma vez?'}</b> Entendi ${L.dita.score}% das palavras.</p>` : ''}
        <div class="row">${mic ? `<button class="btn ${L.dita ? 'ghost' : 'honey'}" data-act="cn-mic" id="cn-mic">${ICON.mic} ${L.dita ? 'Dizer de novo' : 'Falar'}</button>` : ''}<button class="btn ${mic && !L.dita ? 'ghost' : 'honey'}" data-act="cn-segue">${mic ? (L.i + 1 < L.fila.length ? 'Próxima frase' : 'Terminar') : 'Já repeti em voz alta'}</button></div>
        <p class="small muted" id="cn-parcial" role="status">${mic ? 'O microfone confere as palavras, não o seu sotaque.' : 'Este navegador não reconhece fala. No Chrome, o site confere o que você disse.'}</p>`}`;
    if (!r) $('#cn-form').onsubmit = e => { e.preventDefault(); const t = $('#cn-texto').value.trim(); if (!t) return $('#cn-texto').focus(); responder(t); };
    if (foco) { const e = $(foco); if (e) e.focus({ preventScroll: true }); }
  }
  function responder(dito) {
    const x = T(), m = dito ? C.conferir(x, dito) : { score: 0 }, ok = m.score >= 90;
    L.res = { ok, dito, viu: !dito };
    if (!x.volta) { if (ok) L.certas++; else L.fila.push({ ...x, volta: true }); }              // a que faltou volta uma vez, no fim
    dizer(.95); treino('[data-act=cn-mic],[data-act=cn-segue]'); anunciar(ok ? 'Certo.' : `A frase é: ${x.en}`);
  }
  const dizer = taxa => { parar(); ctx.falar().dizer(T().en, { taxa }); };
  function falar() {
    const eu = L, x = T(), b = $('#cn-mic'); if (eu.mic) return eu.mic.parar(); parar();
    const txt = t => { const p = $('#cn-parcial'); if (p) p.textContent = t; }, FL = ctx.falar(), solta = () => { eu.mic = null; };
    b.innerHTML = `${ICON.stop} Parar`; txt('Ouvindo…');
    eu.mic = FL.ouvir({ parcial: txt,
      fim: r => { solta(); if (L !== eu || T() !== x) return; if (!r.hipoteses.length) { treino(); return $('#cn-parcial') && ($('#cn-parcial').textContent = FL.MOTIVO('no-speech')); }
        eu.dita = F.melhor(x.en, r.hipoteses); F.contar(ST(), ctx.hoje(), { n: 1, s: Math.min(r.seg, 30) }); ctx.gravar(); treino('[data-act=cn-segue]'); },
      erro: m => { solta(); if (L !== eu) return; treino(); txt(FL.MOTIVO(m)); } });
  }
  function segue() {
    if (!ctx.falar().temMic()) { F.contar(ST(), ctx.hoje(), { n: 1 }); }
    if (L.mic) { L.mic.cancelar(); L.mic = null; }
    L.i++; L.res = L.dita = null;
    if (L.i >= L.fila.length) { C.registrar(ST(), L.l.id, { certas: L.certas, total: L.l.frases.length }, ctx.hoje(), agora()); ctx.gravar(); return treino('#cn-fim'); }
    ctx.gravar(); treino('#cn-texto'); dizer(.95);
  }
  function fim(box) {
    const prox = C.licoes(curso()).find(l => l.depois && !C.feita(ST(), l.id));
    box.innerHTML = `<h2 id="cn-fim" tabindex="-1">Lição feita</h2><p class="fl-placar"><b>${L.certas}</b> de ${L.l.frases.length} de ouvido, na primeira</p>
      <p>Estas frases entram nas suas frases de memória e na conversa com a IA.</p>
      <div class="row"><button class="btn ghost" data-act="cn-denovo">Treinar de novo</button><a class="btn honey" href="#conectada">Ver a trilha</a></div>
      ${prox ? `<p class="small muted">Próxima: ${esc(prox.titulo)}${C.liberada(ST(), prox) ? ', amanhã' : `, depois da aula ${prox.depois}`}.</p>` : '<p>Você terminou a trilha.</p>'}`;
  }
  const zerar = l => ({ fila: l.frases.slice(), i: 0, certas: 0, res: null, dita: null });

  /* ---------- rota e cliques ---------- */
  function sair() {
    if (!L) return; guardar(); clearInterval(L.rel); if (L.mic) L.mic.cancelar(); calar();
    if (L.player) try { L.player.destroy(); } catch (e) { /* já saiu */ } L = null;
  }
  function render(h) {
    sair(); const m = /^conectada-(\d+)$/.exec(h), l = m && C.licoes(curso()).find(x => x.id === +m[1]);
    if (!l) return lista();
    L = { l, ...zerar(l), pronto: false, tocando: false, tocou: false, erro: false, seg: 0, de: ((ST().conectada || {}).pos || {})[l.id] || 0 };
    licao();
  }
  function acao(act) {
    if (!L) return; const a = act.slice(3);
    if (a === 'tocar') { if (L.mic) { L.mic.cancelar(); L.mic = null; } calar(); L.tocando = true; pintarCapa(); try { L.player.playVideo(); } catch (e) { L.erro = true; L.tocando = false; pintarCapa(); } return; }
    if (a === 'ouvir') return dizer(.95);
    if (a === 'lento') return dizer(.6);
    if (a === 'ver') return responder('');
    if (a === 'mic') return falar();
    if (a === 'segue') return segue();
    if (a === 'denovo') { Object.assign(L, zerar(L.l)); treino('#cn-texto'); return dizer(.95); }
  }
  return { render, acao, sair, tocando: () => !!L && L.tocando };
};
