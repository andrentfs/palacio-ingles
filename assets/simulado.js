window.Palacio.criarSimulado = function ({ app, estado, save, sameText }) {
  const S = window.Palacio.simulado, qs = S.questoes;
  let timer, voz;
  function sair() {
    clearInterval(timer);
    if (voz) { voz.onend = voz.onerror = null; voz = null; speechSynthesis.cancel(); }
  }
  function render() {
    sair();
    const s = estado().simulado;
    app.innerHTML = `<section class="band"><div class="wrap"><div class="panel" id="simulado">
      <h1 tabindex="-1">Simulado de 10 minutos</h1><div id="sm-corpo"></div>
      <a href="#progresso">Voltar ao progresso</a></div></div></section>`;
    const el = document.getElementById('sm-corpo');
    document.querySelector('#simulado h1').focus();
    if (!s) {
      el.innerHTML = `<p>Seis questões de leitura, escuta e escrita. O relógio continua ao sair. O navegador salva os resultados de cada questão, sem guardar sua frase.</p>
        <p>O treino não altera suas revisões. Ao repetir, você verá as mesmas questões.</p>
        <div class="row"><button class="btn honey">Começar com tempo</button><button class="btn ghost">Sem limite de tempo</button></div>`;
      el.querySelectorAll('button').forEach((b,i) => b.onclick = () => { estado().simulado = S.iniciar(i === 0, Date.now()); save(); render(); });
      return;
    }
    const n = s.respostas.length, q = qs[n];
    function vencido() {
      if (!s.fim || Date.now() < s.fim) return false;
      s.expirou = true; save(); render(); return true;
    }
    if (!q || s.expirou) {
      el.innerHTML = `<h2>${s.expirou ? 'Tempo esgotado' : 'Simulado concluído'}</h2>
        ${['Leitura', 'Escuta', 'Escrita'].map(tipo => {
          const r = S.resumo(s, tipo);
          return `<h3>${tipo}</h3><p>${r.feitas} de 2 respondidas · ${r.independentes} ${r.independentes === 1 ? 'acerto independente' : 'acertos independentes'}</p>` +
            (tipo === 'Escuta' ? `<p>Com transcrição · ${r.comAjuda} ${r.comAjuda === 1 ? 'acerto' : 'acertos'} em ${r.assistidas} ${r.assistidas === 1 ? 'resposta' : 'respostas'}</p>` : '');
        }).join('')}
        <details><summary>Conferir respostas esperadas</summary>${qs.map((x,i) =>
          `<p><b>${i+1}. ${x.pergunta}</b><br>${x.texto ? `<span lang="en">${x.texto}</span><br>` : ''}${s.respostas[i] ? (s.respostas[i].ok ? 'Acerto' : 'Erro') : 'Sem resposta'}${s.respostas[i]?.apoio ? ' com transcrição' : ''} · <span lang="en">${x.alvo}</span></p>`).join('')}</details>
        <button class="btn ghost">Refazer simulado</button>`;
      el.querySelector('button').onclick = () => { delete estado().simulado; save(); render(); };
      return;
    }
    if (vencido()) return;
    const escuta = q.tipo === 'Escuta';
    el.innerHTML = `<p>${q.tipo} · Questão ${n+1} de 6 · <span role="timer">Sem limite de tempo</span></p>
      ${escuta ? `<div class="row"><button class="btn ghost">Ouvir trecho</button><button class="btn ghost">Mostrar transcrição</button></div>
        <p class="small muted" role="status">Com a transcrição, a resposta conta como assistida.</p>` : ''}
      <p lang="en" id="sm-texto"></p><form class="${q.opcoes ? 'sm-opcoes' : ''}"><fieldset><legend lang="${q.opcoes ? 'en' : 'pt'}">${q.pergunta}</legend>
      ${q.opcoes ? '<div class="row">' + q.opcoes.map((t,i) => `<label lang="en"><input type="radio" name="resposta" required value="${i}"> ${t}</label>`).join(' ') + '</div>' :
        '<label>Sua frase<input type="text" lang="en" class="wide" name="resposta" required maxlength="180" autocomplete="off"></label>'}
      </fieldset><button class="btn honey" ${escuta ? 'disabled' : ''}>Confirmar resposta</button></form>`;
    const form = el.querySelector('form'), texto = el.querySelector('#sm-texto');
    if (s.fim) {
      const relogio = el.querySelector('[role=timer]');
      const atualizar = () => {
        const t = Math.ceil((s.fim - Date.now()) / 1000);
        if (!vencido()) relogio.textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
      };
      timer = setInterval(atualizar, 500); atualizar();
      if (!el.isConnected) return;
    }
    if (!escuta) texto.textContent = q.texto || '';
    else {
      const [ouvir, ler, enviar] = el.querySelectorAll('button');
      const transcrever = () => {
        if (!el.isConnected || vencido()) return;
        if (!s.apoio) { s.apoio = true; save(); }
        texto.textContent = q.texto; enviar.disabled = false; ler.hidden = true;
        el.querySelector('[role=status]').textContent = 'Resposta com apoio da transcrição.';
      };
      ouvir.onclick = () => {
        if (vencido()) return;
        try {
          voz = new SpeechSynthesisUtterance(q.texto); voz.lang = 'en-US'; ouvir.disabled = true;
          voz.onend = () => { ouvir.disabled = enviar.disabled = false; };
          voz.onerror = () => { ouvir.disabled = false; transcrever(); };
          speechSynthesis.speak(voz);
        } catch { voz = null; transcrever(); }
      };
      ler.onclick = transcrever;
      ouvir.disabled = !window.speechSynthesis || !window.SpeechSynthesisUtterance;
      if (s.apoio || ouvir.disabled) transcrever();
    }
    form.onsubmit = e => {
      e.preventDefault();
      if (form.querySelector('button').disabled || vencido()) return;
      const valor = form.elements.resposta.value.trim();
      if (!valor) return;
      const ok = q.opcoes ? q.opcoes[+valor] === q.alvo : sameText(valor, q.alvo);
      s.respostas.push({ ok, apoio: s.apoio }); s.apoio = false; save(); render();
    };
  }
  return { render, sair };
};
