/* Palácio do Inglês — app estático (GitHub Pages) que também roda como artefato do Claude.
   No GitHub Pages: vídeo embutido (YouTube IFrame API), voz pelo navegador, correção via prompt copiado.
   No artefato: vídeo abre no YouTube, correção e dúvidas pelo Claude (sample), ditado e voz (dictation/tts). */
{
const KEY = 'palacio-ingles-v1';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');
const NUCLEO = 6, META_EX = 10, REVISAO = 4;

const SUPER_PROMPT = "Torne-se meu professor particular de inglês e arquiteto do meu Palácio da Memória. Minha meta é estudar 5 aulas por dia seguindo a lista abaixo. Conduza uma aula por vez: (1) Envie o link da aula, pronúncia escrita e a Cena Visual do Palácio da Memória no móvel do cômodo; (2) Aguarde eu assistir e dizer 'pronto'; (3) Aplique 3 exercícios baseados nos exemplos reais do vídeo + criação de 1 frase minha; (4) Avalie minha frase como Correta, Compreensível mas pouco natural, ou Incorreta (dando a versão de um nativo) e só avance quando eu dominar o tema.";

let DATA = null, LESSONS = [], BYID = new Map(), DAYS = 0;
let ST = load();
let inArtifact = false;
const cap = { sample: null, dictation: null, tts: null };
const curStep = {};           // etapa aberta por aula
const orderPick = {};         // palavras escolhidas em "montar a frase"
const answered = {};          // resposta do exercício atual por aula: {ok, given}
let player = null, tick = null, recRow = null, recText = '', browserRec = null;

/* ---------- estado ---------- */
function fresh() { return { aulas: {}, videos: {}, erros: {} }; }
function load() {
  try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && v.aulas) { v.videos ||= {}; v.erros ||= {}; return v; } } catch (e) { /* sem armazenamento */ }
  return fresh();
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(ST)); } catch (e) { /* segue em memória */ } }
function S(id) {
  return ST.aulas[id] || (ST.aulas[id] = { viu: false, pct: 0, seen: '', fila: null, pos: 0, primeira: 0, pratica: false, frase: '', veredito: '', ai: null, voz: {}, status: 'pendente', data: '' });
}
const done = id => S(id).status === 'concluido';
function today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function fmtDate(s) { if (!s) return ''; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; }
function streak() {
  const days = new Set(Object.values(ST.aulas).filter(a => a.status === 'concluido').map(a => a.data));
  let n = 0; const d = new Date();
  if (!days.has(today())) d.setDate(d.getDate() - 1);
  for (;;) {
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (!days.has(k)) break; n++; d.setDate(d.getDate() - 1);
  }
  return n;
}
const doneCount = () => LESSONS.filter(l => done(l.id)).length;
const nextLesson = () => LESSONS.find(l => !done(l.id));
const currentDay = () => (nextLesson() || LESSONS[LESSONS.length - 1]).dia;
const dayLessons = d => LESSONS.filter(l => l.dia === d);
const envOf = l => DATA.ambientes[l.semana - 1];
const envOfDay = d => DATA.ambientes[(dayLessons(d)[0] || LESSONS[0]).semana - 1];
const videoId = l => ST.videos[l.id] || l.video.id;

