/* F4 — apresentação sem acesso ao banco ou a serviços externos. */
(function (P) {
  'use strict';
  const A = P.aprendizagem;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const numero = n => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const percentual = x => A.taxa(x) == null ? '—' : numero(A.taxa(x)) + '%';
  const data = t => new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  const modos = Object.fromEntries(P.sessao.MODALIDADES.map(m => [m.id, m.nome]));
  const qtd = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const resumo = x => `${x.independentes} sem ajuda · ${x.assistidos} com ajuda · ${qtd(x.erros, 'erro', 'erros')}`;
  const opcoes = (itens, atual) => itens.map(([v, nome]) => `<option value="${esc(v)}"${v === atual ? ' selected' : ''}>${esc(nome)}</option>`).join('');
  const aula = (id, nome) => `<a href="#aula-${Number(id)}">${esc(nome)}</a>`;
  const porAula = ids => ids.map(id => aula(id, 'Aula ' + id)).join(' · ');

  function placar(x) {
    const n = A.avaliados(x);
    const serie = [['independentes', 'Sem ajuda'], ['assistidos', 'Com ajuda'], ['erros', 'Erros']];
    return `<div class="ap-placar">
      <div class="ap-num"><strong>${percentual(x)}</strong><span>de acertos sem ajuda<br><small>${qtd(n, 'resposta avaliada', 'respostas avaliadas')}</small></span></div>
      <div class="ap-barra" aria-hidden="true">${serie.map(([k]) => `<i class="${k}" style="width:${n ? x[k] * 100 / n : 0}%"></i>`).join('')}</div>
      <div class="ap-legenda">${serie.map(([k, nome]) => `<span><i class="${k}"></i>${nome} <b>${x[k]}</b></span>`).join('')}</div>
      ${x.naoAvaliados ? `<small>${qtd(x.naoAvaliados, 'exercício sem avaliação', 'exercícios sem avaliação')} fora do cálculo.</small>` : ''}
    </div>`;
  }

  function mapa(m, externa) {
    const itens = externa ? m.externas : m.habilidades;
    const linhas = itens.map(h => {
      const recorrente = !externa && h.pendentes.length >= 2;
      const outras = recorrente ? h.aulas.filter(id => !h.pendentes.includes(id)) : h.aulas;
      const revisar = recorrente ? `<div class="ap-retomar"><strong>Erros pendentes em ${h.pendentes.length} aulas</strong>
        <div>${h.pendentes.map(id => aula(id, 'Rever aula ' + id)).join('')}</div></div>` : '';
      const sinais = externa
        ? [h.dificuldades && `Dificuldade em ${qtd(h.dificuldades, 'sessão', 'sessões')}`,
          h.recuperacoes && `Recuperação relatada em ${qtd(h.recuperacoes, 'sessão', 'sessões')}`]
        : [resumo(h), !recorrente && h.erros > 1 && 'Erros repetidos',
          h.recuperadas && `Novo acerto sem ajuda em ${qtd(h.recuperadas, 'questão', 'questões')}`,
          h.comAjuda && `Novo acerto com ajuda em ${qtd(h.comAjuda, 'questão', 'questões')}`];
      return `<li><div>${externa ? `<small>${esc(h.grupo)}</small>` : ''}<h3>${esc(h.nome)}</h3>
        <p>${sinais.filter(Boolean).join(' · ')}</p>${revisar}${outras.length && recorrente ? 'Também praticado em ' : ''}${porAula(outras)}</div>
        ${externa ? (h.dificuldades > 1 ? '<b class="ap-tag">Recorrente</b>' : '') : `<b>${percentual(h)}</b>`}</li>`;
    });
    return `<h2>Mapa de habilidades</h2>
      <p class="muted">${externa ? 'A IA informa os temas dos erros na versão 2. Para textos livres, o app sugere temas por palavras-chave. Cada sessão conta uma vez por tema. Uma recuperação relatada não comprova domínio.' : 'Os temas indicam o que você praticou. Um novo acerto é contado quando você volta a acertar a mesma questão após errar.'}</p>
      ${linhas.length ? `<ul class="ap-lista">${linhas.join('')}</ul>` : `<p>${externa ? 'Nenhuma habilidade identificada no relato. Consulte os detalhes das sessões.' : 'Responda a um exercício para começar o mapa.'}</p>`}`;
  }

  function evolucao(m, fonte) {
    const dias = m.atividade.filter(d => A.avaliados(d[fonte]));
    if (!dias.length) return '<p class="muted">Ainda não há respostas avaliadas neste período.</p>';
    if (dias.length === 1) {
      const d = dias[0], x = d[fonte];
      return `<div class="ap-unico"><strong>${d.data.split('-').reverse().join('/')}</strong>
        <p>${resumo(x)}</p><p class="muted">Quando houver respostas em outro dia, você verá a evolução aqui.</p></div>`;
    }
    return `<div class="ap-grafico" tabindex="0" role="region" aria-label="Acertos sem ajuda por dia ativo">
      ${dias.map(d => {
        const x = d[fonte], data = d.data.split('-').reverse().join('/');
        return `<button type="button" data-dia-ap="${data}" aria-pressed="false" aria-label="${data}, ${resumo(x)}">
          <b>${percentual(x)}</b><span><i style="height:${A.taxa(x)}%"></i></span><small>${data.slice(0,5)}</small></button>`;
      }).join('')}</div>
      <p id="ap-dia" role="status" class="small muted">Selecione um dia para ver as respostas.</p>`;
  }

  function historico(m, escolha) {
    if (!m.sessoes.length) return '<p>Nenhuma avaliação neste período. <a href="#avaliacoes">Importar uma avaliação</a></p>';
    const lista = m.sessoes.map((r, i) => [i, `${m.sessoes.length - i}. ${data(r.importadaEm)}`]);
    const ficha = (idx, rotulo) => {
      const r = m.sessoes[idx];
      return `<div><label class="pfield">${rotulo}<select data-comparar="${rotulo}">${opcoes(lista, idx)}</select></label>
        <p>${esc(modos[r.dados.modalidade])} · ${r.dados.aulas.length ? porAula(r.dados.aulas) : 'Sem aula associada'}</p>
        <p><b>${percentual(r.totais)}</b> sem ajuda · ${r.dados.estado === 'concluida' ? 'Concluída' : 'Interrompida'}</p>
        <p>${resumo(r.totais)}</p><button class="btn ghost" data-ver-av="${esc(r.id)}">Ver detalhes</button></div>`;
    };
    const [a, b] = lista.length === 1 ? [0, 1] : escolha.every(i => m.sessoes[i]) ? escolha : [1, 0];
    const x = A.taxa(m.sessoes[a].totais), y = m.sessoes[b] && A.taxa(m.sessoes[b].totais);
    const delta = x == null || y == null ? 'Faltam respostas avaliadas para comparar.' :
      `Diferença de A para B em pontos percentuais: ${y > x ? '+' : ''}${numero(y - x)}. Os exercícios podem ter dificuldades diferentes.`;
    return `<div class="ap-dupla">${ficha(a, 'Sessão A')}${lista.length > 1 ? ficha(b, 'Sessão B') : ''}</div>
      <p role="status" class="muted">${lista.length === 1 ? 'Importe outra avaliação para comparar sessões.' : a === b ? 'Selecione duas sessões diferentes.' : delta}</p>`;
  }

  function producao(frases) {
    const motivos = { tarefa:'Rever a tarefa', gramatica:'Gramática', naturalidade:'Naturalidade', rever:'Rever a frase' };
    function situacao(f) {
      if (f.atual==='sem_avaliacao') return 'Não avaliada';
      if (f.origem==='manual') return 'Autoavaliação anterior';
      if (f.origem==='ia') return 'IA externa · não verificada';
      if (f.atual!=='ok') return 'Praticar';
      if (f.assistida) return 'Acerto com ajuda';
      return f.quantidade ? 'Recuperação sem ajuda' : 'Acerto sem ajuda';
    }
    return `<section class="panel"><h2>Produção de frases</h2>
      <p class="muted">Verificações locais e análises externas no período. Não entram na taxa dos exercícios nem na revisão espaçada.</p>
      <ul class="ap-lista">${frases.map(f=>`<li><div>${aula(f.id,f.id+'. '+f.titulo)}
        <p>Acertos locais · ${f.independentes} sem ajuda · ${f.assistidos} com ajuda</p>
        <p>${qtd(f.externas,'análise externa','análises externas')} · ${f.semAvaliacao} sem avaliação</p>
        ${f.motivo?`<p>Última dificuldade · ${motivos[f.motivo]}</p>`:''}
        </div><b>${situacao(f)}</b></li>`).join('')}</ul></section>`;
  }
  function html(m, ui) {
    const externa = ui.fonte === 'ia', x = m[ui.fonte], r = m.resumo;
    const alvo = m.habilidades.find(h => h.abertas)?.retomar;
    const sugestaoIA = m.aulas.find(a => a.ia.erros)?.id;
    const id = alvo || sugestaoIA || ui.proxima;
    const titulo = ui.titulos.get(id);
    const revisar = !!r.disponiveis;
    const contexto = revisar ? 'A agenda de revisão está disponível agora.' :
      alvo ? 'Retome uma aula com uma questão que você errou.' :
      sugestaoIA ? 'Sugestão com base em erros relatados pela IA.' :
      !titulo ? 'Consulte suas aulas sempre que quiser.' :
      !m.concluidas && !m.aulas.length ? 'Comece pelo primeiro ponto da sua casa.' : 'Continue de onde parou no Palácio.';
    const lista = m.aulas.filter(a => A.avaliados(a[ui.fonte]) || a[ui.fonte].naoAvaliados);
    return `<section class="band ap"><div class="wrap">
      <div class="ap-cab"><h1>Meu progresso</h1>
        <label>Período <select id="ap-periodo">${opcoes([[7,'Últimos 7 dias'],[30,'Últimos 30 dias'],[0,'Todo o histórico']],m.dias)}</select></label>
      </div>
      <div class="ap-hoje">
        <div><small>Próximo passo</small><h2>${revisar ? qtd(r.disponiveis, 'aula para revisar', 'aulas para revisar') : titulo ? esc(titulo) : 'Curso concluído'}</h2>
        <p>${contexto}</p>
        <div class="row"><a class="btn honey" href="${revisar ? '#revisao' : titulo ? '#aula-' + id : '#palacio'}">${revisar ? 'Revisar agora' : titulo ? 'Abrir aula ' + id : 'Ver Palácio'} →</a>
        ${titulo ? `<a href="#prompts" data-foco-ap="${id}">Preparar prompt da aula ${id}</a>` : ''}</div></div>
        <div class="ap-curso"><b>${m.concluidas} de ${m.total} aulas concluídas</b><progress aria-label="Conclusão do curso" max="${m.total}" value="${m.concluidas}"></progress>
        <a href="#revisao">${qtd(r.total, 'cartão', 'cartões')} · ${r.disponiveis} para revisar agora</a>
        ${r.proxima ? `<small>Próximo vencimento agendado em ${data(r.proxima)}</small>` : ''}
        ${r.aguardandoDia ? `<small>${r.aguardandoDia} aguardando a primeira revisão</small>` : ''}</div>
      </div>
      <div class="ap-fontes" role="group" aria-label="Origem dos resultados">${[['app','No aplicativo'],['ia','Avaliações de IA']].map(([k, nome]) => `<button data-fonte-ap="${k}" aria-pressed="${ui.fonte === k}">${nome}</button>`).join('')}</div>
      <p class="muted" role="status">${externa ? `${qtd(m.sessoes.length,'sessão importada','sessões importadas')} no período · Relatos externos não verificados, por data de importação. Não alteram a revisão.` : `${qtd(m.revisoes,'revisão espaçada','revisões espaçadas')} no período · Cada tentativa conta. Pulos contam como erros, exceto por falta de voz.`}</p>
      ${m.frases?.length ? producao(m.frases) : ''}
      ${!A.avaliados(x) && (!externa || !m.sessoes.length) ? `<section class="panel ap-vazio">
        <h2>${externa ? 'Nenhuma avaliação neste período' : 'Nenhuma resposta neste período'}</h2>
        <p>${externa ? 'Importe o JSON de uma sessão para ver os resultados e comparar suas avaliações.' : 'As respostas dos exercícios e das revisões vão mostrar sua evolução aqui.'}</p>
        <a href="${externa ? '#avaliacoes' : '#palacio'}">${externa ? 'Importar avaliação' : 'Ir para o Palácio'} →</a></section>` : `
      <div class="ap-dupla"><section class="panel"><h2>Resultados</h2>${placar(x)}</section>
        <section class="panel"><h2>Acertos sem ajuda por dia</h2>${evolucao(m, ui.fonte)}</section></div>
      ${externa ? `<section class="panel"><h2>Histórico e comparação</h2>${historico(m, ui.escolha)}</section>` : ''}
      <div class="ap-dupla ap-base"><section class="panel">${mapa(m, externa)}</section>
        <section class="panel"><h2>Por aula</h2><p class="muted">Percentual de acertos sem ajuda.</p>
        ${lista.length ? `<ul class="ap-lista">${lista.map(a => `<li><div>${aula(a.id, a.id + '. ' + a.titulo)}<p>${resumo(a[ui.fonte])}</p></div><b>${percentual(a[ui.fonte])}</b></li>`).join('')}</ul>` : '<p>Nenhuma resposta neste período.</p>'}</section></div>
      `}
      </div></section>`;
  }
  P.aprendizagemTela = { html, placar, resumo };
})(globalThis.Palacio);
