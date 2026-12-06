/* Palácio do Inglês — classificar: do desempenho nas questões para a nota FSRS.

   DECISÃO DE ENGENHARIA (ADR 0007), não resultado científico: este mapeamento deve ser
   avaliado com o histórico real de revisões antes de ser tratado como bom.

   Semântica das notas no FSRS (que a regra respeita):
     Again (1) = não recuperou;   Hard (2) = recuperou, com dificuldade;
     Good (3)  = recuperou;       Easy (4) = recuperou sem esforço (não usado: falta medida).

   Unidade avaliada: o cartão de UMA aula, com até 3 questões dela.
   Critério de sucesso da unidade: TODAS as questões respondidas certo, sem a regra revelada
   antes e sem erro deixado sem correção. Qualquer falha material numa questão = a aula não foi
   recuperada (Again). Um cartão por aula é aceitável no MVP porque a regra não transforma uma
   falha material em recuperação.

   1) Resultado de cada questão (até 2 tentativas; `ajuda` de uma tentativa = a ajuda mais forte
      usada ANTES dela: null, 'traducao' ou 'regra'):
        independente           acertou na 1ª, sem ajuda                         sucesso
        autocorrecao           errou a 1ª e acertou a 2ª sem ajuda              sucesso com esforço
                               (só soube que errou, sem ver a resposta)
        com_traducao           acertou com a tradução da frase aberta           falha (Again)
                               (a tradução revela o sentido que o aluno deveria
                               recuperar: é desempenho assistido, não recuperação)
        regra_revelada         acertou depois de ver a regra                     falha
        corrigida_com_ajuda    errou, abriu ajuda, depois acertou                falha
        errada                 errou as 2 tentativas                             falha
        pulada                 pulou (antes ou depois de errar)                  falha
        pendente               ainda sem resolução (sessão incompleta)           sem nota
   2) Nota do cartão:
        alguma pendente                          -> sem nota (o cartão não é atualizado)
        alguma falha                             -> Again (1)
        alguma autocorrecao                      -> Hard (2)
        todas independentes                      -> Good (3)
        Easy (4)                                 -> nunca atribuída automaticamente
   "Recuperação com esforço" medida pelo tempo de resposta não entra na nota: o tempo é guardado
   nos eventos para análise futura, sem um limite validado. */
(function (raiz, nome, fabrica) {
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'classificar', function () {
  const NOTA = Object.freeze({ ERREI: 1, DIFICIL: 2, BOM: 3, FACIL: 4 });
  const NOME_NOTA = Object.freeze({ 1: 'Errei', 2: 'Difícil', 3: 'Bom', 4: 'Fácil' });
  const MAX_TENTATIVAS = 2;
  const SUCESSO = Object.freeze({ independente: 'pleno', autocorrecao: 'esforco' });
  // com_traducao é falha (segunda auditoria, B6): a tradução da frase revela o alvo da recuperação
  const FALHA = Object.freeze(['com_traducao', 'regra_revelada', 'corrigida_com_ajuda', 'errada', 'pulada']);
  const RESULTADOS = Object.freeze([...Object.keys(SUCESSO), ...FALHA, 'pendente']);

  /** Ajuda registrada numa tentativa. Tentativas antigas só tinham `assistida` (sem dizer qual):
      tratadas como regra revelada, a leitura mais conservadora. */
  const ajudaDe = t => t.ajuda !== undefined ? t.ajuda : (t.assistida ? 'regra' : null);

  /**
   * @param reg {{tentativas: {ok: boolean, ajuda?: null|'traducao'|'regra'}[], pulou?: boolean}}
   */
  function resultadoQuestao(reg) {
    const t = (reg && reg.tentativas) || [];
    const k = t.findIndex(x => x.ok);
    if (k === -1) {
      if (reg && reg.pulou) return 'pulada';
      return t.length >= MAX_TENTATIVAS ? 'errada' : 'pendente';
    }
    const ajudas = t.slice(0, k + 1).map(ajudaDe);
    if (ajudas.includes('regra')) return 'regra_revelada';
    if (k === 0) return ajudas[0] === 'traducao' ? 'com_traducao' : 'independente';
    return ajudas.some(a => a) ? 'corrigida_com_ajuda' : 'autocorrecao';
  }

  /** Questão resolvida = tem resultado final (não precisa de mais tentativas). */
  const resolvida = reg => resultadoQuestao(reg) !== 'pendente';

  /** @param resultados lista de resultados das questões do cartão @returns nota 1..3 ou null */
  function notaCartao(resultados) {
    if (!resultados || !resultados.length || resultados.includes('pendente')) return null;
    for (const r of resultados) if (!RESULTADOS.includes(r)) throw new Error(`resultado desconhecido: ${r}`);
    if (resultados.some(r => FALHA.includes(r))) return NOTA.ERREI;
    if (resultados.some(r => SUCESSO[r] === 'esforco')) return NOTA.DIFICIL;
    return NOTA.BOM;
  }

  return { NOTA, NOME_NOTA, MAX_TENTATIVAS, SUCESSO, FALHA, RESULTADOS, resultadoQuestao, resolvida, notaCartao };
});