/* ---------- utilidades ---------- */
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }
async function copy(text, btn) {
  try { await navigator.clipboard.writeText(text); toast('Copiado! Agora é só colar.'); }
  catch (e) {
    toast('Não deu para copiar direto: selecione o texto abaixo.');
    if (btn && !(btn.nextElementSibling && btn.nextElementSibling.classList.contains('copybox'))) {
      const ta = document.createElement('textarea'); ta.className = 'copybox'; ta.readOnly = true; ta.value = text;
      btn.insertAdjacentElement('afterend', ta); ta.select();
    }
  }
}
const norm = s => String(s).toLowerCase().replace(/[’‘`]/g, "'").replace(/[^a-z0-9à-ú' ]+/g, ' ').replace(/\s+/g, ' ').trim();
const CONTR = [["won't", 'will not'], ["can't", 'cannot'], ["n't", ' not'], ["'m", ' am'], ["'re", ' are'], ["'ll", ' will'], ["'ve", ' have'], ["'d", ' would'],
  ["it's", 'it is'], ["that's", 'that is'], ["what's", 'what is'], ["he's", 'he is'], ["she's", 'she is'], ["there's", 'there is'], ["here's", 'here is'], ["let's", 'let us'], ["who's", 'who is'], ["where's", 'where is']];
function canon(s) { let t = norm(s).replace(/\bcan not\b/g, 'cannot'); for (const [a, b] of CONTR) t = t.split(a).join(b); return t.replace(/\s+/g, ' ').trim(); }
const sameText = (a, b) => canon(a) === canon(b);
function hash(str) { let h = 2166136261; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function perm(n, seed) {
  const a = [...Array(n).keys()]; let x = seed || 1;
  for (let i = n - 1; i > 0; i--) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; const j = x % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  if (n > 1 && a.every((v, i) => v === i)) a.push(a.shift());
  return a;
}
function ytFromUrl(u) { const m = String(u).match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/) || String(u).match(/^([\w-]{11})$/); return m ? m[1] : null; }
function compareWords(target, heard) {
  const t = canon(target).split(' '), h = canon(heard).split(' ').filter(Boolean);
  const L = Array.from({ length: t.length + 1 }, () => Array(h.length + 1).fill(0));
  for (let i = t.length - 1; i >= 0; i--) for (let j = h.length - 1; j >= 0; j--) L[i][j] = t[i] === h[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const hit = new Set(); let i = 0, j = 0;
  while (i < t.length && j < h.length) { if (t[i] === h[j]) { hit.add(i); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  return { score: Math.round(100 * hit.size / t.length), html: t.map((w, k) => hit.has(k) ? `<mark>${esc(w)}</mark>` : `<s>${esc(w)}</s>`).join(' ') };
}
const short = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;

/* ---------- voz ---------- */
function speak(text) { if (cap.tts) { cap.tts.speak(text, { language: 'en', rate: 0.9 }).catch(() => speakBrowser(text)); return; } speakBrowser(text); }
function speakBrowser(text) {
  if (!('speechSynthesis' in window)) { toast('Seu navegador não fala em voz alta. Tente o Chrome.'); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = 0.9;
  const v = speechSynthesis.getVoices().find(v => /en[-_]US/i.test(v.lang)); if (v) u.voice = v;
  speechSynthesis.speak(u);
}
const BrowserSR = window.SpeechRecognition || window.webkitSpeechRecognition;
const canRecord = () => !!cap.dictation || (!inArtifact && !!BrowserSR);
function startRec(row) {
  recRow = row; recText = ''; paintRecButtons();
  const heard = $(`#heard-${row}`); if (heard) heard.textContent = 'Ouvindo… fale a frase em inglês.';
  if (cap.dictation) { cap.dictation.start().catch(e => { recRow = null; paintRecButtons(); toast(e && e.code === 'not_granted' ? 'Microfone não autorizado.' : 'Não consegui ouvir agora.'); }); return; }
  browserRec = new BrowserSR(); browserRec.lang = 'en-US'; browserRec.interimResults = true;
  browserRec.onresult = e => { recText = Array.from(e.results).map(r => r[0].transcript).join(' '); const h = $(`#heard-${row}`); if (h) h.textContent = recText; };
  browserRec.onerror = () => toast('Não consegui ouvir. Confira o microfone.');
  browserRec.onend = finishRec;
  try { browserRec.start(); } catch (e) { finishRec(); }
}
function stopRec() { if (cap.dictation) cap.dictation.stop().catch(() => {}); else if (browserRec) browserRec.stop(); }
function finishRec() {
  const row = recRow; recRow = null; browserRec = null; paintRecButtons();
  if (row == null) return;
  const [lid, idx] = row.split('-').map(Number); const l = BYID.get(lid); if (!l) return;
  const h = $(`#heard-${row}`), sc = $(`#score-${row}`);
  if (!recText.trim()) { if (h) h.textContent = 'Não captei nada. Tente de novo, mais perto do microfone.'; return; }
  const r = compareWords(l.exemplos[idx], recText);
  const s = S(lid); s.voz[idx] = Math.max(s.voz[idx] || 0, r.score); save();
  if (h) h.innerHTML = `Você disse: “${esc(recText)}”<br>${r.html}`;
  if (sc) sc.textContent = `${r.score}%`;
}
const ICON = {
  play: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z" fill="currentColor"/></svg>',
  mic: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  stop: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor"/></svg>'
};
function paintRecButtons() {
  document.querySelectorAll('[data-act=rec]').forEach(b => { const on = b.dataset.row === recRow; b.classList.toggle('rec', on); b.setAttribute('aria-label', on ? 'Parar gravação' : 'Gravar minha voz'); b.innerHTML = on ? ICON.stop : ICON.mic; });
}

/* ---------- capacidades do artefato ---------- */
function initArtifact() {
  if (!(window.claude && typeof window.claude.use === 'function')) return;
  inArtifact = true;
  const use = n => window.claude.use(n).catch(() => null);
  Promise.all([use('sample'), use('dictation'), use('tts')]).then(([s, d, t]) => {
    cap.sample = s; cap.dictation = d; cap.tts = t;
    if (d) {
      d.onPartial(({ text }) => { if (recRow) { const h = $(`#heard-${recRow}`); if (h) h.textContent = (recText + ' ' + text).trim(); } });
      d.onFinal(({ text }) => { recText = (recText + ' ' + text).trim(); });
      d.onState(({ state }) => { if (state === 'idle' && recRow) finishRec(); });
    }
    render();
  });
}

/* ---------- prompts ---------- */
const regraTxt = l => l.regra.map(r => r.join(': ')).join('; ');
function mentorPrompt(l) {
  return `Atue como meu Mentor de Áudio no Modo de Voz. Aula de hoje: "${l.titulo}" (Aula ${l.id}, Dia ${l.dia}, ponto ${l.ponto} do palácio: ${l.movel}, ambiente ${envOf(l).nome}).
Cena do meu Palácio da Memória: ${l.cena}
Regra: ${regraTxt(l)}
Exemplos da aula: ${l.exemplos.join(' | ')}
1. Explique rapidamente em voz alta a ideia central da aula usando a cena do meu Palácio da Memória;
2. Treine minha pronúncia e meu ouvido pedindo para eu repetir ou traduzir os exemplos;
3. Faça perguntas curtas em inglês (uma por vez), espere minha resposta falada, corrija com naturalidade e conduza um mini diálogo prático.`;
}
function superPrompt(dia) {
  const ls = dayLessons(dia);
  const lista = ls.map(l => `Aula ${l.id} | Ponto ${l.ponto} (${l.movel}) | ${l.titulo} | https://www.youtube.com/watch?v=${videoId(l)} | Cena: ${l.cena} | Status: ${done(l.id) ? 'Concluído' : 'Pendente'}`).join('\n');
  return `${SUPER_PROMPT}\n\nDia ${dia} — ${envOfDay(dia).nome}\n${lista}`;
}
function evalPrompt(l, frase) {
  return `Você é um professor de inglês nativo corrigindo um aluno brasileiro.
Aula: ${l.titulo}. Regra: ${regraTxt(l)}.
Tarefa: ${l.tarefa}
Frase do aluno: "${frase}"
Avalie a frase como "correta", "pouco_natural" (compreensível mas pouco natural) ou "incorreta".
Responda somente com JSON: {"veredito":"correta|pouco_natural|incorreta","explicacao":"1 a 2 frases em português","versao_nativa":"como um nativo diria","dica_palacio":"1 frase ligando o erro ou acerto a esta cena: ${l.cena}"}`;
}
function askPrompt(l, q) {
  return `Você é meu tutor de inglês. Estou estudando a aula "${l.titulo}" (vídeo: https://www.youtube.com/watch?v=${videoId(l)}).
Regra: ${regraTxt(l)}. Exemplos: ${l.exemplos.join(' | ')}. Cena do meu Palácio da Memória: ${l.cena}
Minha dúvida: ${q}
Responda em português, em até 6 linhas, com 1 ou 2 exemplos em inglês. Se fizer sentido, use a cena do palácio para explicar.`;
}

/* ---------- sala do palácio (desenho por ambiente) ---------- */
const PINS = [{ n: 1, x: 120, y: 112 }, { n: 2, x: 360, y: 252 }, { n: 3, x: 640, y: 492 }, { n: 4, x: 695, y: 160 }, { n: 5, x: 880, y: 44 }];
const TAGS = [{ x: 120, y: 300 }, { x: 360, y: 338 }, { x: 505, y: 512 }, { x: 695, y: 266 }, { x: 880, y: 230 }];
const lblSVG = (p, lbl) => p.n === 5 ? `<text class="lbl" x="${p.x - 34}" y="${p.y + 6}" style="text-anchor:end">${esc(lbl)}</text>` : `<text class="lbl" x="${p.x}" y="${p.y - 34}">${esc(lbl)}</text>`;
function roomSVG(dia) {
  const env = envOfDay(dia), ls = dayLessons(dia), nx = nextLesson();
  const W = c => `light-dark(${c},color-mix(in srgb,${c} 16%,#141a26))`, F = c => `light-dark(${c},color-mix(in srgb,${c} 28%,#10141c))`;
  const pins = PINS.map(p => {
    const l = ls.find(x => x.ponto === p.n), lbl = env.locais[p.n - 1];
    if (!l) return `<g opacity=".35"><circle class="ring" cx="${p.x}" cy="${p.y}" r="24" style="fill:var(--card);stroke:var(--ink);stroke-width:3"/>${lblSVG(p, lbl)}</g>`;
    const d = done(l.id), isNext = nx && nx.id === l.id;
    return `<a href="#aula-${l.id}" class="pin${d ? ' done' : ''}${isNext ? ' next' : ''}" aria-label="Ponto ${p.n}, ${esc(lbl)}: ${esc(l.titulo)}">
      ${isNext ? `<circle class="pulse" cx="${p.x}" cy="${p.y}" r="24" fill="var(--honey)"/>` : ''}
      <circle class="ring" cx="${p.x}" cy="${p.y}" r="24"/><text x="${p.x}" y="${p.y + 1}">${d ? '✓' : p.n}</text>
      ${lblSVG(p, lbl)}</a>`;
  }).join('');
  const tags = TAGS.map((t, i) => {
    const l = ls.find(x => x.ponto === i + 1); if (!l) return '';
    const txt = short(l.titulo, 20), w = Math.max(70, txt.length * 8.4 + 22);
    return `<g class="tag"><rect x="${t.x - w / 2}" y="${t.y - 15}" width="${w}" height="30" rx="15" fill="var(--ink)" opacity=".86"/><text x="${t.x}" y="${t.y + 5}" text-anchor="middle" font-size="14" font-weight="700" fill="var(--bg)">${esc(txt)}</text></g>`;
  }).join('');
  return `<svg class="room" viewBox="0 0 1000 600" role="img" aria-label="${esc(env.nome)}: os 5 pontos do palácio do dia ${dia}" style="--wall:${W(env.parede)};--floor:${F(env.chao)};background:var(--wall)">
  <rect width="1000" height="430" fill="var(--wall)"/>
  <polygon points="0,430 1000,430 1000,600 0,600" fill="var(--floor)"/>
  <rect y="424" width="1000" height="10" fill="var(--wood)" opacity=".55"/>
  <ellipse cx="470" cy="530" rx="250" ry="48" fill="var(--coral)" opacity=".85"/>
  <ellipse cx="470" cy="530" rx="205" ry="34" fill="none" stroke="var(--honey)" stroke-width="3" stroke-dasharray="6 8"/>
  <rect x="45" y="145" width="150" height="285" rx="6" fill="var(--wood)"/>
  <rect x="60" y="160" width="120" height="270" rx="4" fill="color-mix(in srgb,var(--wood) 80%,#fff)"/>
  <rect x="78" y="182" width="84" height="94" rx="4" fill="none" stroke="var(--wood)" stroke-width="4"/>
  <rect x="78" y="318" width="84" height="94" rx="4" fill="none" stroke="var(--wood)" stroke-width="4"/>
  <circle cx="165" cy="300" r="7" fill="var(--honey)"/>
  <rect x="225" y="290" width="270" height="84" rx="22" fill="var(--sofa)"/>
  <rect x="210" y="350" width="300" height="62" rx="18" fill="color-mix(in srgb,var(--sofa) 82%,#000)"/>
  <rect x="198" y="320" width="44" height="98" rx="16" fill="var(--sofa)"/><rect x="478" y="320" width="44" height="98" rx="16" fill="var(--sofa)"/>
  <rect x="226" y="414" width="12" height="16" fill="var(--wood)"/><rect x="482" y="414" width="12" height="16" fill="var(--wood)"/>
  <rect x="400" y="470" width="210" height="16" rx="6" fill="var(--wood)"/>
  <rect x="414" y="486" width="10" height="56" fill="var(--wood)"/><rect x="586" y="486" width="10" height="56" fill="var(--wood)"/>
  <rect x="610" y="330" width="170" height="100" rx="8" fill="var(--wood)"/>
  <rect x="624" y="346" width="66" height="70" rx="4" fill="color-mix(in srgb,var(--wood) 70%,#000)"/><rect x="700" y="346" width="66" height="70" rx="4" fill="color-mix(in srgb,var(--wood) 70%,#000)"/>
  <rect x="610" y="205" width="170" height="118" rx="8" fill="var(--ink)"/><rect x="620" y="215" width="150" height="98" rx="4" fill="#2a6f97"/>
  <rect x="800" y="70" width="160" height="190" rx="8" fill="var(--wood)"/>
  <rect x="812" y="82" width="136" height="166" rx="4" fill="#9fd3e8"/>
  <circle cx="905" cy="128" r="22" fill="var(--honey)"/>
  <path d="M880 82v166M812 165h136" stroke="var(--wood)" stroke-width="8"/>
  <rect x="790" y="258" width="180" height="14" rx="5" fill="var(--wood)"/>
  <circle cx="880" cy="345" r="34" fill="var(--card)" stroke="var(--ink)" stroke-width="5"/>
  <path d="M880 345v-22M880 345l15 8" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"/>
  <path d="M120 112C200 170 280 210 360 252S600 420 640 492C760 420 730 250 695 160S820 80 880 44" fill="none" stroke="var(--ink)" stroke-width="4" stroke-dasharray="1 12" stroke-linecap="round" opacity=".5"/>
  ${tags}${pins}
</svg>`;
}

/* ---------- topo ---------- */
function renderMeta() {
  const d = currentDay(), env = envOfDay(d), feitas = dayLessons(d).filter(l => done(l.id)).length;
  $('#meta').innerHTML = `<span>Dia <b>${d}</b> de ${DAYS} · ${esc(env.nome)}</span><span>Hoje: <b>${feitas}/${dayLessons(d).length}</b></span><span>Total: <b>${doneCount()}/${DATA.total}</b></span><span>Sequência: <b>${streak()}</b> ${streak() === 1 ? 'dia' : 'dias'}</span>`;
  const h = location.hash.replace('#', '') || 'palacio';
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === (h.startsWith('dia-') ? 'palacio' : h)));
}
function checkinsHTML() {
  const now = new Date(), mins = now.getHours() * 60 + now.getMinutes();
  let idx = DATA.checkins.findIndex(c => { const [h, m] = c.hora.split(':').map(Number); return h * 60 + m > mins; });
  idx = idx === -1 ? DATA.checkins.length - 1 : Math.max(0, idx - 1);
  return `<div class="checkins" aria-label="Check-ins do dia">${DATA.checkins.map((c, i) => `<div class="ck${i === idx ? ' now' : ''}"><b>${esc(c.hora)}</b>${esc(c.acao)}</div>`).join('')}</div>`;
}

