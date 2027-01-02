(function (P) {
  'use strict';
  const dias = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
  const nome = ['','Assistir','Praticar','Escrever sua frase','Falar'];
  const pad = n => String(n).padStart(2,'0');
  const hora = n => pad(Math.floor(n/60)%24)+':'+pad(n%60);
  const dur = n => n<60 ? n+' min' : Math.floor(n/60)+'h'+(n%60 ? ' '+n%60+' min' : '');
  const data = s => s ? s.split('-').reverse().join('/') : 'Sem previsão';
  const opcoes = (lista,valor) => lista.map(([v,t]) => `<option value="${v}" ${v===valor?'selected':''}>${t}</option>`).join('');
  function formulario(c, ativo) {
    const padrao = c.dias.find(Boolean);
    const numeros = (lista,v) => opcoes(lista.map(n=>[n,n ? n+' min':'Sem pausa']),v);
    return `<form class="panel pl-form" id="pl-form">
      <h2>Quanto tempo você tem?</h2>
      <p>Inclua as pausas no tempo disponível. Use zero para os dias de descanso.</p>
      <div class="pl-campos">
        <label>Minutos por dia<input type="number" min="1" max="720" value="${padrao}" name="base"></label>
        <label>Começar às<input required type="time" name="inicio" value="${hora(c.inicio)}"></label>
        <label>Velocidade dos vídeos<select name="velocidade">${opcoes([1,1.25,1.5,1.75,2].map(v=>[v,v.toLocaleString('pt-BR')+'×']),c.velocidade)}</select></label>
      </div>
      <button class="btn ghost" type="button" id="pl-aplicar">Aplicar aos dias de estudo</button>
      <div class="pl-dias">${[1,2,3,4,5,6,0].map(i=>`<label>${dias[i]}<input type="number" required name="dia${i}" min="0" max="720" value="${c.dias[i]}"></label>`).join('')}</div>
      <div class="pl-campos">
        <label>Bloco de estudo<select name="bloco">${numeros([25,50,90],c.bloco)}</select></label>
        <label>Intervalo<select name="pausa">${numeros([0,5,10,15],c.pausa)}</select></label>
        <label>Objetivo<select name="objetivo">${opcoes([['geral','Equilíbrio'],['fala','Conversação'],['escrita','Escrita']],c.objetivo)}</select></label>
        <label>Ritmo<select name="ritmo">${opcoes([['leve','Leve · 15 min de reforço'],['regular','Regular · 10 min de reforço'],['intensivo','Intensivo · 5 min de reforço']],c.ritmo)}</select></label>
      </div>
      <label class="pl-check"><input type="checkbox" name="conversa" ${c.conversa?'checked':''}> Treinar conversa com IA, no ChatGPT ou no Claude (opcional)</label>
      <p class="muted small">Marcada, a conversa entra no Estudar agora e soma no seu dia uma estimativa de 5 a 20 minutos, que cresce com a prática. Desmarcada, nada disso é contado.</p>
      <p class="muted">O objetivo amplia o tempo previsto para falar ou escrever. O reforço entra quando há dificuldades. Com o plano ativo, o app estima o tempo de estudo nesta aba e salva os totais com seu progresso.</p>
      <output id="pl-previa" aria-live="polite"></output>
      <div class="row"><button class="btn honey" type="submit">${ativo?'Salvar alterações':'Criar meu plano'}</button>
      ${ativo?'<button class="btn ghost" type="button" id="pl-cancelar">Cancelar</button><button class="btn ghost" type="button" id="pl-desativar">Desativar plano</button>':''}</div>
    </form>`;
  }
  function ler(form) {
    const f = new FormData(form), [h,m] = f.get('inicio').split(':').map(Number);
    return { dias:dias.map((_,i)=>Number(f.get('dia'+i))), inicio:h*60+m, velocidade:+f.get('velocidade'),
      bloco:+f.get('bloco'), pausa:+f.get('pausa'), objetivo:f.get('objetivo'), ritmo:f.get('ritmo'), conversa:f.has('conversa') };
  }
  function titulo(x, esc) {
    if (x.tipo==='semanal') return 'Professor semanal · ' + P.inicio.metas[x.atividade];
    if (x.tipo==='aula') return nome[x.etapa]+' · Aula '+x.id+(esc?' — '+esc(x.titulo):'');
    if (x.tipo==='conectada') return 'Fala conectada'+(esc?': '+esc(x.titulo):'');
    return {pausa:'Intervalo',revisao:'Revisão espaçada',reforco:'Reforçar a aula '+x.id,conversa:'Conversação com IA'}[x.tipo];
  }
  function resumoDia(d, minutos) {
    const atual = d.itens.findIndex(x => x.inicio + x.min > minutos);
    const inicio = Math.max(0, Math.min(atual, d.itens.length - 5));
    const itens = d.itens.slice(inicio, inicio+5).map((x,i) =>
      `<div class="ck${i+inicio===atual?' now':''}"><b>${hora(x.inicio)}${x.inicio>=1440?' (+1)':''}</b>${titulo(x)}</div>`).join('');
    const vazio = !d.meta ? 'Dia de descanso' : d.usado>=d.meta ? 'Meta de hoje cumprida' : 'Sem atividades previstas';
    return `<div class="checkins" aria-label="Agenda de hoje">${itens || `<div class="ck">${vazio}</div>`}
      <a class="ck" href="#plano">Ver meu plano →</a></div>`;
  }
  function html(p, m, sinais, aulas, esc, indice, sim) {
    const d=m.semana[indice], primeiro=d.itens[0], hoje=!indice;
    const inicio=p.config.inicio;
    const horario=d.meta ? ' · '+hora(inicio)+'–'+hora(inicio+d.meta)+(inicio+d.meta>=1440?' (+1)':'') : '';
    function destino(x) {
      if (x.tipo==='semanal') return '#' + x.atividade;
      return x.tipo==='revisao'?'#revisao':x.tipo==='conversa'?'#conversar-ia':x.tipo==='conectada'?'#conectada-'+x.lic:x.tipo==='pausa'?'#plano':'#aula-'+x.id;
    }
    function linha(x,i) {
      const fonte = x.etapa===1 && P.duracoes.estimativas[aulas.get(x.id).video.id];
      const aviso = fonte==='legenda'?' · tempo pela legenda':fonte?' · duração estimada, vídeo possivelmente indisponível':'';
      return `<li class="${x.tipo==='pausa'?'pl-pausa':''}"><time>${hora(x.inicio)}${x.inicio>=1440?' (+1)':''}</time>
        <div><b>${hoje && x.tipo!=='pausa' ? `<a href="${destino(x)}" data-pl-ir="${i}">${titulo(x,esc)}</a>` : titulo(x,esc)}</b>
        <small>${dur(x.min)}${x.continua?' · continua depois':''}${aviso}</small></div></li>`;
    }
    const feitas = sinais.concluidas;
    const acao = primeiro?.tipo==='pausa' ? '<button class="btn honey" data-pl-final="pausa">Já fiz o intervalo</button>' :
      primeiro ? `<a class="btn honey" data-pl-ir="0" href="${destino(primeiro)}">Continuar meus estudos →</a>` : '';
    return `<div class="pl-top"><h1>Meu plano</h1><button class="btn ghost" id="pl-editar">Editar rotina</button></div>
      <div class="pl-semana">${m.semana.map((s,i)=>`<button data-pl-dia="${i}" aria-pressed="${i===indice}"><small>${i?dias[new Date(s.data+'T12:00').getDay()]:'Hoje'}</small><b>${s.data.slice(8)}</b></button>`).join('')}</div>
      <div class="pl-grid"><div>
        <div class="panel pl-hoje"><small>${data(d.data)}${horario} · ${dur(d.meta)}${d.itens.some(x=>x.tipo==='pausa')?' com pausas':''}</small>
          <h2>${primeiro?titulo(primeiro,esc):!d.meta?'Dia de descanso':!m.carga?'Curso concluído':hoje && d.usado>=d.meta?'Meta de hoje cumprida':'Sem mais atividades previstas'}</h2>
          ${hoje?`<p>${dur(d.ativo)} de estudo · ${dur(Math.max(0,d.meta-d.usado))} disponíveis</p>
          <progress max="${d.meta||1}" value="${Math.min(d.meta,d.usado)}"></progress><div class="row">${acao}
          ${['reforco','conversa'].includes(primeiro?.tipo)?`<button class="btn ghost" data-pl-final="${primeiro.tipo}">Já fiz esta atividade</button>`:''}</div>
          <form id="pl-hoje"><label>Só hoje (min) <input required name="meta" type="number" min="0" max="720" value="${d.meta}"></label> <button class="btn ghost">Replanejar</button></form>`:'<p>Previsão sujeita às revisões e ao seu avanço.</p>'}
        </div>
        ${hoje && sinais.semanal ? `<p class="es-foco"><b>Sugestão da IA · ${d.itens.filter(x=>x.tipo==='semanal').reduce((s,x)=>s+x.min,0)} min reservados hoje</b><br>${esc(sinais.semanal.meta)}<br><a href="#semanal">Alterar reserva</a></p>` : ''}
        ${d.itens.length?`<h2>Agenda ${hoje?'de hoje':'de '+data(d.data)}</h2><ol class="panel pl-agenda">${d.itens.map(linha).join('')}</ol>
        <p class="muted">Horários sugeridos. As etapas são liberadas conforme você completa as anteriores. Volte ao plano para recalcular.</p>`:''}
      </div><aside><div class="panel"><h2>Minha jornada</h2>
        <p>${feitas} de ${aulas.size} aulas concluídas</p><progress max="${aulas.size}" value="${feitas}"></progress>
        <p>Conteúdo restante<br><strong>${dur(m.carga)}</strong></p>
        <p>Conclusão estimada<br><strong>${m.carga?data(m.fim):'Concluído'}</strong></p>
        <p class="muted">Com a rotina atual e revisões disponíveis agora. Novas revisões podem mudar a data.</p>
        ${m.carga?`<details><summary>Simular outros ritmos</summary><p>Mesmos dias de estudo, com tempo uniforme.</p>${sim.map(([n,fim])=>`<p>${dur(n)} por dia · ${data(fim)}</p>`).join('')}</details>`:''}
      </div><div class="panel"><h2>Como calculamos</h2>
        <p>Vídeos a ${p.config.velocidade.toLocaleString('pt-BR')}×, descontando os trechos já vistos até liberar a prática. O tempo de prática estimado é de ${Math.ceil(m.medias[1])} min por aula.</p>
        <p>Usamos o tempo ativo das aulas concluídas e ajustamos a previsão. Pausas e abas ocultas ficam de fora.</p>
        ${sinais.alvo?`<p>Reforço da aula ${sinais.alvo} · ${sinais.externo?'sugestão da IA externa':'dificuldade na prática'}.</p>`:''}
        <a href="#progresso">Ver meu progresso →</a></div></aside></div>`;
  }
  P.planoTela = { resumoDia, formulario, ler, html, dur, data };
})(window.Palacio);
