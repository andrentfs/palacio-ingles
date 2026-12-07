/* Palácio do Inglês — sessao: configuração da sessão de estudo com IA externa (F2, ADR 0011).
   Função pura: valida e completa a configuração com padrões; nunca lança erro e nunca devolve
   um valor fora das opções conhecidas. Sem DOM, sem estado do aluno. */
(function (raiz, nome, fabrica) {
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'sessao', function () {
  const dados = typeof module === 'object' && module.exports ? require('./dados.js') : globalThis.Palacio.dados;
  const MODALIDADES = [
    { id: 'revisao', nome: 'Revisão de dificuldades', ajuda: 'Reforça erros recorrentes e pontos que pedem reforço, com exercícios novos.' },
    { id: 'conversacao', nome: 'Conversação guiada', ajuda: 'Uma conversa, uma pergunta por vez, com o que você já estudou.' },
    { id: 'avaliacao', nome: 'Avaliação de conhecimento', ajuda: 'Perguntas novas, sem mostrar as respostas antes.' },
    { id: 'palacio', nome: 'Palácio da Memória', ajuda: 'Recuperação ativa usando as cenas que você já tem.' },
    { id: 'plano', nome: 'Plano de estudo', ajuda: 'Um plano com base no seu progresso e nas revisões pendentes.' },
    { id: 'tutor', nome: 'Tutor adaptativo', ajuda: 'Explicação, recuperação, exercícios e conversa, ajustando a dificuldade.' },
  ];
  const DURACOES = [5, 10, 15, 20, 30];
  const CONTEXTOS = [{ id: 'cotidiano', nome: 'Cotidiano' }, { id: 'profissional', nome: 'Profissional' }, { id: 'viagem', nome: 'Viagem' }];
  const IDIOMAS = [{ id: 'pt', nome: 'Português' }, { id: 'en', nome: 'Inglês simples' }, { id: 'misto', nome: 'Português com inglês aos poucos' }];
  const NIVEIS = [{ id: 'mais_facil', nome: 'Mais fácil' }, { id: 'adequado', nome: 'Adequado ao que estudei' }, { id: 'mais_dificil', nome: 'Mais desafiador' }];
  const CORRECOES = [{ id: 'apos_cada', nome: 'Depois de cada resposta' }, { id: 'ao_final', nome: 'Só no final' }];
  const FOCOS = ['auto', 'aula', 'tema', 'dificuldade'];
  const DIFICULDADES = [
    { id: 'recorrentes', nome: 'Erros que se repetem' },
    { id: 'assistidos', nome: 'Acertos só com ajuda' },
    { id: 'fsrs', nome: 'Revisões vencidas ou com lapso' },
    { id: 'sem_evidencia', nome: 'Estudado, sem respostas registradas' },
  ];

  const PADRAO = Object.freeze({
    modalidade: 'revisao', duracao: 10, foco: 'auto', aula: null, tema: '', dificuldade: 'recorrentes',
    contexto: 'cotidiano', idioma: 'pt', nivel: 'adequado', correcao: 'apos_cada', retorno: true,
  });
  const ids = lista => lista.map(x => x.id !== undefined ? x.id : x);

  /** Completa e saneia a configuração. `problemas` lista o que foi trocado pelo padrão (para testes e para a tela). */
  function normalizar(bruta) {
    const b = bruta && typeof bruta === 'object' && !Array.isArray(bruta) ? bruta : {};
    const problemas = [], c = { ...PADRAO };
    const escolhe = (campo, validos) => {
      if (b[campo] === undefined) return;
      if (validos.includes(b[campo])) c[campo] = b[campo]; else problemas.push(`${campo} inválido`);
    };
    escolhe('modalidade', ids(MODALIDADES)); escolhe('duracao', DURACOES); escolhe('foco', FOCOS);
    escolhe('dificuldade', ids(DIFICULDADES)); escolhe('contexto', ids(CONTEXTOS)); escolhe('idioma', ids(IDIOMAS));
    escolhe('nivel', ids(NIVEIS)); escolhe('correcao', ids(CORRECOES));
    if (b.retorno !== undefined) { if (typeof b.retorno === 'boolean') c.retorno = b.retorno; else problemas.push('retorno inválido'); }
    if (b.aula !== undefined && b.aula !== null) {
      const n = Number(b.aula);
      if (Number.isInteger(n) && n >= 1 && n <= 99999) c.aula = n; else problemas.push('aula inválida');
    }
    if (b.tema !== undefined) {
      if (typeof b.tema === 'string') c.tema = dados.cortarSeguro(b.tema.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim(), 60);   // sem partir um par substituto (emoji)
      else problemas.push('tema inválido');
    }
    // foco manual sem o que ele precisa volta para o automático: a tela nunca fica sem recomendação
    if (c.foco === 'aula' && c.aula === null) { c.foco = 'auto'; problemas.push('foco "aula" sem aula'); }
    if (c.foco === 'tema' && !c.tema) { c.foco = 'auto'; problemas.push('foco "tema" sem tema'); }
    return { config: c, problemas };
  }

  return { MODALIDADES, DURACOES, CONTEXTOS, IDIOMAS, NIVEIS, CORRECOES, FOCOS, DIFICULDADES, PADRAO, normalizar };
});