/* ---------- palácio (dia) ---------- */
function renderPalace(dia) {
  const env = envOfDay(dia), ls = dayLessons(dia), feitas = ls.filter(l => done(l.id)).length, nx = nextLesson();
  const prox = ls.find(l => !done(l.id));
  const sem = ls[0].semana, semDays = [...new Set(LESSONS.filter(l => l.semana === sem).map(l => l.dia))];
  const pctTotal = Math.round(doneCount() / DATA.total * 1000) / 10;
  app.innerHTML = `
  <section class="band hero"><div class="wrap hero-grid">
    <div>
      <div class="kicker">Semana ${sem} · ${esc(env.nome)} · Dia ${dia}</div>
      <h1>${feitas === ls.length ? 'Dia completo. Hora de revisar!' : feitas ? 'Continue o passeio pelo cômodo' : 'Entre e percorra os 5 pontos'}</h1>
      <p class="lead">Cada ponto guarda uma aula. Foco da semana: ${esc(env.foco)}.</p>
      <div class="daybar" role="progressbar" aria-valuemin="0" aria-valuemax="${ls.length}" aria-valuenow="${feitas}"><i style="transform:scaleX(${feitas / ls.length})"></i></div>
      <div class="daynums"><span>${feitas} de ${ls.length} aulas do dia</span><span>${pctTotal}% das ${DATA.total}</span></div>
      <div class="row">${prox ? `<a class="btn honey" href="#aula-${prox.id}">${feitas ? 'Continuar' : 'Começar'}: ponto ${prox.ponto}</a>` : nx ? `<a class="btn honey" href="#dia-${nx.dia}">Ir para o Dia ${nx.dia}</a>` : `<a class="btn honey" href="#revisao">Revisar o palácio</a>`}
        ${dia > 1 ? `<a class="btn ghost" href="#dia-${dia - 1}">← Dia ${dia - 1}</a>` : ''}${dia < DAYS ? `<a class="btn ghost" href="#dia-${dia + 1}">Dia ${dia + 1} →</a>` : ''}</div>
      ${checkinsHTML()}
    </div>
    <div>${roomSVG(dia)}</div>
  </div></section>
  <section class="band"><div class="wrap">
    <h2>As aulas do Dia ${dia}</h2>
    <div class="lessons">${ls.map(l => { const s = S(l.id), d = done(l.id); return `
      <a class="lcard${d ? ' done' : ''}" href="#aula-${l.id}">
        <span class="n"><span class="badge">${d ? '✓' : l.ponto}</span>${esc(l.movel)}</span>
        <h3>${esc(l.titulo)}</h3>
        <span class="status">Aula ${l.id} · ${d ? 'concluída em ' + fmtDate(s.data) : s.viu ? 'em andamento' : 'pendente'}</span>
      </a>`; }).join('')}</div>
    <h2 style="margin-top:28px">Semana ${sem}</h2>
    <div class="days">${semDays.map(d => { const dl = dayLessons(d), f = dl.filter(l => done(l.id)).length; return `<a href="#dia-${d}" class="dchip${d === dia ? ' on' : ''}${f === dl.length ? ' full' : ''}"><b>Dia ${d}</b><span>${f}/${dl.length}</span></a>`; }).join('')}</div>
    <h2 style="margin-top:28px">Os 8 ambientes do palácio</h2>
    <div class="envs">${DATA.ambientes.map(a => { const al = LESSONS.filter(l => l.semana === a.n), f = al.filter(l => done(l.id)).length; const d0 = al.length ? al[0].dia : 1; return `<a href="#dia-${d0}" class="env${a.n === sem ? ' on' : ''}" style="--c:${a.parede}"><span class="sw"></span><b>${a.n}. ${esc(a.nome)}</b><span class="muted small">Dias ${al.length ? al[0].dia + '–' + al[al.length - 1].dia : '—'} · ${f}/${al.length}</span><i style="width:${al.length ? f / al.length * 100 : 0}%"></i></a>`; }).join('')}</div>
    <div class="cols2" style="margin-top:22px">
      <div class="panel"><h3>Como cada aula funciona</h3>
        <p><b>1. Assistir:</b> o vídeo e a cena do palácio lado a lado.</p>
        <p><b>2. Praticar:</b> 10 exercícios, 6 da aula e 4 de revisão. O que você errar volta no fim da rodada.</p>
        <p><b>3. Sua frase:</b> você escreve e recebe o veredito (correta, pouco natural ou incorreta).</p>
        <p><b>4. Falar:</b> ouça os exemplos, repita no microfone e veja o que bateu.</p></div>
      <div class="panel"><h3>Seus prompts</h3>
        <p class="muted small">Prontos para colar no Claude ou no ChatGPT, já com as aulas deste dia.</p>
        <div class="row"><button class="btn ghost" data-act="copy-super" data-dia="${dia}">Copiar Super Prompt 3.0</button></div>
        ${prox ? `<div class="row"><button class="btn ghost" data-act="copy-mentor" data-id="${prox.id}">Copiar Mentor de Áudio (ponto ${prox.ponto})</button></div>` : ''}
      </div>
    </div>
  </div></section>`;
}

