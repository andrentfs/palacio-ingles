/* Palácio do Inglês — app estático (GitHub Pages) que também roda como artefato do Claude.
   No GitHub Pages: vídeo embutido (YouTube IFrame API), voz pelo navegador, correção via prompt copiado.
   No artefato: vídeo abre no YouTube, correção e dúvidas pelo Claude (sample), ditado e voz (dictation/tts). */
{
const KEY = 'palacio-ingles-v1';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');

const SUPER_PROMPT = "Torne-se meu professor particular de inglês e arquiteto do meu Palácio da Memória. Minha meta é estudar 5 aulas por dia seguindo a lista abaixo. Conduza uma aula por vez: (1) Envie o link da aula, pronúncia escrita e a Cena Visual do Palácio da Memória no móvel do cômodo; (2) Aguarde eu assistir e dizer 'pronto'; (3) Aplique 3 exercícios baseados nos exemplos reais do vídeo + criação de 1 frase minha; (4) Avalie minha frase como Correta, Compreensível mas pouco natural, ou Incorreta (dando a versão de um nativo) e só avance quando eu dominar o tema.";

let DATA = null, LESSONS = [];
let ST = load();
let inArtifact = false;
const cap = { sample: null, dictation: null, tts: null };
let curStep = {};            // passo aberto por aula
const orderPick = {};        // palavras escolhidas no exercício de ordenar
let ytReady = false, player = null, tick = null, recRow = null, recText = '', browserRec = null;

/* ---------- estado ---------- */
function fresh() { return { aulas: {}, videos: {} }; }
function load() { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && v.aulas ? v : fresh(); } catch (e) { return fresh(); } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(ST)); } catch (e) { /* sem armazenamento: segue em memória */ } }
function S(id) {
  return ST.aulas[id] || (ST.aulas[id] = { viu: false, pct: 0, seen: '', ex: {}, frase: '', veredito: '', ai: null, voz: {}, status: 'pendente', data: '' });
}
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
const doneCount = () => LESSONS.filter(l => S(l.id).status === 'concluido').length;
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
const norm = s => String(s).toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
function shuffled(arr, seed) {
  const a = arr.map((w, i) => i); let x = seed * 9301 + 49297;
  for (let i = a.length - 1; i > 0; i--) { x = (x * 9301 + 49297) % 233280; const j = Math.floor(x / 233280 * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  if (a.every((v, i) => v === i)) a.push(a.shift());
  return a;
}
function ytFromUrl(u) {
  const m = String(u).match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/) || String(u).match(/^([\w-]{11})$/);
  return m ? m[1] : null;
}
function compareWords(target, heard) {
  const t = norm(target).split(' '), h = norm(heard).split(' ').filter(Boolean);
  const L = Array.from({ length: t.length + 1 }, () => Array(h.length + 1).fill(0));
  for (let i = t.length - 1; i >= 0; i--) for (let j = h.length - 1; j >= 0; j--)
    L[i][j] = t[i] === h[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const hit = new Set(); let i = 0, j = 0;
  while (i < t.length && j < h.length) { if (t[i] === h[j]) { hit.add(i); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  return { score: Math.round(100 * hit.size / t.length), html: t.map((w, k) => hit.has(k) ? `<mark>${esc(w)}</mark>` : `<s>${esc(w)}</s>`).join(' ') };
}

/* ---------- voz ---------- */
function speak(text) {
  if (cap.tts) { cap.tts.speak(text, { language: 'en', rate: 0.9 }).catch(() => speakBrowser(text)); return; }
  speakBrowser(text);
}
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
  recRow = row; recText = '';
  paintRecButtons();
  const heard = $(`#heard-${row}`); if (heard) heard.textContent = 'Ouvindo… fale a frase em inglês.';
  if (cap.dictation) {
    cap.dictation.start().catch(e => { recRow = null; paintRecButtons(); toast(e && e.code === 'not_granted' ? 'Microfone não autorizado.' : 'Não consegui ouvir agora.'); });
    return;
  }
  browserRec = new BrowserSR(); browserRec.lang = 'en-US'; browserRec.interimResults = true; browserRec.maxAlternatives = 1;
  browserRec.onresult = e => { recText = Array.from(e.results).map(r => r[0].transcript).join(' '); const h = $(`#heard-${row}`); if (h) h.textContent = recText; };
  browserRec.onerror = () => toast('Não consegui ouvir. Confira o microfone.');
  browserRec.onend = finishRec;
  try { browserRec.start(); } catch (e) { finishRec(); }
}
function stopRec() { if (cap.dictation) cap.dictation.stop().catch(() => {}); else if (browserRec) browserRec.stop(); }
function finishRec() {
  const row = recRow; recRow = null; browserRec = null; paintRecButtons();
  if (row == null) return;
  const [lid, idx] = row.split('-').map(Number); const l = LESSONS.find(x => x.id === lid); if (!l) return;
  const h = $(`#heard-${row}`), sc = $(`#score-${row}`);
  if (!recText.trim()) { if (h) h.textContent = 'Não captei nada. Tente de novo, mais perto do microfone.'; return; }
  const r = compareWords(l.exemplos[idx], recText);
  const s = S(lid); s.voz[idx] = Math.max(s.voz[idx] || 0, r.score); save();
  if (h) h.innerHTML = `Você disse: “${esc(recText)}”<br>${r.html}`;
  if (sc) sc.textContent = `${r.score}%`;
}
function paintRecButtons() {
  document.querySelectorAll('[data-act=rec]').forEach(b => {
    const on = b.dataset.row === recRow; b.classList.toggle('rec', on);
    b.setAttribute('aria-label', on ? 'Parar gravação' : 'Gravar minha voz'); b.innerHTML = on ? ICON.stop : ICON.mic;
  });
}
const ICON = {
  play: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z" fill="currentColor"/></svg>',
  mic: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  stop: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor"/></svg>'
};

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
function regraTxt(l) { return l.regra.map(r => r.join(': ')).join('; '); }
function mentorPrompt(l) {
  return `Atue como meu Mentor de Áudio no Modo de Voz. Aula de hoje: "${l.titulo}" (Dia ${l.dia}, Ponto ${l.ponto} do cômodo: ${l.movel}).
Cena do meu Palácio da Memória: ${l.cena}
Exemplos reais do vídeo: ${l.exemplos.join(' | ')}
1. Explique rapidamente em voz alta a ideia central da aula usando a cena do meu Palácio da Memória;
2. Treine minha pronúncia e meu ouvido pedindo para eu repetir ou traduzir os exemplos do vídeo;
3. Faça perguntas curtas em inglês (uma por vez), espere minha resposta falada, corrija com naturalidade e conduza um mini diálogo prático.`;
}
function superPrompt() {
  const lista = LESSONS.map(l => `Aula ${l.id} | Ponto ${l.ponto} (${l.movel}) | ${l.titulo} | https://www.youtube.com/watch?v=${videoId(l)} | Cena: ${l.cena} | Status: ${S(l.id).status === 'concluido' ? 'Concluído' : 'Pendente'}`).join('\n');
  return `${SUPER_PROMPT}\n\nSemana ${DATA.semana} — ${DATA.ambiente}\n${lista}`;
}
function evalPrompt(l, frase) {
  return `Você é um professor de inglês nativo corrigindo um aluno brasileiro iniciante.
Aula: ${l.titulo}. Regra: ${regraTxt(l)}.
Tarefa: ${l.tarefa}
Frase do aluno: "${frase}"
Avalie a frase como "correta", "pouco_natural" (compreensível mas pouco natural) ou "incorreta".
Responda somente com JSON: {"veredito":"correta|pouco_natural|incorreta","explicacao":"1 a 2 frases em português","versao_nativa":"como um nativo diria","dica_palacio":"1 frase ligando o erro ou acerto a esta cena: ${l.cena}"}`;
}
function askPrompt(l, q) {
  return `Você é meu tutor de inglês. Estou estudando a aula "${l.titulo}" com o vídeo "${l.video.nome}" (${l.video.canal}).
Regra: ${regraTxt(l)}. Exemplos do vídeo: ${l.exemplos.join(' | ')}. Cena do meu Palácio da Memória: ${l.cena}
Minha dúvida: ${q}
Responda em português, em até 6 linhas, com 1 ou 2 exemplos em inglês. Se fizer sentido, use a cena do palácio para explicar.`;
}

/* ---------- desenho da sala ---------- */
const PINS = [
  { n: 1, x: 120, y: 112, lbl: 'Porta' }, { n: 2, x: 360, y: 252, lbl: 'Sofá' }, { n: 3, x: 640, y: 492, lbl: 'Mesa' },
  { n: 4, x: 690, y: 176, lbl: 'Estante e TV' }, { n: 5, x: 880, y: 44, lbl: 'Janela e relógio' }
];
function roomSVG() {
  const next = LESSONS.find(l => S(l.id).status !== 'concluido');
  const pins = PINS.map(p => {
    const l = LESSONS.find(x => x.ponto === p.n); const done = l && S(l.id).status === 'concluido'; const isNext = next && l && next.id === l.id;
    return `<a href="#aula-${l ? l.id : p.n}" class="pin${done ? ' done' : ''}${isNext ? ' next' : ''}" aria-label="Ponto ${p.n}: ${esc(p.lbl)}${l ? ' — ' + esc(l.titulo) : ''}">
      ${isNext ? `<circle class="pulse" cx="${p.x}" cy="${p.y}" r="24" fill="var(--honey)"/>` : ''}
      <circle class="ring" cx="${p.x}" cy="${p.y}" r="24"/><text x="${p.x}" y="${p.y + 1}">${done ? '✓' : p.n}</text>
      <text class="lbl" x="${p.x}" y="${p.y - 34}">${esc(p.lbl)}</text></a>`;
  }).join('');
  return `<svg class="room" viewBox="0 0 1000 600" role="img" aria-label="Sala de estar do Palácio da Memória com 5 pontos de aula">
  <rect width="1000" height="430" fill="var(--wall)"/>
  <polygon points="0,430 1000,430 1000,600 0,600" fill="var(--floor)"/>
  <rect y="424" width="1000" height="10" fill="var(--wood)" opacity=".55"/>
  <!-- tapete com o sol nascendo (rotina) -->
  <ellipse cx="470" cy="530" rx="250" ry="48" fill="var(--coral)" opacity=".9"/>
  <ellipse cx="470" cy="530" rx="205" ry="34" fill="none" stroke="var(--honey)" stroke-width="3" stroke-dasharray="6 8"/>
  <path d="M250 530a40 26 0 0 1 80 0z" fill="var(--honey)"/>
  <g stroke="var(--honey)" stroke-width="4" stroke-linecap="round"><path d="M290 494v-12M258 506l-9-7M322 506l9-7"/></g>
  <!-- 1 porta -->
  <rect x="45" y="145" width="150" height="285" rx="6" fill="var(--wood)"/>
  <rect x="60" y="160" width="120" height="270" rx="4" fill="color-mix(in srgb,var(--wood) 80%,#fff)"/>
  <rect x="78" y="182" width="84" height="94" rx="4" fill="none" stroke="var(--wood)" stroke-width="4"/>
  <rect x="78" y="298" width="84" height="104" rx="4" fill="none" stroke="var(--wood)" stroke-width="4"/>
  <circle cx="165" cy="300" r="7" fill="var(--honey)"/>
  <rect x="86" y="214" width="68" height="26" rx="5" fill="var(--ink)"/><text x="120" y="232" text-anchor="middle" font-family="Fredoka" font-size="14" fill="var(--honey)">DOESN'T</text>
  <path d="M60 470c20-18 40 18 60 0s40 18 60 0" fill="none" stroke="var(--teal)" stroke-width="9" stroke-linecap="round"/>
  <circle cx="182" cy="469" r="6" fill="var(--teal)"/>
  <!-- 2 sofá -->
  <rect x="225" y="290" width="270" height="84" rx="22" fill="var(--sofa)"/>
  <rect x="210" y="350" width="300" height="62" rx="18" fill="color-mix(in srgb,var(--sofa) 82%,#000)"/>
  <rect x="198" y="320" width="44" height="98" rx="16" fill="var(--sofa)"/><rect x="478" y="320" width="44" height="98" rx="16" fill="var(--sofa)"/>
  <rect x="226" y="414" width="12" height="16" fill="var(--wood)"/><rect x="482" y="414" width="12" height="16" fill="var(--wood)"/>
  <rect x="262" y="314" width="86" height="46" rx="12" fill="var(--honey)"/><text x="305" y="343" text-anchor="middle" font-family="Fredoka" font-size="17" fill="#1b1408">HE · HIS</text>
  <rect x="368" y="314" width="96" height="46" rx="12" fill="var(--coral)"/><text x="416" y="343" text-anchor="middle" font-family="Fredoka" font-size="17" fill="#fff">SHE · HER</text>
  <!-- 3 mesa com banana, maçã e coroa -->
  <rect x="400" y="470" width="210" height="16" rx="6" fill="var(--wood)"/>
  <rect x="414" y="486" width="10" height="56" fill="var(--wood)"/><rect x="586" y="486" width="10" height="56" fill="var(--wood)"/>
  <path d="M428 462c14 10 40 10 54-6" stroke="#f5d33b" stroke-width="10" fill="none" stroke-linecap="round"/>
  <circle cx="512" cy="456" r="14" fill="#d93a2b"/><path d="M520 444a7 7 0 0 0 4 10" fill="var(--wall)"/><path d="M512 442v-6" stroke="var(--wood)" stroke-width="3"/>
  <path d="M548 470v-26l12 12 10-16 10 16 12-12v26z" fill="var(--honey)"/>
  <path d="M570 410l-30 58h60z" fill="var(--honey)" opacity=".18"/>
  <!-- 4 estante com TV, gato em cima, peixe dentro -->
  <rect x="610" y="330" width="170" height="100" rx="8" fill="var(--wood)"/>
  <rect x="624" y="346" width="66" height="70" rx="4" fill="color-mix(in srgb,var(--wood) 70%,#000)"/><rect x="700" y="346" width="66" height="70" rx="4" fill="color-mix(in srgb,var(--wood) 70%,#000)"/>
  <rect x="620" y="220" width="150" height="104" rx="8" fill="var(--ink)"/>
  <rect x="630" y="230" width="130" height="84" rx="4" fill="#2a6f97"/>
  <path d="M672 272c14-14 34-14 46 0-12 14-32 14-46 0zm46 0l14-10v20z" fill="var(--honey)"/><circle cx="684" cy="269" r="3" fill="var(--ink)"/>
  <rect x="686" y="324" width="18" height="6" fill="var(--ink)"/>
  <ellipse cx="740" cy="210" rx="30" ry="12" fill="var(--ink)"/><circle cx="716" cy="200" r="12" fill="var(--ink)"/>
  <path d="M708 192l2-12 6 9zM718 190l6-10 2 12z" fill="var(--ink)"/><path d="M768 208c10-2 14-12 10-20" stroke="var(--ink)" stroke-width="5" fill="none" stroke-linecap="round"/>
  <!-- 5 janela e relógio -->
  <rect x="800" y="70" width="160" height="190" rx="8" fill="var(--wood)"/>
  <rect x="812" y="82" width="136" height="166" rx="4" fill="#9fd3e8"/>
  <circle cx="900" cy="150" r="26" fill="var(--honey)"/>
  <path d="M880 82v166M812 165h136" stroke="var(--wood)" stroke-width="8"/>
  <rect x="790" y="258" width="180" height="14" rx="5" fill="var(--wood)"/>
  <circle cx="880" cy="340" r="38" fill="var(--card)" stroke="var(--ink)" stroke-width="5"/>
  <path d="M880 340v-24M880 340l16 9" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"/>
  <path d="M832 370l40-24" stroke="var(--coral)" stroke-width="5" stroke-linecap="round"/><path d="M872 346l-12 0 6 10z" fill="var(--coral)"/>
  <!-- trilha 1 → 5 -->
  <path d="M120 112C200 170 280 210 360 252S600 420 640 492C760 420 720 260 690 176S820 80 880 44" fill="none" stroke="var(--ink)" stroke-width="4" stroke-dasharray="1 12" stroke-linecap="round" opacity=".55"/>
  ${pins}
</svg>`;
}

/* ---------- telas ---------- */
function renderMeta() {
  $('#meta').innerHTML = `<span>Semana <b>${DATA.semana}</b> · ${esc(DATA.ambiente)}</span><span>Hoje: <b>${doneCount()}/5</b> aulas</span><span>Sequência: <b>${streak()}</b> ${streak() === 1 ? 'dia' : 'dias'}</span>`;
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === (location.hash.replace('#', '') || 'palacio')));
}
function checkinsHTML() {
  const now = new Date(); const mins = now.getHours() * 60 + now.getMinutes();
  let idx = DATA.checkins.findIndex(c => { const [h, m] = c.hora.split(':').map(Number); return h * 60 + m > mins; });
  idx = idx === -1 ? -1 : Math.max(0, idx - 1);
  return `<div class="checkins" aria-label="Check-ins do dia">${DATA.checkins.map((c, i) => `<div class="ck${i === idx ? ' now' : ''}"><b>${esc(c.hora)}</b>${esc(c.acao)}</div>`).join('')}</div>`;
}
function renderPalace() {
  const done = doneCount(); const next = LESSONS.find(l => S(l.id).status !== 'concluido');
  app.innerHTML = `
  <section class="band hero"><div class="wrap hero-grid">
    <div>
      <div class="kicker">Semana ${DATA.semana} · ${esc(DATA.ambiente)} · Dia 1</div>
      <h1>${done === 5 ? 'Sala completa. Hora de revisar!' : 'Entre pela porta e percorra a sala'}</h1>
      <p class="lead">Cada móvel guarda uma aula. Assista ao vídeo, ancore a cena no ponto do cômodo, pratique e fale em voz alta. Foco da semana: ${esc(DATA.foco)}.</p>
      <div class="daybar" role="progressbar" aria-valuemin="0" aria-valuemax="5" aria-valuenow="${done}"><i style="width:${done * 20}%"></i></div>
      <div class="daynums"><span>${done} de 5 aulas de hoje</span><span>${LESSONS.length ? Math.round(done / 264 * 1000) / 10 : 0}% das 264</span></div>
      <div class="row">${next ? `<a class="btn honey" href="#aula-${next.id}">${done ? 'Continuar' : 'Começar'}: ponto ${next.ponto}</a>` : `<a class="btn honey" href="#revisao">Revisar o palácio</a>`}</div>
      ${checkinsHTML()}
    </div>
    <div>${roomSVG()}</div>
  </div></section>
  <section class="band"><div class="wrap">
    <h2>As 5 aulas de hoje</h2>
    <div class="lessons">${LESSONS.map(l => { const s = S(l.id); const d = s.status === 'concluido'; return `
      <a class="lcard${d ? ' done' : ''}" href="#aula-${l.id}">
        <span class="n"><span class="badge">${d ? '✓' : l.ponto}</span>${esc(l.movel)}</span>
        <h3>${esc(l.titulo)}</h3>
        <span class="status">${d ? 'Concluída em ' + fmtDate(s.data) : s.viu ? 'Em andamento' : 'Pendente'}</span>
      </a>`; }).join('')}</div>
    <div class="cols2" style="margin-top:18px">
      <div class="panel"><h3>Como cada aula funciona</h3>
        <p><b>1. Assistir:</b> o vídeo e a cena do palácio lado a lado.</p>
        <p><b>2. Praticar:</b> 3 exercícios rápidos sobre o tema do vídeo.</p>
        <p><b>3. Sua frase:</b> você escreve e recebe o veredito (correta, pouco natural ou incorreta).</p>
        <p><b>4. Falar:</b> ouça os exemplos, repita no microfone e veja o que bateu.</p></div>
      <div class="panel"><h3>Seus prompts</h3>
        <p class="muted small">Prontos para colar no Claude ou no ChatGPT, já com as aulas do dia.</p>
        <div class="row"><button class="btn ghost" data-act="copy-super">Copiar Super Prompt 3.0</button></div>
        ${next ? `<div class="row"><button class="btn ghost" data-act="copy-mentor" data-id="${next.id}">Copiar Mentor de Áudio (ponto ${next.ponto})</button></div>` : ''}
      </div>
    </div>
  </div></section>`;
}

function stepAllowed(l, n) {
  const s = S(l.id);
  if (n === 1) return true;
  if (n === 2) return s.viu;
  if (n === 3) return s.viu && l.exercicios.every((e, i) => s.ex[i]);
  return s.viu && l.exercicios.every((e, i) => s.ex[i]) && (s.veredito === 'correta' || s.veredito === 'pouco_natural');
}
function firstOpenStep(l) { for (let n = 4; n >= 1; n--) if (stepAllowed(l, n)) return S(l.id).status === 'concluido' ? 1 : n; return 1; }

function renderLesson(id) {
  const l = LESSONS.find(x => x.id === id); if (!l) { location.hash = 'palacio'; return; }
  const s = S(l.id);
  let step = curStep[id] || firstOpenStep(l); if (!stepAllowed(l, step)) step = 1; curStep[id] = step;
  const prev = LESSONS.find(x => x.id === id - 1), next = LESSONS.find(x => x.id === id + 1);
  const names = ['Assistir', 'Praticar', 'Sua frase', 'Falar'];
  const okStep = n => n === 1 ? s.viu : n === 2 ? l.exercicios.every((e, i) => s.ex[i]) : n === 3 ? (s.veredito === 'correta' || s.veredito === 'pouco_natural') : s.status === 'concluido';
  app.innerHTML = `
  <section class="band hero"><div class="wrap">
    <div class="lhead"><div>
      <div class="crumbs">Dia ${l.dia} · Ponto ${l.ponto} · ${esc(l.movel)}${s.status === 'concluido' ? ' · Concluída em ' + fmtDate(s.data) : ''}</div>
      <h1>${esc(l.titulo)}</h1></div>
      <div class="row" style="margin:0">${prev ? `<a class="btn ghost" href="#aula-${prev.id}">← Ponto ${prev.ponto}</a>` : `<a class="btn ghost" href="#palacio">← Palácio</a>`}${next ? `<a class="btn ghost" href="#aula-${next.id}">Ponto ${next.ponto} →</a>` : ''}</div>
    </div>
    <ol class="steps">${names.map((nm, i) => `<li><button data-act="step" data-n="${i + 1}" class="${step === i + 1 ? 'on' : ''} ${okStep(i + 1) ? 'ok' : ''}" ${stepAllowed(l, i + 1) ? '' : 'disabled'} aria-current="${step === i + 1 ? 'step' : 'false'}"><span class="badge">${okStep(i + 1) ? '✓' : i + 1}</span>${nm}</button></li>`).join('')}</ol>
  </div></section>
  <section class="band"><div class="wrap lgrid">
    <div id="stepbox">${[stepWatch, stepPractice, stepSentence, stepSpeak][step - 1](l, s)}</div>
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
    <textarea id="ask" placeholder="Ex.: por que é “he doesn't work” e não “he don't work”?"></textarea>
    <div class="row">${cap.sample ? `<button class="btn" data-act="ask" data-id="${l.id}">Perguntar ao Claude</button>` : `<button class="btn ghost" data-act="ask-copy" data-id="${l.id}">Copiar pergunta</button><a class="btn ghost" id="ask-open" href="https://claude.ai/new" target="_blank" rel="noopener">Abrir no Claude</a>`}</div>
    <div class="ai" id="ask-out" hidden></div></div>`;
}

function stepWatch(l, s) {
  const vid = videoId(l), url = `https://www.youtube.com/watch?v=${vid}`;
  const vbox = inArtifact
    ? `<div class="vlink"><div class="muted small" style="color:#c9d0db">${esc(l.video.canal)}</div><h3>${esc(l.video.nome)}</h3>
       <p>Aqui dentro do Claude o vídeo abre no YouTube. Na versão do GitHub Pages ele toca embutido e o progresso é medido sozinho.</p>
       <a class="btn honey" href="${url}" target="_blank" rel="noopener">Assistir no YouTube ↗</a></div>`
    : `<div class="video"><div id="yt"></div></div>`;
  return `${vbox}
    <div class="watch">${inArtifact ? '' : `<div class="meter" aria-label="Quanto do vídeo foi assistido"><i id="pct" style="width:${s.pct}%"></i></div><span class="small" id="pcttxt">${s.pct}% assistido</span>`}
      <button class="btn" data-act="viu" ${s.viu ? 'disabled' : ''}>${s.viu ? 'Vídeo assistido ✓' : 'Já assisti: liberar exercícios'}</button></div>
    <div class="panel" style="margin-top:16px"><h3>Exemplos-chave do vídeo</h3>
      <p class="muted small">Toque para ouvir. Preste atenção neles durante o vídeo.</p>
      ${l.exemplos.map(e => `<p><button class="icon" data-act="say" data-text="${esc(e)}" aria-label="Ouvir">${ICON.play}</button> ${esc(e)}</p>`).join('')}
    </div>
    <details class="panel" style="margin-top:12px"><summary><b>Trocar o vídeo desta aula</b></summary>
      <p class="muted small">Cole um link do YouTube. Fica salvo só no seu navegador.</p>
      <div class="row"><input type="text" id="newvid" placeholder="https://youtu.be/..." style="flex:1;min-height:44px;padding:8px 12px;border-radius:10px;border:2px solid var(--line);background:var(--card)">
      <button class="btn ghost" data-act="setvideo" data-id="${l.id}">Salvar</button>${ST.videos[l.id] ? `<button class="btn ghost" data-act="resetvideo" data-id="${l.id}">Voltar ao original</button>` : ''}</div></details>`;
}

function stepPractice(l, s) {
  const items = l.exercicios.map((e, i) => {
    const ok = s.ex[i]; let body = '';
    if (e.tipo === 'lacuna') {
      const [a, b] = e.frase.split('___');
      body = `<div class="q">${esc(a)}<input type="text" id="in-${i}" aria-label="Resposta" autocomplete="off" autocapitalize="off" spellcheck="false" value="${ok ? esc(e.resposta[0]) : ''}" style="width:150px;margin:0 6px">${esc(b)} <span class="muted small">(${esc(e.dica)})</span></div>
        <button class="btn ghost" data-act="check" data-i="${i}">Verificar</button>`;
    } else if (e.tipo === 'escolha') {
      body = `<div class="q">${esc(e.frase)}</div><div class="opts">${e.opcoes.map(o => `<button data-act="opt" data-i="${i}" data-v="${esc(o)}" class="${ok && o === e.resposta ? 'sel' : ''}">${esc(o)}</button>`).join('')}</div>`;
    } else {
      const order = shuffled(e.palavras, l.id * 10 + i); const key = `${l.id}-${i}`;
      const pick = ok ? e.palavras.map((w, k) => k) : (orderPick[key] || []);
      body = `<div class="q">Monte a frase:</div>
        <div class="build" aria-label="Sua frase">${pick.map((k, pos) => `<button data-act="unpick" data-i="${i}" data-pos="${pos}">${esc(e.palavras[k])}</button>`).join('') || '<span class="muted small" style="padding:8px">Toque nas palavras abaixo, na ordem certa.</span>'}</div>
        <div class="words">${order.filter(k => !pick.includes(k)).map(k => `<button data-act="pick" data-i="${i}" data-k="${k}">${esc(e.palavras[k])}</button>`).join('')}</div>
        <div class="row"><button class="btn ghost" data-act="check" data-i="${i}">Verificar</button></div>`;
    }
    return `<div class="ex" id="ex-${i}"><div class="muted small"><b>Exercício ${i + 1} de 3</b></div>${body}
      <div class="fb ${ok ? 'ok' : ''}" id="fb-${i}" ${ok ? '' : 'hidden'}>${ok ? `<b>Correto!</b> ${esc(e.explica)}` : ''}</div></div>`;
  }).join('');
  const all = l.exercicios.every((e, i) => s.ex[i]);
  return `<div class="panel"><h2>Pratique</h2><p class="muted">Acerte os 3 para liberar a sua frase.</p>${items}
    <div class="row">${all ? `<button class="btn honey" data-act="step" data-n="3">Próximo: sua frase →</button>` : ''}</div></div>`;
}

function stepSentence(l, s) {
  const v = s.veredito;
  const labels = { correta: 'Correta', pouco_natural: 'Compreensível, mas pouco natural', incorreta: 'Incorreta' };
  const ai = s.ai ? `<div class="ai"><span class="tag ${esc(s.ai.veredito)}">${esc(labels[s.ai.veredito] || s.ai.veredito)}</span>
      <div>${esc(s.ai.explicacao)}</div>${s.ai.versao_nativa ? `<div style="margin-top:6px"><b>Como um nativo diria:</b> ${esc(s.ai.versao_nativa)}</div>` : ''}${s.ai.dica_palacio ? `<div class="muted small" style="margin-top:6px">${esc(s.ai.dica_palacio)}</div>` : ''}</div>` : '';
  return `<div class="panel"><h2>Sua frase</h2>
    <p><b>${esc(l.tarefa)}</b></p>
    <textarea id="frase" placeholder="Write your sentence in English…">${esc(s.frase)}</textarea>
    ${cap.sample
      ? `<div class="row"><button class="btn" data-act="eval" data-id="${l.id}">Avaliar com o Claude</button></div><div id="evalout">${ai}</div>`
      : `<p class="muted small" style="margin-top:10px">Copie o prompt, cole no Claude ou no ChatGPT e marque abaixo o veredito que recebeu.</p>
         <div class="row"><button class="btn ghost" data-act="eval-copy" data-id="${l.id}">Copiar prompt de correção</button><a class="btn ghost" id="eval-open" href="https://claude.ai/new" target="_blank" rel="noopener">Abrir no Claude</a></div>
         <div class="verdict">${Object.entries(labels).map(([k, t]) => `<button data-act="verdict" data-v="${k}" class="${v === k ? 'sel' : ''}">${t}</button>`).join('')}</div>`}
    ${v === 'incorreta' ? '<div class="fb no">Reescreva usando a versão do nativo como modelo e avalie de novo. Só avança quando dominar.</div>' : ''}
    ${v === 'correta' || v === 'pouco_natural' ? `<div class="row"><button class="btn honey" data-act="step" data-n="4">Próximo: falar →</button></div>` : ''}
  </div>`;
}

function stepSpeak(l, s) {
  const rec = canRecord();
  return `<div class="panel"><h2>Fale em voz alta</h2>
    <p class="muted">Ouça, repita no microfone e veja quais palavras bateram.${rec ? '' : ' (Reconhecimento de voz indisponível aqui: use o Chrome para gravar.)'}</p>
    <div>${l.exemplos.map((e, i) => { const row = `${l.id}-${i}`; const best = s.voz[i]; return `<div class="say">
      <div class="phrase">${esc(e)}</div>
      <button class="icon" data-act="say" data-text="${esc(e)}" aria-label="Ouvir">${ICON.play}</button>
      ${rec ? `<button class="icon" data-act="rec" data-row="${row}" aria-label="Gravar minha voz">${ICON.mic}</button>` : '<span></span>'}
      <div class="heard" id="heard-${row}">${best ? `Melhor resultado: <span class="score" id="score-${row}">${best}%</span>` : `<span class="score" id="score-${row}"></span>`}</div>
    </div>`; }).join('')}</div>
    <div class="row"><button class="btn ghost" data-act="copy-mentor" data-id="${l.id}">Copiar prompt do Mentor de Áudio</button></div>
    <div class="row">${s.status === 'concluido' ? `<span class="fb ok">Aula concluída em ${fmtDate(s.data)}.</span>` : `<button class="btn honey" data-act="done" data-id="${l.id}">Concluir aula</button>`}</div>
  </div>`;
}

function renderReview() {
  app.innerHTML = `
  <section class="band hero"><div class="wrap">
    <div class="kicker">Revisão espaçada</div>
    <h1>Caminhe pela sala de memória</h1>
    <p class="lead">Olhe o ponto, tente lembrar a cena e a regra, depois revele. Se travar, volte à aula.</p>
  </div></section>
  <section class="band"><div class="wrap">
    <div class="cards">${LESSONS.map(l => { const d = S(l.id).status === 'concluido'; return `
      <div class="panel flash${d ? '' : ' locked'}" id="flash-${l.id}">
        <div class="n muted small"><b>Ponto ${l.ponto} · ${esc(l.movel)}</b></div>
        <h3>O que acontece aqui?</h3>
        <div class="ans"><p>${esc(l.cena)}</p><p><b>${esc(l.regra[0][0])}:</b> ${esc(l.regra[0][1])}</p><p><b>${esc(l.regra[1][0])}:</b> ${esc(l.regra[1][1])}</p></div>
        <div class="row" style="margin-top:auto"><button class="btn ghost" data-act="flip" data-id="${l.id}">Revelar</button>${d ? '' : `<a class="small" href="#aula-${l.id}">Aula ainda não feita</a>`}</div>
      </div>`; }).join('')}</div>
    <div class="cols2" style="margin-top:18px">
      <div class="panel"><h3>Prompts</h3>
        <div class="row"><button class="btn ghost" data-act="copy-super">Copiar Super Prompt 3.0</button></div>
        <div class="row"><button class="btn ghost" data-act="copy-mentor" data-id="${(LESSONS.find(l => S(l.id).status !== 'concluido') || LESSONS[0]).id}">Copiar Mentor de Áudio</button></div></div>
      <div class="panel"><h3>Seu progresso</h3>
        <p class="muted small">Fica salvo neste navegador. Copie para levar a outro aparelho.</p>
        <div class="row"><button class="btn ghost" data-act="export">Copiar progresso</button><button class="btn ghost" data-act="reset" id="reset">Apagar progresso</button></div>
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
    window.onYouTubeIframeAPIReady = () => { ytReady = true; const cur = currentLesson(); if (cur) mountPlayer(cur); };
    return;
  }
  const s = S(l.id);
  player = new YT.Player('yt', {
    videoId: videoId(l), playerVars: { rel: 0, cc_load_policy: 1, cc_lang_pref: 'en', hl: 'pt-BR', playsinline: 1 },
    events: { onError: () => { const box = $('.video'); if (box) box.outerHTML = `<div class="vlink"><h3>${esc(l.video.nome)}</h3><p>Este vídeo não pode ser incorporado. Assista no YouTube e volte aqui.</p><a class="btn honey" href="https://www.youtube.com/watch?v=${videoId(l)}" target="_blank" rel="noopener">Assistir no YouTube ↗</a></div>`; } }
  });
  const seen = (s.seen || '').padEnd(100, '0').split('');
  tick = setInterval(() => {
    if (!player || typeof player.getPlayerState !== 'function') return;
    if (player.getPlayerState() !== 1) return;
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
function currentLesson() { const m = location.hash.match(/^#aula-(\d+)$/); return m ? LESSONS.find(l => l.id === +m[1]) : null; }

/* ---------- ações ---------- */
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act, l = currentLesson(), s = l ? S(l.id) : null;
  if (act === 'step') { curStep[l.id] = +b.dataset.n; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  else if (act === 'viu') { s.viu = true; save(); curStep[l.id] = 2; render(); toast('Exercícios liberados!'); }
  else if (act === 'say') speak(b.dataset.text);
  else if (act === 'opt') {
    const i = +b.dataset.i, e = l.exercicios[i], ok = b.dataset.v === e.resposta;
    b.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === b));
    feedback(l, i, ok);
  } else if (act === 'pick' || act === 'unpick') {
    const i = +b.dataset.i, key = `${l.id}-${i}`; const p = orderPick[key] || (orderPick[key] = []);
    if (act === 'pick') p.push(+b.dataset.k); else p.splice(+b.dataset.pos, 1);
    rerenderStep(l);
  } else if (act === 'check') {
    const i = +b.dataset.i, e = l.exercicios[i];
    if (e.tipo === 'lacuna') feedback(l, i, e.resposta.some(r => norm(r) === norm($(`#in-${i}`).value)));
    else { const p = orderPick[`${l.id}-${i}`] || []; feedback(l, i, p.length === e.palavras.length && p.every((k, n) => e.palavras[k] === e.palavras[n])); }
  } else if (act === 'verdict') { s.veredito = b.dataset.v; save(); rerenderStep(l); }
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
    catch (e) { out.textContent = e && e.code === 'rate_limited' ? 'Muitas perguntas seguidas. Espere um pouco.' : 'Não consegui responder agora.'; if (e && e.code === 'not_granted') { cap.sample = null; } }
    b.disabled = false;
  } else if (act === 'rec') {
    if (recRow === b.dataset.row) { stopRec(); return; }
    if (recRow) stopRec();
    startRec(b.dataset.row);
  } else if (act === 'done') {
    s.status = 'concluido'; s.data = today(); save();
    const nx = LESSONS.find(x => S(x.id).status !== 'concluido');
    toast(nx ? `Aula concluída! Próximo: ponto ${nx.ponto}.` : 'Dia completo! As 5 aulas estão no palácio.');
    location.hash = nx ? `aula-${nx.id}` : 'palacio';
  } else if (act === 'setvideo') {
    const id = ytFromUrl($('#newvid').value.trim()); if (!id) return toast('Não reconheci esse link do YouTube.');
    ST.videos[+b.dataset.id] = id; save(); render(); toast('Vídeo trocado.');
  } else if (act === 'resetvideo') { delete ST.videos[+b.dataset.id]; save(); render(); }
  else if (act === 'copy-super') copy(superPrompt(), b);
  else if (act === 'copy-mentor') copy(mentorPrompt(LESSONS.find(x => x.id === +b.dataset.id)), b);
  else if (act === 'flip') { const c = $(`#flash-${b.dataset.id}`); c.classList.toggle('open'); b.textContent = c.classList.contains('open') ? 'Esconder' : 'Revelar'; }
  else if (act === 'export') copy(JSON.stringify(ST), b);
  else if (act === 'import') {
    try { const v = JSON.parse($('#importbox').value); if (!v || typeof v.aulas !== 'object') throw 0; ST = { aulas: v.aulas, videos: v.videos || {} }; save(); render(); toast('Progresso importado.'); }
    catch (e) { toast('Esse texto não é um progresso válido.'); }
  } else if (act === 'reset') {
    if (b.dataset.armed) { ST = fresh(); save(); render(); toast('Progresso apagado.'); }
    else { b.dataset.armed = '1'; b.textContent = 'Toque de novo para apagar tudo'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Apagar progresso'; } }, 4000); }
  }
});
document.addEventListener('input', ev => {
  if (ev.target.id === 'frase') { const l = currentLesson(); if (l) { S(l.id).frase = ev.target.value; save(); } }
});
document.addEventListener('keydown', ev => {
  if (ev.key === 'Enter' && ev.target.matches('.ex input[type=text]')) { const i = ev.target.id.split('-')[1]; const btn = $(`[data-act=check][data-i="${i}"]`); if (btn) btn.click(); }
});
function feedback(l, i, ok) {
  const e = l.exercicios[i], s = S(l.id), fb = $(`#fb-${i}`);
  fb.hidden = false; fb.className = 'fb ' + (ok ? 'ok' : 'no');
  fb.innerHTML = ok ? `<b>Correto!</b> ${esc(e.explica)}` : `<b>Ainda não.</b> ${esc(e.explica)}`;
  if (ok && !s.ex[i]) { s.ex[i] = true; save(); if (l.exercicios.every((x, k) => s.ex[k])) { toast('3 de 3! Agora escreva sua frase.'); setTimeout(() => rerenderStep(l), 900); } }
}
function rerenderStep(l) { const y = window.scrollY; render(); window.scrollTo(0, y); }

/* ---------- roteador ---------- */
function render() {
  if (!DATA) return;
  if (recRow) { stopRec(); recRow = null; }
  clearInterval(tick);
  const h = location.hash.replace('#', '') || 'palacio';
  const m = h.match(/^aula-(\d+)$/);
  if (m) renderLesson(+m[1]); else if (h === 'revisao') renderReview(); else renderPalace();
  renderMeta();
}
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

fetch('data/semana-01.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
  DATA = d; LESSONS = d.dias.flatMap(x => x.aulas.map(a => ({ ...a, dia: x.dia })));
  render();
}).catch(() => {
  app.innerHTML = '<section class="band"><div class="wrap"><h2>Não consegui carregar as aulas</h2><p>Abra o site por um servidor (ex.: <code>docker compose up</code>) em vez de abrir o arquivo direto do disco.</p></div></section>';
  $('#meta').textContent = '';
});
initArtifact();
}
