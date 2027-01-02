/* Experiência de início e caminhos de prática. */
window.Palacio.criarInicio = function ({ app, estado, esc, save, today, copy, abrirPrompt, baixar }) {
  const P = window.Palacio, I = P.inicio, $ = s => app.querySelector(s);
  const dados = () => estado().inicio || I.vazio();
  const link = (h, nome = I.rotas[h]) => `<a href="#${h}">${esc(nome)}</a>`;
  const links = ids => ids.map(h => link(h)).join('');
  function resumo(a, nx) {
    const e = estado(), d = today(), n = Object.values(e.aulas).filter(x => x.status === 'concluido' && x.data === d).length;
    const alvo = e.revisaoAtual ? 'revisar' : nx ? 'aula-' + nx.id : 'revisao';
    return `<div class="in-resumo">
      ${P.estudo.atual(e,d) ? '' : `<a class="btn" href="#${alvo}">${e.revisaoAtual ? 'Continuar revisão' : nx ? 'Continuar estudando' : 'Revisar o palácio'}</a>`}
      <p>Hoje · ${n} ${n === 1 ? 'aula concluída' : 'aulas concluídas'} · ${e.estudo?.dias[d]?.min || 0} min em sessões encerradas</p>
      ${nx ? `<p>Próxima aula · ${nx.id} · ${esc(nx.titulo)}</p>` : ''}
      ${link('revisar', 'Revisões (' + a.revisar + ')')} · ${link('palavras', 'Palavras (' + a.palavras.disponiveis + ')')}
    </div>`;
  }
  function inicio() {
    const b = dados();
    return `<section id="in-opcoes"><nav class="in-links" aria-label="Atalhos pessoais">${links(b.atalhos)}</nav>
      <details><summary>Personalizar início</summary>
        <fieldset><legend>Escolha até cinco atalhos</legend>${Object.entries(I.rotas).map(([k,t]) =>
          `<label><input type="checkbox" value="${k}" ${b.atalhos.includes(k) ? 'checked' : ''}> ${t}</label>`).join('')}</fieldset>
        <label><input type="checkbox" id="in-expandir" ${b.avancado ? 'checked' : ''}> Sempre mostrar as outras práticas</label>
        <button type="button" class="btn" id="in-salvar">Salvar preferências</button><p role="status"></p></details>
      <details id="in-mais" ${b.avancado ? 'open' : ''}><summary>Mais opções de prática</summary>
        <nav class="in-links" aria-label="Outras práticas">${links(Object.keys(I.rotas).filter(k => !b.atalhos.includes(k)))}</nav></details></section>`;
  }
  function ligar() {
    const box = $('#in-opcoes');
    $('#in-salvar').onclick = async () => {
      const atalhos = [...box.querySelectorAll('fieldset :checked')].map(x => x.value);
      const msg = box.querySelector('[role=status]');
      if (atalhos.length > 5) { msg.textContent = 'Escolha até cinco atalhos.'; return; }
      const avancado = $('#in-expandir').checked;
      estado().inicio = { ...dados(), atalhos, avancado };
      const ok = await save();
      if (!box.isConnected) return;
      box.querySelector('nav').innerHTML = links(atalhos);
      $('#in-mais nav').innerHTML = links(Object.keys(I.rotas).filter(k => !atalhos.includes(k)));
      $('#in-mais').open = avancado;
      msg.textContent = ok ? 'Preferências salvas.' : 'Não foi possível confirmar a gravação.';
    };
  }
  const roteiros = {
    viagem: [
      [12, 'Aeroporto', 'Could I have a window seat?', 'Posso ficar na janela?'],
      [13, 'Imigração', 'I’m here on vacation.', 'Estou aqui de férias.'],
      [14, 'Hotel', 'I have a reservation under Silva.', 'Tenho uma reserva em nome de Silva.'],
      [9, 'Direções', 'How do I get to the station?', 'Como chego à estação?'],
      [16, 'Farmácia', 'Where is the nearest pharmacy?', 'Onde fica a farmácia mais próxima?'],
      [29, 'Bagagem', 'My suitcase hasn’t arrived.', 'Minha mala não chegou.']
    ],
    cotidiano: [
      [2, 'Café', 'Can I get that to go?', 'Pode ser para viagem?'],
      [7, 'Combinar uma saída', 'Does Friday work for you?', 'Sexta dá certo para você?'],
      [21, 'Trocas', 'Can I get a refund?', 'Posso receber o dinheiro de volta?'],
      [26, 'Reunião online', 'You’re breaking up.', 'Seu áudio está falhando.']
    ],
    blocos: [
      [8, 'Fazer um pedido · I’d like…', 'I’d like a glass of water.', 'Eu gostaria de um copo de água.'],
      [23, 'Pedir ajuda · Could you…?', 'Could you check the air conditioner?', 'Você poderia verificar o ar-condicionado?'],
      [28, 'Dar um conselho · If I were you…', 'If I were you, I’d talk to her.', 'Se eu fosse você, falaria com ela.'],
      [27, 'Sugerir · How about…?', 'How about ordering pizza?', 'Que tal pedir pizza?']
    ]
  };
  const cenarios = Object.values(roteiros).flat();
  function pratica(h) {
    if (h === 'pronuncia') return `<p>Ouça o contraste, depois tente dizer as palavras.</p><div class="mais">${[['th','think'],['dh','this'],['ih','ship e sheep'],['ae','Bad e bed'],['ed','Terminação -ed'],['teen','Números em -teen e -ty']].map(([id,t]) => link('falar-som-' + id,t)).join('')}</div>`;
    if (h === 'ouvido' || h === 'situacoes') {
      const ouvir = h === 'ouvido';
      return `<p>${ouvir ? 'Ouça e responda antes de abrir a transcrição.' : 'Assuma um papel e responda por voz ou texto.'}</p>
        <div class="mais">${cenarios.map(([id,t]) => link((ouvir ? 'falar-escuta-' : 'falar-conversa-') + id,t)).join('')}</div>
        <p>${link('falar','Ver todas as 40 conversas')}</p>`;
    }
    return `<p>${h === 'blocos' ? 'Troque o final da frase e crie um exemplo seu.' : 'Ouça a frase e use-a na conversa.'}</p>
      <div class="in-grid">${roteiros[h].map(([id,t,en,pt]) => `<article class="panel"><h2>${esc(t)}</h2><b lang="en">${esc(en)}</b><p>${esc(pt)}</p>
        <div class="row"><button class="btn ghost" data-act="say" data-text="${esc(en)}">Ouvir</button>${link('falar-conversa-' + id,'Simular conversa')}</div></article>`).join('')}</div>`;
  }
  function caderno() {
    $('#in-corpo').innerHTML = `<p>Guarde até 200 anotações no progresso local. Elas entram no backup.</p>
      <label>Nova anotação<textarea class="wide" maxlength="1000" rows="3"></textarea></label>
      <button class="btn" id="in-nota">Guardar anotação</button><p role="status"></p><div id="in-notas"></div>`;
    const campo = $('#in-corpo textarea'), msg = $('#in-corpo [role=status]');
    function lista() {
      $('#in-notas').innerHTML = dados().notas.map((t,i) => `<article class="panel"><p class="di-original">${esc(t)}</p>
        <button class="btn ghost" data-remover="${i}">Excluir anotação</button></article>`).join('');
    }
    async function gravar(notas) {
      estado().inicio = { ...dados(), notas };
      lista();
      const ok = await save();
      msg.textContent = ok ? 'Caderno salvo.' : 'Não consegui confirmar a gravação.';
      return ok;
    }
    lista();
    $('#in-nota').onclick = async e => {
      const t = campo.value;
      if (!t.trim()) return campo.focus();
      if (dados().notas.length >= 200) { msg.textContent = 'Limite de 200 anotações atingido.'; return; }
      const b = e.currentTarget;
      b.disabled = true;
      if (await gravar([t.trim(), ...dados().notas]) && campo.value === t) campo.value = '';
      b.disabled = false;
    };
    $('#in-notas').onclick = e => {
      const i = e.target.dataset.remover;
      if (i !== undefined && confirm('Excluir esta anotação?')) gravar(dados().notas.filter((_,j) => j !== +i));
    };
  }
  function semanal() {
    const { atual, anterior } = I.comparar(estado(), new Date());
    const prompt = `Atue como professor de inglês para brasileiros. Compare os últimos sete dias com os sete anteriores. As tentativas são primeiras respostas sem ajuda. Minutos incluem apenas sessões encerradas. Não atribua nível. Dados: ${JSON.stringify({ atual, anterior })}.
Proponha sete dias de prática. Responda apenas com JSON no formato {"schema":"palacio/semana-1","dias":[{"atividade":"falar","minutos":15,"meta":"Apresente-se em três frases."}]}. Gere exatamente sete objetos. Use de 5 a 90 minutos inteiros por dia, metas em português com até 200 caracteres e apenas estas atividades: ${JSON.stringify(I.metas)}.`;
    $('#in-corpo').innerHTML = `<p>Até hoje · primeiras respostas sem ajuda e minutos de sessões encerradas.</p>
      <table><thead><tr><th>Prática</th><th>7 dias anteriores</th><th>Últimos 7 dias</th></tr></thead>
      <tbody>${Object.entries({ aulas:'Aulas concluídas', minutos:'Minutos', tentativas:'Tentativas', acertos:'Acertos' }).map(([k,t]) => `<tr><th>${t}</th><td>${anterior[k]}</td><td>${atual[k]}</td></tr>`).join('')}</tbody></table>
      <div id="in-plano"></div><h2>Preparar semana com IA</h2>
      <label>Revise o prompt antes de compartilhar<textarea id="in-prompt" class="wide" rows="5">${esc(prompt)}</textarea></label>
      <div class="row">${P.promptsTela.destinos('in-enviar')}<button class="btn ghost" id="in-copiar">Copiar prompt</button>
      <button class="btn ghost" id="in-txt">Baixar como .txt</button></div>
      <p>Plano externo e não verificado. Escolha uma atividade para reservar tempo hoje, depois das revisões e dentro da meta disponível.</p>
      <label>Resposta JSON da IA<textarea id="in-json" class="wide" maxlength="15000" rows="4"></textarea></label>
      <button class="btn" id="in-ver">Conferir plano</button><div id="in-previa"></div><p role="status"></p>`;
    const texto = $('#in-prompt'), json = $('#in-json'), previa = $('#in-previa'), msg = $('#in-corpo [role=status]');
    $('#in-copiar').onclick = e => copy(texto.value, e.currentTarget);
    $('#in-txt').onclick = () => baixar('professor-semanal.txt', texto.value, 'text/plain');
    app.querySelectorAll('#in-corpo [data-servico]').forEach(b => { b.onclick = () => abrirPrompt(b, texto.value, true); });
    const linhas = (p, editar) => p.dias.map((d,i) => `<article class="panel"><b>Dia ${i+1} · ${d.minutos} min</b>
      <p>${esc(d.meta)}</p>${link(d.atividade,I.metas[d.atividade])}
      ${editar ? `<label><input type="checkbox" data-dia="${i}" ${d.feito ? 'checked' : ''}> Feito</label>
        ${d.feito ? '' : d.atividade === 'revisao' ? 'As revisões já têm prioridade no plano.' :
          !estado().plano ? link('plano','Configurar meu plano') :
          `<button class="btn ghost" data-reservar="${i}">${p.reserva?.data === today() && p.reserva.indice === i ? 'Retirar de hoje' : 'Reservar para hoje'}</button>`}` : ''}</article>`).join('');
    function plano() {
      const p = dados().plano;
      if (!p) return;
      $('#in-plano').innerHTML = '<h2>Semana sugerida pela IA</h2>' + linhas(p,true);
      const aviso = document.createElement('p');
      aviso.setAttribute('role','status');
      $('#in-plano').prepend(aviso);
      $('#in-plano').onclick = async e => {
        const b = e.target.closest('[data-reservar]');
        if (!b) return;
        const indice = +b.dataset.reservar, d = p.dias[indice];
        const atual = p.reserva?.data === today() ? p.reserva : null;
        if (atual?.indice === indice) delete p.reserva;
        else {
          if (!confirm(`${atual ? 'Substituir a reserva atual e ' : ''}Reservar até ${d.minutos} min da agenda de hoje para ${I.metas[d.atividade]}? Isso pode adiar aulas. A sessão já iniciada não muda.`)) return;
          p.reserva = { indice, data: today(), seg: 0 };
        }
        const ok = await save();
        if (!b.isConnected) return;
        plano();
        $('#in-plano [role=status]').textContent = !ok ? 'Não consegui confirmar a gravação.' : p.reserva ? 'Reserva solicitada. Confira o tempo disponível em Meu plano.' : 'Reserva retirada.';
        $('#in-plano [data-reservar="' + indice + '"]').focus({preventScroll:true});
      };
      $('#in-plano').onchange = async e => {
        const i = +e.target.dataset.dia;
        p.dias[i].feito = e.target.checked;
        if (p.reserva?.indice === i && e.target.checked) delete p.reserva;
        const ok = await save();
        if (!e.target.isConnected) return;
        plano();
        if (!ok) $('#in-plano [role=status]').textContent = 'Não consegui confirmar a gravação.';
        $('#in-plano [data-dia="' + i + '"]').focus({preventScroll:true});
      };
    }
    plano();
    json.oninput = () => { previa.replaceChildren(); msg.textContent = ''; };
    $('#in-ver').onclick = () => {
      const p = I.importar(json.value);
      if (!p) { msg.textContent = 'Confira o JSON. São sete dias com atividade permitida, meta e 5 a 90 minutos.'; return; }
      msg.textContent = '';
      previa.innerHTML = '<h2>Confira os sete dias</h2>' + linhas(p,false) + '<button class="btn" id="in-usar">' + (dados().plano ? 'Substituir semana e marcações' : 'Guardar semana') + '</button>';
      $('#in-usar').onclick = async () => {
        if (dados().plano && !confirm('Substituir a semana atual e suas marcações?')) return;
        estado().inicio = { ...dados(), plano: p };
        previa.replaceChildren();
        plano();
        msg.textContent = await save() ? 'Semana salva.' : 'Não consegui confirmar a gravação.';
      };
    };
  }
  function render(h) {
    app.innerHTML = `<section class="band"><div class="wrap in-area"><a href="#palacio">Voltar ao palácio</a><h1>${I.areas[h]}</h1><div id="in-corpo" data-area="${h}"></div></div></section>`;
    if (h === 'caderno') caderno();
    else if (h === 'semanal') semanal();
    else $('#in-corpo').innerHTML = pratica(h);
  }
  return { inicio, ligar, resumo, render };
};