/* ---------- fila de exercícios ---------- */
function poolOf(l) { return l.exercicios.map((e, i) => `${l.id}:${i}`); }
function buildQueue(l) {
  const own = poolOf(l).slice(0, NUCLEO);
  const prev = LESSONS.filter(x => x.id < l.id);
  const review = [];
  if (prev.length) {
    const recent = prev.slice(-15), seed = hash('rev' + l.id);
    const alvo = recent[seed % recent.length]; review.push(`C:${alvo.id}`);
    const cand = prev.flatMap(x => poolOf(x).slice(0, NUCLEO));
    const wrong = cand.filter(r => (ST.erros[r] || 0) > 0).sort((a, b) => ST.erros[b] - ST.erros[a]);
    const rec = recent.flatMap(x => poolOf(x).slice(0, NUCLEO)).filter(r => !wrong.includes(r));
    const shuffled = perm(rec.length, seed).map(i => rec[i]);
    review.push(...[...wrong, ...shuffled].slice(0, REVISAO - 1));
  }
  const extras = poolOf(l).slice(NUCLEO).slice(0, Math.max(0, META_EX - own.length - review.length));
  const q = [own[0], own[1], own[2], review[0], own[3], own[4], review[1], own[5], review[2], review[3], ...extras].filter(Boolean);
  return q;
}
function getEx(ref) {
  if (ref.startsWith('C:')) {
    const alvo = BYID.get(+ref.slice(2)); const dl = LESSONS.filter(x => x.semana === alvo.semana && x.id !== alvo.id);
    const seed = hash(ref), outros = perm(dl.length, seed).slice(0, 2).map(i => dl[i].titulo).filter(t => t !== alvo.titulo);
    const opcoes = perm(outros.length + 1, seed + 7).map(i => [alvo.titulo, ...outros][i]);
    return { src: alvo, ex: { tipo: 'cena', frase: `No palácio, o que está ancorado no ponto ${alvo.ponto} (${alvo.movel}) do Dia ${alvo.dia}?`, opcoes, resposta: alvo.titulo, explica: alvo.cena } };
  }
  const [lid, i] = ref.split(':').map(Number); const src = BYID.get(lid);
  return { src, ex: src.exercicios[i] };
}
function expected(e) {
  if (e.tipo === 'lacuna') return e.frase.replace('___', e.resposta[0]);
  if (e.tipo === 'escolha' || e.tipo === 'cena') return e.resposta;
  if (e.tipo === 'ordem') return e.palavras.join(' ');
  if (e.tipo === 'ditado') return e.en;
  return e.resposta[0];
}
function checkAnswer(ref, e, given) {
  if (e.tipo === 'escolha' || e.tipo === 'cena') return given === e.resposta;
  if (e.tipo === 'ordem') { const p = orderPick[ref] || []; return p.length === e.palavras.length && p.every((k, n) => e.palavras[k] === e.palavras[n]); }
  if (e.tipo === 'ditado') return sameText(given, e.en);
  return e.resposta.some(r => sameText(given, r));
}
const TIPO = { lacuna: 'Complete', escolha: 'Escolha', ordem: 'Monte a frase', erro: 'Ache o erro', traduzir: 'Traduza', ditado: 'Ouça e escreva', cena: 'Revisão do palácio' };

