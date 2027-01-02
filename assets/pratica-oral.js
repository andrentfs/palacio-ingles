window.Palacio.praticaOral = function ({ estado, gravar, pagina, dizer, calar, esc }) {
  const P = window.Palacio, dados = () => estado().imersao ||= P.imersao.vazio();
  const modo = () => estado().imersao?.modo || 'texto';
  const seletor = () => `<label>Imersão <select id="im-modo">
    ${[['traducao','Inglês e tradução'],['texto','Inglês com tradução opcional'],['audio','Primeiro o áudio']].map(([k,t]) =>
      `<option value="${k}" ${modo() === k ? 'selected' : ''}>${t}</option>`).join('')}
    </select></label>`;
  function ligar(mudar) {
    const sel = document.getElementById('im-modo');
    sel.onchange = () => { dados().modo = sel.value; gravar(); mudar(); document.getElementById('im-modo')?.focus(); };
  }
  function lista() {
    return [[P.historias,'Histórias com escolhas','historia'],[P.episodios,'Escuta avançada','episodio']].map(([itens,tipo,rota]) =>
      `<div class="fl-tit"><h2>${tipo}</h2></div><div class="fl-convs">${itens.map((x,i) =>
        `<a class="btn ghost" href="#falar-${rota}-${i+1}"><span lang="en">${esc(x.titulo)}</span></a>`).join('')}</div>`).join('');
  }
  const tela = (x,html) => pagina(`<a class="fl-voltar" href="#falar">← Falar</a>
    <div class="panel im-cena"><h1 lang="en" tabindex="-1">${esc(x.titulo)}</h1>${html}</div>`);
  const el = id => document.getElementById('im-' + id);
  function perguntas(k, qs, habilitado, apoio, repetir) {
    const s = dados(), r = s.resultados[k] || { respostas: [], apoio: false };
    const n = r.respostas.length, box = el('quiz');
    if (n === qs.length) {
      box.innerHTML = `<h2>Compreensão · ${r.respostas.filter(Boolean).length} de ${n}</h2>
        <p>${r.apoio ? 'Com apoio de texto' : 'Sem apoio de texto'}</p>
        ${qs.map(([q,a,b,c],i) => `<p>${r.respostas[i] ? 'Acerto' : 'Rever'} · <span lang="en">${esc(q)} ${esc(c ? b : a)}</span></p>`).join('')}
        <button class="btn ghost">Tentar novamente</button>`;
      box.querySelector('button').onclick = () => { delete s.resultados[k]; gravar(); repetir(); };
      return;
    }
    const [q,a,b,c] = qs[n];
    box.innerHTML = `<h2>Compreensão · ${n+1} de ${qs.length}</h2><p lang="en">${esc(q)}</p>
      <div class="row">${[a,b].map(t => `<button lang="en" class="btn ghost" ${habilitado ? '' : 'disabled'}>${esc(t)}</button>`).join('')}</div>
      <p class="small muted">${habilitado ? 'Abrir o texto conta como apoio nesta tentativa.' : 'Ouça até o fim ou abra o texto para responder.'}</p>`;
    box.querySelectorAll('button').forEach((b,i) => b.onclick = () => {
      r.apoio ||= apoio(); r.respostas.push(i === c); s.resultados[k] = r; gravar();
      perguntas(k,qs,true,apoio,repetir);
      box.querySelector('button').focus();
    });
  }
  function historia(i, mostrar = modo() !== 'audio', traduzir = modo() === 'traducao') {
    calar();
    const x = P.historias[i], s = dados(), k = 'h'+i, caminho = s.caminhos[i];
    const [en,pt,...opcoes] = x.cenas[caminho];
    if (mostrar && !s.apoio[i]) { s.apoio[i] = true; gravar(); }
    tela(x, `${seletor()}<p class="muted small">Cena ${caminho.length+1} de 3 · ${opcoes.length ? 'Sua escolha muda o rumo da história.' : 'Desfecho'}</p>
      <div class="row"><button class="btn" id="im-ouvir">Ouvir cena</button>
        <button class="btn ghost" id="im-texto">${mostrar ? 'Ocultar texto' : 'Mostrar texto'}</button>
        ${mostrar ? `<button class="btn ghost" id="im-pt">${traduzir ? 'Ocultar tradução' : 'Traduzir'}</button>` : ''}</div>
      ${mostrar ? `<p class="lead" lang="en">${esc(en)}</p>${traduzir ? `<p>${esc(pt)}</p>` : ''}` : ''}
      <div class="row" id="im-opcoes">${opcoes.map(t => `<button class="btn honey" lang="en">${esc(t)}</button>`).join('')}</div>
      ${!opcoes.length ? '<div id="im-quiz"></div>' : ''}
      ${caminho ? '<button class="btn ghost" id="im-anterior">Voltar uma cena</button>' : ''}
      <button class="btn ghost" id="im-voltar">Recomeçar história</button>`);
    ligar(() => historia(i));
    const escolhas = el('opcoes').querySelectorAll('button');
    const liberar = () => {
      if (!opcoes.length) perguntas(k,[x.pergunta],true,() => s.apoio[i],reiniciar);
      el('aviso')?.remove();
      escolhas.forEach(b => b.disabled = false);
    };
    const ouvir = el('ouvir');
    ouvir.onclick = async () => {
      const player = {};
      const terminou = await dizer(en, { player });
      if (!ouvir.isConnected) return;
      if (player.falha || terminou === false || (terminou === undefined && !window.speechSynthesis)) {
        if (!mostrar) historia(i,true,false);
        return;
      }
      liberar();
    };
    el('texto').onclick = () => { historia(i,!mostrar,false); el('texto').focus(); };
    if (mostrar) el('pt').onclick = () => { historia(i,true,!traduzir); el('pt').focus(); };
    const reiniciar = () => { s.caminhos[i] = ''; s.apoio[i] = false; delete s.resultados[k]; gravar(); historia(i); };
    el('voltar').onclick = reiniciar;
    if (caminho) el('anterior').onclick = () => {
      s.caminhos[i] = caminho.slice(0,-1); delete s.resultados[k]; gravar(); historia(i);
    };
    escolhas.forEach((b,j) => b.onclick = () => {
      s.caminhos[i] += j; gravar(); historia(i);
      document.querySelector('.im-cena h1').focus();
    });
    if (mostrar || s.resultados[k]) liberar();
    else {
      escolhas.forEach(b => b.disabled = true);
      if (!opcoes.length) perguntas(k,[x.pergunta],false,() => s.apoio[i],reiniciar);
      ouvir.insertAdjacentHTML('afterend','<span class="small muted" id="im-aviso">Ouça a cena ou abra o texto para continuar.</span>');
    }
  }
  let audio;
  function sair() { if (audio) { audio.pause(); audio = null; } }
  function episodio(i) {
    sair();
    const x = P.episodios[i], k = 'e'+i, s = dados();
    tela(x, `<p>Esopo · LibriVox · ${i === 2 ? 'Alice Elizabeth Still' : 'Joplin'} · ${['0:46','1:06','1:21'][i]}</p>
      <button id="im-tocar" class="btn honey">Ouvir episódio</button><audio controls hidden preload="none"></audio>
      <p role="status"></p><details id="im-ler"><summary>Transcrição da fábula</summary><p lang="en">${esc(x.texto)}</p></details>
      <div id="im-quiz"></div>`);
    const player = audio = document.querySelector('.im-cena audio'), ler = el('ler');
    const quiz = (liberado = true) => perguntas(k,x.perguntas,liberado,
      () => ler.open || !!s.resultados[k]?.apoio,() => episodio(i));
    quiz(!!s.resultados[k]);
    ler.ontoggle = () => {
      if (!ler.open || player !== audio || s.resultados[k]?.respostas.length === 2) return;
      (s.resultados[k] ||= { respostas: [] }).apoio = true; gravar(); quiz();
    };
    player.onended = () => { if (player === audio) quiz(); };
    player.onerror = () => { player.parentElement.querySelector('[role=status]').textContent = 'Áudio indisponível. Abra a transcrição para continuar.'; };
    el('tocar').onclick = () => {
      el('tocar').hidden = true; player.hidden = false;
      player.src = 'assets/audio/' + x.id + '.mp3';
      player.play().catch(() => { if (player === audio && player.error) player.onerror(); });
    };
  }
  return { lista, modo, seletor, ligar, historia, episodio, sair };
};
