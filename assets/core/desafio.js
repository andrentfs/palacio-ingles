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
      'Una as frases com but, na mesma ordem. I was busy. I helped Ana.', ['I was busy, but I helped Ana.'], 'But indica contraste entre as duas ideias.'],
    ["dentes", 7, "One tooth hurts, but the other teeth are fine. How many hurt?", ["One", "All"], 0, "Escreva a frase inteira. Complete com plural de child. Three ___ are outside.", ["Three children are outside."], "Child e tooth têm plurais irregulares, children e teeth."],
    ["ordinal", 8, "Max finished after Jo but before Liz. Jo came first. Who came second?", ["Liz", "Max"], 1, "Escreva a frase inteira. Complete com ordinal de three. This is my ___ stop.", ["This is my third stop."], "Third indica a terceira posição."],
    ["troco", 9, "A snack costs three dollars. I pay with five. How much change do I get?", ["Two dollars", "Three dollars"], 0, "Escreva a frase inteira. Complete com plural de dollar. The fare is six ___.", ["The fare is six dollars."], "O troco é a diferença entre cinco e três. Com seis, use o plural."],
    ["origem", 10, "Ken lives in Italy but comes from Japan. Where is he from?", ["Italy", "Japan"], 1, "Escreva a frase inteira. Complete com a nacionalidade de quem é do Canadá. Ella is ___.", ["Ella is Canadian."], "From indica origem. Em inglês, nacionalidades começam com maiúscula."],
    ["idioma", 11, "At home I speak French. At work I speak English. Which language do I use at work?", ["English", "French"], 0, "Escreva a frase inteira. Complete com o nome do idioma espanhol. They speak ___.", ["They speak Spanish."], "Spanish é o nome do idioma espanhol."],
    ["relogio", 12, "It is a quarter to eight. What time is it?", ["8:15", "7:45"], 1, "Escreva a frase inteira. Complete com past ou to para indicar 9h15. It is a quarter ___ nine.", ["It is a quarter past nine."], "Past conta minutos depois da hora e to indica quanto falta para a próxima."],
    ["mes", 13, "The course starts in March and ends in May. Which month comes between them?", ["April", "June"], 0, "Escreva a frase inteira. Complete com o mês que vem depois de June. Our trip is in ___.", ["Our trip is in July."], "April vem entre March e May. Depois de June vem July."],
    ["loja", 14, "I need bread and stamps. I stop at the bakery first. What do I buy there?", ["Stamps", "Bread"], 1, "Escreva a frase inteira. Complete com bakery ou bank. I deposit money at the ___.", ["I deposit money at the bank."], "Bakery é padaria e bank é banco."],
    ["saudacao", 15, "It is 8 a.m. and Kim meets a new colleague. How does she greet him?", ["Good night", "Good morning"], 1, "Escreva a frase inteira. Complete com o cumprimento para as 15h, com Good. Good ___, Tom!", ["Good afternoon, Tom!"], "Morning indica manhã e afternoon indica tarde."],
    ["preco", 16, "Two tickets cost twelve dollars in total. Both cost the same. How much is one?", ["Six dollars", "Twelve dollars"], 0, "Escreva a frase inteira. Complete com much ou many para perguntar o preço. How ___ is this scarf?", ["How much is this scarf?"], "How much pergunta o preço. Cada ingresso custa metade do total."],
    ["dados", 17, "My first name is Sam and my last name is Green. What is my surname?", ["Sam", "Green"], 1, "Escreva a frase inteira. Complete com first ou last para perguntar o sobrenome. What is your ___ name?", ["What is your last name?"], "Last name e surname significam sobrenome."],
    ["descricao", 18, "Sam has short hair and a long coat. What is long?", ["The coat", "The hair"], 0, "Escreva a frase inteira. Complete com o contrário de short para cabelo. My sister has ___ hair.", ["My sister has long hair."], "Long descreve comprimento e vem antes do substantivo."],
    ["habito", 19, "I shower before breakfast and read after breakfast. What do I do first?", ["Read", "Shower"], 1, "Escreva a frase inteira. Complete com a forma correta de brush no presente simples. Ben ___ his teeth every morning.", ["Ben brushes his teeth every morning."], "Before indica a primeira ação. Na terceira pessoa, brush recebe es."],
    ["frequencia", 20, "We meet every Tuesday and Thursday. How often do we meet?", ["Twice a week", "Once a week"], 0, "Escreva a frase inteira. Complete com a palavra para duas vezes. She calls ___ a day.", ["She calls twice a day."], "Twice indica duas vezes no período citado."],
    ["gosto", 21, "I love tea but I dislike coffee. Which drink do I enjoy?", ["Coffee", "Tea"], 1, "Escreva a frase inteira. Complete com a forma de swim terminada em ing. I enjoy ___.", ["I enjoy swimming."], "Dislike indica que a pessoa não gosta. Depois de enjoy, use o verbo com ing."],
    ["posse", 22, "This is my bag, but the hat is yours. Who owns the hat?", ["You", "I do"], 0, "Escreva a frase inteira. Complete com mine ou my. That bike belongs to me. It is ___.", ["That bike belongs to me. It is mine."], "Mine e yours substituem a expressão de posse completa."],
    ["adjetivo", 23, "The old bridge is narrow. The new bridge is wide. Which one has more space across?", ["The old one", "The new one"], 1, "Escreva a frase inteira. Complete com o contrário de wide. This path is ___.", ["This path is narrow."], "Wide indica largura grande e narrow significa estreito."],
    ["excesso", 24, "The tea is too hot to drink. Can I drink it now?", ["No", "Yes"], 0, "Escreva a frase inteira. Complete com too ou very para indicar excesso. This suitcase is ___ heavy to lift.", ["This suitcase is too heavy to lift."], "Too antes do adjetivo indica que o excesso impede a ação."],
    ["capacidade", 25, "Ali can swim but cannot dive. Which activity can he do?", ["Dive", "Swim"], 1, "Escreva a frase inteira. Complete com a forma de drive depois de can. My uncle can ___.", ["My uncle can drive."], "Depois de can, use o verbo na forma base."],
    ["curta", 26, "Can Tom skate? No, he can’t. Does Tom know how to skate?", ["No", "Yes"], 0, "Escreva a frase inteira. Complete com o auxiliar de uma resposta curta afirmativa. Does Liv run? Yes, she ___.", ["Does Liv run? Yes, she does."], "A resposta curta repete o auxiliar da pergunta."],
    ["planos", 27, "I am going to study tonight and travel tomorrow. When is the trip?", ["Tonight", "Tomorrow"], 1, "Escreva a frase inteira. Complete com am, is ou are. We ___ going to paint the kitchen.", ["We are going to paint the kitchen."], "Com we, use are antes de going to."],
    ["oferta", 28, "Those bags look heavy. I’ll carry them for you. What is the speaker offering to do?", ["Carry the bags", "Buy new bags"], 0, "Escreva a frase inteira. Complete com will por extenso para oferecer ajuda. I ___ open the door for you.", ["I will open the door for you."], "I’ll é a contração de I will e pode introduzir uma oferta."],
    ["esporte", 29, "I watch tennis but play volleyball. Which sport do I play?", ["Tennis", "Volleyball"], 1, "Escreva a frase inteira. Complete com play ou go. We ___ basketball after school.", ["We play basketball after school."], "Play indica praticar esportes como basquete e vôlei."],
    ["profissao", 30, "I design buildings. My brother fixes cars. Who is the mechanic?", ["My brother", "I am"], 0, "Escreva a frase inteira. Complete com a profissão de quem ensina, derivada de teach. My aunt is a ___.", ["My aunt is a teacher."], "Mechanic é mecânico. Teach com o sufixo er forma teacher."]
  ].map(([id, aula, leitura, opcoes, correta, tarefa, respostas, explica]) =>
    ({ id, aula, leitura, opcoes, correta, tarefa, respostas, explica }));
  // IDs disponíveis inclusive durante a validação de backups antes de carregar o curso.
  const novos = Array.from({ length: 234 }, (_, i) => ({ aula: i + 31, id: 'blocos-' + (i + 31) }));
  pares.push(...novos);
  function preparar(aulas) {
    const porId = new Map(aulas.map(l => [l.id, l]));
    for (const p of novos) {
      const l = porId.get(p.aula), [a, b, alvo] = l.exemplos;
      const correta = (p.aula * 37 % 101) % 2;
      const blocos = alvo.replace(/[.,!?]+$/g, '').split(/\s+/);
      // Ordem estável ao retomar, sem dar a resposta simplesmente lendo de trás para frente.
      for (let i = blocos.length - 1; i > 0; i--) {
        const j = (p.aula * 31 + 1) % i;
        [blocos[i], blocos[j]] = [blocos[j], blocos[i]];
      }
      Object.assign(p, {
        leitura: 'Which sentence means “' + l.exemplos_pt[0] + '”?',
        opcoes: correta ? [b, a] : [a, b], correta,
        tarefa: 'Escreva “' + l.exemplos_pt[2] + '” em inglês, usando todos os blocos uma vez. ' + blocos.join(' · '),
        respostas: [alvo], explica: a + ' — ' + l.exemplos_pt[0] + ' ' + l.regra[0].join(' — ')
      });
    }
  }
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
  return { valido, montar, buscar, preparar };
});