function stepPractice(l, s) {
  if (!s.fila) { s.fila = buildQueue(l); s.pos = 0; s.primeira = 0; s.erradas = []; save(); }
  s.erradas ||= [];
  if (s.pratica || s.pos >= s.fila.length) {
    s.pratica = true;
    const base = new Set(s.fila).size;
    return `<div class="panel"><h2>Prática concluída</h2>
      <p class="lead" style="max-width:none">Você acertou <b>${s.primeira} de ${base}</b> de primeira. ${s.primeira === base ? 'Perfeito!' : 'Os que você errou já voltaram e foram acertados, e vão aparecer de novo nas revisões das próximas aulas.'}</p>
      <div class="row"><button class="btn honey" data-act="step" data-n="3">Próximo: sua frase →</button><button class="btn ghost" data-act="redo">Refazer os exercícios</button></div></div>`;
  }
  const ref = s.fila[s.pos], { src, ex: e } = getEx(ref), a = answered[l.id];
  const total = s.fila.length, isRev = src.id !== l.id || e.tipo === 'cena';
  const dis = a ? 'disabled' : '';
  let body = '';
  if (e.tipo === 'lacuna') {
    const [x, y] = e.frase.split('___');
    body = `<div class="q">${esc(x)}<input type="text" id="ans" aria-label="Resposta" autocomplete="off" autocapitalize="off" spellcheck="false" ${dis} value="${a ? esc(a.given) : ''}" style="width:170px;margin:0 6px">${esc(y)} <span class="muted small">(${esc(e.dica)})</span></div>`;
  } else if (e.tipo === 'escolha' || e.tipo === 'cena') {
    body = `<div class="q">${esc(e.frase)}</div><div class="opts">${e.opcoes.map(o => `<button data-act="opt" data-v="${esc(o)}" ${dis} class="${a && a.given === o ? 'sel' : ''} ${a && o === e.resposta ? 'right' : ''}">${esc(o)}</button>`).join('')}</div>`;
  } else if (e.tipo === 'ordem') {
    const order = perm(e.palavras.length, hash(ref)), pick = orderPick[ref] || [];
    body = `<div class="build" aria-label="Sua frase">${pick.map((k, pos) => `<button data-act="unpick" data-pos="${pos}" ${dis}>${esc(e.palavras[k])}</button>`).join('') || '<span class="muted small" style="padding:8px">Toque nas palavras abaixo, na ordem certa.</span>'}</div>
      <div class="words">${order.filter(k => !pick.includes(k)).map(k => `<button data-act="pick" data-k="${k}" ${dis}>${esc(e.palavras[k])}</button>`).join('')}</div>`;
  } else if (e.tipo === 'erro') {
    body = `<div class="q">Corrija a frase:</div><p class="wrongs">${esc(e.frase)}</p><input type="text" id="ans" class="wide" aria-label="Frase corrigida" autocomplete="off" spellcheck="false" ${dis} value="${a ? esc(a.given) : esc(e.frase)}">`;
  } else if (e.tipo === 'traduzir') {
    body = `<div class="q">“${esc(e.pt)}”</div><input type="text" id="ans" class="wide" aria-label="Tradução em inglês" placeholder="Escreva em inglês…" autocomplete="off" spellcheck="false" ${dis} value="${a ? esc(a.given) : ''}">`;
  } else if (e.tipo === 'ditado') {
    body = `<div class="row" style="margin-top:0"><button class="btn ghost" data-act="say" data-text="${esc(e.en)}">${ICON.play} Ouvir a frase</button><button class="btn ghost" data-act="say-slow" data-text="${esc(e.en)}">Ouvir devagar</button></div>
      <input type="text" id="ans" class="wide" aria-label="O que você ouviu" placeholder="Escreva o que ouviu…" autocomplete="off" spellcheck="false" ${dis} value="${a ? esc(a.given) : ''}" style="margin-top:10px">`;
  }
  let fb = '';
  if (a) {
    const diff = !a.ok && ['erro', 'traduzir', 'ditado'].includes(e.tipo) && a.given ? `<div class="small" style="margin-top:4px">${compareWords(expected(e), a.given).html}</div>` : '';
    fb = `<div class="fb ${a.ok ? 'ok' : 'no'}">${a.ok ? '<b>Correto!</b>' : `<b>Ainda não.</b> Resposta: <b>${esc(expected(e))}</b>${/[.?!]$/.test(expected(e)) ? '' : '.'}`} ${esc(e.explica)}${diff}
      ${!a.ok ? '<div class="small" style="margin-top:6px">Esse exercício volta no fim da rodada.</div>' : ''}</div>
      ${!a.ok && ['traduzir', 'erro', 'ditado'].includes(e.tipo) ? '<button class="btn ghost small" data-act="mine-ok" style="margin-top:8px">Minha resposta também estava certa</button>' : ''}`;
  }
  return `<div class="panel">
    <div class="pbar"><span><b>Exercício ${Math.min(s.pos + 1, total)} de ${total}</b>${total > META_EX ? ' (com repetições)' : ''}</span><span class="small muted">${s.primeira} acertos de primeira</span></div>
    <div class="meter"><i style="width:${s.pos / total * 100}%"></i></div>
    <div class="ex">
      <div class="extag${isRev ? ' rev' : ''}">${TIPO[e.tipo]}${isRev && e.tipo !== 'cena' ? ` · revisão da aula ${src.id}: ${esc(short(src.titulo, 40))}` : ''}</div>
      ${body}
      ${fb}
      <div class="row">${a ? `<button class="btn honey" data-act="next" id="nextbtn">${s.pos + 1 >= total && a.ok ? 'Concluir prática' : 'Próximo →'}</button>` : (e.tipo === 'escolha' || e.tipo === 'cena' ? '' : '<button class="btn" data-act="check">Verificar</button>')}</div>
    </div></div>`;
}
function answer(l, given) {
  const s = S(l.id), ref = s.fila[s.pos], { ex: e } = getEx(ref);
  const ok = checkAnswer(ref, e, given);
  answered[l.id] = { ok, given };
  const firstTime = !s.erradas.includes(ref) && s.fila.indexOf(ref) === s.pos;
  if (ok) { if (firstTime) s.primeira++; if (ST.erros[ref]) { ST.erros[ref]--; if (!ST.erros[ref]) delete ST.erros[ref]; } }
  else { ST.erros[ref] = (ST.erros[ref] || 0) + 1; if (!s.erradas.includes(ref)) s.erradas.push(ref); s.fila.push(ref); }
  save(); rerenderStep(l);
  setTimeout(() => { const n = $('#nextbtn'); if (n) n.focus({ preventScroll: true }); }, 30);
}

/* ---------- aula ---------- */
function stepAllowed(l, n) {
  const s = S(l.id);
  if (n === 1) return true;
  if (n === 2) return s.viu;
  if (n === 3) return s.viu && s.pratica;
  return s.viu && s.pratica && (s.veredito === 'correta' || s.veredito === 'pouco_natural');
}
function firstOpenStep(l) { if (done(l.id)) return 1; for (let n = 4; n >= 1; n--) if (stepAllowed(l, n)) return n; return 1; }

