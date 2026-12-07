/* Palácio do Inglês — dificuldades: classifica as evidências em sinais explicáveis (F2, ADR 0011).
   Cada sinal diz o que é e de onde vem. Princípios:
   - ausência de evidência NÃO é baixo desempenho (sinal próprio, sem peso de dificuldade);
   - estudado NÃO é dominado: nenhum sinal afirma domínio nem nível de proficiência;
   - acerto assistido (tradução, regra, ajuda) NÃO é acerto independente;
   - a contagem herdada da v1 é agregada: nunca vira "N tentativas";
   - erro recorrente = pelo menos 2 erros em eventos; um único erro é isolado. */
(function (raiz, nome, fabrica) {
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'dificuldades', function () {
  // pesos: usados só para ORDENAR o foco; não são nota nem nível
  const PESO = { recorrente: 5, legado_recorrente: 3, contraditoria: 2, isolado: 2, legado_isolado: 1, assistido: 2, fsrs_vencida: 3, fsrs_lapso: 2, fsrs_pendente: 1, sem_evidencia: 0 };

  /** Sinais de uma questão. Devolve lista de {tipo, peso, motivo}. */
  function daQuestao(q) {
    const s = [];
    const add = (tipo, motivo) => s.push({ tipo, peso: PESO[tipo], motivo });
    if (q.erros >= 2) add('recorrente', `${q.erros} erros registrados nesta questão`);
    else if (q.erros === 1) add('isolado', '1 erro registrado (ainda não é recorrente)');
    if (q.legado >= 2) add('legado_recorrente', 'contagem agregada herdada da versão 1 indica erro repetido (não é número de tentativas)');
    else if (q.legado === 1) add('legado_isolado', 'contagem agregada herdada da versão 1 registra 1 erro (não é número de tentativas)');
    if (q.acertosAssistidos > 0 && q.acertosIndependentes === 0 && q.erros === 0) add('assistido', 'só há acerto com ajuda (tradução, regra ou dica), nenhum independente');
    if (q.erros > 0 && q.acertosIndependentes > 0) add('contraditoria', `há erros e acertos independentes; o mais recente foi ${q.ultimo && q.ultimo.ok && !q.ultimo.assist ? 'acerto independente' : q.ultimo && q.ultimo.ok ? 'acerto assistido' : 'erro ou pulo'}`);
    return s;
  }

  /** Sinais de uma aula, somando as questões e o cartão FSRS. `qs` = questões da aula já analisadas. */
  function daAula(aula, qs) {
    const s = [];
    const add = (tipo, motivo) => s.push({ tipo, peso: PESO[tipo], motivo });
    if (aula.fsrs.situacao === 'vencida') add('fsrs_vencida', 'o cartão FSRS desta aula está vencido');
    if (aula.fsrs.situacao === 'pendente') add('fsrs_pendente', 'aula concluída ainda sem a primeira revisão');
    if (aula.fsrs.lapses > 0 || aula.ultimaNotaFsrs === 1) add('fsrs_lapso', aula.ultimaNotaFsrs === 1 ? 'a última revisão FSRS foi "Errei"' : `${aula.fsrs.lapses} lapso(s) registrado(s) no cartão`);
    const comSinal = qs.some(x => x.sinais.length > 0), comEvento = qs.some(x => x.q.eventos > 0 || x.q.legado > 0);
    if (aula.iniciada && !comEvento) add('sem_evidencia', 'aula estudada, mas sem respostas registradas por questão; isso não indica baixo desempenho');
    return { sinais: s, questoesComSinal: comSinal };
  }

  /** Analisa tudo: para cada aula, seus sinais, os das questões e a pontuação de ordenação. */
  function classificar(ev) {
    const porAula = new Map();
    for (const q of ev.questoes.values()) {
      const l = porAula.get(q.aula) || []; l.push({ q, sinais: daQuestao(q) }); porAula.set(q.aula, l);
    }
    const aulas = new Map();
    for (const a of ev.aulas.values()) {
      const qs = (porAula.get(a.id) || []).sort((x, y) => x.q.id.localeCompare(y.q.id));
      const sa = daAula(a, qs);
      const pontos = sa.sinais.reduce((t, x) => t + x.peso, 0) + qs.reduce((t, x) => t + x.sinais.reduce((u, y) => u + y.peso, 0), 0);
      aulas.set(a.id, { aula: a, questoes: qs, sinais: sa.sinais, pontos, tipos: new Set([...sa.sinais, ...qs.flatMap(x => x.sinais)].map(x => x.tipo)) });
    }
    return aulas;
  }

  const GRUPOS = {
    recorrentes: ['recorrente', 'legado_recorrente'],
    assistidos: ['assistido'],
    fsrs: ['fsrs_vencida', 'fsrs_lapso'],
    sem_evidencia: ['sem_evidencia'],
  };

  return { PESO, GRUPOS, daQuestao, daAula, classificar };
});
