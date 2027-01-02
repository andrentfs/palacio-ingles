/* Palácio do Inglês — "Estudar agora" (ADR 0041): o começo, a barra da sessão e a tela final.
   As regras ficam em assets/core/estudo.js. Aqui nada é corrigido nem agendado: a barra passa por cima das telas que já existem,
   lê o estado para saber se a etapa terminou e leva à próxima só quando a pessoa toca.
   O app.js chama criar(ctx) uma vez e repassa os cliques com data-act="es-…". */
(window.Palacio = window.Palacio || {}).telaEstudar = function criar(ctx) {
  const { $, esc, toast, anunciar } = ctx, E = window.Palacio.estudo, F = window.Palacio.fala;
  const ST = () => ctx.estado(), agora = () => new Date().toISOString();
  const s = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const svg = d => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const OK = svg('<path d="m5 13 4.5 4.5L19 7"/>'), X = svg('<path d="M6 6l12 12M18 6 6 18"/>');
  let RES = null, minutos = null;            // o resumo da sessão que acabou de terminar; o tempo escolhido na tela

  /* ---------- montar ---------- */
  function dados(min) {
    const a = ctx.atividades(), aulas = ctx.proximasAulas(), d = FL().dados(), agr = agora();
    return { foco: a.foco, minutos: min, revisar: a.revisar, palavras: a.palavras.disponiveis, erros: a.erros, aulas, frases: d ? F.sessao(ST(), FL().todasFrases(), agr).length : 0,
      conversa: d ? F.proximaConversa(ST(), d.conversas).id : null, passeio: ctx.passos(), vida: !!ctx.ultimaAula(), ia: ctx.conversaIa(), conectada: ctx.conectada() };
  }
  const FL = () => ctx.falar();
  /** Os tempos oferecidos e o marcado: com plano, um bloco dele; sem plano, o último usado. */
  function tempos(pl = ctx.plano()) {
    const o = pl ? E.doPlano(pl) : { opcoes: E.TEMPOS, sessao: null, falta: 0 }, ultimo = ST().estudo && E.valido(ST().estudo) ? ST().estudo.minutos : 0;
    const marcado = [minutos, o.sessao, ultimo, E.PADRAO].find(n => n && o.opcoes.includes(n)) || o.opcoes[0];
    return { ...o, marcado };
  }
  const falta = n => `${n === 1 || n === 60 ? 'Falta' : 'Faltam'} ${ctx.dur(n)}`;
  /** O dia dentro do plano: quanto falta, quando o curso termina e o que muda se hoje não der. */
  function planoHTML(pl) {
    if (!pl) return '';
    const f = Math.max(0, pl.meta - pl.usado), fim = pl.fim && ctx.data(pl.fim), sem = pl.fimSemHoje && ctx.data(pl.fimSemHoje);
    const titulo = f ? `${falta(f)} do seu plano hoje` : pl.meta ? 'Você cumpriu o plano de hoje' : 'Hoje é dia de descanso no seu plano';
    return `<div class="est-dia"><b>${titulo}</b>
      ${pl.meta ? `<div class="est-barra" role="progressbar" aria-label="Plano de hoje, em minutos" aria-valuemin="0" aria-valuemax="${pl.meta}" aria-valuenow="${Math.min(pl.meta, pl.usado)}"><i style="transform:scaleX(${Math.min(1, pl.usado / pl.meta)})"></i></div>` : ''}
      <p class="small">${pl.faltou ? `Você ficou ${s(pl.faltou, 'dia', 'dias')} de estudo sem vir, e o plano já se refez. ` : ''}${fim ? `Previsão de terminar o curso: <strong>${fim}</strong>.` : ''}${f ? (sem && sem !== fim ? ` Se hoje não der, passa para ${sem}. Sem problema: o plano se refaz sozinho.` : ' Se hoje não der, sem problema: o plano se refaz sozinho.') : ''}</p></div>`;
  }
  /** A aula de que se fala no fim: a da sessão, se já terminou; senão, a última estudada. */
  function aulaDaVida(ss) { const e = ss && ss.etapas.filter(x => x.tipo === 'aula' && ctx.feita(x.aula)).at(-1); return e ? e.aula : ctx.ultimaAula(); }
  const conversaDe = id => { const d = FL().dados(); return d && d.conversas.find(c => c.id === id); };
  function titulo(e) {
    switch (e.tipo) {
      case 'revisar': return `Rever ${s(e.n, 'aula', 'aulas')}`;
      case 'palavras': return `Rever ${s(e.n, 'palavra', 'palavras')}`;
      case 'treino': return `Refazer ${s(e.n, 'erro', 'erros')}`;
      case 'aula': return `Aula ${e.aula}: ${ctx.aula(e.aula).titulo}`;
      case 'conversa': { const c = conversaDe(e.conversa); return c ? `Conversa: ${c.titulo}` : 'Uma conversa'; }
      case 'frases': return `${e.n} frases de memória`;
      case 'vida': return 'Falar da sua vida';
      case 'conectada': return `Fala conectada: ${ctx.licao(e.lic).titulo}`;
      case 'ia': return 'Conversar com a IA';
      default: return 'Passeio pelo cômodo';
    }
  }
  function destino(ss, e) {
    return e.tipo === 'aula' ? `aula-${e.aula}` : e.tipo === 'conectada' ? `conectada-${e.lic}` : e.tipo === 'conversa' ? `falar-conversa-${e.conversa}` : e.tipo === 'vida' ? `falar-minuto-aula-${aulaDaVida(ss)}`
      : { revisar: 'revisar', palavras: 'palavras-treino', treino: 'treino', frases: 'falar-frases', passeio: 'passeio', ia: 'conversar-ia' }[e.tipo];
  }
  /** As telas que contam como estar na etapa (a sombra faz parte da aula). */
  function naEtapa(ss, e, h = hash()) {
    if (e.tipo === 'aula') return h === `aula-${e.aula}` || h === `sombra-${e.aula}`;
    if (e.tipo === 'conversa') return /^falar-conversa-/.test(h);
    if (e.tipo === 'vida') return /^falar-minuto/.test(h);
    if (e.tipo === 'passeio') return /^passeio/.test(h);
    return h === destino(ss, e);
  }
  const hash = () => location.hash.replace('#', '');
  /** Acabou o que havia para fazer (a fila era menor do que o previsto). */
  function esgotou(e) {
    if (e.tipo === 'revisar') return !ST().revisaoAtual && !ctx.atividades().revisar;
    if (e.tipo === 'palavras') return !ctx.atividades().palavras.disponiveis;
    if (e.tipo === 'treino') return !ctx.atividades().erros;
    if (e.tipo === 'frases') return !!FL().dados() && !F.sessao(ST(), FL().todasFrases(), agora()).length;
    return false;
  }
  function andamento(ss, e) {
    const p = E.progresso(ST(), ss, e), ok = p.ok || esgotou(e), tarde = !ok && e.seg >= e.min * 60;
    const falta = p.meta - p.feito;
    const txt = ok ? 'Feito' : tarde ? (['aula', 'conectada'].includes(e.tipo) ? 'O tempo desta etapa acabou. A aula fica guardada onde você parou.' : 'O tempo desta etapa acabou. Termine ou siga em frente.')
      : e.tipo === 'aula' ? (e.continua ? 'Vá até onde der, ela continua depois' : 'Até o passo 4, Falar') : p.meta > 1 && p.feito ? `${falta === 1 ? 'Falta' : 'Faltam'} ${falta}` : `Uns ${s(e.min, 'minuto', 'minutos')}`;
    return { ...p, ok, tarde, txt };
  }

  /* ---------- começo (página do palácio e Meu plano) ---------- */
  let reforco = null;
  function proposta(T) {
    const d = dados(T), base = E.montar(d), alternativa = E.reforcar(base, d.erros);
    const usar = !!alternativa && (reforco ?? !!d.foco);
    return { etapas: usar ? alternativa : base, alternativa, usar, d };
  }
  function motivos(etapas, alternativa, usar) {
    const velocidade = String(ST().plano?.config.velocidade || 1).replace('.', ',');
    const razoes = {
      revisar: 'Sua revisão espaçada tem aulas para retomar.',
      palavras: 'Há palavras salvas disponíveis para praticar.',
      treino: 'Há erros ou recuperações pendentes nos exercícios do app.',
      aula: 'Próxima aula da trilha, com o tempo restante estimado a ' + velocidade + '×.',
      conectada: 'O ponto alcançado no curso liberou esta lição de escuta.',
      conversa: 'Pratique a próxima situação da sua trilha de conversa.',
      frases: 'Há frases para recordar sem o modelo.',
      vida: 'Use uma aula estudada para falar da sua rotina.',
      passeio: 'Recorde as aulas pelos objetos do seu palácio.',
      ia: 'Você ativou a conversa no plano. A duração considera o tempo disponível e as conversas feitas.' +
        (window.Palacio.conversaIa.dificil(ST()) ? ' As três avaliações externas mais recentes sugerem dificuldade. Isso pode encurtar a conversa.' : '')
    };
    const treino = alternativa?.find(e => e.tipo === 'treino');
    return `<details id="es-motivos"><summary>Por que estas atividades?</summary>
      ${etapas.map(e => `<p><b>${esc(titulo(e))}</b> · ${esc(razoes[e.tipo])}</p>`).join('')}
      ${treino ? `<p>Você pode reservar ${treino.min} min da última aula para praticar erros, mantendo a duração da sessão.</p>
        <button class="btn ghost" data-act="es-reforco">${usar ? 'Restaurar distribuição' : 'Reservar tempo para erros'}</button>` : ''}
    </details>`;
  }
  function inicioHTML(palacio = false, aberto = true) {
    const ss = E.atual(ST(), ctx.hoje()), pl = ctx.plano();
    if (ss) {
      const e = ss.etapas[ss.i];
      return `<div class="est" id="est">${planoHTML(pl)}<h2>Sua sessão está aberta</h2><p>Etapa ${ss.i + 1} de ${ss.etapas.length}: ${esc(titulo(e))}</p>
        <div class="row"><button class="btn honey" data-act="es-voltar">Continuar a sessão</button><button class="btn ghost" data-act="es-fim">Encerrar</button></div></div>`;
    }
    const op = tempos(pl), T = op.marcado, { etapas, alternativa, usar, d } = proposta(T), total = etapas.reduce((n, e) => n + e.min, 0);
    const foco = d.foco;
    const motivo = foco ? `<aside class="es-foco"><b>Pratique ${esc(foco.nome)}</b>
      <p>${foco.refs.length} questões com erro nos últimos 30 dias ainda estão pendentes.</p>
      ${etapas.some(e => e.tipo === 'treino') ? 'O treino começa por esse tema.' : '<a href="#treino">Praticar separadamente</a>'}
      ${alternativa ? `<p>${usar ? 'Reservei' : 'Você pode reservar'} ${alternativa.find(x=>x.tipo==='treino').min} min da última aula, sem aumentar a sessão.</p>
        <button class="btn ghost" data-act="es-reforco">${usar ? 'Manter a aula inteira' : 'Incluir reforço'}</button>` : ''}</aside>` : '';
    const porque = motivos(etapas, foco ? null : alternativa, usar);
    const controles = `<div class="est-tempos" role="group" aria-label="Quanto tempo você tem agora?">${op.opcoes.map(m => `<button data-act="es-min" data-m="${m}" aria-pressed="${m === T}">${m} min${m === op.sessao ? '<small>do plano</small>' : ''}</button>`).join('')}</div>
      <button class="btn honey est-ir" data-act="es-ir">Estudar agora</button>`;
    const lista = `<ol class="est-plano" aria-label="O que vem nesta sessão, cerca de ${total} minutos">${etapas.map(e => `<li><span>${esc(titulo(e))}</span><i>${e.min} min</i></li>`).join('')}</ol>`;
    if (palacio) return `<div class="est" id="est">
      <div class="hoje-escolha"><h2>Sua sessão</h2>${planoHTML(pl)}${controles}${avisoCopia(5)}</div>
      <details class="hoje-etapas" ${aberto ? 'open' : ''}><summary>Atividades da sessão</summary>
        ${motivo}${lista}${porque}</details></div>`;
    return `<div class="est" id="est">${planoHTML(pl)}${controles}${motivo}${lista}${porque}${avisoCopia(5)}</div>`;
  }
  /** Atualiza a proposta sem reabrir uma lista que a pessoa recolheu. */
  function repintar() {
    const x = $('#est');
    if (x) x.outerHTML = inicioHTML(!!x.closest('.hoje-sessao'), x.querySelector('.hoje-etapas')?.open);
  }
  function preparar() { if (!FL().dados()) FL().carregar().then(() => { repintar(); atualizar(); }, () => {}); }

  function avisoCopia(minimo = 1) {
    if (ctx.concluidas() < minimo || !E.pedeCopia(ST(), agora())) return '';
    const c = ST().estudo && ST().estudo.copia, dias = c && Math.floor((Date.now() - Date.parse(c)) / 864e5);
    return `<p class="est-copia small">${c ? `Sua última cópia do progresso tem ${s(dias, 'dia', 'dias')}.` : 'Seu progresso só existe neste navegador.'} <button class="fl-link" data-act="es-copia">Baixar cópia</button></p>`;
  }

  /* ---------- barra ---------- */
  const SEM_BARRA = /^(|palacio|plano|dia-\d+|estudo-fim)$/;
  let pintada = '', dita = '';
  function atualizar() {
    const ss = E.atual(ST(), ctx.hoje()), b = $('#guia'); if (!b) return;
    const mostra = !!ss && !SEM_BARRA.test(hash());
    b.hidden = !mostra; document.body.classList.toggle('com-guia', mostra);
    if (!mostra) { pintada = ''; b.replaceChildren(); return; }
    const e = ss.etapas[ss.i], a = andamento(ss, e), aqui = naEtapa(ss, e), ultima = ss.i === ss.etapas.length - 1;
    const prox = ultima ? null : ss.etapas[ss.i + 1], chave = `${ss.inicio}|${ss.i}|${a.ok}|${a.tarde}|${a.txt}|${aqui}|${!!FL().dados()}`;
    if (chave === pintada) return; pintada = chave;
    const adiante = a.ok || a.tarde, foco = document.activeElement && b.contains(document.activeElement) && document.activeElement.dataset.act;
    b.innerHTML = `<div class="guia-in"><ol class="guia-passos" aria-hidden="true">${ss.etapas.map((x, i) => `<li class="${i < ss.i ? (andamento(ss, x).ok ? 'ok' : 'pulou') : i === ss.i ? (a.ok ? 'ok on' : 'on') : ''}"></li>`).join('')}</ol>
      <div class="guia-tx"><b>${a.ok ? OK : ''}<span>${esc(titulo(e))}</span></b><span class="small">${ss.i + 1} de ${ss.etapas.length} · ${esc(aqui || a.ok ? a.txt : 'Você saiu desta etapa')}</span></div>
      <div class="guia-ac">${!aqui && !a.ok ? '<button class="btn honey" data-act="es-voltar">Voltar</button>' : ''}<button class="btn ${adiante ? 'honey' : 'ghost'}${!aqui && !a.ok ? ' guia-extra' : ''}" data-act="es-prox"${prox ? ` title="Próxima: ${esc(titulo(prox))}"` : ''}>${ultima ? 'Terminar' : adiante ? 'Próxima' : '<span>Pular<span class="guia-longo"> etapa</span></span>'}</button>
      <button class="guia-x" data-act="es-fim" aria-label="Encerrar a sessão" title="Encerrar a sessão">${X}</button></div></div>`;
    if (foco) { const f = b.querySelector(`[data-act="${foco}"]`); if (f) f.focus({ preventScroll: true }); }
    const aviso = a.ok ? `Etapa feita. ${prox ? `Próxima: ${titulo(prox)}.` : 'Foi a última.'}` : '';
    if (aviso && aviso !== dita) anunciar(aviso);
    dita = aviso;
  }

  /* ---------- andar ---------- */
  function ir(h) { if (hash() === h) ctx.redesenhar(); else location.hash = h; }
  function comecar() {
    const T = tempos().marcado, { etapas } = proposta(T);
    if (!etapas.length) return toast('Nada para estudar agora. Escolha uma aula no palácio.');
    if (ST().estudo && ST().estudo.atual) E.encerrar(ST(), ctx.hoje());          // a de ontem, que ficou aberta
    const ss = E.comecar(ST(), T, etapas, ctx.hoje(), agora()); RES = null; minutos = null; reforco = null; ctx.gravar();
    anunciar(`Sessão de ${T} minutos, ${s(etapas.length, 'etapa', 'etapas')}. Primeira: ${titulo(etapas[0])}.`);
    ir(destino(ss, etapas[0]));
  }
  function proxima() {
    const ss = E.atual(ST(), ctx.hoje()); if (!ss) return atualizar();
    if (ss.i >= ss.etapas.length - 1) return terminar();
    ss.i++;
    // nada mais nesta etapa (feita antes da hora, por fora): passa adiante
    while (ss.i < ss.etapas.length - 1 && E.progresso(ST(), ss, ss.etapas[ss.i]).ok) ss.i++;
    ctx.gravar(); ir(destino(ss, ss.etapas[ss.i]));
  }
  function terminar() {
    const ss = E.atual(ST(), ctx.hoje()); if (!ss) return ir('palacio');
    const cartoes = [...new Set(ST().fsrs.revlog.filter(r => r.t >= ss.inicio).map(r => r.aula))], aulas = ss.etapas.filter(e => e.tipo === 'aula' && ctx.feita(e.aula)).map(e => e.aula);
    ss.etapas.forEach(e => { e.titulo = titulo(e); });
    RES = { ...E.encerrar(ST(), ctx.hoje()), cartoes, feitas: aulas, em: Date.now() }; ctx.gravar(); ir('estudo-fim');
  }

  /* ---------- fim ---------- */
  function fimHTML() {
    const r = RES, am = ctx.amanha(), nx = ctx.proximasAulas()[0], pl = ctx.plano(), op = tempos(pl), nota = [];
    for (const id of r.feitas) nota.push([`Aula ${id} concluída`, `${ctx.aula(id).movel}: ganhou cor no cômodo`]);
    if (r.aulas > r.feitas.length) nota.push([s(r.aulas - r.feitas.length, 'outra aula concluída', 'outras aulas concluídas'), '']);
    for (const id of r.cartoes.slice(0, 6)) nota.push([ctx.aula(id).titulo, ctx.volta(id)]);
    if (r.cartoes.length > 6) nota.push([`E mais ${s(r.cartoes.length - 6, 'aula revista', 'aulas revistas')}`, '']);
    if (r.palavras > 0) nota.push([s(r.palavras, 'palavra lembrada', 'palavras lembradas'), 'cada uma volta no seu dia']);
    if (r.falas) nota.push([s(r.falas, 'fala em voz alta', 'falas em voz alta'), `${Math.min(F.META_DIA, F.doDia(ST(), ctx.hoje()).n)} de ${F.META_DIA} na meta de hoje`]);
    const ficou = r.etapas.filter(e => !e.ok), dia = ST().estudo.dias[ctx.hoje()] || { n: 0, min: 0 };
    const amanha = [am.revisar && s(am.revisar, 'aula para rever', 'aulas para rever'), am.palavras && s(am.palavras, 'palavra', 'palavras'), nx && `aula ${nx.id}, ${ctx.aula(nx.id).titulo}`].filter(Boolean);
    const hora = ST().estudo.lembrete || ctx.horaPadrao();
    return `<section class="band hero"><div class="wrap est-fim"><div><h1 id="es-fim">${r.fez ? (ficou.length ? 'Boa. Isso já conta' : 'Sessão completa') : 'Sessão encerrada'}</h1>
        <p class="lead">${r.fez ? `${s(Math.max(1, r.minutos), 'minuto', 'minutos')} de estudo${dia.n > 1 ? `, ${dia.min} hoje` : ''}.` : 'Nada foi registrado. Quando quiser, comece outra, nem que seja de 10 minutos.'}</p>
        ${nota.length ? `<h2>O que você treinou</h2><ul class="est-mudou">${nota.map(([a, b]) => `<li><b>${esc(a)}</b>${b ? `<span>${esc(b)}</span>` : ''}</li>`).join('')}</ul>` : ''}
        ${ficou.length && r.fez ? `<p class="muted">Ficou para depois: ${ficou.map(e => esc(e.titulo)).join('; ')}.</p>` : ''}
        <p><b>Amanhã:</b> ${amanha.length ? esc(amanha.join(' · ')) : 'um passeio pelo que você já aprendeu'}.</p>
        ${planoHTML(pl)}${r.fez && op.falta && pl.pausa ? `<p>Antes de continuar, faça uma pausa de ${pl.pausa} minutos.</p>` : ''}
        <div class="row"><a class="btn ${op.falta ? 'ghost' : 'honey'}" href="#palacio">Ver o palácio</a><button class="btn ${op.falta ? 'honey' : 'ghost'}" data-act="es-outra" data-m="${op.sessao || 10}">${op.falta ? `Próximo bloco: ${op.sessao} min` : 'Mais 10 minutos'}</button></div></div>
      <div class="est-lado">
        ${E.pedeCopia(ST(), agora()) ? `<div class="panel" id="es-copia"><h3>Guarde uma cópia</h3><p>Seu progresso só existe neste navegador. Se você limpar os dados ou trocar de aparelho, a cópia traz tudo de volta.</p><button class="btn" data-act="es-copia">Baixar cópia</button></div>` : ''}
        <div class="panel"><h3>Lembrete de estudo</h3><p>${ST().estudo.lembrete ? `Você criou um para ${ST().estudo.lembrete}. Para mudar, apague o antigo no calendário e crie outro.` : 'Um aviso por dia no calendário do seu celular ou computador.'}</p>
          <form id="es-lembrete" class="row"><label>Todo dia às <input type="time" name="hora" value="${hora}" required></label><button class="btn ghost">Pôr no calendário</button></form></div></div></div></section>`;
  }
  function renderFim() {
    if (!RES) { history.replaceState(null, '', '#palacio'); return ctx.redesenhar(); }
    ctx.app.innerHTML = fimHTML();
    $('#es-lembrete').onsubmit = e => {
      e.preventDefault(); const hora = e.target.elements.hora.value; if (!/^\d{2}:\d{2}$/.test(hora)) return;
      ctx.baixar('palacio-ingles-lembrete.ics', E.lembrete({ hora, minutos: E.de(ST()).minutos, url: location.href.split('#')[0], agora: agora() }), 'text/calendar');
      E.de(ST()).lembrete = hora; ctx.gravar(); toast('Abra o arquivo baixado para pôr no calendário.');
    };
    const h = $('#es-fim'); h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true });
  }

  function acao(act, b) {
    const a = act.slice(3);
    if (a === 'reforco') {
      reforco = !proposta(tempos().marcado).usar;
      repintar();
      if (b.closest('#es-motivos')) $('#es-motivos').open = true;
      $('[data-act="es-reforco"]')?.focus({ preventScroll: true });
      return anunciar('Distribuição atualizada para esta sessão.');
    }
    if (a === 'min') { reforco = null; minutos = +b.dataset.m; repintar(); const x = $(`[data-act="es-min"][data-m="${minutos}"]`); if (x) x.focus({ preventScroll: true }); return anunciar(`${minutos} minutos: ${proposta(minutos).etapas.map(titulo).join('; ')}.`); }
    if (a === 'ir') return comecar();
    if (a === 'outra') { if (RES) ctx.pausar(Math.round((Date.now() - RES.em) / 1000)); minutos = +b.dataset.m; return comecar(); }
    if (a === 'voltar') { const ss = E.atual(ST(), ctx.hoje()); return ss ? ir(destino(ss, ss.etapas[ss.i])) : ctx.redesenhar(); }
    if (a === 'prox') return proxima();
    if (a === 'fim') return terminar();
    if (a === 'copia') { ctx.baixarCopia(); const p = b.closest('.panel,.est-copia'); if (p) p.innerHTML = '<p role="status">Cópia baixada. Guarde o arquivo em um lugar seu, como o Drive ou o e-mail.</p>'; }
  }

  /* Celular: com o teclado aberto a barra some, para não cobrir o campo. Ter o foco não basta: a revisão já abre com o campo focado. */
  const vv = window.visualViewport; let alta = vv ? vv.height : 0, larga = vv ? vv.width : 0;
  if (vv) vv.addEventListener('resize', () => { if (vv.width !== larga) { larga = vv.width; alta = 0; } alta = Math.max(alta, vv.height); document.body.classList.toggle('teclado', vv.height < alta - 150); });

  /* ---------- relógio: conta só o tempo na etapa, com alguém ali ---------- */
  let seg = 0;
  setInterval(() => {
    const ss = ST() && E.atual(ST(), ctx.hoje()); if (!ss) { if (!$('#guia').hidden) atualizar(); return; }
    if (!document.hidden && ctx.presente() && !SEM_BARRA.test(hash())) { const e = ss.etapas[ss.i]; if (naEtapa(ss, e)) { e.seg++; if (++seg % 15 === 0) ctx.gravarSilencioso(); } }
    atualizar();
  }, 1000);

  return { inicioHTML, preparar, atualizar, renderFim, acao, aulaDaVida };
};