const STEP_NAMES = ['Assistir', 'Praticar', 'Sua frase', 'Falar'];
const STEP_FNS = () => [stepWatch, stepPractice, stepSentence, stepSpeak];
function stepsBar(l, s, step) {
  const okStep = n => n === 1 ? s.viu : n === 2 ? s.pratica : n === 3 ? (s.veredito === 'correta' || s.veredito === 'pouco_natural') : done(l.id);
  return `<ol class="steps">${STEP_NAMES.map((nm, i) => `<li><button data-act="step" data-n="${i + 1}" class="${step === i + 1 ? 'on' : ''} ${okStep(i + 1) ? 'ok' : ''}" ${stepAllowed(l, i + 1) ? '' : 'disabled'} aria-current="${step === i + 1 ? 'step' : 'false'}"><span class="badge">${okStep(i + 1) ? '✓' : i + 1}</span>${nm}</button></li>`).join('')}</ol>`;
}
/* troca só a etapa da aula, sem redesenhar a página */
function patchLesson(l, animate) {
  const ol = $('.steps'), box = $('#stepbox');
  if (!ol || !box) { render(); return; }
  const s = S(l.id);
  let step = curStep[l.id] || firstOpenStep(l); if (!stepAllowed(l, step)) step = 1; curStep[l.id] = step;
  ol.outerHTML = stepsBar(l, s, step);
  clearInterval(tick);
  box.innerHTML = STEP_FNS()[step - 1](l, s);
  if (animate) swapIn([box]);
  if (step === 1 && !inArtifact) mountPlayer(l);
  renderMeta();
}
function renderLesson(id) {
  const l = BYID.get(id); if (!l) { location.hash = 'palacio'; return; }
  const s = S(l.id);
  let step = curStep[id] || firstOpenStep(l); if (!stepAllowed(l, step)) step = 1; curStep[id] = step;
  const prev = BYID.get(id - 1), next = BYID.get(id + 1);
  app.innerHTML = `
  <section class="band hero"><div class="wrap">
    <div class="lhead"><div>
      <div class="crumbs"><a href="#dia-${l.dia}">Dia ${l.dia}</a> · ${esc(envOf(l).nome)} · Ponto ${l.ponto}, ${esc(l.movel)} · Aula ${l.id} de ${DATA.total}${done(l.id) ? ' · concluída em ' + fmtDate(s.data) : ''}</div>
      <h1>${esc(l.titulo)}</h1></div>
      <div class="row" style="margin:0">${prev ? `<a class="btn ghost" href="#aula-${prev.id}">← Aula ${prev.id}</a>` : `<a class="btn ghost" href="#palacio">← Palácio</a>`}${next ? `<a class="btn ghost" href="#aula-${next.id}">Aula ${next.id} →</a>` : ''}</div>
    </div>
    ${stepsBar(l, s, step)}
  </div></section>
  <section class="band"><div class="wrap lgrid">
    <div id="stepbox">${STEP_FNS()[step - 1](l, s)}</div>
    <aside>${sceneHTML(l)}${askHTML(l)}</aside>
  </div></section>`;
  if (step === 1 && !inArtifact) mountPlayer(l);
}
function sceneHTML(l) {
  return `<div class="scene">
    <div class="where">Ponto ${l.ponto} · ${esc(l.movel)}</div>
    <p class="big">${esc(l.cena)}</p>
    <div class="chips">${l.ancoras.map(a => `<span class="chip">${esc(a)}</span>`).join('')}</div>
    <table class="rule"><tbody>${l.regra.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('')}</tbody></table>
    <h3 style="margin-top:14px">Pronúncia</h3>
    <div class="pron">${l.pronuncia.map(p => `<button data-act="say" data-text="${esc(p.en.replace(/\s*\(.*\)/, ''))}"><b>${esc(p.en)}</b><span>${esc(p.pt)}</span></button>`).join('')}</div>
  </div>`;
}
function askHTML(l) {
  return `<div class="panel" style="margin-top:14px"><h3>Dúvida sobre o vídeo?</h3>
    <p class="muted small">Pergunte o que ficou confuso. ${cap.sample ? 'O Claude responde aqui mesmo.' : 'O prompt já vai com a aula e a cena.'}</p>
    <textarea id="ask" placeholder="Escreva sua dúvida em português…"></textarea>
    <div class="row">${cap.sample ? `<button class="btn" data-act="ask">Perguntar ao Claude</button>` : `<button class="btn ghost" data-act="ask-copy">Copiar pergunta</button><a class="btn ghost" id="ask-open" href="https://claude.ai/new" target="_blank" rel="noopener">Abrir no Claude</a>`}</div>
    <div class="ai" id="ask-out" hidden></div></div>`;
}
function stepWatch(l, s) {
  const url = `https://www.youtube.com/watch?v=${videoId(l)}`;
  const vbox = inArtifact
    ? `<div class="vlink">${l.video.canal ? `<div class="small" style="color:#c9d0db">${esc(l.video.canal)}</div>` : ''}<h3>${esc(l.video.nome)}</h3>
       <p>Aqui dentro do Claude o vídeo abre no YouTube. Na versão do GitHub Pages ele toca embutido e o progresso é medido sozinho.</p>
       <a class="btn honey" href="${url}" target="_blank" rel="noopener">Assistir no YouTube ↗</a></div>`
    : `<div class="video"><div id="yt"></div></div>`;
  return `${vbox}
    <div class="watch">${inArtifact ? '' : `<div class="meter" aria-label="Quanto do vídeo foi assistido"><i id="pct" style="width:${s.pct}%"></i></div><span class="small" id="pcttxt">${s.pct}% assistido</span>`}
      <button class="btn" data-act="viu" ${s.viu ? 'disabled' : ''}>${s.viu ? 'Vídeo assistido ✓' : 'Já assisti: liberar exercícios'}</button></div>
    <div class="panel" style="margin-top:16px"><h3>Exemplos-chave</h3>
      <p class="muted small">${l.fonte === 'transcricao' ? 'Tirados da transcrição do vídeo. ' : 'Criados a partir do tema da aula. '}Toque para ouvir.</p>
      ${l.exemplos.map(e => `<p><button class="icon" data-act="say" data-text="${esc(e)}" aria-label="Ouvir">${ICON.play}</button> ${esc(e)}</p>`).join('')}
    </div>
    <details class="panel" style="margin-top:12px"><summary><b>Trocar o vídeo desta aula</b></summary>
      <p class="muted small">Cole um link do YouTube. Fica salvo só no seu navegador.</p>
      <div class="row"><input type="text" id="newvid" class="wide" placeholder="https://youtu.be/..." style="flex:1">
      <button class="btn ghost" data-act="setvideo">Salvar</button>${ST.videos[l.id] ? `<button class="btn ghost" data-act="resetvideo">Voltar ao original</button>` : ''}</div></details>`;
}
function stepSentence(l, s) {
  const v = s.veredito, labels = { correta: 'Correta', pouco_natural: 'Compreensível, mas pouco natural', incorreta: 'Incorreta' };
  const ai = s.ai ? `<div class="ai"><span class="tag ${esc(s.ai.veredito)}">${esc(labels[s.ai.veredito] || s.ai.veredito)}</span>
      <div>${esc(s.ai.explicacao)}</div>${s.ai.versao_nativa ? `<div style="margin-top:6px"><b>Como um nativo diria:</b> ${esc(s.ai.versao_nativa)}</div>` : ''}${s.ai.dica_palacio ? `<div class="muted small" style="margin-top:6px">${esc(s.ai.dica_palacio)}</div>` : ''}</div>` : '';
  return `<div class="panel"><h2>Sua frase</h2>
    <p><b>${esc(l.tarefa)}</b></p>
    <textarea id="frase" placeholder="Write your sentence in English…">${esc(s.frase)}</textarea>
    ${cap.sample
      ? `<div class="row"><button class="btn" data-act="eval">Avaliar com o Claude</button></div><div id="evalout">${ai}</div>`
      : `<p class="muted small" style="margin-top:10px">Copie o prompt, cole no Claude ou no ChatGPT e marque abaixo o veredito que recebeu.</p>
         <div class="row"><button class="btn ghost" data-act="eval-copy">Copiar prompt de correção</button><a class="btn ghost" id="eval-open" href="https://claude.ai/new" target="_blank" rel="noopener">Abrir no Claude</a></div>
         <div class="verdict">${Object.entries(labels).map(([k, t]) => `<button data-act="verdict" data-v="${k}" class="${v === k ? 'sel' : ''}">${t}</button>`).join('')}</div>`}
    ${v === 'incorreta' ? '<div class="fb no">Reescreva usando a versão do nativo como modelo e avalie de novo. Só avança quando dominar.</div>' : ''}
    ${v === 'correta' || v === 'pouco_natural' ? `<div class="row"><button class="btn honey" data-act="step" data-n="4">Próximo: falar →</button></div>` : ''}
  </div>`;
}
function stepSpeak(l, s) {
  const rec = canRecord();
  return `<div class="panel"><h2>Fale em voz alta</h2>
    <p class="muted">Ouça, repita no microfone e veja quais palavras bateram.${rec ? '' : ' (Reconhecimento de voz indisponível aqui: use o Chrome para gravar.)'}</p>
    <div>${l.exemplos.map((e, i) => { const row = `${l.id}-${i}`, best = s.voz[i]; return `<div class="say">
      <div class="phrase">${esc(e)}</div>
      <button class="icon" data-act="say" data-text="${esc(e)}" aria-label="Ouvir">${ICON.play}</button>
      ${rec ? `<button class="icon" data-act="rec" data-row="${row}" aria-label="Gravar minha voz">${ICON.mic}</button>` : '<span></span>'}
      <div class="heard" id="heard-${row}">${best ? `Melhor resultado: <span class="score" id="score-${row}">${best}%</span>` : `<span class="score" id="score-${row}"></span>`}</div>
    </div>`; }).join('')}</div>
    <div class="row"><button class="btn ghost" data-act="copy-mentor" data-id="${l.id}">Copiar prompt do Mentor de Áudio</button></div>
    <div class="row">${done(l.id) ? `<span class="fb ok">Aula concluída em ${fmtDate(s.data)}.</span>` : `<button class="btn honey" data-act="done">Concluir aula</button>`}</div>
  </div>`;
}

