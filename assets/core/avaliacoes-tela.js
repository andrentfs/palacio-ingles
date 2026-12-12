/* Palácio do Inglês — avaliacoes-tela: HTML da seção "Avaliações de IA" (F3, ADR 0012).
   Função pura: recebe um modelo e devolve marcação. Todo texto vindo da IA passa por `esc` e entra como TEXTO; nada daqui
   interpreta HTML, links ou instruções do conteúdo importado. Quem desenha e grava é o app.js. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'avaliacoesTela', function (raiz) {
  const dep = n => (typeof module === 'object' && module.exports) ? require(`./${n}.js`) : raiz.Palacio[n];
  const sessao = dep('sessao');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const NOME_MOD = Object.fromEntries(sessao.MODALIDADES.map(x => [x.id, x.nome]));
  const ESTADO = { concluida: 'Concluída', interrompida: 'Interrompida' };
  const RESULTADO = { independente: 'Acerto independente', assistido: 'Acerto com ajuda', erro: 'Erro', nao_avaliado: 'Não avaliado' };
  const STATUS_PREVIA = {
    nova: { cls: 'ok', txt: 'Nova: ainda não foi importada.' },
    duplicada: { cls: 'info', txt: 'Já importada: esta avaliação, com o mesmo conteúdo, já está no histórico. Importar de novo não muda nada.' },
    conflito: { cls: 'erro', txt: 'Conflito: já existe uma avaliação com este mesmo id e conteúdo DIFERENTE. Nada será alterado. Se quiser trocar, exclua a anterior no histórico e importe esta de novo.' },
    limite: { cls: 'erro', txt: 'Limite de avaliações guardadas atingido (quantidade ou tamanho total). Exclua alguma do histórico para importar esta.' },
  };
  const data = iso => { const d = new Date(iso); return isNaN(d) ? '—' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); };
  const aulasTxt = (ids, titulos) => arr(ids).map(a => `${a}${titulos && titulos.get(a) ? ` (${titulos.get(a)})` : ''}`).join(', ');
  const arr = x => Array.isArray(x) ? x : [];            // nada daqui presume a forma do registro: defesa em profundidade além da validação
  const lista = itens => itens.length ? `<ul class="plist">${itens.map(x => `<li>${x}</li>`).join('')}</ul>` : '';

  function exerciciosV2(exercicios) {
    const campo = (nome, valor) => valor ? `<dt>${nome}</dt><dd>${esc(valor)}</dd>` : '';
    return `<h4>Exercícios avaliados pela IA</h4><ol class="av-exercicios">${exercicios.map(e =>
      `<li><div><strong>Exercício ${esc(e.ordem)} · Aula ${esc(e.aula)}</strong> · ${esc(RESULTADO[e.resultado])}</div>
      <dl>${campo('Atividade', e.tipo)}${campo('Enunciado', e.enunciado)}${campo('Sua resposta', e.resposta)}
      ${campo('Resposta sugerida', e.esperada)}${campo('O que você acertou', e.acertoParcial)}
      ${campo('Explicação', e.explicacao)}${campo('Habilidade', e.habilidade)}${campo('Tipo de erro', e.tipoErro)}
      ${campo('Evidência', e.evidencia)}</dl></li>`).join('')}</ol>`;
  }

  /** Conteúdo de uma sessão (prévia ou detalhe). `d` = dados normalizados; `totais`/`declarados` vêm do app, não da IA. */
  function conteudo(d, totais, declarados, titulos, detalhe = false) {
    function categorias(e) {
      if (!detalhe || e.resultado !== 'erro') return '';
      const grupos = new Set(raiz.Palacio.aprendizagem.classificarErro(e).map(h => h.grupo));
      return `<small class="av-categoria">${grupos.size ? 'Sugestão · ' + esc([...grupos].join(', ')) : 'Sem classificação'}</small>`;
    }
    const linhas = d.versao === 2 ? '' : arr(d.exercicios).map(e => `<tr><td>${esc(e.ordem)}</td><td>${esc(e.aula)}</td><td>${esc(RESULTADO[e.resultado] || e.resultado)}${categorias(e)}</td><td>${esc(e.tipo || '—')}</td><td>${esc(e.resposta || '—')}</td><td>${esc(e.evidencia || '—')}</td></tr>`).join('');
    return `<dl class="av-dl">
        <dt>Modalidade</dt><dd>${esc(NOME_MOD[d.modalidade] || d.modalidade)}</dd>
        <dt>Situação declarada</dt><dd>${esc(ESTADO[d.estado] || d.estado)}${d.motivoInterrupcao ? ` — ${esc(d.motivoInterrupcao)}` : ''}</dd>
        <dt>Aulas relacionadas</dt><dd>${esc(aulasTxt(d.aulas, titulos))}</dd>
        ${d.encerradaEm ? `<dt>Encerrada em (declarado)</dt><dd>${esc(data(d.encerradaEm))}</dd>` : ''}
        <dt>Exercícios feitos</dt><dd>${esc(arr(d.exercicios).length)}</dd>
        ${detalhe ? '' : `<dt>Resultados (contados pelo app)</dt><dd>${esc(totais.independentes)} acerto(s) independente(s) · ${esc(totais.assistidos)} com ajuda · ${esc(totais.erros)} erro(s) · ${esc(totais.naoAvaliados)} não avaliado(s)</dd>`}
        ${declarados ? `<dt>Totais declarados pela IA</dt><dd>${['independentes', 'assistidos', 'erros', 'naoAvaliados'].filter(k => declarados[k] !== undefined).map(k => `${{ independentes: 'independentes', assistidos: 'com ajuda', erros: 'erros', naoAvaliados: 'não avaliados' }[k]} ${esc(declarados[k])}`).join(' · ') || '—'}</dd>` : ''}
      </dl>
      ${arr(d.exercicios).length ? d.versao === 2 ? exerciciosV2(d.exercicios) : `<div class="av-scroll" tabindex="0" role="region" aria-label="Exercícios desta sessão"><table class="av-tab"><caption class="sr-only">Exercícios informados pela IA</caption>
        <thead><tr><th scope="col">Nº</th><th scope="col">Aula</th><th scope="col">Resultado</th><th scope="col">Tipo</th><th scope="col">Resposta</th><th scope="col">Evidência</th></tr></thead><tbody>${linhas}</tbody></table></div>` : '<p class="muted small">Nenhum exercício informado.</p>'}
      ${arr(d.dificuldades).length ? `<h4>Dificuldades observadas (relato da IA)</h4>${lista(arr(d.dificuldades).map(x => `Aula ${esc(x.aula)}${x.questao ? ` · ${esc(x.questao)}` : ''}: ${esc(x.descricao)}`))}` : ''}
      ${arr(d.recuperacoes).length ? `<h4>Recuperações observadas (relato da IA)</h4>${lista(arr(d.recuperacoes).map(x => `Aula ${esc(x.aula)}${x.questao ? ` · ${esc(x.questao)}` : ''}: ${esc(x.descricao)}`))}<p class="muted small">Recuperação não é domínio.</p>` : ''}
      ${d.resumo ? `<h4>Resumo pedagógico (texto da IA)</h4><p class="av-texto">${esc(d.resumo)}</p>` : ''}
      ${arr(d.recomendacoes).length ? `<h4>Recomendações da IA</h4>${lista(arr(d.recomendacoes).map(esc))}<p class="muted small">São sugestões de um texto externo: o app não as trata como fatos observados.</p>` : ''}`;
  }

  /** Transparência da exportação (P2-06): o que o arquivo de progresso leva e o que significa compartilhá-lo. Nada é enviado
      automaticamente; isto só informa. `n` = quantas avaliações de IA estão guardadas. */
  const avisoExportacao = n => `O arquivo de progresso (copiado ou baixado) inclui suas respostas, frases e resumos${n ? ` e as ${n} avaliação(ões) de IA importada(s)` : ', e passa a incluir as avaliações de IA que você importar'}. Se você compartilhar esse arquivo ou esse texto com alguém, estará compartilhando tudo isso. O app não envia nada sozinho.`;
  const SELO = '<p class="av-selo" role="note"><b>Origem: externa e não verificada.</b> Estes dados foram escritos por uma IA fora do app. O app confere a forma e a coerência, mas não prova que a IA avaliou bem. Não é nota, nível nem domínio.</p>';

  /** modelo: {historico, max, texto, arquivo, previa, erroEntrada, detalhe, excluindo, mensagem, titulos, ocupado} */
  function html(m) {
    const msg = m.mensagem ? `<div class="panel av-msg av-${esc(m.mensagem.tipo)}" id="ai-msg" role="${m.mensagem.tipo === 'erro' ? 'alert' : 'status'}" tabindex="-1"><p>${esc(m.mensagem.texto)}</p></div>` : '';
    let previa = '';
    if (m.erroEntrada) previa = `<div class="panel av-erro" id="ai-previa" role="alert" tabindex="-1"><h3>Não foi possível ler</h3><p>${esc(m.erroEntrada)}</p><p class="muted small">Nada foi importado.</p></div>`;
    else if (m.previa && !m.previa.ok) previa = `<div class="panel av-erro" id="ai-previa" role="alert" tabindex="-1"><h3>Esta avaliação foi recusada</h3>
        <p>O JSON não segue o contrato (palacio/avaliacao-ia, versões 1 e 2). Nada foi importado. Corrija na IA ou no texto e confira de novo.</p>
        <ul class="plist">${m.previa.erros.slice(0, 15).map(x => `<li>${esc(x)}</li>`).join('')}</ul>${m.previa.erros.length > 15 ? `<p class="muted small">… e mais ${esc(m.previa.erros.length - 15)} problema(s).</p>` : ''}</div>`;
    else if (m.previa) {
      const p = m.previa, st = STATUS_PREVIA[p.status] || STATUS_PREVIA.limite;
      previa = `<div class="panel" id="ai-previa" tabindex="-1" aria-labelledby="ai-previa-t"><h3 id="ai-previa-t">Prévia — confira antes de importar</h3>
        ${SELO}<p class="av-status av-${st.cls}" role="status">${esc(st.txt)}</p>
        ${p.origem === 'bloco-markdown' ? '<p class="muted small">O JSON foi extraído do único bloco de código da resposta; o texto em volta foi ignorado.</p>' : ''}
        ${arr(p.avisos).length ? `<div class="av-avisos"><h4>Avisos de coerência (${esc(arr(p.avisos).length)})</h4>${lista(arr(p.avisos).map(esc))}</div>` : '<p class="muted small">Nenhum aviso de coerência.</p>'}
        ${conteudo(p.dados, p.totais, p.totaisDeclarados, m.titulos)}
        <p class="muted small">Importar guarda esta avaliação neste navegador, separada das suas respostas e revisões; ela entra no arquivo de progresso exportado. <b>Não cria cartões, não altera revisões espaçadas e não marca nada como estudado.</b></p>
        <div class="row"><button class="btn honey" data-act="ai-confirmar" id="ai-confirmar"${p.status === 'nova' && !m.ocupado ? '' : ' disabled'}>Importar esta avaliação</button><button class="btn ghost" data-act="ai-cancelar">Cancelar</button></div></div>`;
    }
    const hist = m.historico.length ? `<ul class="av-hist">${m.historico.map(r => `<li class="panel"><div>
        <b>${esc(NOME_MOD[r.dados.modalidade] || r.dados.modalidade)}</b> · ${esc(ESTADO[r.dados.estado])} · ${r.dados.aulas.length === 1 ? 'Aula' : 'Aulas'} ${esc(arr(r.dados.aulas).join(', '))}
        <div class="muted small">Importada em ${esc(data(r.importadaEm))} · ${esc(arr(r.dados.exercicios).length)} ${r.dados.exercicios.length === 1 ? 'exercício' : 'exercícios'} · ${esc(r.totais.independentes)} sem ajuda · ${esc(r.totais.assistidos)} com ajuda · ${esc(r.totais.erros)} ${r.totais.erros === 1 ? 'erro' : 'erros'}${arr(r.avisos).length ? ` · ${esc(arr(r.avisos).length)} aviso(s)` : ''} · <span class="av-tag">externa, não verificada</span></div></div>
        <div class="row"><button class="btn ghost" data-act="ai-ver" data-id="${esc(r.id)}" aria-label="Ver detalhes da avaliação de ${esc(NOME_MOD[r.dados.modalidade] || r.dados.modalidade)} importada em ${esc(data(r.importadaEm))}">Ver detalhes</button>
        <button class="btn ghost" data-act="ai-excluir" data-id="${esc(r.id)}" aria-label="Excluir a avaliação de ${esc(NOME_MOD[r.dados.modalidade] || r.dados.modalidade)} importada em ${esc(data(r.importadaEm))}">Excluir</button></div></li>`).join('')}</ul>`
      : '<div class="panel" id="ai-vazio"><p><b>Nenhuma avaliação importada ainda.</b></p><p class="muted small">Isso é normal: o estudo no app funciona sem IA. Quando você fizer uma sessão com um prompt da seção Prompts e a IA devolver o JSON, cole-o acima.</p></div>';
    const painel = raiz.Palacio?.aprendizagemTela;
    const mapa = m.detalhe && painel ? raiz.Palacio.aprendizagem.mapaExterno([m.detalhe]) : [];
    let detalhe = '';
    if (m.detalhe) detalhe = `<div class="panel" id="ai-detalhe" tabindex="-1" aria-labelledby="ai-detalhe-t"><h3 id="ai-detalhe-t">Detalhes da avaliação</h3>${SELO}
        <p class="muted small">Id da sessão: <code>${esc(m.detalhe.id)}</code> · importada em ${esc(data(m.detalhe.importadaEm))}</p>
        ${arr(m.detalhe.avisos).length ? `<div class="av-avisos"><h4>Avisos guardados na importação</h4>${lista(arr(m.detalhe.avisos).map(esc))}</div>` : ''}
        ${painel ? painel.placar(m.detalhe.totais) : ''}
        ${mapa.length ? `<h4>Temas sugeridos pelo relato</h4><div class="ap-temas">${mapa.map(h => `<span>${esc(h.nome)}${h.recuperacoes ? ' · recuperação relatada' : ''}</span>`).join('')}</div>` : ''}
        ${conteudo(m.detalhe.dados, m.detalhe.totais, m.detalhe.totaisDeclarados, m.titulos, !!painel)}
        <div class="row"><button class="btn ghost" data-act="ai-fechar">Fechar detalhes</button></div></div>`;
    let excluir = '';
    if (m.excluindo) excluir = `<div class="panel av-erro" id="ai-excluir-painel" role="alertdialog" aria-labelledby="ai-excluir-t" aria-describedby="ai-excluir-d" tabindex="-1"><h3 id="ai-excluir-t">Excluir esta avaliação?</h3>
        <p id="ai-excluir-d">A avaliação ${esc(NOME_MOD[m.excluindo.dados.modalidade] || m.excluindo.dados.modalidade)} (id <code>${esc(m.excluindo.id)}</code>) sai do histórico e deixa de influenciar os próximos prompts. Seu progresso de estudo, as respostas registradas e as revisões espaçadas não são tocados.</p>
        <div class="row"><button class="btn" data-act="ai-excluir-ok" data-id="${esc(m.excluindo.id)}">Excluir avaliação</button><button class="btn ghost" data-act="ai-excluir-nao">Manter</button></div></div>`;
    return `<section class="band hero"><div class="wrap">
      <div class="kicker">Estudar com uma IA (opcional)</div>
      <h1>Avaliações de IA</h1>
      <p><a href="#progresso" id="av-progresso">Comparar sessões no painel →</a></p>
      <p class="lead">Depois de uma sessão com um prompt, importe aqui a avaliação que a IA devolveu. Ela fica guardada só neste navegador, separada das suas respostas e revisões (não conta como evidência do app), e só ajuda a escolher o foco dos próximos prompts. Atenção: as avaliações importadas ficam incluídas no arquivo de progresso que você exportar.</p>
    </div></section>
    <section class="band"><div class="wrap">
      <div class="panel"><p class="small" role="note"><b>Privacidade e confiança:</b> nada é enviado a lugar nenhum; o texto é lido só neste navegador. O conteúdo vem de fora e é tratado como texto não confiável: nunca é executado nem seguido como instrução.</p>
        <p class="small" role="note" id="ai-exportacao"><b>Exportação:</b> as avaliações importadas ficam incluídas no arquivo de progresso que você copiar ou baixar. Ao compartilhar esse arquivo, você compartilha também suas respostas, resumos e estas avaliações.</p></div>
      ${msg}
      <div class="panel"><h2 id="ai-imp-t">Importar uma avaliação</h2>
        <p class="muted small">Cole o JSON que a IA devolveu (ou a resposta inteira, se tiver um único bloco <code>json</code>), ou escolha um arquivo. Você confere uma prévia e só então confirma.</p>
        <div class="pfield"><label for="ai-texto">Texto da avaliação (JSON)</label>
          <textarea id="ai-texto" class="wide" rows="8" spellcheck="false" autocomplete="off" aria-describedby="ai-texto-d">${esc(m.texto)}</textarea>
          <span class="muted small" id="ai-texto-d">Até 60.000 caracteres.</span></div>
        <div class="pfield"><label for="ai-arquivo">Ou escolha um arquivo (.json, .txt ou .md)</label>
          <input type="file" id="ai-arquivo" accept=".json,.txt,.md,application/json,text/plain,text/markdown" aria-describedby="ai-arquivo-d">
          <span class="muted small" id="ai-arquivo-d"><span id="ai-nome-arquivo">${m.arquivo ? `Arquivo lido: ${esc(m.arquivo)}. ` : ''}</span>O arquivo é lido aqui no navegador, até 120 KB.</span></div>
        <div class="row"><button class="btn honey" data-act="ai-conferir" id="ai-conferir">Conferir</button><button class="btn ghost" data-act="ai-limpar">Limpar</button></div></div>
      ${previa}${excluir}
      <div class="panel" aria-labelledby="ai-hist-t" style="margin-top:16px"><h2 id="ai-hist-t">Histórico (${esc(m.historico.length)} de ${esc(m.max)})</h2>${hist}</div>
      ${detalhe}
    </div></section>`;
  }
  return { html, esc, avisoExportacao };
});
