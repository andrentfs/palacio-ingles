/* Palácio do Inglês — dificuldades: classifica as evidências em sinais explicáveis (F2, ADR 0011).
   Cada sinal diz o que é e de onde vem. Princípios:
   - ausência de evidência NÃO é baixo desempenho (sinal próprio, sem peso de dificuldade);
   - estudado NÃO é dominado: nenhum sinal afirma domínio nem nível de proficiência;
   - acerto assistido (tradução, regra, ajuda) NÃO é acerto independente, e a ordem no tempo importa:
     uma questão com 2 erros seguidos de 4 acertos independentes NÃO é igual a uma com 4 acertos seguidos de 2 erros;
   - recuperação recente não prova domínio: ela só pesa menos que dificuldade recente;
   - a existência de "erros e acertos" não aumenta a prioridade por si (não há sinal de "contradição");
   - a contagem herdada da v1 é agregada e sem ordem: nunca vira "N tentativas".
   Política de priorização (só ordena o foco; não é nota nem nível) — pelo resultado MAIS RECENTE da questão:
   - último resultado = erro: 2 ou mais erros no histórico → "recorrente" (5); 1 erro → "isolado" (2);
   - último resultado = acerto, com erros antes: houve acerto independente depois do último erro → "recuperacao_independente" (1);
     só acertos com ajuda depois do último erro → "recuperacao_assistida" (2);
   - ordem dos resultados DESCONHECIDA (erros e acertos no mesmo instante, sem como saber a sequência) → "ordem_desconhecida" (2):
     nem recuperação nem dificuldade recente são afirmadas (o id do evento não prova cronologia; ver evidencias.js);
   - sem erros e só acertos com ajuda → "assistido" (2).
   Avaliações de IA importadas (F3, ADR 0012) entram SEPARADAS e com o menor peso: só a sessão externa mais recente da aula conta,
   e só se declarou erro nela e só em aula já iniciada no app ("externa_erro", 1, no máximo um por aula). Acerto externo, com ou sem ajuda, nunca reduz prioridade,
   nunca vira recuperação nem domínio e nunca altera a classificação das tentativas nativas. */
(function (raiz, nome, fabrica) {
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'dificuldades', function () {
  // pesos: usados só para ORDENAR o foco; não são nota nem nível
  const PESO = { recorrente: 5, legado_recorrente: 3, ordem_desconhecida: 2, isolado: 2, legado_isolado: 1, ajuda_apos_empate: 2, recuperacao_assistida: 2, recuperacao_independente: 1, assistido: 2, fsrs_vencida: 3, fsrs_lapso: 2, fsrs_pendente: 1, externa_erro: 1, sem_evidencia: 0 };

  /** Sinais de uma questão. Devolve lista de {tipo, peso, motivo}. */
  function daQuestao(q) {
    const s = [];
    const add = (tipo, motivo) => s.push({ tipo, peso: PESO[tipo], motivo });
    if (q.erros > 0) {
      const sit = q.situacao || 'erro';
      if (sit === 'desconhecida') add('ordem_desconhecida', `${q.erros} erro(s) e acerto(s) no mesmo horário, com a ordem desconhecida: não dá para dizer se houve recuperação ou se a dificuldade é recente`);
      else if (sit === 'recuperacao_independente') add('recuperacao_independente', `${q.erros} erro(s) no histórico, depois acerto independente: recuperação recente, que não prova domínio`);
      else if (sit === 'ajuda_apos_empate') add(sit, 'Erro e acerto independente em ordem desconhecida, seguidos de acerto com ajuda');
      else if (sit === 'recuperacao_assistida') add('recuperacao_assistida', `${q.erros} erro(s) no histórico e depois só acertos com ajuda: ainda sem acerto independente depois do último erro`);
      else if (q.erros >= 2) add('recorrente', `${q.erros} erros registrados e o resultado mais recente foi erro (dificuldade recente)`);
      else add('isolado', '1 erro registrado (isolado), e foi o resultado mais recente');
    }
    if (q.legado >= 2) add('legado_recorrente', 'contagem agregada herdada da versão 1 indica erro repetido (não é número de tentativas)');
    else if (q.legado === 1) add('legado_isolado', 'contagem agregada herdada da versão 1 registra 1 erro (não é número de tentativas)');
    if (q.acertosAssistidos > 0 && q.acertosIndependentes === 0 && q.erros === 0) add('assistido', 'só há acerto com ajuda (tradução, regra ou dica), nenhum independente');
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
  function classificar(ev, externo) {
    const porAula = new Map();
    for (const q of ev.questoes.values()) {
      const l = porAula.get(q.aula) || []; l.push({ q, sinais: daQuestao(q) }); porAula.set(q.aula, l);
    }
    const aulas = new Map();
    for (const a of ev.aulas.values()) {
      const qs = (porAula.get(a.id) || []).sort((x, y) => x.q.id.localeCompare(y.q.id));
      const sa = daAula(a, qs);
      const ext = externo && externo.aulas ? externo.aulas.get(a.id) || null : null;
      if (ext && a.iniciada && ext.ultima && ext.ultima.erros > 0) sa.sinais.push({ tipo: 'externa_erro', peso: PESO.externa_erro, motivo: 'a avaliação de IA importada mais recente desta aula declarou erro (relato externo, não verificado)' });
      const pontos = sa.sinais.reduce((t, x) => t + x.peso, 0) + qs.reduce((t, x) => t + x.sinais.reduce((u, y) => u + y.peso, 0), 0);
      aulas.set(a.id, { aula: a, questoes: qs, sinais: sa.sinais, pontos, externo: ext, tipos: new Set([...sa.sinais, ...qs.flatMap(x => x.sinais)].map(x => x.tipo)) });
    }
    return aulas;
  }

  const GRUPOS = {
    recorrentes: ['recorrente', 'legado_recorrente'],
    assistidos: ['assistido', 'recuperacao_assistida', 'ajuda_apos_empate'],
    fsrs: ['fsrs_vencida', 'fsrs_lapso'],
    sem_evidencia: ['sem_evidencia'],
  };

  return { PESO, GRUPOS, daQuestao, daAula, classificar };
});