/* ---------- revisão ---------- */
function renderReview() {
  const feitas = LESSONS.filter(l => done(l.id)).sort((a, b) => (S(b.id).data || '').localeCompare(S(a.id).data || '') || b.id - a.id);
  const erros = Object.entries(ST.erros).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([ref, n]) => { const { src, ex } = getEx(ref); return { src, ex, n }; }).filter(x => x.ex);
  app.innerHTML = `
  <section class="band hero"><div class="wrap">
    <div class="kicker">Revisão espaçada</div>
    <h1>Caminhe pelos cômodos que você já montou</h1>
    <p class="lead">Olhe o ponto, tente lembrar a cena e a regra, depois revele. Os exercícios que você errou voltam sozinhos nas próximas aulas.</p>
  </div></section>
  <section class="band"><div class="wrap">
    ${feitas.length ? `<div class="cards">${feitas.slice(0, 40).map(l => `
      <div class="panel flash" id="flash-${l.id}">
        <div class="muted small"><b>Dia ${l.dia} · ponto ${l.ponto} · ${esc(l.movel)}</b></div>
        <h3>O que acontece aqui?</h3>
        <div class="ans"><p><b>${esc(l.titulo)}</b></p><p>${esc(l.cena)}</p><p><b>${esc(l.regra[0][0])}:</b> ${esc(l.regra[0][1])}</p></div>
        <div class="row" style="margin-top:auto"><button class="btn ghost" data-act="flip" data-id="${l.id}">Revelar</button><a class="small" href="#aula-${l.id}">Abrir aula</a></div>
      </div>`).join('')}</div>` : `<div class="panel"><h3>Nenhuma aula concluída ainda</h3><p>Conclua a primeira aula e ela aparece aqui para revisar. <a href="#palacio">Ir para o palácio</a></p></div>`}
    ${erros.length ? `<h2 style="margin-top:24px">Pontos fracos</h2><div class="panel">${erros.map(x => `<p><b>${esc(expected(x.ex))}</b> <span class="muted small">· aula ${x.src.id}, ${esc(x.src.titulo)} · errou ${x.n}x</span></p>`).join('')}</div>` : ''}
    <div class="cols2" style="margin-top:18px">
      <div class="panel"><h3>Prompts</h3>
        <div class="row"><button class="btn ghost" data-act="copy-super" data-dia="${currentDay()}">Copiar Super Prompt 3.0 (Dia ${currentDay()})</button></div>
        <div class="row"><button class="btn ghost" data-act="copy-mentor" data-id="${(nextLesson() || LESSONS[0]).id}">Copiar Mentor de Áudio</button></div></div>
      <div class="panel"><h3>Seu progresso</h3>
        <p class="muted small">Fica salvo neste navegador. Copie para levar a outro aparelho.</p>
        <div class="row"><button class="btn ghost" data-act="export">Copiar progresso</button><button class="btn ghost" data-act="reset">Apagar progresso</button></div>
        <textarea id="importbox" placeholder="Cole aqui um progresso copiado e toque em Importar" style="margin-top:10px;min-height:70px"></textarea>
        <div class="row"><button class="btn ghost" data-act="import">Importar</button></div></div>
    </div>
  </div></section>`;
}

/* ---------- player do YouTube ---------- */
function mountPlayer(l) {
  clearInterval(tick); player = null;
  if (!$('#yt')) return;
  if (!window.YT || !window.YT.Player) {
    if (!document.getElementById('ytapi')) { const sc = document.createElement('script'); sc.id = 'ytapi'; sc.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(sc); }
    window.onYouTubeIframeAPIReady = () => { const cur = currentLesson(); if (cur) mountPlayer(cur); };
    return;
  }
  const s = S(l.id);
  player = new YT.Player('yt', {
    videoId: videoId(l), playerVars: { rel: 0, cc_load_policy: 1, cc_lang_pref: 'en', hl: 'pt-BR', playsinline: 1 },
    events: { onError: () => { const box = $('.video'); if (box) box.outerHTML = `<div class="vlink"><h3>${esc(l.video.nome)}</h3><p>Este vídeo não pode ser incorporado. Assista no YouTube e volte aqui.</p><a class="btn honey" href="https://www.youtube.com/watch?v=${videoId(l)}" target="_blank" rel="noopener">Assistir no YouTube ↗</a></div>`; } }
  });
  const seen = (s.seen || '').padEnd(100, '0').split('');
  tick = setInterval(() => {
    if (!player || typeof player.getPlayerState !== 'function' || player.getPlayerState() !== 1) return;
    const dur = player.getDuration(), t = player.getCurrentTime(); if (!dur) return;
    seen[Math.min(99, Math.floor(t / dur * 100))] = '1';
    s.seen = seen.join(''); s.pct = seen.filter(x => x === '1').length;
    const bar = $('#pct'), txt = $('#pcttxt'); if (bar) bar.style.width = s.pct + '%'; if (txt) txt.textContent = s.pct + '% assistido';
    if (s.pct >= 80 && !s.viu) {
      s.viu = true; save(); toast('80% assistido: exercícios liberados!');
      const vb = $('[data-act=viu]'); if (vb) { vb.disabled = true; vb.textContent = 'Vídeo assistido ✓'; }
      const s1 = $('[data-act=step][data-n="1"]'); if (s1) { s1.classList.add('ok'); s1.querySelector('.badge').textContent = '✓'; }
      const s2 = $('[data-act=step][data-n="2"]'); if (s2) s2.disabled = false;
      return;
    }
    if (s.pct % 5 === 0) save();
  }, 1000);
}
function currentLesson() { const m = location.hash.match(/^#aula-(\d+)$/); return m ? BYID.get(+m[1]) : null; }

/* ---------- ações ---------- */
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-act]'); if (!b || b.disabled) return;
  const act = b.dataset.act, l = currentLesson(), s = l ? S(l.id) : null;
  if (act === 'step') {
    curStep[l.id] = +b.dataset.n; patchLesson(l, true);
    const st = $('.steps'); if (st && st.getBoundingClientRect().top < 0) st.scrollIntoView({ block: 'start', behavior: reduceMotion() ? 'auto' : 'smooth' });
  }
  else if (act === 'viu') { s.viu = true; save(); curStep[l.id] = 2; patchLesson(l, true); toast('Exercícios liberados!'); }
  else if (act === 'theme') toggleTheme();
  else if (act === 'say') speak(b.dataset.text);
  else if (act === 'say-slow') { if (cap.tts) cap.tts.speak(b.dataset.text, { language: 'en', rate: 0.7 }).catch(() => {}); else { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(b.dataset.text); u.lang = 'en-US'; u.rate = 0.65; speechSynthesis.speak(u); } }
  else if (act === 'opt') answer(l, b.dataset.v);
  else if (act === 'pick' || act === 'unpick') {
    const ref = s.fila[s.pos], p = orderPick[ref] || (orderPick[ref] = []);
    if (act === 'pick') p.push(+b.dataset.k); else p.splice(+b.dataset.pos, 1);
    rerenderStep(l);
  } else if (act === 'check') {
    const ref = s.fila[s.pos], { ex: e } = getEx(ref);
    if (e.tipo === 'ordem') { const p = orderPick[ref] || []; if (p.length < e.palavras.length) return toast('Use todas as palavras.'); answer(l, p.map(k => e.palavras[k]).join(' ')); }
    else { const v = ($('#ans') || {}).value || ''; if (!v.trim()) return toast('Escreva sua resposta.'); answer(l, v); }
  } else if (act === 'next') {
    const ref = s.fila[s.pos]; delete orderPick[ref]; delete answered[l.id];
    s.pos++; if (s.pos >= s.fila.length) { s.pratica = true; toast('Prática concluída!'); }
    save(); rerenderStep(l);
    setTimeout(() => { const i = $('#ans'); if (i && !i.disabled) i.focus({ preventScroll: true }); }, 30);
  } else if (act === 'mine-ok') {
    const ref = s.fila[s.pos]; s.fila.pop(); s.erradas = s.erradas.filter(r => r !== ref);
    if (ST.erros[ref]) { ST.erros[ref]--; if (!ST.erros[ref]) delete ST.erros[ref]; }
    s.primeira++; answered[l.id].ok = true; save(); rerenderStep(l);
  } else if (act === 'redo') { s.fila = null; s.pratica = false; delete answered[l.id]; save(); rerenderStep(l); }
  else if (act === 'verdict') { s.veredito = b.dataset.v; save(); rerenderStep(l); }
  else if (act === 'eval-copy') { s.frase = $('#frase').value; save(); if (!s.frase.trim()) return toast('Escreva sua frase primeiro.'); const p = evalPrompt(l, s.frase); copy(p, b); const a = $('#eval-open'); if (a) a.href = 'https://claude.ai/new?q=' + encodeURIComponent(p); }
  else if (act === 'eval') {
    s.frase = $('#frase').value; save(); if (!s.frase.trim()) return toast('Escreva sua frase primeiro.');
    b.disabled = true; b.textContent = 'Avaliando…';
    try {
      let r; try { r = await cap.sample.json(evalPrompt(l, s.frase), { modelTier: 'quick' }); }
      catch (e) { if (e && (e.code === 'not_granted' || e.code === 'rate_limited')) throw e; const t = await cap.sample(evalPrompt(l, s.frase), { modelTier: 'quick' }); r = JSON.parse(t.text.slice(t.text.indexOf('{'), t.text.lastIndexOf('}') + 1)); }
      const vv = ['correta', 'pouco_natural', 'incorreta'].includes(r.veredito) ? r.veredito : 'incorreta';
      s.ai = { veredito: vv, explicacao: String(r.explicacao || ''), versao_nativa: String(r.versao_nativa || ''), dica_palacio: String(r.dica_palacio || '') };
      s.veredito = vv; save(); rerenderStep(l);
    } catch (e) {
      b.disabled = false; b.textContent = 'Avaliar com o Claude';
      if (e && e.code === 'not_granted') { cap.sample = null; render(); toast('Sem permissão para usar o Claude aqui. Use o prompt copiado.'); }
      else toast(e && e.code === 'rate_limited' ? 'Muitas avaliações seguidas. Espere um pouco.' : 'Não consegui avaliar agora. Tente de novo.');
    }
  } else if (act === 'ask-copy') { const q = $('#ask').value.trim(); if (!q) return toast('Escreva sua dúvida primeiro.'); const p = askPrompt(l, q); copy(p, b); const a = $('#ask-open'); if (a) a.href = 'https://claude.ai/new?q=' + encodeURIComponent(p); }
  else if (act === 'ask') {
    const q = $('#ask').value.trim(); if (!q) return toast('Escreva sua dúvida primeiro.');
    const out = $('#ask-out'); out.hidden = false; out.textContent = 'Pensando…'; b.disabled = true;
    try { const r = await cap.sample(askPrompt(l, q), { onText: ({ text }) => { out.textContent = text; } }); out.textContent = r.text; }
    catch (e) { out.textContent = e && e.code === 'rate_limited' ? 'Muitas perguntas seguidas. Espere um pouco.' : 'Não consegui responder agora.'; if (e && e.code === 'not_granted') cap.sample = null; }
    b.disabled = false;
  } else if (act === 'rec') { if (recRow === b.dataset.row) { stopRec(); return; } if (recRow) stopRec(); startRec(b.dataset.row); }
  else if (act === 'done') {
    s.status = 'concluido'; s.data = today(); save();
    const nx = nextLesson();
    if (!nx) { toast('Curso completo! As 264 aulas estão no palácio.'); location.hash = 'revisao'; return; }
    const diaOk = dayLessons(l.dia).every(x => done(x.id));
    toast(diaOk ? `Dia ${l.dia} completo! Próxima aula pendente: ${nx.id}.` : `Aula concluída! Próxima: aula ${nx.id}.`);
    location.hash = diaOk ? `dia-${nx.dia}` : `aula-${nx.id}`;
  } else if (act === 'setvideo') { const id = ytFromUrl($('#newvid').value.trim()); if (!id) return toast('Não reconheci esse link do YouTube.'); ST.videos[l.id] = id; save(); render(); toast('Vídeo trocado.'); }
  else if (act === 'resetvideo') { delete ST.videos[l.id]; save(); render(); }
  else if (act === 'copy-super') copy(superPrompt(+b.dataset.dia || currentDay()), b);
  else if (act === 'copy-mentor') copy(mentorPrompt(BYID.get(+b.dataset.id)), b);
  else if (act === 'flip') { const c = $(`#flash-${b.dataset.id}`); c.classList.toggle('open'); b.textContent = c.classList.contains('open') ? 'Esconder' : 'Revelar'; }
  else if (act === 'export') copy(JSON.stringify(ST), b);
  else if (act === 'import') {
    try { const v = JSON.parse($('#importbox').value); if (!v || typeof v.aulas !== 'object') throw 0; ST = { aulas: v.aulas, videos: v.videos || {}, erros: v.erros || {} }; save(); render(); toast('Progresso importado.'); }
    catch (e) { toast('Esse texto não é um progresso válido.'); }
  } else if (act === 'reset') {
    if (b.dataset.armed) { ST = fresh(); save(); render(); toast('Progresso apagado.'); }
    else { b.dataset.armed = '1'; b.textContent = 'Toque de novo para apagar tudo'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Apagar progresso'; } }, 4000); }
  }
});
document.addEventListener('input', ev => { if (ev.target.id === 'frase') { const l = currentLesson(); if (l) { S(l.id).frase = ev.target.value; save(); } } });
document.addEventListener('keydown', ev => {
  if (ev.key !== 'Enter' || ev.target.id !== 'ans') return;
  ev.preventDefault(); const btn = $('[data-act=check]'); if (btn) btn.click();
});
function rerenderStep(l) { patchLesson(l, false); }

