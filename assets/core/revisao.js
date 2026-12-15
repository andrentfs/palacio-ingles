/* Palácio do Inglês — revisão: o que revisar hoje, quais questões usar e o andamento
   de um cartão. Funções puras; quem grava é o app.

   Fluxo de um cartão (uma aula):
   1. o aluno vê só o ponto do palácio (dia, móvel, título) — a regra NÃO aparece;
   2. responde N questões da aula; cada uma tem até 2 tentativas, pode pular, pode abrir a
      tradução da frase (ajuda 'traducao' naquela questão) e pode pedir para ver a regra
      (ajuda 'regra' em todas as respostas seguintes);
   3. com todas resolvidas, a nota sai de classificar.js e vai uma vez para o FSRS;
   4. só então a cena e a regra são mostradas.
   Um cartão é atualizado no máximo uma vez por revisão. Ele volta no mesmo dia só se o
   próprio FSRS marcar (reaprendizagem após "Errei").

   Disponível para revisão:
   - cartão revisado antes: quando o horário calculado pelo FSRS chegou (sem arredondar);
   - cartão pendente (aula concluída, nunca avaliada): a partir do dia local seguinte ao
     da conclusão. Revisar minutos depois de estudar não mede retenção (ADR 0007). */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'revisao', function (raiz) {
  const dep = n => (typeof module === 'object' && module.exports) ? require(`./${n}.js`) : raiz.Palacio[n];
  const tempo = dep('tempo');
  const classificar = dep('classificar');

  const QUESTOES_POR_CARTAO = 3;
  const LIMITE_POR_SESSAO = 10;
  // questões que exigem produzir a resposta vêm primeiro
  const PRIORIDADE = { traduzir: 0, erro: 1, lacuna: 2, ditado: 3, escolha: 4, pausa: 5, ordem: 6 };

  function disponivel(entrada, agora) {
    if (!entrada) return false;
    if (entrada.pendente) return !entrada.desde || entrada.desde < tempo.diaLocal(agora);
    return !!entrada.cartao && new Date(entrada.cartao.dueAt).getTime() <= agora.getTime();
  }

  /** Cartões disponíveis agora, na ordem em que entram: vencidos (mais antigo primeiro), depois pendentes.
      `existe(aula)` filtra aulas que não estão mais no curso (o cartão fica guardado, fora da fila). */
  function fila(estado, agora, limite = LIMITE_POR_SESSAO, existe = () => true) {
    const vencidos = [], pendentes = [];
    for (const [aula, ent] of Object.entries(estado.fsrs.cartoes)) {
      if (!existe(aula) || !disponivel(ent, agora)) continue;
      if (ent.pendente) pendentes.push({ aula: +aula, motivo: 'primeira', chave: ent.desde || '' });
      else vencidos.push({ aula: +aula, motivo: 'vencida', chave: ent.cartao.dueAt });
    }
    const ord = (a, b) => (a.chave < b.chave ? -1 : a.chave > b.chave ? 1 : a.aula - b.aula);
    return [...vencidos.sort(ord), ...pendentes.sort(ord)].slice(0, limite).map(({ aula, motivo }) => ({ aula, motivo }));
  }

  /** Números para a tela: quantos agora, quantos só amanhã e o próximo horário marcado. */
  function resumo(estado, agora, existe = () => true) {
    let disponiveis = 0, aguardandoDia = 0, proxima = null;
    for (const [aula, ent] of Object.entries(estado.fsrs.cartoes)) {
      if (!existe(aula)) continue;
      if (disponivel(ent, agora)) { disponiveis++; continue; }
      if (ent.pendente) { aguardandoDia++; continue; }
      if (ent.cartao && (!proxima || ent.cartao.dueAt < proxima)) proxima = ent.cartao.dueAt;
    }
    return { disponiveis, aguardandoDia, proxima, total: Object.keys(estado.fsrs.cartoes).filter(existe).length };
  }

  /** Itens da aula que podem virar questão de revisão, com o tipo usado na prioridade. */
  function itensDa(aula, { semAudio } = {}) {
    const ex = (aula.exercicios || []).map(e => ({ id: e.id, tipo: e.tipo, item: e }));
    const pz = (aula.paradas || []).map(p => ({ id: p.id, tipo: 'pausa', item: p }));
    return [...ex, ...pz].filter(x => x.id && !(semAudio && x.tipo === 'ditado'));
  }

  /**
   * Escolhe as questões da revisão, de forma determinística:
   * mais erros primeiro, depois as vistas há mais tempo (ou nunca), depois as de produção,
   * depois o ID. `opcoes.extra` é uma referência virtual (a frase do aluno) que ocupa uma vaga. Erros = linha de base legada (legado.errosId, de antes dos eventos) + eventos
   * de erro da versão atual da questão. `estado.erros` não entra: ele é o contador vivo da
   * prática e já está nos eventos (somar os dois contava o mesmo erro duas vezes).
   */
  function escolherQuestoes(aula, estado, opcoes = {}) {
    const n = opcoes.n || QUESTOES_POR_CARTAO;
    const itens = itensDa(aula, opcoes);
    const versao = {};
    for (const x of itens) versao[x.id] = x.item && Number.isInteger(x.item.v) ? x.item.v : null;
    const visto = {}, errosEv = {};
    for (const ev of estado.eventos) {
      if (ev.k !== 'tentativa' && ev.k !== 'pulou') continue;
      if (!visto[ev.q] || ev.t > visto[ev.q]) visto[ev.q] = ev.t;
      const outraVersao = ev.v != null && versao[ev.q] != null && ev.v !== versao[ev.q];
      if ((ev.k === 'pulou' || ev.ok === false) && !ev.contestada && ev.motivo !== 'sem-voz' && !outraVersao) errosEv[ev.q] = (errosEv[ev.q] || 0) + 1;
    }
    const base = (estado.legado && estado.legado.errosId) || {};
    const erros = id => (Number(base[id]) || 0) + (errosEv[id] || 0);
    const ordenados = itens
      .sort((a, b) => erros(b.id) - erros(a.id)
        || (visto[a.id] || '').localeCompare(visto[b.id] || '')
        || PRIORIDADE[a.tipo] - PRIORIDADE[b.tipo]
        || a.id.localeCompare(b.id));
    // tipos diferentes primeiro (mais de um jeito de recuperar a mesma regra); depois completa
    const escolhidos = [], tipos = new Set();
    for (const x of ordenados) if (escolhidos.length < n && !tipos.has(x.tipo)) { escolhidos.push(x); tipos.add(x.tipo); }
    for (const x of ordenados) if (escolhidos.length < n && !escolhidos.includes(x)) escolhidos.push(x);
    const ids = escolhidos.map(x => x.id);
    // ADR 0031: a frase do aluno (referência virtual) ocupa UMA das vagas do cartão, a última; não cria vaga extra
    if (opcoes.extra && !ids.includes(opcoes.extra)) { if (ids.length >= n) ids[ids.length - 1] = opcoes.extra; else ids.push(opcoes.extra); }
    return ids;
  }

  /** Identificador de sessão: único por aparelho e instante. */
  const novoId = (prefixo = 's') => `${prefixo}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

  /** Sessão de um cartão, guardada em estado.revisaoAtual para sobreviver a recarregamentos.
      `id` liga a sessão às evidências e à linha do revlog; uma sessão vira no máximo uma revisão.
      `versoes` {id: versão} guarda a versão de cada questão no início: se o conteúdo mudar no meio,
      a sessão é interrompida em vez de juntar evidências de versões diferentes. */
  function iniciarCartao(aulaId, questoes, agoraIso, id, versoes) {
    const regs = {};
    for (const q of questoes) regs[q] = { tentativas: [], pulou: false, ajuda: false };
    const v = {};
    for (const q of questoes) v[q] = versoes && Number.isInteger(versoes[q]) ? versoes[q] : null;
    return { id: id || novoId(), aula: aulaId, questoes: [...questoes], versoes: v, regs, regraVista: false, iniciada: agoraIso };
  }

  /** A sessão ainda corresponde ao catálogo? `versaoDe(q)` devolve a versão atual ou undefined. */
  function versoesMudaram(sessao, versaoDe) {
    return sessao.questoes.some(q => {
      const atual = versaoDe(q);
      if (atual === undefined) return true;
      const v = sessao.versoes ? sessao.versoes[q] : null;
      return v != null && atual != null && v !== atual;
    });
  }

  /** Ajuda numa questão (tradução aberta): as tentativas seguintes dela levam ajuda 'traducao'. */
  function marcarAjuda(sessao, q) { sessao.regs[q].ajuda = true; }
  /** "Não lembro: mostrar a regra": vale para todas as questões ainda não resolvidas. */
  function marcarRegra(sessao) { sessao.regraVista = true; }

  /** Ajuda mais forte em vigor para a próxima tentativa desta questão. */
  const ajudaAtual = (sessao, q) => (sessao.regraVista ? 'regra' : sessao.regs[q].ajuda ? 'traducao' : null);

  function tentar(sessao, q, ok) {
    const r = sessao.regs[q];
    if (!r || classificar.resolvida(r)) throw new Error(`questão já resolvida ou desconhecida: ${q}`);
    r.tentativas.push({ ok: !!ok, ajuda: ajudaAtual(sessao, q) });
    return classificar.resultadoQuestao(r);
  }

  /** "Minha resposta também estava certa": vale só para a última tentativa registrada. */
  function contestar(sessao, q) {
    const r = sessao.regs[q], t = r && r.tentativas[r.tentativas.length - 1];
    if (!t || t.ok) return classificar.resultadoQuestao(r);
    t.ok = true;
    return classificar.resultadoQuestao(r);
  }

  function pular(sessao, q) {
    const r = sessao.regs[q];
    if (!r || classificar.resolvida(r)) throw new Error(`questão já resolvida ou desconhecida: ${q}`);
    r.pulou = true;
  }

  const atual = sessao => sessao.questoes.find(q => !classificar.resolvida(sessao.regs[q])) || null;
  const resultados = sessao => sessao.questoes.map(q => classificar.resultadoQuestao(sessao.regs[q]));
  const nota = sessao => classificar.notaCartao(resultados(sessao));

  /** Uma sessão de cartão começada num dia local anterior não é retomada: as tentativas ficam
      como evidência, mas o cartão não recebe nota. */
  const expirou = (sessao, agora) => tempo.diaLocal(sessao.iniciada) !== tempo.diaLocal(agora);

  /** Guarda o resultado de uma revisão no estado: cartão novo e linha completa no revlog.
      A linha leva tudo o que é preciso para auditar e refazer a revisão: sessão, eventos de
      evidência, questões com versão, tentativas, nota, cartão antes e depois, biblioteca e
      configuração (a configuração completa fica uma vez em estado.fsrs.configs[hash]). */
  function aplicarRevisao(estado, sessao, notaFsrs, saida, agendador, agoraIso, cartaoAntes) {
    if (sessao.id && estado.fsrs.revlog.some(r => r.sessao === sessao.id)) throw new Error(`sessão ${sessao.id} já aplicada`);
    const desc = agendador && typeof agendador === 'object' ? agendador : null;
    let ag = null;
    if (desc) {
      ag = { lib: desc.lib, versao: desc.versao, modelo: desc.modelo, fuzz: desc.fuzz, configHash: desc.configHash };
      estado.fsrs.configs = estado.fsrs.configs || {};
      if (desc.config && desc.configHash && !estado.fsrs.configs[desc.configHash]) estado.fsrs.configs[desc.configHash] = desc.config;
    }
    estado.fsrs.cartoes[String(sessao.aula)] = { cartao: saida.cartao, atualizadoEm: agoraIso };
    estado.fsrs.revlog.push({
      sessao: sessao.id, aula: sessao.aula, inicio: sessao.iniciada, t: agoraIso, nota: notaFsrs,
      modelo: desc ? `${desc.lib} ${desc.versao}; ${desc.modelo}; sem fuzz` : agendador,
      agendador: ag,
      eventos: (estado.eventos || []).filter(e => e.sessao && e.sessao === sessao.id).map(e => e.id),
      questoes: sessao.questoes.map(q => ({ id: q, v: sessao.versoes ? sessao.versoes[q] : null })),
      tentativas: sessao.questoes.map(q => sessao.regs[q].tentativas.map(t => ({ ...t }))),
      pulos: sessao.questoes.map(q => !!sessao.regs[q].pulou),
      resultados: resultados(sessao), regraVista: sessao.regraVista,
      cartaoAntes: cartaoAntes || null, antes: saida.log, depois: saida.cartao,
    });
  }

  return {
    QUESTOES_POR_CARTAO, LIMITE_POR_SESSAO, PRIORIDADE,
    disponivel, fila, resumo, itensDa, escolherQuestoes,
    novoId, iniciarCartao, versoesMudaram, marcarAjuda, marcarRegra, ajudaAtual, tentar, contestar, pular, atual, resultados, nota, expirou, aplicarRevisao,
  };
});
