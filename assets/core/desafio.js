/* ADR 0061. Pares inéditos por aula. Cada par é usado em um único mês. */
(function (raiz, criar) {
  const m = criar();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio ||= {}).desafio = m;
})(globalThis, function () {
  // Identificador estável, aula, leitura, alternativas, índice correto, produção, gabaritos, explicação.
  const pares = [
    ['rotina', 1, 'Lily walks to work except on Fridays. When does she use another way to get there?', ['On Fridays', 'On Mondays'], 0,
      'Passe para a negativa com doesn’t. Lily walks to work.', ["Lily doesn't walk to work."], 'Com she, use doesn’t e o verbo sem s. Except significa exceto.'],
    ['pergunta', 1, 'Leo works at home on Tuesdays. Where is he on Tuesday mornings during work?', ['At the office', 'At home'], 1,
      'Transforme em pergunta com Does. Leo works at home.', ['Does Leo work at home?'], 'Does já marca a terceira pessoa. O verbo volta à forma base.'],
    ['plural', 1, 'My cousins live in Recife and visit Natal. Where is their home?', ['Natal', 'Recife'], 1,
      'Transforme em pergunta com Do. Your cousins live in Recife.', ['Do your cousins live in Recife?'], 'Com sujeito no plural, use do e o verbo base.'],
    ['sujeito', 2, 'Eva and I share a desk. Who does “we” refer to?', ['Eva alone', 'Eva and the speaker'], 1,
      'Substitua Eva and I por um pronome. Eva and I share a desk.', ['We share a desk.'], 'We inclui quem fala e pelo menos mais uma pessoa.'],
    ['grupo', 2, 'I see two dogs. They are playing. What does “they” refer to?', ['The dogs', 'The speaker'], 0,
      'Troque The dogs por um pronome. The dogs are playing.', ['They are playing.'], 'They retoma um grupo, inclusive de animais.'],
    ['objeto', 2, 'Mia calls Ben. He answers her. Who answers?', ['Mia', 'Ben'], 1,
      'Troque Ben por um pronome. Mia calls Ben.', ['Mia calls him.'], 'He é sujeito. Como objeto de calls, use him.'],
    ['artigo', 3, 'A bird lands on my roof. The bird sings. Is this the same bird?', ['Yes', 'No'], 0,
      'Complete a frase inteira com a ou an. We saw ___ eagle.', ['We saw an eagle.'], 'The retoma o pássaro já citado. Eagle começa com som de vogal.'],
    ['som', 3, 'I bought a book and a pen. How many items did I buy?', ['One', 'Two'], 1,
      'Complete a frase inteira com a ou an. It is ___ useful tool.', ['It is a useful tool.'], 'Cada artigo introduz um item. Useful começa com o som de y em yes.'],
    ['lugar', 4, 'My keys are under the chair. Where should I look?', ['Below the seat', 'On the seat'], 0,
      'Use on para dizer em inglês que as chaves estão sobre a mesa. Comece com The keys.', ['The keys are on the table.'], 'Under indica embaixo. On indica contato com a superfície.'],
    ['cidade', 4, 'They live in Lima and travel to Cusco. Which city do they live in?', ['Cusco', 'Lima'], 1,
      'Complete a frase inteira com in, on ou at. We live ___ Miami.', ['We live in Miami.'], 'Use in para indicar a cidade onde alguém mora.'],
    ['tempo', 5, 'The show starts at eight and ends at ten. When does it begin?', ['At eight', 'At ten'], 0,
      'Complete a frase inteira com in, on ou at. The bus leaves ___ noon.', ['The bus leaves at noon.'], 'Use at para horários e para noon, meio-dia.'],
    ['semana', 5, 'I run on Saturdays and rest on Sundays. When do I rest?', ['Saturday', 'Sunday'], 1,
      'Complete a frase inteira com in, on ou at. I swim ___ Mondays.', ['I swim on Mondays.'], 'Use on com dias da semana.'],
    ['causa', 6, 'I stayed home because I was sick. Why did I stay home?', ['Illness', 'Bad weather'], 0,
      'Una as frases com because, na mesma ordem. I left early. I was tired.', ['I left early because I was tired.'], 'Because apresenta a causa de uma ação.'],
    ['contraste', 6, 'It was cold, but we went out. Did we stay home?', ['Yes', 'No'], 1,
      'Una as frases com but, na mesma ordem. I was busy. I helped Ana.', ['I was busy, but I helped Ana.'], 'But indica contraste entre as duas ideias.']
  ].map(([id, aula, leitura, opcoes, correta, tarefa, respostas, explica]) =>
    ({ id, aula, leitura, opcoes, correta, tarefa, respostas, explica }));
  const buscar = id => pares.find(p => p.id === id);
  function valido(d) {
    if (!d || d.v !== 1 || !Array.isArray(d.meses) || d.meses.length > Math.floor(pares.length / 3)) return false;
    const usados = new Set(), meses = new Set();
    for (const x of d.meses) {
      if (!x || typeof x.mes !== 'string' || !/^\d{4}-(0[1-9]|1[012])$/.test(x.mes) || meses.has(x.mes) ||
          !Array.isArray(x.ids) || x.ids.length !== 3 || new Set(x.ids.map(id => buscar(id)?.aula)).size !== 3 ||
          !Array.isArray(x.acertos) || x.acertos.length > 6 || !x.acertos.every(v => typeof v === 'boolean')) return false;
      meses.add(x.mes);
      for (const id of x.ids) {
        if (!buscar(id) || usados.has(id)) return false;
        usados.add(id);
      }
    }
    return true;
  }
  function montar(s, mes) {
    const anteriores = s.desafio?.meses || [], atual = anteriores.find(x => x.mes === mes);
    if (atual) return atual;
    const usados = new Set(anteriores.flatMap(x => x.ids)), erros = new Map();
    for (const e of s.eventos) if (e.k === 'tentativa' && e.n === 1 && !e.ok && !e.contestada)
      erros.set(e.aula, (erros.get(e.aula) || 0) + 1);
    const aulas = new Map();
    for (const p of pares) if (!usados.has(p.id) && s.aulas[p.aula]?.status === 'concluido' && !aulas.has(p.aula)) aulas.set(p.aula, p.id);
    if (aulas.size < 3) return null;
    const ids = [...aulas].sort(([a], [b]) => (erros.get(b) || 0) - (erros.get(a) || 0)).slice(0, 3).map(([, id]) => id);
    return { mes, ids, acertos: [] };
  }
  return { valido, montar, buscar };
});
