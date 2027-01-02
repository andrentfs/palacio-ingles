/* ADR 0080. O áudio nunca passa pelo reconhecedor de fala. */
window.Palacio.comparar = function (frase) {
  const d = document.createElement('dialog'), urls = [];
  d.className = 'panel comparar';
  d.setAttribute('aria-labelledby', 'cmp-titulo');
  d.innerHTML = `<h2 id="cmp-titulo">Comparar duas gravações</h2><p lang="en"></p>
    <p class="small muted">Repita a mesma frase duas vezes, até 30 segundos por vez. O áudio fica só aqui e é apagado ao fechar.</p>
    <p role="status"></p><div class="row"><button class="btn honey">Gravar primeira fala</button>
    <button class="btn ghost" hidden>Ouvir as duas</button><button class="btn ghost" hidden>Apagar gravações</button></div>
    <fieldset hidden><legend>Qual soou mais natural? (opcional)</legend>
    <label><input type="radio" name="avaliar"> Primeira</label>
    <label><input type="radio" name="avaliar"> Segunda</label>
    <label><input type="radio" name="avaliar"> Parecidas</label></fieldset>
    <button class="btn ghost">Fechar</button>`;
  d.querySelector('[lang=en]').textContent = frase;
  const [gravar, ouvir, apagar, fechar] = d.querySelectorAll('button'), aviso = d.querySelector('[role=status]');
  let tentativa, som;
  function soltar(t) {
    clearTimeout(t.timer);
    t.fluxo?.getTracks().forEach(track => track.stop());
  }
  function atualizar(msg) {
    aviso.textContent = msg;
    gravar.disabled = false;
    gravar.hidden = urls.length === 2;
    gravar.textContent = urls.length ? 'Gravar segunda fala' : 'Gravar primeira fala';
    ouvir.hidden = d.querySelector('fieldset').hidden = urls.length !== 2;
    apagar.hidden = !urls.length;
  }
  function pararSom() {
    if (som) { som.onended = som.onerror = null; som.pause(); som = null; }
    ouvir.textContent = 'Ouvir as duas';
  }
  function limpar() {
    pararSom();
    const t = tentativa; tentativa = null;
    if (t) soltar(t);
    urls.splice(0).forEach(url => URL.revokeObjectURL(url));
    d.querySelectorAll('input').forEach(i => i.checked = false);
    atualizar('Gravações descartadas.');
  }
  function sair() {
    limpar(); d.close(); d.remove(); window.removeEventListener('pagehide', sair);
  }
  gravar.onclick = async () => {
    if (tentativa) {
      gravar.disabled = true;
      if (tentativa.mr.state === 'recording') tentativa.mr.stop();
      return;
    }
    const t = tentativa = {}, partes = [];
    gravar.disabled = true; aviso.textContent = 'Aguardando o microfone…';
    function falha() {
      if (tentativa !== t) return;
      tentativa = null; soltar(t); atualizar('Não consegui gravar. Confira a permissão do microfone e tente novamente.');
    }
    try {
      t.fluxo = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (tentativa !== t) return soltar(t);
      const mr = t.mr = new MediaRecorder(t.fluxo);
      mr.onerror = falha;
      t.fluxo.getTracks().forEach(track => { track.onended = falha; });
      mr.ondataavailable = e => { if (e.data.size) partes.push(e.data); };
      mr.onstop = () => {
        if (tentativa !== t) return;
        if (!partes.length) return falha();
        tentativa = null; soltar(t);
        urls.push(URL.createObjectURL(new Blob(partes, { type: mr.mimeType })));
        atualizar(urls.length === 1 ? 'Primeira fala gravada.' : 'Ouça a primeira fala e depois a segunda.');
      };
      mr.start(); gravar.disabled = false; gravar.textContent = 'Parar gravação';
      aviso.textContent = 'Gravando…';
      t.timer = setTimeout(() => { if (mr.state === 'recording') mr.stop(); }, 30000);
    } catch { falha(); }
  };
  function tocar(i) {
    const audio = som = new Audio(urls[i]);
    ouvir.textContent = 'Parar reprodução';
    aviso.textContent = i ? 'Segunda fala' : 'Primeira fala';
    audio.onended = () => { pararSom(); if (!i) tocar(1); else aviso.textContent = 'Reprodução concluída.'; };
    audio.onerror = () => { if (audio === som) { pararSom(); aviso.textContent = 'Não consegui tocar a gravação.'; } };
    audio.play().catch(audio.onerror);
  }
  ouvir.onclick = () => { if (!som) tocar(0); else { pararSom(); aviso.textContent = 'Reprodução interrompida.'; } };
  apagar.onclick = limpar; fechar.onclick = sair;
  d.oncancel = e => { e.preventDefault(); sair(); };
  window.addEventListener('pagehide', sair);
  document.body.append(d); d.showModal();
  return sair;
};
