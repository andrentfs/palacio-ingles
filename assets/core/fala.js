/* Palácio do Inglês — fala: núcleo da área Falar (ADR 0039), sem DOM.
   - avaliarTurno: a resposta em uma conversa cumpre o objetivo? (chaves, não frase decorada);
   - baralho de frases para dizer de memória, com intervalos crescentes;
   - registro do que foi falado (por dia, por conversa, por som, por minuto falado). Só texto e números:
     o áudio nunca é guardado.
   Normalizar e comparar palavra por palavra ficam em sombra.js, que já faz isso para o inglês. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'fala', function (raiz) {
  const dep = n => (typeof module === 'object' && module.exports) ? require(`./${n}.js`) : raiz.Palacio[n];

  /* ---------- texto ---------- */
  const { norm, som, comparar } = dep('sombra');
  const canon = t => norm(t).split(' ').map(som).join(' ');     // "for" e "four" soam igual: contam como a mesma palavra
  /** O reconhecedor devolve várias hipóteses: vale a melhor. */
  function melhor(alvos, hipoteses) {
    let b = null;
    for (const a of [].concat(alvos)) for (const h of [].concat(hipoteses)) { if (!h) continue; const c = comparar(a, h); if (!b || c.score > b.score) b = { ...c, alvo: a, ouvido: h }; }
    return b || { score: 0, palavras: [], alvo: [].concat(alvos)[0], ouvido: '' };
  }

  /* ---------- conversas ---------- */
  const NUMS = new Set('zero oh one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety'.split(' '));
  /** Quantos algarismos ou números falados há na frase: "555 1234" tem 7; "five five five" tem 3. */
  const numeros = t => (String(t).match(/\d/g) || []).length + String(t).toLowerCase().replace(/[^a-z ]+/g, ' ').split(/\s+/).filter(w => NUMS.has(w)).length;
  /** `alt` já vem normalizada pelo build: "ticket*" aceita o começo da palavra; "num:6" pede ao menos 6 números. */
  function temChave(alt, dito) {
    if (alt.startsWith('num:')) return numeros(dito) >= +alt.slice(4);
    return alt.endsWith('*') ? ` ${norm(dito)}`.includes(' ' + alt.slice(0, -1)) : ` ${canon(dito)} `.includes(` ${canon(alt)} `);
  }
  /** Cumpriu o objetivo? ok = todas as chaves (em alguma hipótese) ou frase muito parecida com um modelo. */
  function avaliarTurno(turno, hipoteses) {
    const hs = [].concat(hipoteses).filter(x => x && x.trim());
    let b = { ok: false, tem: 0, ouvido: hs[0] || '' };
    for (const h of hs) {
      if (turno.en && comparar(turno.en, h).score >= 90) continue;      // só repetiu o que a pessoa disse
      const tem = turno.chaves.filter(g => g.some(a => temChave(a, h))).length;
      if (tem > b.tem) b = { ok: tem === turno.chaves.length, tem, ouvido: h };
      if (b.ok) break;
    }
    const m = melhor(turno.modelos, b.ouvido);
    return { ok: b.ok || (m.score >= 85 && b.tem > 0), tem: b.tem, total: turno.chaves.length, ouvido: b.ouvido, parecido: m.score, modelo: m.alvo };
  }

  /* ---------- estado ---------- */
  const vazia = () => ({ v: 1, dias: {}, cartoes: {}, conversas: {}, sons: {}, minutos: [] });
  const OBJ = x => !!x && typeof x === 'object' && !Array.isArray(x), INT = x => Number.isInteger(x) && x >= 0;
  const DIA = x => /^\d{4}-\d{2}-\d{2}$/.test(x), ISO = x => typeof x === 'string' && !isNaN(Date.parse(x));
  const perguntas = [
    { id: 1, pergunta: 'Which floor does Emma live on?', opcoes: ['The first', 'The third', 'The second'], correta: 1, explicacao: 'Emma diz “I’m on the third”. Ela mora no terceiro andar.' },
    { id: 2, pergunta: 'How much does the order cost?', opcoes: ['$7.50', '$5.70', '$7.15'], correta: 0, explicacao: 'No caixa, “seven fifty” significa sete dólares e cinquenta centavos.' },
    { id: 3, pergunta: 'What is the speaker about to do at the end?', opcoes: ['Call a sister', 'Move house', 'Go to bed'], correta: 2, explicacao: 'A última fala termina com “I’m going to bed”.' },
    { id: 4, pergunta: 'Where is the bakery?', opcoes: ['Next to the milk', 'At the back', 'Outside the store'], correta: 1, explicacao: '“The bakery is at the back” indica que a padaria fica nos fundos.' },
    { id: 5, pergunta: 'Where does the ride end?', opcoes: ['At terminal two', 'At a hotel', 'At terminal one'], correta: 0, explicacao: 'Ao chegar, o motorista anuncia “Here we are, terminal two!”' },
    {"id": 6, "pergunta": "How does the student get there?", "opcoes": ["By train", "On foot", "By bus"], "correta": 2, "explicacao": "“I come by bus” indica que a pessoa vai de ônibus."},
    {"id": 7, "pergunta": "When are they going to the movies?", "opcoes": ["Friday", "Saturday", "Sunday"], "correta": 0, "explicacao": "“See you on Friday” confirma o encontro na sexta."},
    {"id": 8, "pergunta": "What does the customer order with the burger?", "opcoes": ["Soup", "Fries", "Salad"], "correta": 1, "explicacao": "“A burger with fries” é um hambúrguer com batatas fritas."},
    {"id": 9, "pergunta": "Where is the pharmacy?", "opcoes": ["Inside the station", "Across from the station", "Next to the station"], "correta": 2, "explicacao": "“Next to the station” significa ao lado da estação."},
    {"id": 10, "pergunta": "Why does the customer ask for another size?", "opcoes": ["It’s too big", "It’s too short", "It’s too tight"], "correta": 0, "explicacao": "“It’s too big” explica o pedido de um tamanho menor."},
    {"id": 11, "pergunta": "What does the mother do?", "opcoes": ["She’s a teacher", "She’s a nurse", "She’s a doctor"], "correta": 1, "explicacao": "“She’s a nurse” quer dizer que ela é enfermeira."},
    {"id": 12, "pergunta": "Which gate should the passenger go to?", "opcoes": ["Gate 10", "Gate 15", "Gate 22"], "correta": 2, "explicacao": "“Gate twenty-two” é o portão 22. Dez e quinze é o horário de embarque."},
    {"id": 13, "pergunta": "How long is the visitor staying?", "opcoes": ["Ten weeks", "Ten days", "Two days"], "correta": 1, "explicacao": "“I’m staying for ten days” indica a duração da visita."},
    {"id": 14, "pergunta": "When does breakfast end?", "opcoes": ["At ten", "At seven", "At eleven"], "correta": 0, "explicacao": "“From seven to ten” indica que o café termina às dez."},
    {"id": 15, "pergunta": "What did they eat on the trip?", "opcoes": ["Chicken", "Pasta", "Fish"], "correta": 2, "explicacao": "Em “we ate fish”, ate é o passado de eat. Eles comeram peixe."},
    {"id": 16, "pergunta": "What symptom does the speaker mention?", "opcoes": ["A headache", "A cough", "A sore throat"], "correta": 0, "explicacao": "“I have a headache” significa que a pessoa está com dor de cabeça."},
    {"id": 17, "pergunta": "How long has the patient had back pain?", "opcoes": ["Five days", "Two weeks", "Two months"], "correta": 1, "explicacao": "“For two weeks” indica há quanto tempo a pessoa sente dor."},
    {"id": 18, "pergunta": "What does the landlord say about pets?", "opcoes": ["No pets are allowed", "Only large pets are allowed", "Small pets are allowed"], "correta": 2, "explicacao": "“Small pets are fine” indica que animais pequenos são permitidos."},
    {"id": 19, "pergunta": "When do they usually have lunch?", "opcoes": ["At noon", "At eleven", "At two"], "correta": 0, "explicacao": "“Usually at noon” significa geralmente ao meio-dia."},
    {"id": 20, "pergunta": "Who does the caller ask to speak to?", "opcoes": ["Mr. Green", "Mr. Brown", "Mr. Smith"], "correta": 1, "explicacao": "“Can I speak to Mr. Brown” é o pedido para falar com o senhor Brown."},
    {"id": 21, "pergunta": "How long will the refund take?", "opcoes": ["About a week", "About a month", "About three days"], "correta": 2, "explicacao": "“It takes about three days” indica um prazo aproximado de três dias."},
    {"id": 22, "pergunta": "What does the speaker enjoy doing?", "opcoes": ["Reading and cooking", "Running and cooking", "Reading and swimming"], "correta": 0, "explicacao": "“I like reading and cooking” combina leitura e culinária."},
    {"id": 23, "pergunta": "Which room is available?", "opcoes": ["Room 601", "Room 610", "Room 616"], "correta": 1, "explicacao": "Em “room six ten is free”, six ten identifica o quarto 610."},
    {"id": 24, "pergunta": "What did the speaker finish yesterday?", "opcoes": ["A client call", "A presentation", "A report"], "correta": 2, "explicacao": "“Yesterday I finished the report” situa a conclusão do relatório ontem."},
    {"id": 25, "pergunta": "What would Ana like to do in the future?", "opcoes": ["Lead a team", "Change careers", "Start a business"], "correta": 0, "explicacao": "“I’d like to lead a team” expressa o desejo de liderar uma equipe."},
    {"id": 26, "pergunta": "What does the speaker ask the other person to look at?", "opcoes": ["A phone", "A shared screen", "A printed report"], "correta": 1, "explicacao": "“Can you see my screen” é uma pergunta sobre a tela compartilhada."},
    {"id": 27, "pergunta": "What food does the speaker suggest?", "opcoes": ["Pasta", "A burger", "Pizza"], "correta": 2, "explicacao": "“How about some pizza” é uma sugestão de comer pizza."},
    {"id": 28, "pergunta": "What advice does the friend give about bedtime?", "opcoes": ["Avoid using the phone", "Go for a run", "Call the boss"], "correta": 0, "explicacao": "“Don’t use your phone before bed” recomenda evitar o celular antes de dormir."},
    {"id": 29, "pergunta": "What color is the missing suitcase?", "opcoes": ["Black", "Blue", "Brown"], "correta": 1, "explicacao": "Em “big and blue”, blue descreve a cor azul da mala."},
    {"id": 30, "pergunta": "What is the speaker going to look for?", "opcoes": ["A new apartment", "A new car", "A new job"], "correta": 2, "explicacao": "“Look for a new job” significa procurar um novo emprego."},
    {"id": 31, "pergunta": "What is the speaker waiting for?", "opcoes": ["A server upgrade", "A code review", "A new laptop"], "correta": 1, "explicacao": "“I’m waiting for a code review” indica que a revisão do código está pendente."},
    {"id": 32, "pergunta": "Why did the database stop working?", "opcoes": ["It ran out of disk space", "The network went down", "A password expired"], "correta": 0, "explicacao": "“Ran out of disk space” significa que acabou o espaço em disco."},
    {"id": 33, "pergunta": "How were the steps sent?", "opcoes": ["By text message", "By post", "By email"], "correta": 2, "explicacao": "“By email” indica o meio usado para enviar as instruções."},
    {"id": 34, "pergunta": "What name does the reviewer suggest?", "opcoes": ["Retry count", "Retry time", "Retry limit"], "correta": 0, "explicacao": "A sugestão “retry count” descreve a contagem de tentativas."},
    {"id": 35, "pergunta": "What does the system do automatically when demand increases?", "opcoes": ["It restarts the database", "It starts more servers", "It sends customers an email"], "correta": 1, "explicacao": "“It automatically starts more servers” descreve a ativação de mais servidores."},
    {"id": 36, "pergunta": "What is the biggest risk?", "opcoes": ["Running out of time", "Hiring too many people", "Losing data"], "correta": 2, "explicacao": "“The biggest risk is losing data” identifica a perda de dados como o maior risco."},
    {"id": 37, "pergunta": "When can the first version be ready?", "opcoes": ["Wednesday", "Friday", "Next week"], "correta": 0, "explicacao": "“The first version on Wednesday” indica quarta-feira. O restante fica para a semana seguinte."},
    {"id": 38, "pergunta": "What was deployed to production by mistake?", "opcoes": ["An old database", "A wrong configuration", "A test account"], "correta": 1, "explicacao": "“A wrong configuration” identifica uma configuração incorreta."},
    {"id": 39, "pergunta": "How long has the candidate worked in infrastructure?", "opcoes": ["Five years", "Fifteen years", "Ten years"], "correta": 2, "explicacao": "“For ten years” indica dez anos de experiência."},
    {"id": 40, "pergunta": "How much notice does the candidate need to give?", "opcoes": ["Thirty days", "Two weeks", "Three months"], "correta": 0, "explicacao": "“Thirty days’ notice” significa aviso prévio de trinta dias."}
  ];
  const modos = ['independente', 'leitura', 'incompleto'];
  const respostaValida = r => OBJ(r) && ISO(r.t) && typeof r.ok === 'boolean' && modos.includes(r.modo);
  function escutaValida(m) {
    return m === undefined || (OBJ(m) && Object.entries(m).every(([id, x]) =>
      perguntas.some(q => String(q.id) === id) && OBJ(x) && INT(x.n) && x.n > 0 &&
      respostaValida(x.primeira) && respostaValida(x.ultima)));
  }
  function registrarEscuta(estado, id, i, treino, t) {
    const q = perguntas.find(p => p.id === id);
    const m = de(estado).compreensao ||= {}, anterior = m[id];
    const modo = treino.texto ? 'leitura' : treino.completo ? 'independente' : 'incompleto';
    const ultima = { t, modo, ok: i === q.correta };
    m[id] = { primeira: anterior?.primeira || ultima, ultima, n: (anterior?.n || 0) + 1 };
    return { ...ultima, repeticao: !!anterior };
  }
  function valido(f) {
    return OBJ(f) && escutaValida(f.compreensao) && f.v === 1 && OBJ(f.dias) && OBJ(f.cartoes) && OBJ(f.conversas) && OBJ(f.sons) && Array.isArray(f.minutos) && (f.trilha === undefined || f.trilha === 'ti')
      && Object.entries(f.dias).every(([k, d]) => DIA(k) && OBJ(d) && INT(d.n) && INT(d.s))
      && Object.values(f.cartoes).every(c => OBJ(c) && INT(c.caixa) && c.caixa < CAIXAS.length && ISO(c.vence) && INT(c.n) && INT(c.erros))
      && Object.values(f.conversas).every(c => OBJ(c) && INT(c.n) && INT(c.estrelas) && c.estrelas <= 3 && ISO(c.t))
      && Object.values(f.sons).every(c => OBJ(c) && INT(c.ouvir) && INT(c.dizer) && ISO(c.t))
      && f.minutos.every(m => OBJ(m) && ISO(m.t) && INT(m.tema) && INT(m.seg) && INT(m.palavras) && INT(m.diferentes));
  }
  const de = estado => (estado.fala && valido(estado.fala)) ? estado.fala : (estado.fala = vazia());

  /** Uma fala em voz alta (n) e o tempo falado em segundos (s), por dia. */
  function contar(estado, dia, { n = 1, s = 0 } = {}) { const d = (de(estado).dias[dia] ||= { n: 0, s: 0 }); d.n += n; d.s += Math.round(s); return d; }
  const META_DIA = 20;
  /** O que foi falado no dia, na área Falar e na sombra. */
  function doDia(estado, dia) { const d = (estado.fala && estado.fala.dias && estado.fala.dias[dia]) || {}; return { n: (d.n || 0) + ((estado.sombra && estado.sombra.dias[dia]) || 0), s: d.s || 0 }; }
  /** Dias seguidos falando (hoje ainda sem fala não quebra a sequência). */
  function sequencia(estado, hoje) {
    const tem = d => doDia(estado, d).n > 0;
    const ant = d => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() - 1); return x.toISOString().slice(0, 10); };
    let d = tem(hoje) ? hoje : ant(hoje), n = 0;
    while (tem(d)) { n++; d = ant(d); }
    return n;
  }

  /* ---------- frases de memória ----------
     Intervalos em dias: acertou, sobe uma caixa; errou, volta para o começo e reaparece na mesma sessão. */
  const CAIXAS = [0, 1, 3, 7, 16, 35, 80];
  const NOVAS_POR_SESSAO = 6, SESSAO = 12;
  function responder(estado, id, ok, agora) {
    const f = de(estado), c = f.cartoes[id] || { caixa: 0, n: 0, erros: 0 };
    const caixa = ok ? Math.min(c.caixa + 1, CAIXAS.length - 1) : 0;
    const v = new Date(agora); v.setDate(v.getDate() + (ok ? CAIXAS[caixa] : 0)); if (ok) v.setHours(3, 0, 0, 0);
    return (f.cartoes[id] = { caixa, n: c.n + 1, erros: c.erros + (ok ? 0 : 1), vence: v.toISOString() });
  }
  /** Todas as frases disponíveis: exemplos das aulas concluídas (id "E:aula:i") e respostas das conversas feitas ("C:conversa:turno"). */
  function frases(estado, aulas, conversas) {
    const out = [], f = estado.fala || {};
    for (const a of aulas) {
      const s = estado.aulas[a.id];
      if (!(s && s.pratica) && !dep('passeio').jaEstudada(estado, a.id)) continue;
      (a.exemplos_pt || []).forEach((pt, i) => { if (pt && a.exemplos[i] && a.exemplos[i].split(' ').length <= 12) out.push({ id: `E:${a.id}:${i}`, pt, en: [a.exemplos[i]], de: `Aula ${a.id}` }); });
    }
    for (const c of conversas || []) if (f.conversas && f.conversas[c.id]) c.turnos.forEach((t, i) => out.push({ id: `C:${c.id}:${i}`, pt: t.meta, en: t.modelos, de: c.titulo, turno: t }));
    return out;
  }
  /** Sessão: primeiro as vencidas (mais atrasadas antes), depois as novas (as mais recentes do curso antes). */
  function sessao(estado, todas, agora) {
    const c = (estado.fala && estado.fala.cartoes) || {}, t = new Date(agora).toISOString();
    const venc = todas.filter(x => c[x.id] && c[x.id].vence <= t).sort((a, b) => c[a.id].vence.localeCompare(c[b.id].vence));
    // novas: alterna entre as aulas mais recentes, para não vir a mesma aula inteira
    const grupos = new Map(); for (const x of todas) if (!c[x.id]) { const g = x.id.split(':').slice(0, 2).join(':'); (grupos.get(g) || grupos.set(g, []).get(g)).push(x); }
    const gs = [...grupos.values()].reverse(), novas = [];
    for (let k = 0; k < 8 && novas.length < NOVAS_POR_SESSAO; k++) for (const g of gs) if (g[k] && novas.length < NOVAS_POR_SESSAO) novas.push(g[k]);
    return [...venc.slice(0, SESSAO), ...novas].slice(0, SESSAO);
  }
  const vencidas = (estado, todas, agora) => { const c = (estado.fala && estado.fala.cartoes) || {}, t = new Date(agora).toISOString(); return todas.filter(x => c[x.id] && c[x.id].vence <= t).length; };
  const firmes = estado => Object.values((estado.fala && estado.fala.cartoes) || {}).filter(c => c.caixa >= 3).length;

  /* ---------- registros ---------- */
  /** estrelas: 1 concluída · 2 sem ver nenhuma resposta · 3 sem ver respostas e só de ouvido. Fica a melhor. */
  function estrelas({ dicas, soOuvido }) { return dicas ? 1 : soOuvido ? 3 : 2; }
  function registrarConversa(estado, id, r, agora) {
    const f = de(estado), a = f.conversas[id] || { n: 0, estrelas: 0 };
    return (f.conversas[id] = { n: a.n + 1, estrelas: Math.max(a.estrelas, estrelas(r)), t: agora });
  }
  function registrarSom(estado, id, { ouvir, dizer }, agora) {
    const f = de(estado), a = f.sons[id] || { ouvir: 0, dizer: 0 };
    return (f.sons[id] = { ouvir: Math.max(a.ouvir, ouvir | 0), dizer: Math.max(a.dizer, dizer | 0), t: agora });
  }
  /** Fluência simples: palavras, palavras por minuto e palavras diferentes. */
  function medir(texto, seg) {
    const ws = norm(texto).split(' ').filter(Boolean);
    return { palavras: ws.length, diferentes: new Set(ws).size, porMinuto: seg > 0 ? Math.round(ws.length * 60 / seg) : 0 };
  }
  function registrarMinuto(estado, tema, texto, seg, agora) {
    const m = medir(texto, seg), f = de(estado);
    const r = { t: agora, tema, seg: Math.round(seg), palavras: m.palavras, diferentes: m.diferentes };
    f.minutos.push(r); if (f.minutos.length > 200) f.minutos.splice(0, f.minutos.length - 200);
    return { ...r, porMinuto: m.porMinuto };
  }
  /** As conversas de uma trilha ('ti') ou, sem ela, as do dia a dia. */
  const daTrilha = (conversas, trilha) => conversas.filter(c => (c.trilha || '') === (trilha || ''));
  /**
   * Por onde continuar: a primeira ainda não feita; com todas feitas, a primeira sem três estrelas.
   * Quem pediu a trilha de TI (`fala.trilha`) alterna uma dela e uma do dia a dia, até acabar uma das duas.
   * `trilha` fixa uma das listas ('' ou 'ti').
   */
  function proximaConversa(estado, conversas, trilha) {
    const fala = estado.fala || {}, f = fala.conversas || {}, nova = l => l.find(c => !f[c.id]);
    const daqui = l => nova(l) || l.find(c => f[c.id].estrelas < 3) || l[0], dia = daTrilha(conversas, ''), ti = daTrilha(conversas, 'ti');
    if (trilha !== undefined) return daqui(trilha ? ti : dia);
    if (fala.trilha !== 'ti' || !ti.length) return daqui(dia);
    const ultima = conversas.filter(c => f[c.id]).sort((a, b) => f[a.id].t.localeCompare(f[b.id].t)).at(-1);
    const [vez, outra] = ultima && ultima.trilha === 'ti' ? [dia, ti] : [ti, dia];
    return nova(vez) || nova(outra) || daqui(vez);
  }

  return { perguntas, registrarEscuta, norm, canon, comparar, melhor, numeros, temChave, avaliarTurno, vazia, valido, de, contar, doDia, META_DIA, sequencia, CAIXAS, SESSAO, responder, frases, sessao, vencidas, firmes, estrelas, registrarConversa, registrarSom, medir, registrarMinuto, daTrilha, proximaConversa };
});