/* ---------- roteador ---------- */
function render() {
  if (!DATA) return;
  if (recRow) { stopRec(); recRow = null; }
  clearInterval(tick);
  const h = location.hash.replace('#', '') || 'palacio';
  let m;
  if ((m = h.match(/^aula-(\d+)$/))) renderLesson(+m[1]);
  else if ((m = h.match(/^dia-(\d+)$/)) && dayLessons(+m[1]).length) renderPalace(+m[1]);
  else if (h === 'revisao') renderReview();
  else renderPalace(currentDay());
  renderMeta();
}
/* navegação sem recarregar: troca dias no lugar, mantém a rolagem e anima só o que mudou */
const viewKind = h => /^aula-/.test(h) ? 'aula' : h === 'revisao' ? 'revisao' : 'palacio';
let lastHash = location.hash.replace('#', '') || 'palacio';
window.addEventListener('hashchange', () => {
  const h = location.hash.replace('#', '') || 'palacio';
  const sameKind = viewKind(h) === viewKind(lastHash) && viewKind(h) === 'palacio';
  lastHash = h;
  const y = window.scrollY;
  render();
  if (sameKind) { window.scrollTo(0, y); swapIn(['.hero .wrap', '.lessons', '.days']); }
  else { window.scrollTo(0, 0); swapIn(['#app']); }
});
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function swapIn(targets) {
  const els = targets.map(t => typeof t === 'string' ? $(t) : t).filter(Boolean);
  if (!els.length || !els[0].animate) return;
  const frames = reduceMotion()
    ? [{ opacity: 0 }, { opacity: 1 }]
    : [{ opacity: 0, transform: 'translateY(6px)', filter: 'blur(2px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }];
  els.forEach((el, i) => el.animate(frames, { duration: 220, delay: i * 45, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' }));
}

/* tema claro e escuro */
const THEME_KEY = 'palacio-tema';
const currentTheme = () => document.documentElement.dataset.theme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
const SUN = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
function paintThemeButton() {
  const b = $('#theme'); if (!b) return;
  const dark = currentTheme() === 'dark';
  b.innerHTML = dark ? SUN : MOON;
  b.setAttribute('aria-label', dark ? 'Mudar para o tema claro' : 'Mudar para o tema escuro');
  b.title = dark ? 'Tema claro' : 'Tema escuro';
}
function toggleTheme() {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  const apply = () => { document.documentElement.dataset.theme = next; try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* sem armazenamento */ } paintThemeButton(); };
  if (document.startViewTransition && !reduceMotion()) document.startViewTransition(apply); else apply();
}
paintThemeButton();
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paintThemeButton);

fetch('data/curso.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
  DATA = d; LESSONS = d.aulas; BYID = new Map(LESSONS.map(l => [l.id, l])); DAYS = Math.max(...LESSONS.map(l => l.dia));
  render();
}).catch(() => {
  app.innerHTML = '<section class="band"><div class="wrap"><h2>Não consegui carregar as aulas</h2><p>Abra o site por um servidor (ex.: <code>docker compose up</code>) em vez de abrir o arquivo direto do disco.</p></div></section>';
  $('#meta').textContent = '';
});
initArtifact();
}
