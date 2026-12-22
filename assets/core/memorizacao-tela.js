/* Palácio do Inglês — memorizacao-tela: HTML do Passeio pelo Palácio (ADR 0029) e do ditado com trechos
   do vídeo (ADR 0030). Funções puras: recebem um modelo e devolvem marcação. Quem desenha, escuta
   cliques e grava é o app.js. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'memorizacaoTela', function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const casca = (id, corpo) => `<section class="band"><div class="wrap"><div class="panel" id="${id}">${corpo}</div></div></section>`;
  const barra = (rotulo, i, n) => `<div class="pbar"><span><b>${esc(rotulo)} ${Math.min(i + 1, n)} de ${n}</b></span></div><div class="meter"><i style="width:${Math.round(i / n * 100)}%"></i></div>`;

  const MARCAS = [['errei', 1, 'Errei'], ['dificil', 2, 'Difícil'], ['bom', 3, 'Bom'], ['facil', 4, 'Fácil']];

  /**
   * Passo do Passeio. modelo: { i, n, pista:{formato,texto}, mostrado, aula:{id,titulo,ancoras,cena}, regraHTML, exemplos:[] }
   * Antes de "Mostrar" não aparece nada da aula (nem o título): só o lugar ou a âncora.
   */
  function passeioPassoHTML(m) {
    const lugar = m.pista.formato === 'lugar';
    const topo = lugar
      ? `<div class="kicker">Você está em: ${esc(m.pista.texto.split(' · ')[0])}</div><h2 id="ps-pista" tabindex="-1">${esc(m.pista.texto.split(' · ').slice(1).join(' · '))}</h2><p>O que você guardou aqui? Lembre a regra e um exemplo, em voz alta ou escrevendo. Só depois toque em <b>Mostrar</b>.</p>`
      : `<h2 id="ps-pista" tabindex="-1">Pista: ${esc(m.pista.texto)}</h2><p>De que aula é esta pista, e qual é a regra? Diga em voz alta ou escreva, e só depois toque em <b>Mostrar</b>.</p>`;
    const rascunho = `<label for="ps-rascunho" class="sr-only">Seu rascunho (não é salvo)</label>
      <textarea id="ps-rascunho" class="wide" rows="2" placeholder="Opcional: escreva o que lembrou. Este texto não é salvo." autocomplete="off" autocapitalize="off" spellcheck="false"${m.mostrado ? ' disabled' : ''}>${esc(m.rascunho || '')}</textarea>`;
    let corpo;
    if (!m.mostrado) {
      corpo = `${rascunho}<div class="row"><button class="btn honey" data-act="ps-mostrar" id="ps-mostrar">Mostrar</button>${m.podePista ? '<button class="btn ghost" data-act="ps-dica">Ver só os símbolos</button>' : ''}</div>`;
    } else {
      const a = m.aula;
      corpo = `${rascunho}
        <div class="panel" id="ps-resposta" tabindex="-1" style="margin-top:12px">
          <h3>Aula ${a.id}: ${esc(a.titulo)}</h3>
          ${m.minhaCena ? `<p class="mcena-t"><b>Sua cena:</b> ${esc(m.minhaCena)}</p>` : ''}
          <div class="chips">${(a.ancoras || []).map((x, i) => `<span class="chip">${(m.simbolos || [])[i] ? `<span class="chip-s" aria-hidden="true">${esc(m.simbolos[i])}</span> ` : ''}${esc(x)}</span>`).join('')}</div>
          <p>${esc(a.cena)}</p>
          ${m.regraHTML}
          <p class="small muted">${(m.exemplos || []).map(esc).join(' · ')}</p>
        </div>
        <p id="ps-como"><b>Como foi lembrar?</b> <span class="muted small">É sua própria avaliação: ela não muda a agenda das revisões.</span></p>
        <div class="verdict" role="group" aria-labelledby="ps-como">${MARCAS.map(([k, n, nome]) => `<button type="button" data-act="ps-marca" data-m="${n}" data-marca="${k}">${nome}</button>`).join('')}</div>`;
    }
    return casca('passeio', `${barra('Passeio · ponto', m.i, m.n)}<div class="palco-caixa">${m.palcoHTML || ''}</div><div class="palco-texto">${topo}${corpo}</div>`);
  }

  /** Fim do Passeio. modelo: { resumo:{errei,dificil,bom,facil,total}, rever:[{id,titulo}] } */
  function passeioFimHTML(m) {
    const r = m.resumo;
    const rever = m.rever.length ? `<p>Para reforçar:</p><ul class="regra">${m.rever.map(a => `<li><a href="#aula-${a.id}">Aula ${a.id}: ${esc(a.titulo)}</a></li>`).join('')}</ul>` : '';
    return casca('passeio', `<h2 id="ps-fim">Passeio concluído</h2>
      <p>Você passou por <b>${r.total}</b> ${r.total === 1 ? 'ponto' : 'pontos'}: ${r.errei} errei, ${r.dificil} difícil, ${r.bom} bom, ${r.facil} fácil.</p>
      ${rever}
      <div class="row"><a class="btn honey" href="#palacio">Voltar ao palácio</a><a class="btn ghost" href="#passeio" data-act="ps-de-novo">Passear de novo</a></div>`);
  }

  function passeioVazioHTML() {
    return casca('passeio', `<h2>Passeio pelo Palácio</h2>
      <p>Ainda não há aulas estudadas para percorrer. Conclua uma aula e volte aqui.</p>
      <div class="row"><a class="btn honey" href="#palacio">Voltar ao palácio</a></div>`);
  }

  /**
   * Passo do ditado. modelo: { i, n, fase:'ouvir'|'resultado', modo:'video'|'voz', pronto, ouvidas, maxOuvidas, velocidade, tocando,
   *   resposta, resultado:{ok,en,pt,diffHTML,aula}, erroPlayer }
   */
  function ditadoPassoHTML(m) {
    const ouvindo = m.fase === 'ouvir';
    const player = m.modo === 'video' ? `<div id="dv-player" class="dvplayer parado"><div class="dv-video"><div id="dv-yt"></div></div><div class="dv-capa" aria-hidden="true"><svg width="54" height="54" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z"/></svg></div></div>` : '';
    const controles = `<div id="dv-controles">${ditadoControlesHTML(m)}</div>`;
    let fim;
    if (ouvindo) {
      fim = `<label for="dv-resp" class="sr-only">O que você ouviu</label>
        <input type="text" id="dv-resp" class="wide" placeholder="Escreva o que ouviu…" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(m.resposta || '')}">
        <div class="row"><button class="btn honey" data-act="dv-conferir" id="dv-conferir">Conferir</button><button class="btn ghost" data-act="dv-desistir">Mostrar a frase</button></div>`;
    } else {
      const r = m.resultado;
      fim = `<div class="fb ${r.ok ? 'ok' : 'no'}" id="dv-res" tabindex="-1" role="status">${r.ok ? '<b>Certo!</b>' : '<b>Ainda não.</b>'} <b>${esc(r.en)}</b>${r.pt ? `<div class="small muted">${esc(r.pt)}</div>` : ''}${r.diffHTML ? `<div class="small" style="margin-top:4px">${r.diffHTML}</div>` : ''}</div>
        <div class="row"><button class="btn honey" data-act="dv-proximo" id="dv-proximo">${m.i + 1 >= m.n ? 'Concluir' : 'Próximo →'}</button></div>`;
    }
    return casca('ditado', `${barra('Ditado do professor ·', m.i, m.n)}
      <h2 id="dv-titulo">Ouça e escreva</h2>
      <p class="muted small">Um trecho curto da aula, na voz do professor. Você pode ouvir até ${m.maxOuvidas} vezes.</p>${m.parte && ouvindo && m.modo === 'video' ? `<p id="dv-parte">Aqui o professor fala um pouco mais. Escreva só <b>${m.parte.n} palavras</b>, a partir de <b lang="en">“${esc(m.parte.primeira)}”</b>.</p>` : ''}
      ${player}${controles}${fim}`);
  }


  /** Velocidade e botão de ouvir: atualizados sozinhos (sem recriar o player). */
  function ditadoControlesHTML(m) {
    const ouvindo = m.fase === 'ouvir';
    const velocidade = `<div class="row" role="group" aria-label="Velocidade">${[1, 0.75].map(v => `<button type="button" class="btn ghost small${m.velocidade === v ? ' sel' : ''}" data-act="dv-vel" data-v="${v}" aria-pressed="${m.velocidade === v}"${!ouvindo ? ' disabled' : ''}>${v === 1 ? 'Normal' : 'Devagar (0,75×)'}</button>`).join('')}</div>`;
    const ouvir = `<div class="row"><button class="btn" data-act="dv-ouvir" id="dv-ouvir"${!m.pronto || m.tocando || m.ouvidas >= m.maxOuvidas || !ouvindo ? ' disabled' : ''}>${m.tocando ? 'Tocando…' : m.ouvidas ? 'Ouvir de novo' : 'Ouvir o trecho'}</button>
      <span class="muted small" id="dv-contagem">${m.ouvidas} de ${m.maxOuvidas} vezes${m.modo === 'voz' ? ' · voz sintética (sem o vídeo)' : ''}</span></div>${m.erroPlayer ? `<p class="fb no" role="status">${esc(m.erroPlayer)}</p>` : ''}`;
    return velocidade + ouvir;
  }

  function ditadoFimHTML(m) {
    return casca('ditado', `<h2 id="dv-fim">Ditado concluído</h2>
      <p>Você acertou <b>${m.acertos} de ${m.total}</b>${m.acertos === m.total ? '. Perfeito!' : '. Os que você errou voltam primeiro na próxima vez.'}</p>
      <div class="row"><a class="btn honey" href="#palacio">Voltar ao palácio</a><a class="btn ghost" href="#ditado" data-act="dv-de-novo">Mais um ditado</a></div>`);
  }

  function ditadoVazioHTML(motivo) {
    const txt = motivo === 'carregando' ? 'Carregando os trechos…'
      : motivo === 'sem-som' ? 'Este navegador não tem voz em inglês e o vídeo não carregou, então o ditado não está disponível agora. Tente de novo com conexão.'
      : motivo === 'erro' ? 'Não consegui carregar os trechos do ditado agora. Verifique a conexão e tente de novo.'
      : 'Ainda não há trechos de ditado para as aulas que você estudou. Estude mais uma aula e volte aqui.';
    return casca('ditado', `<h2>Ditado do professor</h2><p role="status">${txt}</p><div class="row"><a class="btn honey" href="#palacio">Voltar ao palácio</a></div>`);
  }

  return { esc, passeioPassoHTML, passeioFimHTML, passeioVazioHTML, ditadoPassoHTML, ditadoControlesHTML, ditadoFimHTML, ditadoVazioHTML };
});
