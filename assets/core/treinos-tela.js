/* Palácio do Inglês — treinos-tela: HTML do painel de hoje, do mapa da memória, das palavras, do treino dos erros,
   do nivelamento e das horas de escuta (ADRs 0032 a 0036). Funções puras: recebem um modelo e devolvem marcação.
   Quem desenha, escuta cliques e grava é o app.js. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'treinosTela', function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n1 = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const casca = (id, corpo) => `<section class="band"><div class="wrap"><div class="panel treino" id="${id}">${corpo}</div></div></section>`;
  const barra = (rotulo, i, n) => `<div class="pbar"><span><b>${esc(rotulo)} ${Math.min(i + 1, n)} de ${n}</b></span></div><div class="meter"><i style="width:${Math.round(i / n * 100)}%"></i></div>`;
  const svg = d => `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICONE = {
    revisar: svg('<path d="M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.2L3 16M3 21v-5h5"/>'),
    passeio: svg('<path d="M4 21V9l8-6 8 6v12M9 21v-6h6v6"/>'),
    palavras: svg('<path d="M4 5h10M9 3v2M12 5c0 4-4 8-8 9M6 9c1 3 4 5 7 6M13 21l4.5-10L22 21M14.6 17.5h5.8"/>'),
    erros: svg('<path d="M12 21a9 9 0 1 0-9-9M12 17a5 5 0 1 0-5-5M12 12l-9 9"/>'),
    ditado: svg('<path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z"/>'),
    falar: svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4"/>'),
    som: svg('<path d="M5 9v6h4l5 4V5L9 9zM17.5 8.5a5 5 0 0 1 0 7"/>'),
  };

  /** Cartões de atividade. itens: [{ id, href, icone, n, titulo, texto, quente }] */
  function atividadesHTML(itens, classe = '') {
    return itens.length ? `<div class="ativs ${classe}">${itens.map(a => `<a class="ativ${a.quente ? ' quente' : ''}" href="${a.href}"${a.id ? ` id="${a.id}"` : ''}>
      <span class="ativ-ic">${ICONE[a.icone]}</span><span class="ativ-tx"><b>${esc(a.titulo)}</b><span>${esc(a.texto)}</span></span>${a.n ? `<span class="ativ-n">${a.n}</span>` : ''}</a>`).join('')}</div>` : '';
  }

  /** Mapa da memória. ambientes: [{ n, nome, href, contagem, aulas: [{ id, titulo, nivel, nivelNome }] }] */
  function mapaHTML(ambientes, resumo) {
    const partes = c => [c.forte && n1(c.forte, 'bem guardada', 'bem guardadas'), c.firme && n1(c.firme, 'firme', 'firmes'), c.nova && n1(c.nova, 'nova', 'novas'), c.apagando && `${c.apagando} desbotando`].filter(Boolean).join(', ') || 'ainda sem cor';
    return `<section class="mapa" aria-labelledby="mapa-t"><h2 id="mapa-t">Mapa da sua memória</h2>
      <p class="muted">Cada quadrado é uma aula. ${esc(resumo)}</p>
      <div class="mapa-grade">${ambientes.map(a => `<div class="mapa-amb"><a class="mapa-nome" href="${a.href}"><b>${a.n}. ${esc(a.nome)}</b><span class="muted small">${esc(partes(a.contagem))}</span></a>
        <div class="mapa-qs">${a.aulas.map(l => `<a class="mq n-${l.nivel}" href="#aula-${l.id}" tabindex="-1" title="Aula ${l.id}: ${esc(l.titulo)} · ${esc(l.nivelNome)}" aria-label="Aula ${l.id}: ${esc(l.titulo)}, ${esc(l.nivelNome)}"></a>`).join('')}</div></div>`).join('')}</div>
      <p class="mapa-leg small muted" aria-hidden="true"><span class="mq n-vazia"></span> sem cor <span class="mq n-apagando"></span> desbotando <span class="mq n-nova"></span> tinta fresca <span class="mq n-firme"></span> firme <span class="mq n-forte"></span> bem guardada</p></section>`;
  }

  /* ---------- questão (treino dos erros e nivelamento) ---------- */
  /**
   * Corpo de uma questão do curso. m: { e, pre, dado, fim, usadas: [], ordem: [], pick: [], semVoz }
   * `pre` é o prefixo das ações ('tr' ou 'nv'); quem confere é o app.
   */
  function corpoHTML(m) {
    const { e, pre } = m, dis = m.fim ? 'disabled' : '', dado = m.dado == null ? '' : m.dado;
    if (['escolha', 'cena', 'parada'].includes(e.tipo)) {
      return `<div class="q">${esc(e.frase)}</div><div class="opts">${e.opcoes.map(o => `<button data-act="${pre}-opt" data-v="${esc(o)}" ${dis} class="${m.fim && dado === o ? 'sel' : ''} ${m.fim && m.mostrarCerta !== false && o === e.resposta ? 'right' : ''}">${esc(o)}</button>`).join('')}</div>`;
    }
    if (e.tipo === 'lacuna') { const [x, y] = e.frase.split('___'); return `<div class="q">${esc(x)}<input type="text" id="ans" aria-label="Resposta" autocomplete="off" autocapitalize="off" spellcheck="false" ${dis} value="${esc(dado)}" style="width:170px;margin:0 6px">${esc(y)} <span class="muted small">(${esc(e.dica)})</span></div>`; }
    if (e.tipo === 'ordem') {
      return `<div class="build" aria-label="Sua frase">${m.pick.map((k, i) => `<button data-act="${pre}-unpick" data-pos="${i}" ${dis}>${esc(e.palavras[k])}</button>`).join('') || '<span class="muted small" style="padding:8px">Toque nas palavras abaixo, na ordem certa.</span>'}</div>
        <div class="words">${m.ordem.filter(k => !m.pick.includes(k)).map(k => `<button data-act="${pre}-pick" data-k="${k}" ${dis}>${esc(e.palavras[k])}</button>`).join('')}</div>`;
    }
    if (e.tipo === 'erro') return `<div class="q">Corrija a frase:</div><p class="wrongs">${esc(e.frase)}</p><textarea id="ans" class="wide grow" rows="1" aria-label="Frase corrigida" autocomplete="off" autocapitalize="off" spellcheck="false" ${dis}>${esc(dado || e.frase)}</textarea>`;
    if (e.tipo === 'traduzir') return `<div class="q">“${esc(e.pt)}”</div><textarea id="ans" class="wide grow" rows="1" aria-label="${e.reconstruir ? 'Frase completa' : 'Tradução em inglês'}" placeholder="${e.reconstruir ? 'Escreva a frase completa…' : 'Escreva em inglês…'}" autocomplete="off" autocapitalize="off" spellcheck="false" ${dis}>${esc(dado)}</textarea>`;
    return `<div class="row" style="margin-top:0"><button class="btn ghost" data-act="say" data-text="${esc(e.en)}">${ICONE.som} Ouvir a frase</button><button class="btn ghost" data-act="say-slow" data-text="${esc(e.en)}">Ouvir devagar</button></div>
      <input type="text" id="ans" class="wide" aria-label="O que você ouviu" placeholder="Escreva o que ouviu…" autocomplete="off" spellcheck="false" ${dis} value="${esc(dado)}" style="margin-top:10px">`;
  }
  const PRECISA_VERIFICAR = ['lacuna', 'ordem', 'erro', 'traduzir', 'ditado'];

  /** Botão que troca de lugar com um player pequeno e visível: a frase dita na aula. */
  const clipeHTML = (dados, rotulo = 'Ouvir na voz do professor') => `<div class="clipe" data-clipe><button class="btn ghost small" data-act="clipe" ${Object.entries(dados).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}>${ICONE.som} ${esc(rotulo)}</button></div>`;

  /** O trecho aberto: o player e, no lugar dele quando para, a frase com "Repetir". */
  const clipeTelaHTML = en => `<div class="clipe-video"><div class="clipe-player"><div id="clipe-yt"></div></div>
    <div class="clipe-fim">${en ? `<p lang="en">“${esc(en.replace(/^["“”\s]+|["“”\s]+$/g, ''))}”</p>` : ''}<div class="row"><button class="btn honey" data-act="clipe-repetir" data-taxa="1">${svg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/>')} Repetir</button><button class="btn ghost" data-act="clipe-repetir" data-taxa="0.75">Devagar</button></div></div></div>`;
  /** A frase certa lida pelo navegador, quando o professor não a diz na aula. */
  const fraseHTML = en => `<div class="clipe" data-clipe><button class="btn ghost small" data-act="say" data-text="${esc(en)}">${ICONE.som} Ouvir a frase</button></div>`;

  /** Treino dos erros. m: { i, n, tipoNome, aula:{id,titulo}, corpo, fim, ok, certa, explica, diffHTML, contestavel, clipe, ultima } */
  function treinoHTML(m) {
    return casca('treino', `${barra('Treino ·', m.i, m.n)}
      <div class="ex"><div class="exhead"><div class="extag rev">${esc(m.tipoNome)} · aula ${m.aula.id}: ${esc(m.aula.titulo)}</div></div>
      ${m.recuperacao != null ? `<p class="small muted">Recuperação · ${m.recuperacao}/3 dias. ${m.recuperacao === 3 ? 'Você acertou a nova frase e concluiu este treino.' : 'Vale a primeira resposta do dia, sem ajuda. Um erro reinicia a sequência.'}</p>` : ''}
      ${m.corpo}
      ${m.fim ? `<div class="fb ${m.ok ? 'ok' : 'no'}" id="tr-fb" tabindex="-1">${m.ok ? '<b>Correto!</b>' : `<b>Ainda não.</b> Resposta: <b>${esc(m.certa)}</b>${/[.?!]$/.test(m.certa) ? '' : '.'}`} ${esc(m.explica)}${m.diffHTML ? `<div class="small" style="margin-top:4px">${m.diffHTML}</div>` : ''}${!m.ok ? '<div class="small" style="margin-top:6px">Ela volta no fim deste treino.</div>' : ''}</div>
        ${m.contestavel ? '<button class="btn ghost small" data-act="tr-contest" style="margin-top:8px">Minha resposta também estava certa</button>' : ''}${m.clipe || ''}` : ''}
      <div class="row">${m.fim ? `<button class="btn honey" data-act="tr-next" id="nextbtn">${m.ultima ? 'Ver resultado' : 'Próxima →'}</button>` : m.verificar ? '<button class="btn" data-act="tr-check">Verificar</button>' : ''}</div></div>`);
  }
  function treinoFimHTML(m) {
    return casca('treino', `<h2 id="tr-fim" tabindex="-1">${m.primeira === m.base && !m.aguardando ? 'Todos corrigidos' : 'Treino concluído'}</h2>
      <p>De primeira, você acertou <b>${m.primeira} de ${m.base}</b>. ${m.resta ? `Ainda ${m.resta === 1 ? 'há 1 erro' : `há ${m.resta} erros`} para treinar.` : m.aguardando ? 'Treino de hoje concluído.' : 'Nenhum erro pendente.'}</p>
      ${m.aguardando ? '<p>Volte amanhã para continuar a recuperação em três dias diferentes.</p>' : ''}
      ${m.rever.length ? `<p>Para rever com calma:</p><ul class="regra">${m.rever.map(a => `<li><a href="#aula-${a.id}">Aula ${a.id}: ${esc(a.titulo)}</a></li>`).join('')}</ul>` : ''}
      <div class="row">${m.resta ? '<button class="btn honey" data-act="tr-de-novo">Treinar mais</button>' : ''}<a class="btn ${m.resta ? 'ghost' : 'honey'}" href="#revisao">Voltar à revisão</a></div>`);
  }
  const treinoVazioHTML = () => casca('treino', '<h2>Nenhum erro para treinar</h2><p>O que você errar nas aulas e nas revisões aparece aqui, até você acertar.</p><div class="row"><a class="btn honey" href="#revisao">Voltar à revisão</a></div>');

  /* ---------- palavras ---------- */
  const comDestaque = (i, lac) => (lac ? `${esc(lac.antes)}<mark>${esc(i.en.slice(lac.antes.length, i.en.length - lac.depois.length))}</mark>${esc(lac.depois)}` : esc(i.en));
  /** Lista das palavras guardadas. m: { resumo, quando, itens: [{ base, i, lacuna, situacao }] } */
  function palavrasHTML(m) {
    const r = m.resumo;
    const topo = `<section class="band hero"><div class="wrap"><div class="kicker">Suas palavras</div>
      <h1>${r.total ? n1(r.total, 'palavra guardada', 'palavras guardadas') : 'Guarde palavras enquanto assiste'}</h1>
      <p class="lead">${r.total ? 'Cada uma volta na data certa, dentro da frase em que o professor a disse.' : 'Toque em qualquer palavra da legenda ou dos exemplos para ver a tradução. Se quiser aprendê-la, guarde.'}</p>
      <div class="row">${r.disponiveis ? `<a class="btn honey" href="#palavras-treino">Revisar ${n1(r.disponiveis, 'palavra', 'palavras')}</a>` : ''}
        ${r.total ? `<a class="btn ${r.disponiveis ? 'ghost' : 'honey'}" href="#palavras-livre">Treino livre</a>` : '<a class="btn honey" href="#palacio">Ir para as aulas</a>'}</div>
      ${!r.disponiveis && r.total ? `<p class="small muted">${r.amanha ? `${n1(r.amanha, 'palavra nova entra', 'palavras novas entram')} amanhã.` : ''} ${m.quando ? `Próxima revisão: ${esc(m.quando)}.` : ''}</p>` : ''}</div></section>`;
    if (!r.total) return topo;
    return `${topo}<section class="band"><div class="wrap"><ul class="palavras">${m.itens.map(({ base, i, lacuna, situacao }) => `<li class="palavra" data-base="${esc(base)}">
      <div class="palavra-topo"><button class="icon" data-act="say" data-text="${esc(base)}" aria-label="Ouvir ${esc(base)}">${ICONE.som}</button><div><b lang="en">${esc(base)}</b><span>${esc(i.pt)}</span></div><span class="small muted">${esc(situacao)}</span></div>
      ${i.en ? `<p lang="en">${comDestaque(i, lacuna)}</p>` : ''}${i.enPt ? `<p class="small muted">${esc(i.enPt)}</p>` : ''}
      <div class="row">${i.vid ? clipeHTML({ vid: i.vid, ini: i.ini, fim: i.fim }, 'Ouvir no vídeo') : ''}${i.aula ? `<a class="small" href="#aula-${i.aula}">Aula ${i.aula}</a>` : ''}<button class="link small" data-act="pv-remover" data-k="${esc(base)}">Remover</button></div></li>`).join('')}</ul></div></section>`;
  }
  /** Cartão de palavra. m: { i, n, livre, item, base, lacuna, fase: 'pergunta'|'fim', erros, dado, res, ajuda, quando, dicaLetra } */
  function palavraCartaoHTML(m) {
    const it = m.item, l = m.lacuna, fim = m.fase === 'fim';
    const campo = `<input type="text" id="ans" aria-label="Palavra que falta" autocomplete="off" autocapitalize="off" spellcheck="false" ${fim ? 'disabled' : ''} value="${esc(m.dado || '')}" placeholder="${m.dicaLetra ? esc(it.forma[0]) + '…' : ''}">`;
    const frase = l ? `${esc(l.antes)}${campo}${esc(l.depois)}` : campo;
    return casca('palavras-treino', `${barra(m.livre ? 'Treino livre ·' : 'Palavras ·', m.i, m.n)}
      <p class="pv-pt"><b>${esc(it.pt)}</b></p>
      <div class="q pv-frase" lang="en">${frase}</div>
      ${it.enPt ? `<p class="muted">${esc(it.enPt)}</p>` : ''}
      ${!fim && m.erros ? `<div class="fb no" id="pv-aviso" role="status">${m.res === 'quase' ? '<b>Quase.</b> É essa palavra, mas em outra forma.' : `<b>Ainda não.</b> Ela começa com “${esc(it.forma[0])}”.`} Tente mais uma vez.</div>` : ''}
      ${fim ? `<div class="fb ${m.res === 'certa' ? 'ok' : 'no'}" id="pv-fb" tabindex="-1">${m.res === 'certa' ? '<b>Isso!</b>' : `<b>Era</b> <b lang="en">${esc(it.forma)}</b>.`} ${it.forma !== m.base ? `Forma base: <b lang="en">${esc(m.base)}</b>. ` : ''}${m.quando ? `Volta ${esc(m.quando)}.` : ''}</div>` : ''}
      ${it.vid ? clipeHTML({ vid: it.vid, ini: it.ini, fim: it.fim, ...(fim ? {} : { ajuda: '1' }) }, fim ? 'Ouvir no vídeo' : 'Ouvir no vídeo (conta como ajuda)') : ''}
      <div class="row">${fim ? `<button class="btn honey" data-act="pv-next" id="nextbtn">${m.i + 1 >= m.n ? 'Concluir' : 'Próxima →'}</button>` : '<button class="btn" data-act="pv-check">Verificar</button><button class="btn ghost" data-act="pv-desistir">Não lembro</button>'}</div>`);
  }
  function palavrasFimHTML(m) {
    return casca('palavras-treino', `<h2 id="pv-fim" tabindex="-1">${m.certas === m.n ? 'Todas certas' : 'Rodada concluída'}</h2><p>Você lembrou <b>${m.certas} de ${m.n}</b>${m.livre ? '. O treino livre não muda a data das revisões.' : '. As que faltaram voltam antes.'}</p>
      <div class="row"><a class="btn honey" href="#palavras">Ver minhas palavras</a><a class="btn ghost" href="#revisao">Voltar à revisão</a></div>`);
  }

  /** Cartão da palavra tocada na legenda. m: { palavra, achado, guardada, en, enPt, buscaURL } */
  function consultaHTML(m) {
    const a = m.achado;
    return `<div class="consulta-topo"><button class="icon" data-act="say" data-text="${esc(a ? a.forma : m.palavra)}" aria-label="Ouvir a palavra">${ICONE.som}</button>
      <div><b lang="en">${esc(m.palavra)}</b>${a && a.base !== a.forma ? `<span class="small muted">forma de <b lang="en">${esc(a.base)}</b></span>` : ''}</div>
      <button class="consulta-x" data-act="cx-fechar" aria-label="Fechar">×</button></div>
      <p class="consulta-pt">${a ? esc(a.traducao) : 'Não tenho a tradução desta palavra. Veja a frase inteira:'}</p>
      ${!a && m.enPt ? `<p class="small">${esc(m.enPt)}</p>` : ''}
      ${a ? (m.guardada ? '<p class="small consulta-ok" role="status">✓ Guardada nas suas palavras</p>' : '<button class="btn honey small" data-act="cx-guardar" id="cx-guardar">Guardar para revisar</button>') : ''}`;
  }

  /* ---------- nivelamento ---------- */
  const nivelInicioHTML = () => casca('nivelamento', `<h2>Por onde começar?</h2>
      <p>Responda poucas perguntas e veja em qual cômodo entrar. Leva uns 5 minutos. Não é prova e não dá nota: serve só para não repetir o que você já sabe.</p>
      <div class="nv-ops"><a class="nv-op" href="#aula-1"><b>Nunca estudei</b><span>Começo da aula 1, sem teste.</span></a>
        <button class="nv-op" data-act="nv-iniciar" data-v="pouco"><b>Sei um pouco</b><span>Reconheço frases simples.</span></button>
        <button class="nv-op" data-act="nv-iniciar" data-v="bastante"><b>Me viro bem</b><span>Entendo textos e conversas.</span></button></div>`);
  function nivelPerguntaHTML(m) {
    return casca('nivelamento', `<div class="pbar"><span><b>Pergunta ${m.i}</b></span><span class="small muted">Cômodo ${m.ambiente} de 8</span></div>
      <div class="ex">${m.corpo}<div class="row"><button class="btn ghost" data-act="nv-opt" data-v="">Não sei</button></div></div>`);
  }
  /** m: { env:{n,nome,foco}, dia, aula, salaHTML, reforcar:[{id,titulo}], atual } */
  function nivelFimHTML(m) {
    return casca('nivelamento', `<div class="nv-fim"><div>${m.salaHTML}</div><div>
      <div class="kicker">Seu ponto de partida</div><h2 id="nv-fim" tabindex="-1">${m.env.n}. ${esc(m.env.nome)}</h2>
      <p>${esc(m.env.foco)}.</p>
      ${m.reforcar.length ? `<p class="small">Antes, vale rever: ${m.reforcar.map(a => `<a href="#aula-${a.id}">${esc(a.titulo)}</a>`).join(', ')}.</p>` : ''}
      <p class="small muted">As aulas anteriores continuam abertas e ficam para o fim do percurso.</p>
      <div class="row"><button class="btn honey" data-act="nv-usar" data-aula="${m.aula}">Começar pelo Dia ${m.dia}</button><button class="btn ghost" data-act="nv-usar" data-aula="1">Prefiro começar do início</button></div></div></div>`);
  }

  /* ---------- horas de escuta ---------- */
  function escutaHTML(r, T) {
    return `<div class="panel escuta" id="escuta"><h2>Inglês ouvido</h2>
      <div class="escuta-num"><strong>${esc(T(r.total))}</strong><span class="muted">${esc(T(r.semana))} nos últimos 7 dias</span></div>
      ${r.proximo ? `<div class="meter" role="progressbar" aria-label="Até ${r.proximo} horas" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(r.fracao * 100)}"><i style="width:${Math.round(r.fracao * 100)}%"></i></div><p class="small muted">Faltam ${esc(T(r.falta))} para ${r.proximo} ${r.proximo === 1 ? 'hora' : 'horas'}. Conta só com o vídeo tocando.</p>` : ''}
      <form id="escuta-form" class="row"><label for="escuta-min">Ouvi fora daqui</label><input id="escuta-min" name="min" type="number" inputmode="numeric" min="1" max="600" step="1" placeholder="min" required><button class="btn ghost small">Somar minutos</button></form></div>`;
  }

  return { esc, ICONE, atividadesHTML, mapaHTML, corpoHTML, PRECISA_VERIFICAR, clipeHTML, clipeTelaHTML, fraseHTML, treinoHTML, treinoFimHTML, treinoVazioHTML, palavrasHTML, palavraCartaoHTML, palavrasFimHTML, consultaHTML, nivelInicioHTML, nivelPerguntaHTML, nivelFimHTML, escutaHTML };
});
