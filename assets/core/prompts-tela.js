/* Palácio do Inglês — prompts-tela: HTML da seção "Prompts" (F2, ADR 0011).
   Função pura: recebe um modelo (configuração, opções, recomendação, texto gerado) e devolve a marcação.
   Não conhece o DOM, o progresso nem a gravação: quem desenha é o app.js. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'promptsTela', function (raiz) {
  const dep = n => (typeof module === 'object' && module.exports) ? require(`./${n}.js`) : raiz.Palacio[n];
  const sessao = dep('sessao');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function destinos(acao, prefixo = 'Enviar para', dados = '') {
    return ['ChatGPT', 'Claude'].map(nome =>
      `<button type="button" class="btn" data-act="${acao}" data-servico="${nome.toLowerCase()}" ${dados}>${prefixo} ${nome}</button>`
    ).join('');
  }
  const opcoes = (lista, atual) => lista.map(x => { const id = x.id !== undefined ? x.id : x, nome = x.nome || `${x} minutos`; return `<option value="${esc(id)}"${String(id) === String(atual) ? ' selected' : ''}>${esc(nome)}</option>`; }).join('');
  const campo = (id, rotulo, corpo, dica) => `<div class="pfield"><label for="${id}">${esc(rotulo)}</label>${corpo}${dica ? `<span class="muted small" id="${id}-d">${esc(dica)}</span>` : ''}</div>`;

  /** modelo: {config, aulas:[{id,titulo}], recomendacao, texto, caracteres, max, aviso} */
  function html(modelo) {
    const c = modelo.config;
    const mods = sessao.MODALIDADES.map(m => `<label class="pmod"><input type="radio" name="pr-modalidade" value="${m.id}" data-pr="modalidade"${m.id === c.modalidade ? ' checked' : ''}><span><b>${esc(m.nome)}</b><small class="muted">${esc(m.ajuda)}</small></span></label>`).join('');
    const sel = (id, lista, atual, rotulo, dica) => campo(`pr-${id}`, rotulo, `<select id="pr-${id}" data-pr="${id}"${dica ? ` aria-describedby="pr-${id}-d"` : ''}>${opcoes(lista, atual)}</select>`, dica);
    const foco = sel('foco', [{ id: 'auto', nome: 'Automático (recomendado)' }, { id: 'aula', nome: 'Uma aula' }, { id: 'tema', nome: 'Um tema' }, { id: 'dificuldade', nome: 'Um tipo de dificuldade' }], c.foco, 'Foco', 'No automático o app escolhe com base no seu histórico.');
    const extra = c.foco === 'aula' ? campo('pr-aula', 'Aula', `<select id="pr-aula" data-pr="aula">${modelo.aulas.map(a => `<option value="${a.id}"${a.id === c.aula ? ' selected' : ''}>Aula ${a.id} — ${esc(a.titulo)}</option>`).join('')}</select>`)
      : c.foco === 'tema' ? campo('pr-tema', 'Tema', `<input id="pr-tema" data-pr="tema" class="wide" type="text" maxlength="60" value="${esc(c.tema)}" autocomplete="off" aria-describedby="pr-tema-d">`, 'Uma palavra do título, da regra ou dos exemplos (por exemplo "past").')
        : c.foco === 'dificuldade' ? sel('dificuldade', sessao.DIFICULDADES, c.dificuldade, 'Tipo de dificuldade') : '';
    const correcao = c.modalidade === 'avaliacao' ? sel('correcao', sessao.CORRECOES, c.correcao, 'Correção') : '';
    const retorno = `<div class="pfield"><span class="plabel">Retorno da sessão</span><label class="pcheck"><input type="checkbox" id="pr-retorno" data-pr="retorno" aria-describedby="pr-retorno-d"${c.retorno !== false ? ' checked' : ''}><span>Pedir um resumo e um JSON no fim da sessão</span></label><span class="muted small" id="pr-retorno-d">Opcional. Com o JSON você pode importar a avaliação na seção Avaliações de IA. Desmarque se não for usar: o prompt fica mais curto e a sessão funciona igual.</span></div>`;
    const r = modelo.recomendacao, topo = modelo.conectada || '';
    const rec = `<ul class="plist">${r.explicacao.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      <p class="muted small">Critério: ${esc(r.criterio)}. A ordem usa só sinais registrados (erros, ajuda, revisões vencidas); não é nota nem nível.</p>
      ${r.avisos.length ? `<ul class="plist">${r.avisos.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`;
    const previa = modelo.texto ? `<div class="panel" id="pr-previa" tabindex="-1" aria-labelledby="pr-previa-t">
        <h3 id="pr-previa-t">Seu prompt (${modelo.caracteres} de ${modelo.max} caracteres)</h3>
        <p class="muted small">Confira o texto antes de compartilhar. Se a conversa abrir vazia, use “Copiar prompt” e cole na IA.</p>
        <label for="pr-texto" class="sr-only">Texto do prompt</label>
        <textarea id="pr-texto" class="wide" readonly rows="14">${esc(modelo.texto)}</textarea>
        <div class="row">${destinos('pr-abrir')}<button class="btn honey" data-act="pr-copiar">Copiar prompt</button><button class="btn ghost" data-act="pr-baixar">Baixar como .txt</button></div>
      </div>` : '';
    const desatualizado = !modelo.texto && modelo.aviso ? `<div class="panel" id="pr-desatualizado" role="status" tabindex="-1"><p class="small">${esc(modelo.aviso)}</p></div>` : '';
    return `<section class="band hero"><div class="wrap">
      <div class="kicker">Estudar com uma IA (opcional)</div>
      <h1>Gere um prompt feito para você</h1>
      <p class="lead">O app monta o texto a partir do que você já estudou. Você pode abrir no ChatGPT ou Claude, copiar ou baixar o texto. O estudo no app não depende de IA.</p>
    </div></section>
    <section class="band"><div class="wrap">
      <div class="panel"><p class="small" role="note"><b>Privacidade:</b> gerar, copiar e baixar mantêm o prompt no seu dispositivo. Ao enviar para uma IA, o texto pode incluir frases suas e um resumo do seu estudo. Você confirma antes de compartilhar.</p></div>
      ${topo}
      <form id="pr-form" class="pform" onsubmit="return false">
        <fieldset class="panel"><legend><h2>1. Escolha a modalidade</h2></legend><div class="pmods">${mods}</div></fieldset>
        <fieldset class="panel"><legend><h2>2. Configure a sessão</h2></legend><div class="pgrid">
          ${sel('duracao', sessao.DURACOES, c.duracao, 'Duração')}${sel('contexto', sessao.CONTEXTOS, c.contexto, 'Contexto')}
          ${sel('idioma', sessao.IDIOMAS, c.idioma, 'Idioma das explicações')}${sel('nivel', sessao.NIVEIS, c.nivel, 'Dificuldade desejada')}
          ${foco}${extra}${correcao}${retorno}</div></fieldset>
      </form>
      <div class="panel" aria-labelledby="pr-rec-t"><h2 id="pr-rec-t">3. O que o app recomenda e por quê</h2>${rec}
        <div class="row"><button class="btn honey" data-act="pr-gerar" id="pr-gerar">Gerar prompt</button></div></div>
      ${previa}${desatualizado}
    </div></section>`;
  }
  return { html, esc, destinos };
});
