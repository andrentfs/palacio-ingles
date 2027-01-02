/* Palácio do Inglês — tela da sombra (ADR 0038): ouvir uma frase do professor, repetir e comparar.
   As regras ficam em assets/core/sombra.js; aqui estão a tela, o player, o microfone e a gravação.
   O app.js chama telaSombra(ctx) uma vez e repassa a rota (#sombra, #sombra-N) e os cliques com data-act="sb-…".
   A gravação para o aluno se ouvir fica só na memória da aba e some na frase seguinte. O reconhecimento de fala é do navegador.
   O player do YouTube só aparece enquanto toca: parado, ele sai e o móvel da aula ocupa o lugar (ADR 0037). */
(window.Palacio = window.Palacio || {}).telaSombra = function criar(ctx) {
  const { $, esc, ICON, toast, anunciar, app } = ctx, F = window.Palacio.sombra;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const CELULAR = /Android|iPhone|iPad/i.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
  const temFala = () => !ctx.noArtefato() && !!SR;
  // no celular o microfone não atende o reconhecimento e a gravação ao mesmo tempo
  const podeGravar = () => !ctx.noArtefato() && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder) && !(CELULAR && SR);
  const seg = n => `${n.toFixed(1).replace('.', ',')} s`;
  const MOTIVO = m => m === 'not-allowed' || m === 'service-not-allowed' || m === 'NotAllowedError' ? 'O microfone está bloqueado. Libere o acesso no cadeado ao lado do endereço, ou use “Escrever”.'
    : m === 'no-speech' ? 'Não ouvi nada. Fale logo depois de tocar no microfone.'
    : m === 'network' ? 'O reconhecimento de voz precisa de internet. Tente de novo, ou use “Escrever”.' : 'Não consegui ouvir agora. Tente de novo, ou use “Escrever”.';
  let SB = null, escrever = false;

  /* ---------- microfone ---------- */
  function largarVoz() { if (SB && SB.minha) { URL.revokeObjectURL(SB.minha); SB.minha = null; } }
  /** Grava a voz do aluno. Devolve { fim(): Promise<url|null>, cancelar() }. */
  function gravador() {
    let mr = null, fluxo = null, morto = false; const partes = [], ini = performance.now();
    const soltar = () => { if (fluxo) fluxo.getTracks().forEach(t => t.stop()); };
    const pronto = navigator.mediaDevices.getUserMedia({ audio: true }).then(f => {
      fluxo = f; if (morto) return soltar();
      mr = new MediaRecorder(f); mr.ondataavailable = e => { if (e.data.size) partes.push(e.data); }; mr.start();
    });
    return {
      pronto,
      fim: () => new Promise(ok => {
        const nada = () => { morto = true; soltar(); ok(null); };
        if (!mr || mr.state === 'inactive') return nada();
        mr.onstop = () => { soltar(); ok(partes.length ? { url: URL.createObjectURL(new Blob(partes, { type: mr.mimeType })), seg: (performance.now() - ini) / 1000 } : null); };
        mr.stop();
      }),
      cancelar: () => { morto = true; if (mr && mr.state !== 'inactive') mr.stop(); soltar(); },
    };
  }
  function cancelarMic() { const m = SB && SB.mic; if (!m) return; SB.mic = null; m.cancelar(); }
  const recado = t => { const p = $('#sb-parcial'); if (p) p.textContent = t; };

  function falar() {
    const eu = SB; if (eu.mic) return eu.mic.parar();
    pararVideo(); try { speechSynthesis.cancel(); } catch (e) { /* sem voz */ }
    largarVoz();
    const g = podeGravar() ? gravador() : null;
    let ini = 0, ult = 0, hip = [], falhou = '', acabou = false;
    const marca = () => { const t = performance.now(); if (!ini) ini = t; ult = t; };
    const terminar = async () => {
      if (acabou || SB !== eu || eu.mic !== mic) return; acabou = true; eu.mic = null; clearTimeout(limite);
      const audio = g ? await g.fim() : null;
      if (SB !== eu) { if (audio) URL.revokeObjectURL(audio.url); return; }
      if (audio) eu.minha = audio.url;
      const h = [...new Set(hip.map(x => x.trim()).filter(Boolean))];
      if (h.length) return responder({ hipoteses: h, seg: ini ? Math.max(.4, (ult - ini) / 1000) : 0 });
      if (!r && audio) return responder({ hipoteses: null, seg: 0 });        // sem reconhecimento: o aluno compara de ouvido
      pintar(); recado(MOTIVO(falhou || 'no-speech'));
    };
    let r = null;
    const mic = eu.mic = {
      parar() { if (r) { try { r.stop(); } catch (e) { terminar(); } } else terminar(); },
      cancelar() { acabou = true; clearTimeout(limite); if (r) { try { r.abort(); } catch (e) { /* já parou */ } } if (g) g.cancelar(); },
    };
    const limite = setTimeout(() => mic.parar(), 15000);
    if (g) g.pronto.catch(e => { if (!temFala()) { falhou = e.name; terminar(); } });
    if (temFala()) {
      r = new SR(); r.lang = 'en-US'; r.interimResults = true; r.maxAlternatives = 5; r.continuous = false;
      r.onspeechstart = marca; r.onspeechend = () => { if (ini) ult = performance.now(); };
      r.onresult = e => {
        marca(); const rs = Array.from(e.results), k = Math.max(...rs.map(x => x.length));
        hip = Array.from({ length: k }, (_, i) => rs.map(x => (x[i] || x[0]).transcript).join(' ')); if (eu.mic === mic) recado(hip[0]);
      };
      r.onerror = e => { falhou = e.error || 'falha'; }; r.onend = terminar;
    }
    pintar(); recado(r ? 'Ouvindo… repita a frase.' : 'Gravando… toque de novo quando terminar.');
    if (r) try { r.start(); } catch (e) { falhou = 'falha'; terminar(); }
  }
  function responder({ hipoteses, seg: s, escrito }) {
    const t = SB.ts[SB.i], m = hipoteses ? F.melhor(t.en, hipoteses) : null;
    SB.res = { ...(m || {}), semNota: !m, seg: escrito ? 0 : s, escrito };
    SB.ditas.set(SB.i, Math.max(SB.ditas.get(SB.i) || 0, m ? m.score : 0));
    ctx.registrar(SB.l.id, m ? m.score : null); pintar();
    anunciar(m ? `${m.score}% das palavras.` : 'Gravado. Compare com o professor.');
  }

  /* ---------- player ---------- */
  function vigiar(t) {
    const eu = SB, p = eu.player, t0 = Date.now(); let viu = false, parado = 0; clearInterval(eu.vig);
    eu.vig = setInterval(() => {
      let x = 0, st = -1; try { x = p.getCurrentTime(); st = p.getPlayerState(); } catch (e) { /* saiu */ }
      if (st === 1 && x >= t.ini - 1.5 && x < t.fim) viu = true;         // antes disso o player ainda informa a posição anterior
      parado = viu && st === 2 ? parado + 1 : 0;
      if ((viu && (x >= t.fim || st === 0 || parado > 3)) || Date.now() - t0 > (t.fim - t.ini) * 1000 / eu.taxa + 20000) pararVideo(viu);
    }, 60);
  }
  function pararVideo(ouviu) {
    if (!SB || !SB.tocando) return; clearInterval(SB.vig); SB.tocando = false;
    try { SB.player.pauseVideo(); } catch (e) { /* saiu */ }
    if (ouviu) ctx.ouviu(F.duracao(SB.ts[SB.i]) / SB.taxa);
    pintar();
  }
  function ouvir() {
    const t = SB.ts[SB.i]; cancelarMic(); if (SB.tocando) return pararVideo();
    SB.tocou = true;
    if (SB.voz || !SB.player) { ctx.voz(t.en, SB.taxa === 1 ? .9 : .65); return pintar(); }
    SB.tocando = true; pintar();
    try { SB.player.setPlaybackRate(SB.taxa); SB.player.seekTo(t.ini, true); SB.player.playVideo(); } catch (e) { return pararVideo(); }
    vigiar(t);
  }
  async function montar() {
    const eu = SB, cair = () => { if (SB !== eu) return; clearInterval(eu.vig); eu.tocando = false; eu.voz = eu.pronto = true; pintar(); };
    if (!eu.ts[0].vid || ctx.noArtefato()) return cair();
    try { await ctx.ytPronto(); } catch (e) { return cair(); }
    if (SB !== eu || !$('#sb-yt')) return;
    eu.player = new window.YT.Player('sb-yt', { videoId: eu.ts[0].vid, width: '100%', height: '100%',
      playerVars: { controls: 0, rel: 0, playsinline: 1, disablekb: 1, fs: 0, cc_load_policy: 0, iv_load_policy: 3, origin: location.origin },
      events: { onReady: () => { if (SB === eu) { eu.pronto = true; pintar(); } }, onError: cair } });
  }

  /* ---------- tela ---------- */
  // cada palavra é um botão: tocar nela fala só ela
  const palavras = (ws, r) => ws.map((w, k) => `<button class="sb-pal ${r ? ['falta', 'quase', 'certa'][r[k].r] : ''}${SB.pal && SB.pal.k === k ? ' sel' : ''}" data-act="sb-palavra" data-k="${k}">${esc(w)}</button>`).join(' ');
  const limpa = w => w.replace(/^[^A-Za-z0-9$]+|[^A-Za-z0-9%]+$/g, '');
  function palavraHTML() {
    const p = SB.pal; if (!p) return '';
    return `<div class="sb-palavra" id="sb-palavra" role="status"><span><b lang="en">${esc(p.w)}</b>${p.pt ? ` <span class="muted">${esc(p.pt)}</span>` : ''}</span><button class="btn small ghost" data-act="sb-pal-ouvir">${ICON.play} Ouvir</button><button class="btn small ghost" data-act="sb-pal-lento">Devagar</button></div>`;
  }
  function dizerPalavra(taxa) { cancelarMic(); pararVideo(); if (SB.som) SB.som.pause(); ctx.voz(SB.pal.w, taxa); }
  /** Tocar na palavra: ouvir como se fala. Tocar de novo na mesma: devagar. */
  function tocarPalavra(k) {
    const eu = SB, w = limpa(eu.ts[eu.i].en.split(/\s+/).filter(x => F.norm(x))[k] || ''), de_novo = eu.pal && eu.pal.k === k; if (!w) return;
    if (!de_novo) { eu.pal = { k, w, pt: '' }; const p = eu.pal; ctx.traducao(w).then(pt => { if (SB === eu && eu.pal === p && pt) { p.pt = pt; pintar(); } }, () => {}); }
    dizerPalavra(de_novo ? .5 : .85); pintar();
  }
  function entradaHTML() {
    const ouve = temFala(), grava = podeGravar(), gravando = !!SB.mic;
    if ((!ouve && !grava) || escrever) return `<div class="sb-escreve"><label class="sr-only" for="sb-texto">O que você disse, em inglês</label><input id="sb-texto" class="wide" lang="en" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Diga em voz alta e escreva aqui"><button class="btn honey" data-act="sb-enviar">Conferir</button></div>
      ${ouve || grava ? '' : '<p class="muted small">Este navegador não ouve a sua voz. No Chrome você só repete, sem escrever.</p>'}`;
    return `<button class="sb-mic${gravando ? ' on' : ''}" id="sb-mic" data-act="sb-mic" aria-label="${gravando ? 'Parar' : 'Repetir a frase'}">${gravando ? ICON.stop : ICON.mic}</button>
      <div class="sb-parcial" id="sb-parcial" role="status">${SB.res ? 'Toque e repita de novo' : 'Toque e repita'}</div>`;
  }
  /** Duas barras com o tempo de cada um: é o ritmo que se copia na sombra. */
  function ritmoHTML(prof, meu) {
    const mx = Math.max(prof, meu), b = (n, v, c) => `<div><span>${n}</span><i class="${c}" style="width:${Math.round(v / mx * 100)}%"></i><b>${seg(v)}</b></div>`;
    return `<div class="sb-ritmo" role="img" aria-label="O professor levou ${seg(prof)}; você, ${seg(meu)}">${b('Professor', prof, 'p')}${b('Você', meu, 'v')}</div>`;
  }
  function resultadoHTML() {
    const r = SB.res, t = SB.ts[SB.i], prof = F.duracao(t), boa = r.semNota || r.score >= 80;
    const lento = !SB.voz && !t.folga && r.seg > prof * 1.4 && r.score >= 80;
    return `<div class="sb-res ${boa ? 'ok' : 'no'}" id="sb-res"><p><b>${r.semNota ? 'Gravado.' : r.score >= 95 ? 'Perfeito.' : boa ? 'Boa.' : 'Mais uma vez.'}</b> ${r.semNota ? 'Ouça você, depois o professor. Ficou parecido?' : `Entendi ${r.score}% das palavras.`}${lento ? ' Agora ligue as palavras, sem parar entre elas.' : ''}</p>${!r.semNota && r.palavras.some(x => x.r < 2) ? '<p class="small">Toque na palavra sublinhada para ouvir como se fala.</p>' : ''}
      ${!SB.voz && r.seg && !t.folga ? ritmoHTML(prof, r.seg) : ''}${SB.minha ? `<button class="btn small ghost" data-act="sb-minha">${ICON.play} Ouvir a minha voz</button>` : ''}</div>`;
  }
  function painelHTML() {
    if (SB.i >= SB.ts.length) {
      const prox = ctx.aulas()[ctx.aulas().indexOf(SB.l) + 1], ns = [...SB.ditas.values()];
      return `<h2 id="sb-fim">${ns.length === SB.ts.length ? `${ns.length} frases repetidas` : `${ns.length} de ${SB.ts.length} frases repetidas`}</h2><p>${SB.oculto ? 'Sem ler, só de ouvido. É assim que o ritmo fica.' : 'Agora faça de novo sem ver o texto: é na segunda volta que o ritmo entra.'}</p>
        <div class="row"><button class="btn honey" data-act="sb-denovo">De novo, sem o texto</button>${prox ? `<a class="btn ghost" href="#sombra-${prox.id}">Aula ${prox.id}</a>` : ''}<a class="btn ghost" href="#aula-${SB.l.id}">Voltar para a aula</a></div>`;
    }
    const t = SB.ts[SB.i], r = SB.res, some = SB.oculto && !r;
    return `<div class="sb-passos" role="img" aria-label="Frase ${SB.i + 1} de ${SB.ts.length}">${SB.ts.map((_, k) => `<i class="${k === SB.i ? 'on' : SB.ditas.has(k) ? 'ok' : ''}"></i>`).join('')}</div>
      <p class="sb-frase" lang="en">${some ? '<span class="muted">Texto escondido. Vá pelo ouvido.</span>' : palavras(t.en.split(/\s+/).filter(x => F.norm(x)), r && !r.semNota ? r.palavras : null)}</p>${t.pt && !some ? `<p class="muted sb-pt">${esc(t.pt)}</p>` : ''}${some ? '' : palavraHTML()}
      <div class="row sb-ctl"><button class="btn small ghost" data-act="sb-taxa" aria-pressed="${SB.taxa !== 1}">Devagar</button><button class="btn small ghost" data-act="sb-oculto" aria-pressed="${SB.oculto}">Sem ler</button></div>
      ${r ? resultadoHTML() : ''}<div class="sb-entrada${r ? ' menor' : ''}">${entradaHTML()}</div>
      ${!SB.mic && !some ? '<button class="sb-link" data-act="sb-comparar">Comparar duas gravações</button>' : ''}
      <div class="sb-segue">${(temFala() || podeGravar()) && !SB.mic ? `<button class="sb-link" data-act="sb-modo">${escrever ? 'Usar o microfone' : 'Escrever'}</button>` : ''}<button class="btn ${r ? 'honey' : 'ghost'}" data-act="sb-segue">${r ? (SB.i + 1 < SB.ts.length ? 'Próxima frase' : 'Terminar') : 'Pular'}</button></div>`;
  }
  function capaHTML() {
    const fim = SB.i >= SB.ts.length;
    return `${ctx.movelHTML(SB.l)}${fim ? '' : `<button class="btn honey" data-act="sb-ouvir" ${SB.pronto ? '' : 'disabled'}>${ICON.play} ${!SB.pronto ? 'Carregando o vídeo…' : SB.tocou ? 'Ouvir de novo' : SB.voz ? 'Ouvir a frase' : 'Ouvir o professor'}</button>`}`;
  }
  function metaHTML() {
    const n = ctx.hoje(), m = window.Palacio.fala.META_DIA;
    return `<span class="sb-meta" id="sb-meta"><span class="meter"><i style="width:${Math.min(100, Math.round(n / m * 100))}%"></i></span><b>${n >= m ? `${n} falas hoje: meta cumprida` : `${n} de ${m} falas hoje`}</b></span>`;
  }
  function tela() {
    const l = SB.l, grupos = new Map(); for (const a of ctx.aulas()) { const g = ctx.grupo(a); (grupos.get(g) || grupos.set(g, []).get(g)).push(a); }
    app.innerHTML = `<section class="band sb"><div class="wrap">
      <div class="sb-cab"><div><a class="fl-voltar" href="#falar">← Falar</a><h1>Repita com o professor</h1></div>${metaHTML()}</div>
      <p class="lead">Ouça a frase e diga logo em seguida, copiando o ritmo e a melodia.</p>
      <div class="sb-duas"><div><div class="sb-palco"><div class="sb-video"><div id="sb-yt"></div></div><div class="sb-capa" id="sb-capa"></div></div>
        <p class="muted small" id="sb-aviso"></p>
        <label class="sb-aula"><span>Aula</span><select id="sb-aula">${[...grupos].map(([g, as]) => `<optgroup label="${esc(g)}">${as.map(a => `<option value="${a.id}"${a === l ? ' selected' : ''}>${a.id}. ${esc(a.titulo)}</option>`).join('')}</optgroup>`).join('')}</select></label></div>
      <div class="panel" id="sb-painel"></div></div>
      ${temFala() ? '<p class="muted small sb-priv">No Chrome, quem transforma a sua voz em texto é o serviço do Google. O site não guarda o áudio, só a contagem de frases.</p>' : ''}</div></section>`;
    pintar();
  }
  function pintar() {
    const box = $('#sb-painel'); if (!box || !SB) return;
    const f = document.activeElement, act = f && f.closest && f.closest('.sb') && f.dataset.act, digitado = ($('#sb-texto') || {}).value;
    $('.sb-palco').classList.toggle('tocando', SB.tocando);
    $('#sb-capa').innerHTML = SB.tocando ? '' : capaHTML(); box.innerHTML = painelHTML(); $('#sb-meta').outerHTML = metaHTML();
    const atual = SB.ts[SB.i];
    $('#sb-aviso').textContent = !SB.voz ? (atual && atual.folga ? 'Neste trecho o professor fala um pouco mais do que a frase escrita.' : '') : SB.ts[0].vid ? 'O vídeo não abriu aqui: a frase é lida pela voz do navegador.' : 'A legenda desta aula não separa as frases, então quem lê é a voz do navegador.';
    if (digitado && !SB.res && $('#sb-texto')) $('#sb-texto').value = digitado;
    if (act) { const e = document.querySelector(`.sb [data-act="${act}"]${f.dataset.k ? `[data-k="${f.dataset.k}"]` : ''}`); if (e && !e.disabled) e.focus({ preventScroll: true }); }
  }

  /* ---------- rota e cliques ---------- */
  let fecharComparacao;
  function sair() {
    fecharComparacao?.(); fecharComparacao = null;
    if (!SB) return; cancelarMic(); clearInterval(SB.vig); largarVoz(); if (SB.som) SB.som.pause();
    try { speechSynthesis.cancel(); } catch (e) { /* sem voz */ }
    if (SB.player) { try { SB.player.destroy(); } catch (e) { /* já saiu */ } } SB = null;
  }
  function render(id) {
    sair(); const l = ctx.aulas().find(a => a.id === id) || ctx.aulaPadrao(), eu = SB = { l };
    app.innerHTML = '<section class="band"><div class="wrap"><p role="status">Separando as frases do professor…</p></div></section>';
    ctx.trechos(l).then(ts => {
      if (SB !== eu) return;
      SB = { l, ts, i: 0, oculto: false, taxa: 1, res: null, pal: null, pronto: false, tocando: false, voz: false, tocou: false, mic: null, minha: null, ditas: new Map() };
      tela(); montar();
    });
  }
  function acao(act, b) {
    if (!SB || !SB.ts) return; const a = act.slice(3);
    if (a === 'comparar') {
      cancelarMic(); pararVideo(); SB.som?.pause(); window.speechSynthesis?.cancel();
      fecharComparacao = window.Palacio.comparar(SB.ts[SB.i].en);
      return;
    }
    if (a === 'ouvir') return ouvir();
    if (a === 'mic') return falar();
    if (a === 'palavra') return tocarPalavra(+b.dataset.k);
    if (a === 'pal-ouvir' || a === 'pal-lento') return SB.pal && dizerPalavra(a === 'pal-ouvir' ? .85 : .5);
    if (a === 'modo') { cancelarMic(); escrever = !escrever; pintar(); const c = $('#sb-texto') || $('#sb-mic'); if (c) c.focus({ preventScroll: true }); return; }
    if (a === 'enviar') { const c = $('#sb-texto'), t = c.value.trim(); if (!t) return c.focus(); return responder({ hipoteses: [t], seg: 0, escrito: true }); }
    if (a === 'taxa') { SB.taxa = SB.taxa === 1 ? .75 : 1; return pintar(); }
    if (a === 'oculto') { SB.oculto = !SB.oculto; return pintar(); }
    if (a === 'minha') { if (SB.som) SB.som.pause(); SB.som = new Audio(SB.minha); SB.som.play().catch(() => toast('Não consegui tocar a gravação.')); return; }
    if (a === 'segue') {
      cancelarMic(); pararVideo(); largarVoz(); SB.i++; SB.res = SB.pal = null; SB.tocou = false; pintar();
      if (SB.i < SB.ts.length) { if (SB.pronto) ouvir(); return; }
      const h = $('#sb-fim'); h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); return anunciar(h.textContent);
    }
    if (a === 'denovo') { Object.assign(SB, { i: 0, res: null, pal: null, oculto: true, tocou: false, ditas: new Map() }); pintar(); if (SB.pronto) ouvir(); }
  }
  document.addEventListener('change', e => { if (e.target.id === 'sb-aula') location.hash = `sombra-${e.target.value}`; });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'sb-texto') { e.preventDefault(); acao('sb-enviar'); } });
  return { render, acao, sair };
};
