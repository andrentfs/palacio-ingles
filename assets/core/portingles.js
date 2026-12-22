/* Palácio do Inglês — portinglês: acha, sem IA, os erros mais comuns de quem pensa em português (ADR 0039).
   Função pura sobre o texto do aluno (escrito ou reconhecido pela voz). Prefere não avisar a avisar errado: só entram
   construções que estão sempre erradas. Não achar erro NÃO quer dizer que a frase está certa. */
(function (raiz, nome, fabrica) {
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'portingles', function () {
  const NUM = '(?:\\d+|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty)(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)';
  const FIM = '(?=\\s*(?:$|[.,;!?]|and\\b|but\\b))', INICIO = '(?:^|[.;!?,]\\s*|\\b(?:and|but|because)\\s+)';
  const DIAS = 'monday|tuesday|wednesday|thursday|friday|saturday|sunday';
  const BASE = { went: 'go', saw: 'see', had: 'have', did: 'do', was: 'be', were: 'be', got: 'get', came: 'come', bought: 'buy', made: 'make', took: 'take', knew: 'know', ate: 'eat', said: 'say', told: 'tell', found: 'find', gave: 'give', spoke: 'speak', wrote: 'write', slept: 'sleep', drank: 'drink', left: 'leave', lost: 'lose', met: 'meet', paid: 'pay', sent: 'send', thought: 'think', understood: 'understand', liked: 'like', wanted: 'want', worked: 'work', needed: 'need', called: 'call', played: 'play', studied: 'study', lived: 'live', arrived: 'arrive', finished: 'finish', started: 'start', stopped: 'stop', talked: 'talk', traveled: 'travel', visited: 'visit', watched: 'watch', cooked: 'cook', loved: 'love' };
  const TERCEIRA = { go: 'goes', have: 'has', do: 'does', work: 'works', live: 'lives', like: 'likes', want: 'wants', need: 'needs', play: 'plays', study: 'studies', speak: 'speaks', eat: 'eats', love: 'loves', know: 'knows', think: 'thinks' };
  const PT = { 'não': 'not', 'você': 'you', 'eu': 'I', 'obrigado': 'thank you', 'obrigada': 'thank you', 'também': 'too', 'muito': 'very / a lot', 'mas': 'but', 'ele': 'he', 'ela': 'she', 'trabalho': 'work', 'porque': 'because', 'aqui': 'here', 'hoje': 'today', 'amanhã': 'tomorrow', 'ontem': 'yesterday', 'quero': 'I want', 'tenho': 'I have', 'estou': 'I am', 'gosto': 'I like', 'minha': 'my', 'uma': 'a', 'água': 'water', 'agora': 'now', 'sim': 'yes' };
  // [expressão, sugestão (texto ou função dos grupos), explicação]
  const REGRAS = [
    [`(i|you|we|they) have (${NUM}) years(?: old)?${FIM}`, (p, n) => `${p === 'i' ? 'I am' : p + ' are'} ${n} years old`, 'Idade em inglês vai com o verbo to be, não com have.'],
    [`(he|she) has (${NUM}) years(?: old)?${FIM}`, (p, n) => `${p} is ${n} years old`, 'Idade em inglês vai com o verbo to be, não com have.'],
    ["(i am|i'm|you are|you're|we are|we're|they are|they're) (not )?agree\\b", (p, n) => `${p.replace(/ are|'re| am|'m/, '')} ${n ? "don't " : ''}agree`, 'Agree já é o verbo concordar: não leva to be.'],
    ['(?<!of |of the |of these |of those )\\bpeople (is|was|has|likes|wants|thinks|needs|goes|works|lives)\\b', v => 'people ' + ({ is: 'are', was: 'were', has: 'have' }[v] || (v === 'goes' ? 'go' : v.replace(/s$/, ''))), 'People é plural em inglês.'],
    ['\\b(depends?|depending) of\\b', v => `${v} on`, 'Depender de alguma coisa é depend on.'],
    ['\\b(informations|advices|furnitures|homeworks|equipments|luggages|baggages|knowledges|softwares)\\b', w => w.slice(0, -1), 'Esta palavra não tem plural em inglês.'],
    ['\\b(childs|childrens|womans|mans|foots|tooths|peoples)\\b(?! (?:republic|of)\\b)', w => ({ childs: 'children', childrens: 'children', womans: 'women', mans: 'men', foots: 'feet', tooths: 'teeth', peoples: 'people' }[w]), 'O plural desta palavra é irregular.'],
    [`\\bin (?:the )?(${DIAS})s?\\b`, d => `on ${d[0].toUpperCase() + d.slice(1)}`, 'Com dias da semana usa-se on.'],
    ['\\bin the weekends?\\b', 'on the weekend', 'Fim de semana vai com on (ou at, na Inglaterra).'],
    ['\\bin (?:the )?night\\b', 'at night', 'À noite é at night. In the morning e in the evening estão certos.'],
    ['\\b(i|you|we|they) (?:really )?(like|love|need) of\\b', (p, v) => `${p === 'i' ? 'I' : p} ${v}`, 'Em inglês esse verbo não leva «de».'],
    [`${INICIO}(he|she) don't\\b`, p => `${p} doesn't`, 'Com he, she e it a negação é doesn\'t.'],
    [`${INICIO}(he|she) (${Object.keys(TERCEIRA).join('|')})\\b`, (p, v) => `${p} ${TERCEIRA[v]}`, 'No presente, com he e she o verbo ganha S.'],
    ['\\bi (?:was )?borned\\b|\\bi born\\b', 'I was born', 'Nascer é be born: I was born in 1990.'],
    ['\\b(explain|say) me\\b', v => v === 'say' ? 'tell me' : 'explain to me', 'Say e explain pedem to: explain to me. Contar algo a alguém é tell me.'],
    ['\\bsaid me\\b', 'told me', 'Dizer algo a alguém é tell: he told me.'],
    ['\\b(make|makes|made|making|do|did) a question\\b', 'ask a question', 'Fazer uma pergunta é ask a question.'],
    ['\\b(do|did|does|doing) (a|some|many) mistakes?\\b', (v, a) => `${{ do: 'make', did: 'made', does: 'makes', doing: 'making' }[v]} ${a === 'a' ? 'a mistake' : a + ' mistakes'}`, 'Cometer um erro é make a mistake.'],
    ['\\b(lose|lost) the (bus|train|plane|flight|class)\\b', (v, x) => `${v === 'lost' ? 'missed' : 'miss'} the ${x}`, 'Perder o ônibus, o voo ou a aula é miss. Lose é perder um objeto.'],
    [`\\bsince (${NUM}|many|some) (years|months|weeks|days|hours)\\b(?! ago)`, (n, x) => `for ${n} ${x}`, 'Para duração usa-se for. Since é para o ponto em que começou: since 2020.'],
    ['\\b(go|goes|going|went|come|came|arrive|arrived|get|got) (?:to|at|in) home\\b', v => `${v} home`, 'Home vai sem preposição: go home, arrive home.'],
    ['\\bmore (better|worse|easier|cheaper|bigger|smaller|faster|older|younger|taller|happier)\\b', w => w, 'O comparativo já está na palavra: não leva more.'],
    ['\\bmore (big|small|cheap|old|young|fast|tall|easy|good|bad) than\\b', w => `${{ good: 'better', bad: 'worse', easy: 'easier', big: 'bigger' }[w] || w + 'er'} than`.replace(/ee?r than/, 'er than'), 'Palavra curta ganha -er no comparativo.'],
    ['\\b(must|should) to (?=[a-z])', v => `${v} + verbo`, 'Depois de must e should o verbo vem sem to.'],
    [`\\b(didn't|did not) (${Object.keys(BASE).join('|')})\\b`, (n, v) => `didn't ${BASE[v]}`, 'O passado já está em didn\'t: o verbo volta à forma básica.'],
    [`\\bdid (you|he|she|they|we|it) (${Object.keys(BASE).join('|')})\\b`, (p, v) => `did ${p} ${BASE[v]}`, 'O passado já está em did: o verbo volta à forma básica.'],
    ["\\b(?:i am|i'm) with (hunger|hungry|thirst|thirsty|sleep|sleepy|cold|fear|headache|fever|pain)\\b", w => ({ hunger: "I'm hungry", hungry: "I'm hungry", thirst: "I'm thirsty", thirsty: "I'm thirsty", sleep: "I'm sleepy", sleepy: "I'm sleepy", cold: "I'm cold", fear: "I'm afraid", headache: 'I have a headache', fever: 'I have a fever', pain: 'I have a pain' }[w]), 'Fome, sede, sono, frio e medo vão com to be: I\'m hungry. Dor e febre vão com have.'],
    [`\\bi have (hunger|hungry|thirst|thirsty|sleepy|cold|fear)${FIM}`, w => ({ hunger: "I'm hungry", hungry: "I'm hungry", thirst: "I'm thirsty", thirsty: "I'm thirsty", sleepy: "I'm sleepy", cold: "I'm cold", fear: "I'm afraid" }[w]), 'Fome, sede, sono, frio e medo vão com to be.'],
    [`${INICIO}(?:have|has) (many|a lot of|two|three) [a-z]+ (?:in|on|at|here)\\b`, 'there is / there are…', '«Tem» no sentido de existir é there is ou there are.'],
    ['\\bmarried with (him|her|me|a (?:man|woman|brazilian|doctor|teacher))\\b', x => `married to ${x}`, 'Casado com alguém é married to.'],
    ['\\binterested on\\b', 'interested in', 'Interessado em é interested in.'],
    ['\\bgood in (english|math|cooking|sports|soccer|music|this|that)\\b', x => `good at ${x === 'english' ? 'English' : x}`, 'Ser bom em alguma coisa é good at.'],
    ['\\banother (people|things|places|options|problems)\\b', x => `other ${x}`, 'Another é para um só. No plural é other.'],
    ['\\bi (like|love) very much (?=[a-z])', v => `I ${v} … very much`, 'Very much vai no fim: I like this song very much.'],
    ['\\bi no (speak|like|have|know|understand|want|need|eat|drink|work)\\b', v => `I don't ${v}`, 'A negação do verbo é don\'t.'],
    ['\\bthe (my|your|his|her|our|their) ', x => x, 'My, your, his… vão sem the.'],
    ['\\b(?:want|wants|wanted) that (i|you|he|she|we|they)\\b', p => `want ${{ i: 'me', you: 'you', he: 'him', she: 'her', we: 'us', they: 'them' }[p]} to…`, 'Querer que alguém faça algo: want + pessoa + to: I want you to help me.'],
    ["\\blet's to\\b", "let's", 'Depois de let\'s o verbo vem sem to.'],
    ['\\benjoy to (?=[a-z])', 'enjoy + -ing', 'Depois de enjoy o verbo vai com -ing: I enjoy cooking.'],
    [`${INICIO}what means\\b`, 'what does … mean', 'A pergunta é: what does this word mean?'],
    ['\\bthanks god\\b', 'thank God', 'A expressão é thank God.'],
    ['\\ba (apple|orange|egg|hour|umbrella|idea|animal|airplane|airport|engineer|architect|old|interesting|important|easy|elevator|artist|actor|accident)\\b', w => `an ${w}`, 'Antes de som de vogal usa-se an.'],
    ['\\ban (university|house|car|dog|teacher|doctor|book|friend|job|good|big|new|beautiful)\\b', w => `a ${w}`, 'Antes de som de consoante usa-se a.'],
  ].map(([e, s, x]) => ({ re: new RegExp(e, 'gi'), s, x }));
  const reto = t => String(t == null ? '' : t).replace(/[’‘ʼ`]/g, "'");

  /** Até `max` avisos, na ordem em que aparecem: { trecho, sugestao, explica }. */
  function verificar(texto, max = 5) {
    const t = reto(texto), out = [];
    for (const { re, s, x } of REGRAS) for (const m of t.matchAll(re)) {
      const g = m.slice(1).map(y => (y || '').toLowerCase());
      out.push({ i: m.index, trecho: m[0].replace(/^[.;!?,\s]+/, '').trim(), sugestao: (typeof s === 'function' ? s(...g) : s).replace(/^i(?= )/, 'I'), explica: x });
    }
    for (const m of t.toLowerCase().matchAll(/[a-zà-ú]+/g)) if (Object.hasOwn(PT, m[0])) out.push({ i: m.index, trecho: m[0], sugestao: PT[m[0]], explica: 'Esta palavra é português.' });
    const vistos = new Set();
    return out.sort((a, b) => a.i - b.i).filter(a => !vistos.has(a.trecho) && vistos.add(a.trecho)).slice(0, max).map(({ trecho, sugestao, explica }) => ({ trecho, sugestao, explica }));
  }
  return { verificar };
});
