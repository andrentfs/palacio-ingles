/* ADR 0073. Busca transversal, sem guardar consultas ou enviar dados pessoais. */
window.Palacio.ligarBusca = function ({ curso, estado, fala, esc }) {
  const P = window.Palacio, dialogo = document.querySelector('#busca-global');
  const campo = dialogo.querySelector('input[type=search]'), pessoal = dialogo.querySelector('[type=checkbox]');
  const lista = dialogo.querySelector('section'), aviso = dialogo.querySelector('[role=status]');
  let itens = [], limite = 12;
  function mostrar() {
    const q = campo.value.trim();
    const resultados = q ? P.acervo.filtrar(itens, P.acervo.vazio(), { q }) : [];
    if (q && pessoal.checked) resultados.unshift(...P.acervo.pessoais(estado(), q));
    aviso.textContent = !q ? 'Busque uma aula, conversa, som ou atividade.' : resultados.length ? 'Resultados encontrados · ' + resultados.length : 'Nenhum resultado. Tente outra palavra.';
    lista.innerHTML = resultados.slice(0, limite).map(x =>
      `<a href="#${esc(x.id)}"><small>${esc(x.detalhe)}</small><b>${esc(x.titulo)}</b></a>`).join('');
    dialogo.querySelector('#busca-mais').hidden = resultados.length <= limite;
  }
  function indexar() {
    itens = P.acervo.catalogo(curso(), fala.dados(), estado(), new Set());
    for (const [id,titulo] of Object.entries(P.inicio.rotas)) itens.push({ id, titulo, detalhe:'Prática', busca:P.acervo.norm(titulo) });
    mostrar();
  }
  function abrir() {
    if (!curso() || dialogo.open) return;
    limpar();
    dialogo.showModal();
    campo.focus();
    indexar();
    if (!fala.dados()) fala.carregar().then(() => { if (dialogo.open) indexar(); }, () => {});
  }
  document.querySelector('#abrir-busca').onclick = abrir;
  dialogo.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !e.isComposing) {
      e.preventDefault();
      e.stopPropagation();
      dialogo.close();
    }
  });
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
      e.preventDefault(); abrir();
    }
  });
  dialogo.querySelector('#busca-mais').onclick = () => { limite += 12; mostrar(); };
  campo.oninput = pessoal.onchange = () => { limite = 12; mostrar(); };
  lista.onclick = e => { if (e.target.closest('a')) dialogo.close(); };
  function limpar() {
    campo.value = '';
    pessoal.checked = false;
    limite = 12;
    itens = [];
    lista.replaceChildren();
  }
  // O evento close é assíncrono e pode chegar depois de uma nova abertura.
  dialogo.onclose = () => { if (!dialogo.open) limpar(); };
  window.addEventListener('hashchange', () => { if (dialogo.open) dialogo.close(); });
};
