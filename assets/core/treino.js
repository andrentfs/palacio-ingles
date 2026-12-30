/* Palácio do Inglês — treino: sessão curta só com o que o aluno errou (ADR 0033).
   Escolhe questões do curso, controla a rodada e nada mais. A tentativa vira evidência com ctx 'treino'; o cartão FSRS e
   a agenda não mudam (treinar o erro minutos depois não mede retenção, ADR 0007). Funções puras. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'treino', function (raiz) {
  const dep = n => (typeof module === 'object' && module.exports) ? require(`./${n}.js`) : raiz.Palacio[n];
  const POR_SESSAO = 10;

  // As variações são revisadas junto com a frase original. A primeira fase é a lacuna da aula.
  const variacoes = new Map([
    ['a001-x1', ['My dad ___ the train to work.', 'take', 'takes']],
    ['a001-x7', ['She ___ math on Mondays.', 'teach', 'teaches']],
    ['a002-x1', ['My sister is tired, so ___ is going to bed.', 'ela', 'she']],
    ['a003-x1', ['He ate ___ orange after lunch.', 'um ou uma', 'an']],
    ['a004-x1', ['They live ___ Toronto.', 'em', 'in']],
    ['a005-x1', ['The festival takes place ___ July.', 'em', 'in']],
    ['a006-x1', ['I called him, ___ he did not answer.', 'mas', 'but']],
    ["a007-x1", ["These ___ are sharp.", "knife", "knives"]],
    ["a008-x1", ["Today is her ___ birthday.", "21º", "twenty-first"]],
    ["a009-x1", ["The ticket costs ___ dollars.", "7", "seven"]],
    ["a010-x1", ["Ana is from Mexico. She is ___.", "nacionalidade", "Mexican"]],
    ["a011-x1", ["Our coach ___ Italian.", "speak", "speaks"]],
    ["a012-x1", ["It's ten ___ four.", "4h10, horário britânico", "past"]],
    ["a013-x1", ["Our winter course starts in ___.", "primeiro mês do ano", "January"]],
    ["a014-x1", ["I bought the medicine at the ___.", "farmácia", "pharmacy"]],
    ["a015-x1", ["What's your last ___?", "nome", "name"]],
    ["a016-x1", ["How much ___ those boots?", "be", "are"]],
    ["a017-x1", ["___ do you work?", "onde", "Where"]],
    ["a018-x1", ["The dog has a ___ tail.", "longo", "long"]],
    ["a019-x1", ["We ___ dinner at eight.", "ter", "have"]],
    ["a020-x1", ["I go there ___ a year.", "duas vezes", "twice"]],
    ["a021-x1", ["My dad enjoys ___ home.", "walk", "walking"]],
    ["a022-x1", ["That is my sister___ bike.", "posse", "'s"]],
    ["a023-x1", ["This watch is too ___.", "caro", "expensive"]],
    ["a024-x1", ["The coffee is ___ hot to drink.", "demais", "too"]],
    ["a025-x1", ["We ___ park here.", "não podemos, contração", "can't"]],
    ["a026-x1", ["Is it open? Yes, it ___.", "be", "is"]],
    ["a027-x1", ["My aunt ___ going to move.", "be", "is"]],
    ["a028-x1", ["The phone is ringing. I___ answer it.", "decisão agora, contração", "'ll"]],
    ["a029-x1", ["Liam ___ hiking on Sundays.", "go", "goes"]],
    ["a030-x1", ["Julia is ___ engineer.", "artigo indefinido", "an"]],
    ["a031-x1", ["There ___ three chairs upstairs.", "be", "are"]],
    ["a032-x1", ["My new jacket is ___.", "azul", "blue"]],
    ["a033-x1", ["How much does this box ___?", "pesar", "weigh"]],
    ["a034-x1", ["She ___ curly hair.", "ter", "has"]],
    ["a035-x1", ["___ the potatoes for ten minutes.", "ferver", "Boil"]],
    ["a036-x1", ["In my ___, we need more time.", "opinião", "opinion"]],
    ["a037-x1", ["They ___ camping last summer.", "go", "went"]],
    ["a038-x1", ["___ you like to join us for lunch?", "convite com W", "Would"]],
    ["a039-x1", ["___ you open the window, please?", "pedido com o passado de can", "Could"]],
    ["a040-x1", ["___ I sit here?", "posso, informal", "Can"]],
    ["a041-x1", ["How about ___ pizza tonight?", "order", "ordering"]],
    ["a042-x1", ["That's a good ___.", "ponto", "point"]],
    ["a043-x1", ["He ___ drinks tea.", "nunca", "never"]],
    ["a044-x1", ["___ touch that wire.", "imperativo negativo, contração", "Don't"]],
    ["a045-x1", ["We ___ together yesterday.", "study", "studied"]],
    ["a046-x1", ["The kids ___ outside right now.", "play, presente contínuo", "are playing"]],
    ["a047-x1", ["This bike is ___ than that one.", "cheap", "cheaper"]],
    ["a048-x1", ["It is the ___ building in town.", "tall", "tallest"]],
    ["a049-x1", ["My niece sings very ___.", "good, advérbio", "well"]],
    ["a050-x1", ["It stopped ___ at noon.", "rain", "raining"]],
    ["a051-x1", ["Let's ___ the subway.", "pegar", "take"]],
    ["a052-x1", ["I woke up with a ___ throat.", "dolorida", "sore"]],
    ["a053-x1", ["She feels ___ before exams.", "nervosa", "nervous"]],
    ["a054-x1", ["The bank is on your ___.", "esquerda", "left"]],
    ["a055-x1", ["Please ___ your coat.", "tirar, duas palavras", "take off"]],
    ["a056-x1", ["My brother's son is my ___.", "sobrinho", "nephew"]],
    ["a057-x1", ["We stayed inside ___ it was cold.", "porque, comece com b", "because"]],
    ["a058-x1", ["My neighbor ___ to work.", "walk", "walks"]],
    ["a059-x1", ["We are ___ a trip to Peru.", "plan", "planning"]],
    ["a060-x1", ["I ___ stay home tonight.", "talvez, modal com m", "might"]],
    ["a061-x1", ["Have you ever ___ a musician?", "meet", "met"]],
    ["a062-x1", ["They have lived here ___ March.", "desde", "since"]],
    ["a063-x1", ["I'm ___ with this noise.", "de saco cheio", "fed up"]],
    ["a064-x1", ["How ___ rice do we need?", "quanto", "much"]],
    ["a065-x1", ["She closed the gate ___.", "quiet", "quietly"]],
    ["a066-x1", ["Is the water warm ___?", "o suficiente", "enough"]],
    ["a067-x1", ["___ you mind waiting outside?", "pedido cortês com W", "Would"]],
    ["a068-x1", ["We watched an ___ film.", "interessante", "interesting"]],
    ["a069-x1", ["That view is ___ stunning.", "absolutamente", "absolutely"]],
    ["a070-x1", ["He ___ abroad this term.", "study, presente contínuo", "is studying"]],
    ["a071-x1", ["Can I ___ a glass of water?", "pedir usando o verbo com g", "get"]],
    ["a072-x1", ["Is there a ___ room upstairs?", "provador", "fitting"]],
    ["a073-x1", ["Two for one is a great ___.", "negócio", "deal"]],
    ["a074-x1", ["I ___ a shower after my run.", "tomar", "take"]],
    ["a075-x1", ["It was ___ of him to keep everything.", "egoísta", "selfish"]],
    ["a076-x1", ["My uncle is going ___.", "careca", "bald"]],
    ["a077-x1", ["At six, I ___ already swim.", "podia", "could"]],
    ["a078-x1", ["This train is ___ faster.", "muito, comece com m", "much"]],
    ["a079-x1", ["Count me ___ for Saturday!", "topo participar", "in"]],
    ["a080-x1", ["She finally made ___ her mind.", "decidiu-se", "up"]],
    ["a081-x1", ["This knife is for ___ bread.", "cut", "cutting"]],
    ["a082-x1", ["We paid for the sofa in ___.", "parcelas, grafia americana", "installments"]],
    ["a083-x1", ["The museum ___ be closed.", "possibilidade, modal com m", "might"]],
    ["a084-x1", ["We hope ___ visit soon.", "antes do infinitivo", "to"]],
    ["a085-x1", ["They ___ flying to Rome tomorrow.", "be", "are"]],
    ["a086-x1", ["That was the ___ meal of the trip.", "bad", "worst"]],
    ["a087-x1", ["Has the train arrived ___?", "já, no fim da pergunta", "yet"]],
    ["a088-x1", ["You ___ rest your ankle.", "deveria", "should"]],
    ["a089-x1", ["You ___ bring a towel.", "não precisa, use have com contração", "don't have to"]],
    ["a090-x1", ["What does your cousin ___ like?", "aparência", "look"]],
    ["a091-x1", ["The ferry ___ at noon tomorrow.", "arrive, horário fixo", "arrives"]],
    ["a092-x1", ["A broken key is ___.", "use com sufixo de ausência", "useless"]],
    ["a093-x1", ["Who is ___ for sales?", "responsável", "responsible"]],
    ["a094-x1", ["It ___ an hour to reach the airport.", "levar tempo", "takes"]],
    ["a095-x1", ["I want to work ___.", "no exterior", "abroad"]],
    ["a096-x1", ["Who ___ the telephone?", "invent", "invented"]],
    ["a097-x1", ["Let's ___ a party for Sam.", "dar uma festa", "throw"]],
    ["a098-x1", ["I'd like a room ___ a balcony.", "com", "with"]],
    ["a099-x1", ["Pets are not ___ inside.", "permitidos", "allowed"]],
    ["a100-x1", ["___ sure the oven is off.", "certifique-se", "Make"]],
    ["a101-x1", ["___ me carry those bags.", "deixe", "Let"]],
    ["a102-x1", ["If I ___ you, I'd call her.", "be, conselho formal", "were"]],
    ["a103-x1", ["I ___ taking an earlier train.", "sugiro", "suggest"]],
    ["a104-x1", ["I'm sorry ___ the delay.", "pelo", "for"]],
    ["a105-x1", ["Congratulations ___ your promotion!", "pela", "on"]],
    ["a106-x1", ["The store ___ open tomorrow.", "futuro negativo, contração", "won't"]],
    ["a107-x1", ["I ___ reading when you called.", "estava", "was"]],
    ["a108-x1", ["We ___ just finished dinner.", "auxiliar sem contração", "have"]],
    ["a109-x1", ["I think prices ___ rise.", "previsão com w", "will"]],
    ["a110-x1", ["Tom made the cake ___.", "ele mesmo", "himself"]],
    ["a111-x1", ["It was ___ a lovely evening.", "tão, antes de artigo", "such"]],
    ["a112-x1", ["The bridge ___ built in 1900.", "foi", "was"]],
    ["a113-x1", ["It's ___ outside.", "muito frio, com f", "freezing"]],
    ["a114-x1", ["She's ___ a green scarf.", "usando", "wearing"]],
    ["a115-x1", ["My brother has the ___.", "gripe", "flu"]],
    ["a116-x1", ["The concert sold ___ in minutes.", "esgotou", "out"]],
    ["a117-x1", ["Please ___ off the fan.", "desligar, verbo com t", "turn"]],
    ["a118-x1", ["Did your cousins ___ up in Recife?", "crescer", "grow"]],
    ["a119-x1", ["The tower was ___ in 1920.", "build", "built"]],
    ["a120-x1", ["___ you meeting Alex tonight?", "be", "Are"]],
    ["a121-x1", ["___ you got any siblings?", "ter com got", "Have"]],
    ["a122-x1", ["Has she ever ___ a pilot?", "meet", "met"]],
    ["a123-x1", ["Walk ___ the church and turn right.", "passando por", "past"]],
    ["a124-x1", ["He's too ___ to listen.", "teimoso", "stubborn"]],
    ["a125-x1", ["I'd like a ___ ticket to Boston.", "só ida", "one-way"]],
    ["a126-x1", ["What is the main ___?", "prato", "course"]],
    ["a127-x1", ["I listened to music ___ I cooked.", "enquanto", "while"]],
    ["a128-x1", ["The lights are on. Someone ___ be home.", "dedução forte", "must"]],
    ["a129-x1", ["Text me as soon as you ___ home.", "chegar", "get"]],
    ["a130-x1", ["Will she ___ able to attend?", "ser", "be"]],
    ["a131-x1", ["My sister is good ___ chess.", "em", "at"]],
    ["a132-x1", ["If you ___ this cake, you'll want more.", "provar", "try"]],
    ["a133-x1", ["My parents ___ to live in Porto.", "costumavam", "used"]],
    ["a134-x1", ["This belt ___ your shoes.", "match", "matches"]],
    ["a135-x1", ["The stadium holds ten ___ fans.", "mil", "thousand"]],
    ["a136-x1", ["Is the castle worth ___?", "visit", "visiting"]],
    ["a137-x1", ["I'd like to ___ for the position.", "candidatar-se", "apply"]],
    ["a138-x1", ["I ___ up tennis last year.", "take", "took"]],
    ["a139-x1", ["We have to ___ a test on Friday.", "fazer uma prova, inglês americano", "take"]],
    ["a140-x1", ["They got ___ last winter.", "noivos", "engaged"]],
    ["a141-x1", ["I'd ___ walk than drive.", "preferiria", "rather"]],
    ["a142-x1", ["She's ___ on photography.", "entusiasmada, com k", "keen"]],
    ["a143-x1", ["You ran a marathon. You ___ be exhausted.", "dedução forte", "must"]],
    ["a144-x1", ["Prices are ___ to fall soon.", "prováveis, com l", "likely"]],
    ["a145-x1", ["What about ___ a guide?", "hire", "hiring"]],
    ["a146-x1", ["Let ___ help you with dinner.", "eu", "me"]],
    ["a147-x1", ["She ___ to leave early yesterday.", "have", "had"]],
    ["a148-x1", ["This is the cafe ___ we first met.", "onde", "where"]],
    ["a149-x1", ["___ it was late, he kept working.", "embora, com A", "Although"]],
    ["a150-x1", ["I'm used to ___ up early.", "wake", "waking"]],
    ["a151-x1", ["She ___ to Japan in 2020.", "go", "went"]],
    ["a152-x1", ["I loved the film. So ___ I.", "auxiliar", "did"]],
    ["a153-x1", ["You ___ share your password.", "proibição com must, contração", "mustn't"]],
    ["a154-x1", ["Mia ___ me she was busy.", "tell", "told"]],
    ["a155-x1", ["Citizens ___ for their representatives.", "votam", "vote"]],
    ["a156-x1", ["A young cat is a ___.", "gatinho", "kitten"]],
    ["a157-x1", ["The restaurant was too ___ for us.", "lotado, com c", "crowded"]],
    ["a158-x1", ["Does Ben ___ like his father?", "parecer fisicamente", "look"]],
    ["a159-x1", ["We need a ___ assistant.", "confiável, com r", "reliable"]],
    ["a160-x1", ["I always ___ the dishes after lunch.", "fazer", "do"]],
    ["a161-x1", ["Please ___ your room before dinner.", "arrumar, com t", "tidy"]],
    ["a162-x1", ["I was ___ if you could help.", "me perguntando", "wondering"]],
    ["a163-x1", ["The bench is ___ front of the library.", "em frente", "in"]],
    ["a164-x1", ["If I ___ in charge, I'd change the rules.", "be, hipótese formal", "were"]],
    ["a165-x1", ["She asked us ___ touch the paintings.", "infinitivo negativo", "not to"]],
    ["a166-x1", ["I'd ___ he's about forty.", "dizer", "say"]],
    ["a167-x1", ["There's no ___ the bus is here already.", "jeito", "way"]],
    ["a168-x1", ["One of the buttons is ___.", "faltando", "missing"]],
    ["a169-x1", ["If I ___ more time, I'd travel.", "have", "had"]],
    ["a170-x1", ["We are ___ there.", "quase, com a", "almost"]],
    ["a171-x1", ["He's too ___ to leave a tip.", "pão-duro", "stingy"]],
    ["a172-x1", ["They ___ been waiting for an hour.", "auxiliar", "have"]],
    ["a173-x1", ["That cloud looks ___ a rabbit.", "como", "like"]],
    ["a174-x1", ["Despite the noise, I ___ to sleep.", "manage", "managed"]],
    ["a175-x1", ["The film had already ___ when we arrived.", "start", "started"]],
    ["a176-x1", ["The beach is a stone's ___ from our hotel.", "a poucos passos", "throw"]],
    ["a177-x1", ["It took me a week to ___ from the flu.", "recuperar", "recover"]],
    ["a178-x1", ["___ the carrots before chopping them.", "descascar", "Peel"]],
    ["a179-x1", ["Is the apartment fully ___?", "mobiliado", "furnished"]],
    ["a180-x1", ["We saw a ___ about whales.", "documentário", "documentary"]],
    ["a181-x1", ["The jury ___ him guilty.", "find", "found"]],
    ["a182-x1", ["Parliament ___ a new law yesterday.", "aprovou, com p", "passed"]],
    ["a183-x1", ["I'm ___ I can't join you.", "receio", "afraid"]],
    ["a184-x1", ["___ all, the trip went well.", "no geral, duas palavras", "All in"]],
    ["a185-x1", ["I should ___ called earlier.", "auxiliar do arrependimento", "have"]],
    ["a186-x1", ["The road was closed. ___, we took a detour.", "portanto, com T", "Therefore"]],
    ["a187-x1", ["Poor sleep can ___ to mistakes.", "levar", "lead"]],
    ["a188-x1", ["She left early ___ catch the train.", "para, finalidade", "to"]],
    ["a189-x1", ["I ___ understand your concern!", "auxiliar enfático", "do"]],
    ["a190-x1", ["___ they got a car?", "ter com got", "Have"]],
    ["a191-x1", ["We're ___ to arrive by six.", "dever combinado", "supposed"]],
    ["a192-x1", ["Add ___ salt to the soup.", "um pouco de", "a little"]],
    ["a193-x1", ["___ the rain, they played outside.", "apesar de, uma palavra", "Despite"]],
    ["a194-x1", ["You speak French, ___ you?", "pergunta de confirmação, contração", "don't"]],
    ["a195-x1", ["By June, we will ___ been living here for a year.", "auxiliar", "have"]],
    ["a196-x1", ["I had ___ working all night.", "be, particípio", "been"]],
    ["a197-x1", ["I take ___ my mother.", "puxar a alguém", "after"]],
    ["a198-x1", ["Can you ___ the dog for a walk?", "levar", "take"]],
    ["a199-x1", ["Please stay on ___ for a moment.", "espera ao telefone", "hold"]],
    ["a200-x1", ["Does the hotel offer free ___?", "estacionamento", "parking"]],
    ["a201-x1", ["Don't ___cook the pasta.", "prefixo de excesso", "over"]],
    ["a202-x1", ["We need to ___ the last train.", "pegar, com c", "catch"]],
    ["a203-x1", ["Long hours can lead to ___.", "esgotamento", "burnout"]],
    ["a204-x1", ["I love jazz, ___ my brother prefers rock.", "enquanto, contraste com w", "whereas"]],
    ["a205-x1", ["On ___ of that, the train was late.", "além disso", "top"]],
    ["a206-x1", ["I'm sorry ___ hear about your loss.", "antes do infinitivo", "to"]],
    ["a207-x1", ["Could you make that ___?", "claro", "clear"]],
    ["a208-x1", ["Last but not ___, let's discuss costs.", "menos importante", "least"]],
    ["a209-x1", ["I enjoy sports ___ as tennis and golf.", "tais como", "such"]],
    ["a210-x1", ["___, that's not what I meant.", "na verdade, com A", "Actually"]],
    ["a211-x1", ["I ___ to wake up early.", "costumo, com t", "tend"]],
    ["a212-x1", ["How long have you ___ learning English?", "be, particípio", "been"]],
    ["a213-x1", ["The shop had ___ before I got there.", "close", "closed"]],
    ["a214-x1", ["I've bought the paint. I___ paint the kitchen.", "plano, contração com going", "'m going to"]],
    ["a215-x1", ["By Friday, we will have ___ the project.", "finish", "finished"]],
    ["a216-x1", ["Please fill ___ your name here.", "preencher, partícula com i", "in"]],
    ["a217-x1", ["If I'd known, I would ___ stayed.", "auxiliar da terceira condicional", "have"]],
    ["a218-x1", ["Let's meet at seven___.", "sufixo de aproximação", "ish"]],
    ["a219-x1", ["We got ___ in traffic.", "presos", "stuck"]],
    ["a220-x1", ["They made ___ after the argument.", "fizeram as pazes", "up"]],
    ["a221-x1", ["Stop being so ___!", "intrometido", "nosy"]],
    ["a222-x1", ["___ waiting for us outside.", "eles estão, contração", "They're"]],
    ["a223-x1", ["Fixing the lock was a piece of ___.", "muito fácil", "cake"]],
    ["a224-x1", ["Our team ___ the final yesterday.", "win", "won"]],
    ["a225-x1", ["Be careful ___ to spill the milk.", "negue o infinitivo", "not"]],
    ["a226-x1", ["To be ___, I disagree.", "sincero", "honest"]],
    ["a227-x1", ["Can you read the number ___ to me?", "de volta", "back"]],
    ["a228-x1", ["To put it ___, we need more time.", "de forma simples", "simply"]],
    ["a229-x1", ["Could you ___ on that idea?", "desenvolver, com e", "expand"]],
    ["a230-x1", ["Give it a try. You won't ___ it.", "se arrepender", "regret"]],
    ["a231-x1", ["I ___ what will happen next.", "me pergunto", "wonder"]],
    ["a232-x1", ["I wish I ___ fly.", "pudesse", "could"]],
    ["a233-x1", ["We had ___ to sit.", "nenhum lugar", "nowhere"]],
    ["a234-x1", ["It was expensive. I bought it, ___.", "mesmo assim, no fim", "though"]],
    ["a235-x1", ["You won't get in ___ you show your ticket.", "a menos que", "unless"]],
    ["a236-x1", ["Take a map. ___, you might get lost.", "senão", "Otherwise"]],
    ["a237-x1", ["You ___ have said that.", "não deveria, contração", "shouldn't"]],
    ["a238-x1", ["He's always ___ my pens!", "take", "taking"]],
    ["a239-x1", ["My grandfather passed ___ last year.", "faleceu", "away"]],
    ["a240-x1", ["We sailed across ___ Atlantic.", "artigo", "the"]],
    ["a241-x1", ["I'd like to ___ some cash.", "sacar", "withdraw"]],
    ["a242-x1", ["I ___ go now.", "tenho que, informal", "gotta"]],
    ["a243-x1", ["These instructions are ___.", "confuse", "confusing"]],
    ["a244-x1", ["My friend believes ___ luck.", "em", "in"]],
    ["a245-x1", ["I ___ our old neighborhood.", "sinto falta", "miss"]],
    ["a246-x1", ["That noise gets ___ my nerves.", "nos meus nervos", "on"]],
    ["a247-x1", ["___ his brother, Tom loves cooking.", "ao contrário de, uma palavra", "Unlike"]],
    ["a248-x1", ["She ___ across as confident.", "come, parecer", "comes"]],
    ["a249-x1", ["What ___ is the box?", "tamanho", "size"]],
    ["a250-x1", ["The fire is under ___.", "controle", "control"]],
    ["a251-x1", ["I ran ___ an old friend yesterday.", "encontrei por acaso", "into"]],
    ["a252-x1", ["She won a ___ to study abroad.", "bolsa", "scholarship"]],
    ["a253-x1", ["He's getting used to ___ up early.", "get", "getting"]],
    ["a254-x1", ["How long ___ it been raining?", "auxiliar", "has"]],
    ["a255-x1", ["___ finished lunch, we went outside.", "have, particípio presente", "Having"]],
    ["a256-x1", ["The cats are ___ on the couch.", "lie, deitar", "lying"]],
    ["a257-x1", ["Every summer, we ___ visit Grandma.", "hábito passado, modal", "would"]],
    ["a258-x1", ["She ___ already left when I arrived.", "auxiliar do passado perfeito", "had"]],
    ["a259-x1", ["I have ___ seen snow.", "nunca", "never"]],
    ["a260-x1", ["That red hat makes him stand ___.", "destacar-se", "out"]],
    ["a261-x1", ["Can you come up ___ a new idea?", "com", "with"]],
    ["a262-x1", ["There's a generation ___ between us.", "lacuna", "gap"]],
    ["a263-x1", ["Everyone should bring ___ own lunch.", "possessivo neutro", "their"]],
    ["a264-x1", ["We can ___ and still be friends.", "discordar", "disagree"]]
  ]);

  function recuperacoes(estado) {
    const mapa = new Map(), diaLocal = dep('tempo').diaLocal;
    for (const ev of estado.eventos || []) {
      if (ev?.k !== 'tentativa' || ev.contestada || !variacoes.has(ev.q) || !Number.isFinite(Date.parse(ev.t))) continue;
      const dia = diaLocal(ev.t);
      const r = mapa.get(ev.q) || { dias: 0, ultimo: '', ativa: false };
      const primeira = dia !== r.ultimo;
      r.ultimo = dia;
      if (ev.ctx === 'treino' && ev.etapaRecuperacao) r.ativa = true;
      if (!ev.ok) r.dias = 0;
      else if (primeira && ev.ctx === 'treino' && ev.n === 1 && !ev.assist &&
               ev.etapaRecuperacao === r.dias + 1 && r.dias < 3) r.dias++;
      mapa.set(ev.q, r);
    }
    return mapa;
  }

  function preparar(e, dias) {
    const variante = variacoes.get(e.id);
    if (!variante || e.tipo !== 'lacuna' || !dias) return e;
    const [frase, dica, resposta] = variante;
    const nova = dias === 2;
    const alvo = nova ? frase : e.frase;
    return { ...e, tipo: 'traduzir', reconstruir: true, pt: alvo + (nova ? ' (' + dica + ')' : ''),
      resposta: (nova ? [resposta] : e.resposta).map(r => alvo.replace('___', r).replace(/ +'/g, "'")),
      explica: nova ? 'Confira a frase completa e a palavra que entrou na lacuna.' : e.explica };
  }

  /** Referências a treinar, da mais errada para a menos: contador vivo da prática + último resultado errado nas evidências. */
  function pendentes(estado, curso, agora, existe = () => true) {
    const ev = dep('evidencias').construir(estado, curso, agora), m = new Map();
    for (const [ref, n] of Object.entries(estado.erros || {})) if (n > 0 && existe(ref)) m.set(ref, { ref, erros: n, t: (ev.questoes.get(ref) || {}).ultimo ? ev.questoes.get(ref).ultimo.t : '' });
    for (const q of ev.questoes.values()) if (q.situacao === 'erro' && existe(q.id) && !m.has(q.id)) m.set(q.id, { ref: q.id, erros: q.erros, t: q.ultimo ? q.ultimo.t : '' });
    const hoje = dep('tempo').diaLocal(agora);
    for (const [ref, r] of recuperacoes(estado)) {
      if (!r.ativa || !existe(ref)) continue;
      if (r.dias >= 3 || r.ultimo === hoje) m.delete(ref);
      else if (!m.has(ref)) m.set(ref, { ref, erros: 0, t: r.ultimo });
    }
    return [...m.values()].sort((a, b) => b.erros - a.erros || a.t.localeCompare(b.t) || a.ref.localeCompare(b.ref));
  }

  const iniciar = (refs, id) => ({ id, fila: refs.slice(0, POR_SESSAO), base: Math.min(refs.length, POR_SESSAO), pos: 0, primeira: 0, erradas: [] });
  const atual = s => s.fila[s.pos] || null;
  /** Registra a resposta. Errada volta no fim da rodada, no máximo duas vezes. */
  function responder(s, ok) {
    const ref = atual(s), vezes = s.fila.slice(0, s.pos + 1).filter(r => r === ref).length;
    if (ok) { if (vezes === 1) s.primeira++; }
    else { if (!s.erradas.includes(ref)) s.erradas.push(ref); if (vezes < 3) s.fila.push(ref); }
    return vezes;
  }
  const avancar = s => { s.pos++; return atual(s); };

  return { POR_SESSAO, recuperacoes, preparar, temVariacao: ref => variacoes.has(ref), pendentes, iniciar, atual, responder, avancar };
});
