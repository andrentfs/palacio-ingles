/* ADR 0079. O piloto mantém só o resultado da última tentativa. */
(function (raiz, criar) {
  const m = criar();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio ||= {}).simulado = m;
})(globalThis, function () {
  const questoes = [
    { tipo: 'Leitura', texto: 'The library closes at six on weekdays and four on Saturdays.', pergunta: 'When does it close on Saturday?', opcoes: ['At four', 'At six'], alvo: 'At four' },
    { tipo: 'Leitura', texto: 'Ben missed the bus, so he walked to school.', pergunta: 'How did Ben get to school?', opcoes: ['By bus', 'On foot'], alvo: 'On foot' },
    { tipo: 'Escuta', texto: 'Please bring two cups and three plates.', pergunta: 'How many plates do we need?', opcoes: ['Two', 'Three'], alvo: 'Three' },
    { tipo: 'Escuta', texto: 'I usually drive, but today I took the train.', pergunta: 'How did the speaker travel today?', opcoes: ['By train', 'By car'], alvo: 'By train' },
    { tipo: 'Escrita', pergunta: 'Passe para a negativa usando doesn’t. She lives here.', alvo: "She doesn't live here." },
    { tipo: 'Escrita', pergunta: 'Transforme em pergunta começando com Do. They play tennis.', alvo: 'Do they play tennis?' }
  ];
  const iniciar = (tempo, agora) => ({ v: 1, fim: tempo ? agora + 600000 : null, respostas: [], apoio: false, expirou: false });
  const valido = s => !!s && s.v === 1 && (s.fim === null || (Number.isSafeInteger(s.fim) && s.fim > 0)) &&
    Array.isArray(s.respostas) && s.respostas.length <= questoes.length &&
    s.respostas.every((r,i) => r && typeof r.ok === 'boolean' && typeof r.apoio === 'boolean' && (!r.apoio || questoes[i].tipo === 'Escuta')) &&
    typeof s.apoio === 'boolean' && (!s.apoio || questoes[s.respostas.length]?.tipo === 'Escuta') &&
    typeof s.expirou === 'boolean' && (!s.expirou || (s.fim !== null && s.respostas.length < questoes.length));
  function resumo(s, tipo) {
    const itens = s.respostas.filter((r,i) => questoes[i].tipo === tipo);
    return { feitas: itens.length, independentes: itens.filter(r => r.ok && !r.apoio).length,
      assistidas: itens.filter(r => r.apoio).length, comAjuda: itens.filter(r => r.ok && r.apoio).length };
  }
  return { questoes, iniciar, valido, resumo };
});
