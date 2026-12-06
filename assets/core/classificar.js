/* Palácio do Inglês — classificar: do desempenho nas questões para a nota FSRS.

   DECISÃO DE ENGENHARIA (ADR 0009), não resultado científico: este mapeamento deve ser
   avaliado com o histórico real de revisões antes de ser tratado como bom.

   1) Cada questão de uma revisão termina em um destes resultados:
      independente           acertou na 1ª tentativa, sem ajuda nenhuma antes
      autocorrigida          errou a 1ª, acertou a 2ª sem ajuda (só soube que errou)
      assistida              acertou na 1ª, mas depois de abrir tradução ou ver a regra
      corrigida_apos_ajuda   errou, abriu ajuda, depois acertou
      errada                 errou as 2 tentativas
      pulada                 pulou (antes ou depois de errar)
      pendente               ainda sem resolução (sessão interrompida)
   2) Peso de cada resultado como evidência de recuperação independente:
      independente 1 · autocorrigida 0,5 · todos os outros 0.
      Resposta assistida nunca conta como recuperação independente.
   3) Nota do cartão (uma por aula, por revisão):
      alguma questão pendente     -> sem nota (o cartão não é atualizado)
      todas independentes         -> Bom (3)
      soma dos pesos >= metade    -> Difícil (2)
      senão                       -> Errei (1)
      Fácil (4) não é atribuída automaticamente nesta versão. */
(function (raiz, nome, fabrica) {
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'classificar', function () {
  const NOTA = Object.freeze({ ERREI: 1, DIFICIL: 2, BOM: 3, FACIL: 4 });
  const NOME_NOTA = Object.freeze({ 1: 'Errei', 2: 'Difícil', 3: 'Bom', 4: 'Fácil' });
  const MAX_TENTATIVAS = 2;
  const PESO = Object.freeze({ independente: 1, autocorrigida: 0.5, assistida: 0, corrigida_apos_ajuda: 0, errada: 0, pulada: 0 });

  /**
   * @param reg {{tentativas: {ok: boolean, assistida: boolean}[], pulou?: boolean}}
   *   `assistida` numa tentativa = houve ajuda (tradução, regra) ANTES dela.
   */
  function resultadoQuestao(reg) {
    const t = (reg && reg.tentativas) || [];
    const k = t.findIndex(x => x.ok);
    if (k === -1) {
      if (reg && reg.pulou) return 'pulada';
      return t.length >= MAX_TENTATIVAS ? 'errada' : 'pendente';
    }
    if (k === 0) return t[0].assistida ? 'assistida' : 'independente';
    return t.slice(0, k + 1).some(x => x.assistida) ? 'corrigida_apos_ajuda' : 'autocorrigida';
  }

  /** Questão resolvida = tem resultado final (não precisa de mais tentativas). */
  const resolvida = reg => resultadoQuestao(reg) !== 'pendente';

  /** @param resultados lista de resultados (strings) das questões do cartão @returns nota 1..3 ou null */
  function notaCartao(resultados) {
    if (!resultados || !resultados.length || resultados.includes('pendente')) return null;
    for (const r of resultados) if (!(r in PESO)) throw new Error(`resultado desconhecido: ${r}`);
    if (resultados.every(r => r === 'independente')) return NOTA.BOM;
    const soma = resultados.reduce((s, r) => s + PESO[r], 0);
    return soma >= resultados.length / 2 ? NOTA.DIFICIL : NOTA.ERREI;
  }

  return { NOTA, NOME_NOTA, MAX_TENTATIVAS, PESO, resultadoQuestao, resolvida, notaCartao };
});
