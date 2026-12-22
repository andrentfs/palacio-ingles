/* Palácio do Inglês — vocabulario: tocar numa palavra, ver a tradução e guardar com a frase em que ela apareceu (ADR 0034).
   Funções puras. O dicionário vem de data/dicionario.json (conteúdo próprio, forma base → tradução). As palavras guardadas
   ficam em `estado.vocab` com um cartão FSRS por palavra, separado dos cartões das aulas: errar uma palavra não mexe na
   agenda de nenhuma aula. A revisão pede a palavra dentro da frase do vídeo, nunca solta. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'vocabulario', function (raiz) {
  const dep = n => (typeof module === 'object' && module.exports) ? require(`./${n}.js`) : raiz.Palacio[n];
  const MAX_ITENS = 3000, POR_SESSAO = 12;
  // forma flexionada -> base, quando a regra de sufixo não resolve
  const IRREGULARES = Object.freeze(Object.fromEntries(`am:be are:be is:be was:be been:be being:be had:have has:have did:do done:do does:do went:go gone:go said:say made:make got:get gotten:get
took:take taken:take came:come saw:see seen:see knew:know known:know thought:think gave:give given:give found:find told:tell became:become left:leave felt:feel kept:keep began:begin begun:begin brought:bring
bought:buy wrote:write written:write ate:eat eaten:eat drank:drink drunk:drink spoke:speak spoken:speak heard:hear met:meet ran:run paid:pay sat:sit stood:stand lost:lose sold:sell sent:send built:build
spent:spend understood:understand taught:teach caught:catch broken:break chose:choose chosen:choose drove:drive driven:drive fell:fall fallen:fall flew:fly flown:fly forgot:forget forgotten:forget
grew:grow grown:grow held:hold led:lead lent:lend meant:mean rode:ride ridden:ride rang:ring rung:ring rose:rise risen:rise sang:sing sung:sing slept:sleep stole:steal stolen:steal swam:swim swum:swim
threw:throw thrown:throw woke:wake woken:wake wore:wear worn:wear won:win men:man women:woman teeth:tooth mice:mouse lives:life wives:wife knives:knife leaves:leave shelves:shelf halves:half hidden:hide
hid:hide froze:freeze shook:shake drew:draw drawn:draw blew:blow blown:blow bit:bit fought:fight dealt:deal dreamt:dream burnt:burn learnt:learn spelt:spell fed:feed laid:lay shown:show stuck:stick
hung:hang sank:sink beaten:beat bent:bend lit:light oldest:old eldest:old easier:easy easiest:easy happier:happy happiest:happy bigger:big biggest:big further:far farther:far less:little dying:die lying:lie tying:tie`
    .split(/\s+/).map(x => x.split(':'))));

  const limpar = p => String(p).toLowerCase().replace(/[’‘ʼ`]/g, "'");
  /** Quebra a frase em pedaços tocáveis (palavras) e o resto (espaço, pontuação), sem perder nada do texto. */
  function dividir(texto) {
    const r = [], re = /\d[\dA-Za-z]*|[A-Za-z]+(?:['’][A-Za-z]+)*/g;      // 4th e 90s ficam inteiros e não são palavra
    let m, fim = 0;
    const t = String(texto);
    while ((m = re.exec(t))) { if (m.index > fim) r.push({ t: t.slice(fim, m.index), palavra: false }); r.push({ t: m[0], palavra: !/^\d/.test(m[0]) }); fim = m.index + m[0].length; }
    if (fim < t.length) r.push({ t: t.slice(fim), palavra: false });
    return r;
  }

  const tem = (dic, k) => Object.prototype.hasOwnProperty.call(dic, k);
  /** Candidatas à forma base, da mais provável para a menos. */
  function bases(p) {
    const c = [];
    if (tem(IRREGULARES, p)) c.push(IRREGULARES[p]);
    if (p.endsWith("'s") || p.endsWith("s'")) c.push(p.slice(0, -2), ...bases(p.slice(0, -2)));
    if (/ies$/.test(p) && p.length > 4) c.push(p.slice(0, -3) + 'y');
    if (/(?:s|x|z|ch|sh|o)es$/.test(p)) c.push(p.slice(0, -2));
    if (/[^s]s$/.test(p)) c.push(p.slice(0, -1));
    if (/ied$/.test(p)) c.push(p.slice(0, -3) + 'y');
    for (const [s, n] of [['ed', 2], ['ing', 3], ['er', 2], ['est', 3]]) {
      if (!p.endsWith(s) || p.length < n + 3) continue;
      const raiz = p.slice(0, -n);
      if (/([bdfglmnprt])\1$/.test(raiz)) c.push(raiz.slice(0, -1));
      // caring → care, não car: consoante+vogal+consoante sem dobrar costuma ter perdido um E
      c.push(...(/(?:^|[^aeiou])[aeiou][bcdfgklmnprstvz]$/.test(raiz) ? [raiz + 'e', raiz] : [raiz, raiz + 'e']));
      if (raiz.endsWith('i')) c.push(raiz.slice(0, -1) + 'y');
    }
    if (/ily$/.test(p)) c.push(p.slice(0, -3) + 'y');
    if (/ly$/.test(p) && p.length > 4) c.push(p.slice(0, -2), p.slice(0, -1) + 'e');
    return c;
  }
  /** @returns {{forma, base, traducao}|null} null = não está no dicionário (a tela mostra só a frase traduzida). */
  function procurar(dic, palavra) {
    const p = limpar(palavra);
    if (!p || !dic) return null;
    if (tem(dic, p)) return { forma: p, base: p, traducao: dic[p] };
    for (const b of bases(p)) if (tem(dic, b)) return { forma: p, base: b, traducao: dic[b] };
    return null;
  }

  /* ---------- palavras guardadas ---------- */
  const OBJ = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const TXT = (x, n) => typeof x === 'string' && x.length <= n;
  const INT = (n, min = 0) => Number.isInteger(n) && n >= min;
  const chaveValida = k => /^[a-z]+(?:'[a-z]+)*$/.test(k) && k.length <= 40;
  function itemValido(i) {
    if (!OBJ(i)) return false;
    const c = i.cartao;
    return TXT(i.pt, 200) && TXT(i.en, 600) && TXT(i.enPt, 800) && TXT(i.forma, 40) && !!i.forma && dep('estado').ISO(i.criada) && INT(i.n) && INT(i.erros) && (i.ultima === null || dep('estado').ISO(i.ultima)) &&
      (i.aula === null || INT(i.aula, 1)) && (i.vid === null || (TXT(i.vid, 20) && Number.isFinite(i.ini) && Number.isFinite(i.fim) && i.fim > i.ini)) &&
      (c === null || (OBJ(c) && dep('estado').ISO(c.dueAt) && Number.isFinite(c.stability)));
  }
  const valido = v => OBJ(v) && v.v === 1 && OBJ(v.itens) && Object.keys(v.itens).length <= MAX_ITENS && Object.entries(v.itens).every(([k, i]) => chaveValida(k) && itemValido(i));

  const itens = estado => (estado.vocab && estado.vocab.itens) || {};
  const guardada = (estado, base) => tem(itens(estado), base);
  /** Guarda a palavra com a frase de origem. Já guardada: não muda nada. Devolve 'nova', 'ja' ou 'cheio'. */
  function guardar(estado, { base, forma, traducao, en = '', enPt = '', aula = null, vid = null, ini = null, fim = null }, agoraIso) {
    const v = estado.vocab ||= { v: 1, itens: {} };
    if (!chaveValida(base)) throw new Error(`palavra inválida: ${base}`);
    if (tem(v.itens, base)) return 'ja';
    if (Object.keys(v.itens).length >= MAX_ITENS) return 'cheio';
    v.itens[base] = { forma: limpar(forma || base), pt: String(traducao || '').slice(0, 200), en: String(en).slice(0, 600), enPt: String(enPt || '').slice(0, 800), aula, vid, ini, fim, criada: agoraIso, cartao: null, n: 0, erros: 0, ultima: null };
    return 'nova';
  }
  function remover(estado, base) { if (!guardada(estado, base)) return false; delete estado.vocab.itens[base]; return true; }

  const disponivel = (i, agora) => (i.cartao ? Date.parse(i.cartao.dueAt) <= agora.getTime() : dep('tempo').diaLocal(i.criada) < dep('tempo').diaLocal(agora));
  /** Palavras a revisar agora: vencidas (mais antigas primeiro) e depois as novas, a partir do dia seguinte. */
  function fila(estado, agora, limite = POR_SESSAO) {
    const venc = [], novas = [];
    for (const [k, i] of Object.entries(itens(estado))) if (disponivel(i, agora)) (i.cartao ? venc : novas).push([k, i]);
    venc.sort((a, b) => a[1].cartao.dueAt.localeCompare(b[1].cartao.dueAt) || a[0].localeCompare(b[0]));
    novas.sort((a, b) => a[1].criada.localeCompare(b[1].criada) || a[0].localeCompare(b[0]));
    return [...venc, ...novas].slice(0, limite).map(x => x[0]);
  }
  /** Treino livre: as mais erradas e as vistas há mais tempo. Não muda a agenda. */
  const livre = (estado, limite = POR_SESSAO) => Object.entries(itens(estado))
    .sort((a, b) => b[1].erros - a[1].erros || (a[1].ultima || '').localeCompare(b[1].ultima || '') || a[0].localeCompare(b[0])).slice(0, limite).map(x => x[0]);
  function resumo(estado, agora) {
    let agoraN = 0, proxima = null;
    const t = Object.values(itens(estado));
    for (const i of t) { if (disponivel(i, agora)) agoraN++; else if (i.cartao && (!proxima || i.cartao.dueAt < proxima)) proxima = i.cartao.dueAt; }
    return { total: t.length, disponiveis: agoraN, proxima, amanha: t.filter(i => !i.cartao && !disponivel(i, agora)).length };
  }

  const escapar = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]");
  /** A frase com a palavra escondida: { antes, depois } ou null se não der para esconder. */
  function lacuna(i) {
    const m = new RegExp(`(^|[^A-Za-z'’])(${escapar(i.forma)})(?![A-Za-z'’])`, 'i').exec(i.en);
    if (!m) return null;
    const ini = m.index + m[1].length;
    return { antes: i.en.slice(0, ini), depois: i.en.slice(ini + m[2].length) };
  }
  /** 'certa', 'quase' (a palavra certa em outra forma: go por went) ou 'errada'. */
  function conferir(base, i, resposta) {
    const r = limpar(resposta).trim();
    if (r === i.forma || (!lacuna(i) && r === base)) return 'certa';
    return r === base || bases(r).includes(base) ? 'quase' : 'errada';
  }
  /** Nota FSRS do cartão da palavra: certa de primeira = Bom; certa na segunda = Difícil; senão, Errei. */
  const nota = tentativas => (tentativas[0] === true ? 3 : tentativas[1] === true ? 2 : 1);
  function aplicar(estado, base, cartao, notaFsrs, agoraIso) {
    const i = itens(estado)[base]; if (!i) return;
    if (cartao) i.cartao = cartao;
    i.n++; i.ultima = agoraIso; if (notaFsrs === 1) i.erros++;
  }

  return { MAX_ITENS, POR_SESSAO, dividir, bases, procurar, valido, itemValido, chaveValida, itens, guardada, guardar, remover, fila, livre, resumo, lacuna, conferir, nota, aplicar };
});
