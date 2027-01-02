/* Palácio do Inglês — app estático (GitHub Pages) que também roda como artefato do Claude.
   No GitHub Pages: vídeo embutido (YouTube IFrame API), voz pelo navegador, correção via prompt copiado.
   No artefato: vídeo abre no YouTube, correção e dúvidas pelo Claude (sample), ditado e voz (dictation/tts). */
{
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');
const NUCLEO = 6, META_EX = 10, REVISAO = 4;

const SUPER_PROMPT = "Torne-se meu professor particular de inglês e arquiteto do meu Palácio da Memória. Minha meta é estudar 5 aulas por dia seguindo a lista abaixo. Conduza uma aula por vez: (1) Envie o link da aula, pronúncia escrita e a Cena Visual do Palácio da Memória no móvel do cômodo; (2) Aguarde eu assistir e dizer 'pronto'; (3) Aplique 3 exercícios baseados nos exemplos reais do vídeo + criação de 1 frase minha; (4) Avalie minha frase como Correta, Compreensível mas pouco natural, ou Incorreta (dando a versão de um nativo) e só avance quando eu dominar o tema.";

let DATA = null, LESSONS = [], BYID = new Map(), QBYID = new Map(), DAYS = 0;
const P = window.Palacio;      // núcleo puro: assets/core/*.js
// GRAVAR_BLOQUEADO: motivo do modo de recuperação (nada é gravado nem apagado); EPOCA muda a cada troca
// do progresso inteiro (importar, restaurar, apagar, adotar o de outra aba) e invalida operações pendentes.
let ST = P.estado.vazio(), GRAVAR_BLOQUEADO = null, BRUTOS = [], EPOCA = 0, RENDER_PENDENTE = false;
let inArtifact = false;
const cap = { sample: null, dictation: null, tts: null };
const curStep = {};           // etapa aberta por aula
const orderPick = {};         // palavras escolhidas em "montar a frase"
const answered = {};          // resposta do exercício atual por aula: {ok, given}
let player = null, tick = null, pzTick = null, pz = null, recRow = null, recText = '', browserRec = null;

/* ---------- estado ---------- */
/* O formato do progresso e a migração ficam no núcleo (assets/core/estado.js); a gravação, no
   IndexedDB (assets/core/banco.js, ADR 0010). O localStorage só é LIDO, para migrar o progresso
   das versões anteriores e perceber se uma aba antiga continua gravando nele.
   Invariantes:
   - o progresso confirmado é o que está no IndexedDB; ST é a cópia de trabalho desta aba;
   - cada gravação é uma transação que confere a revisão (REV_CONF) e grava rev + 1;
   - sucesso só é anunciado depois do commit; em conflito, nada da aba sobrescreve o banco e o
     que só ela tinha vira uma cópia guardada (importável). */
function fresh() { return P.estado.vazio(); }
const agoraIso = () => new Date().toISOString();
let BANCO = null, REV_CONF = 0, FILA = Promise.resolve(true), AGENDADA = false, SUJO = false;
let COPIAS = [], TEM_BACKUP = false, LEGADO_PENDENTE = null, META_LEGADO = {};
const CANAL = (() => { try { return new BroadcastChannel('palacio-ingles'); } catch (e) { return null; } })();
const LS = (() => { try { return window.localStorage; } catch (e) { return null; } })();
const lerLS = k => { try { return LS ? LS.getItem(k) : null; } catch (e) { return null; } };
/* Leitura que distingue 'não existe' de 'não consegui ler' (para o inventário da migração). */
const lerLSComErro = k => { if (!LS) return { ok: true, texto: null }; try { return { ok: true, texto: LS.getItem(k) }; } catch (e) { return { ok: false }; } };
/* Tudo o que as versões anteriores podem ter deixado no localStorage. */
function inventarioLegado() {
  const chaves = [LEGADO.v1, LEGADO.v2, 'palacio-backup-v1', 'palacio-backup-anterior'];
  try { for (let i = 0; i < LS.length; i++) { const k = LS.key(i); if (k && /^palacio-(corrompido|nao-gravado)-/.test(k)) chaves.push(k); } }
  catch (e) { return { ok: false, falhou: '(lista de chaves)' }; }
  const textos = {};
  for (const k of chaves) { const r = lerLSComErro(k); if (!r.ok) return { ok: false, falhou: k }; if (r.texto !== null) textos[k] = r.texto; }
  return { ok: true, textos };
}
const LEGADO = { v1: 'palacio-ingles-v1', v2: 'palacio-ingles-v2' };

/* Uma fila por aba: gravações, trocas e restaurações acontecem uma de cada vez, na ordem. */
function enfileirar(fn) { const p = FILA.then(fn, fn); FILA = p.catch(() => false); return p; }
P.ocioso = () => FILA.then(() => true);

/* Leitor do localStorage antigo que nunca escreve nele: o que o leitor legado quiser "guardar"
   (cópias de documentos ilegíveis) fica numa camada em memória e depois vai para o IndexedDB. */
function storageSoLeitura(ls) {
  const extra = new Map();
  const chaves = () => { const ks = new Set(extra.keys()); try { for (let i = 0; i < ls.length; i++) ks.add(ls.key(i)); } catch (e) { /* sem listagem */ } return [...ks]; };
  return {
    extra,
    getItem: k => extra.has(k) ? extra.get(k) : ls.getItem(k),
    setItem: (k, v) => { extra.set(k, String(v)); },
    removeItem: k => { extra.delete(k); },
    key: i => chaves()[i] ?? null,
    get length() { return chaves().length; },
  };
}

async function carregarProgresso() {
  try { BANCO = await P.banco.abrir(window.indexedDB, { aoFechar: () => bloquear('fechado', 'Outra aba atualizou o site. Recarregue esta aba para continuar salvando.', [['recarregar', 'Recarregar']]) }); }
  catch (e) { return semBanco(e && e.motivo); }
  let r = await BANCO.ler([P.banco.PRINCIPAL, P.banco.BACKUP, P.banco.META]);
  if (!r.ok) return bloquear('leitura', 'Não consegui ler o progresso salvo neste navegador. Nada foi alterado. Recarregue a página; se continuar, feche as outras abas do site.', []);
  if (!r.lidos.principal) {
    const m = await migrarDoLegado();
    if (m.parar) return;
    r = await BANCO.ler([P.banco.PRINCIPAL, P.banco.BACKUP, P.banco.META]);   // confirma que o migrado pode ser lido
    if (!r.ok) return bloquear('leitura', 'Não consegui reler o progresso depois de atualizar o formato. Nada foi apagado; recarregue a página.', []);
    if (m.migrou && !r.lidos.principal) return bloquear('migracao', 'A atualização do formato do progresso não pôde ser confirmada. O progresso antigo continua intacto; recarregue a página.', [['baixar-bruto', 'Baixar o progresso antigo']]);
  }
  await abrirDocumento(r.lidos);
}

/* O banco tem o principal (ou nada, para um aluno novo): valida e passa a usá-lo. */
async function abrirDocumento(lidos) {
  const doc = lidos.principal;
  META_LEGADO = (lidos.meta && lidos.meta.legado) || {};
  TEM_BACKUP = !!(lidos[P.banco.BACKUP] && lidos[P.banco.BACKUP].estado);
  if (doc) {
    if (doc.formato !== P.banco.FORMATO || P.estado.versaoDe(doc.estado) === 'futura') {
      BRUTOS = [{ rotulo: 'progresso', texto: JSON.stringify(doc) }];
      return bloquear('versao', 'Este progresso foi salvo por uma versão mais nova do site. Para não estragar nada, esta página não vai gravar. Abra a versão mais nova ou baixe o arquivo.', [['baixar-bruto', 'Baixar o arquivo']]);
    }
    REV_CONF = doc.rev;
    let s;
    try { s = P.estado.sanear(P.estado.migrar(doc.estado, DATA.legado, agoraIso()).estado); }
    catch (e) {
      BRUTOS = [{ rotulo: 'progresso', texto: JSON.stringify(doc) }];
      return bloquear('ilegivel', `O progresso salvo não pôde ser lido (${e.message}). Nada foi alterado: baixe o arquivo antes de continuar.`, [['baixar-bruto', 'Baixar o arquivo']]);
    }
    ST = s.estado;
    if (s.problemas.length) {
      const c = await BANCO.guardarCopia('corrompido', JSON.stringify(doc.estado));
      BRUTOS = [{ rotulo: 'progresso-original', texto: JSON.stringify(doc.estado) }];
      if (!c.ok) return bloquear('copia', 'Parte do progresso salvo está danificada e não consegui guardar uma cópia exata dele. Nada foi alterado: baixe o arquivo original.', [['baixar-bruto', 'Baixar o arquivo original']]);
      aviso('carga', `Parte do progresso estava danificada (${s.problemas.length} ${s.problemas.length === 1 ? 'item' : 'itens'}: ${s.problemas.slice(0, 2).join('; ')}). Esses itens foram separados e continuam guardados; uma cópia exata do original está na tela Revisão.`, [['baixar-bruto', 'Baixar o original']]);
      await save();
    }
  }
  await atualizarCopias();
  verificarLegado();
}

/* Primeira abertura desta versão: lê o progresso das versões anteriores (localStorage), valida,
   migra e grava no banco numa transação junto com uma cópia exata de cada texto original.
   Os originais no localStorage ficam como estão. Idempotente: se outra aba já migrou, não faz nada. */
async function migrarDoLegado() {
  // 1) inventário antes de qualquer decisão: uma leitura que falha não vira "não existe"
  const inv = LS ? inventarioLegado() : { ok: true, textos: {} };
  if (!inv.ok) { bloquear('leitura', `Não consegui ler o progresso das versões anteriores deste site (${inv.falhou}). Nada foi alterado. Recarregue a página; se continuar, feche as outras abas.`, []); return { parar: true }; }
  // os textos brutos ficam disponíveis para download desde já, antes de qualquer conversão
  BRUTOS = Object.entries(inv.textos).map(([k, t]) => ({ rotulo: k, texto: t }));
  const ro = LS ? storageSoLeitura(LS) : null;
  const ARM = P.armazem.criarArmazem(ro);
  const r = P.armazem.carregar(ARM, P.estado, DATA.legado, agoraIso());
  if (r.brutos.length) BRUTOS = r.brutos;
  if (r.modo === 'bloqueado') { bloquear(r.motivo, r.avisos.join(' '), BRUTOS.length ? [['baixar-bruto', 'Baixar o arquivo original']] : []); return { parar: true }; }
  if (r.origem === 'novo' && !Object.keys(inv.textos).length) return { migrou: false };
  const textos = { v1: lerLS(LEGADO.v1), v2: lerLS(LEGADO.v2) };
  const originais = [];
  if (textos.v2 !== null) originais.push({ tipo: 'legado-v2', texto: textos.v2 });
  if (textos.v1 !== null) originais.push({ tipo: 'legado-v1', texto: textos.v1 });
  const bv1 = lerLS('palacio-backup-v1'); if (bv1 !== null && bv1 !== textos.v1) originais.push({ tipo: 'legado-backup', texto: bv1 });
  for (const k of ro.extra.keys()) if (k.startsWith('palacio-corrompido-')) originais.push({ tipo: 'corrompido', texto: ro.extra.get(k) });
  for (const k of ARM.listar('palacio-corrompido-')) if (!ro.extra.has(k)) originais.push({ tipo: 'corrompido', texto: lerLS(k) });
  for (const k of ARM.listar('palacio-nao-gravado-')) originais.push({ tipo: 'nao-gravado', texto: lerLS(k) });
  let backupAnterior = null;
  const ba = lerLS('palacio-backup-anterior');
  if (ba !== null) { const x = progressoDeTexto(ba); if (x.estado) backupAnterior = x.estado; else originais.push({ tipo: 'legado-copia', texto: ba }); }
  const legado = { v1: textos.v1 === null ? null : P.armazem.hashTexto(textos.v1), v2: textos.v2 === null ? null : P.armazem.hashTexto(textos.v2) };
  const w = await BANCO.migrar(r.estado, { de: r.origem, originais, backupAnterior, legado });
  if (!w.ok) {
    bloquear('migracao', `Não consegui gravar o progresso no formato novo (${MSG_GRAVAR[w.motivo] ? w.motivo : 'erro'}). O progresso antigo continua intacto neste navegador; recarregue a página ou baixe o arquivo.`, [['baixar-bruto', 'Baixar o progresso antigo']]);
    BRUTOS = originais.map(o => ({ rotulo: o.tipo, texto: o.texto }));
    return { parar: true };
  }
  const avisos = r.avisos.filter(a => !/sem questão correspondente/.test(a));
  if (r.origem === 'novo') avisos.push('Encontrei cópias de segurança de uma versão anterior deste site. Elas estão na tela Revisão para restaurar ou baixar.');
  if (avisos.length) aviso('carga', avisos.join(' '), BRUTOS.length ? [['baixar-bruto', 'Baixar o arquivo original']] : []);
  return { migrou: !w.resultado.jaMigrado };
}

/* Sem IndexedDB (navegador antigo, modo privado restrito): não há onde salvar com segurança.
   Mostra o progresso que existir no localStorage, sem gravar nada, e oferece baixá-lo. */
function semBanco(motivo) {
  const ARM = P.armazem.criarArmazem(LS ? storageSoLeitura(LS) : null);
  const r = P.armazem.carregar(ARM, P.estado, DATA.legado, agoraIso());
  ST = r.estado;
  BRUTOS = [LEGADO.v2, LEGADO.v1].map(k => ({ rotulo: k, texto: lerLS(k) })).filter(x => x.texto !== null);
  bloquear('indisponivel', `Este navegador não permite salvar o progresso com segurança (IndexedDB ${motivo === 'bloqueado' ? 'travado por outra aba' : 'indisponível'}). Você pode estudar, mas nada será salvo.${BRUTOS.length ? ' Baixe o progresso que já existe para não perdê-lo.' : ''}`,
    BRUTOS.length ? [['baixar-bruto', 'Baixar o progresso existente'], ['download', 'Baixar o progresso desta aba']] : [['download', 'Baixar o progresso desta aba']]);
}
function bloquear(motivo, msg, acoes) {
  GRAVAR_BLOQUEADO = motivo;
  console.warn('[progresso]', motivo, msg);
  aviso('bloqueio', msg, acoes || []);
}

const MSG_GRAVAR = {
  cota: 'O navegador está sem espaço para salvar seu progresso. Nada do que já estava salvo foi perdido: baixe o progresso e libere espaço.',
  abortada: 'A gravação do progresso foi interrompida. O que já estava salvo continua inteiro.',
  indisponivel: 'O banco do navegador ficou indisponível. O que já estava salvo continua inteiro.',
  formato: 'O progresso salvo mudou para um formato que esta página não entende. Nada foi gravado.',
  erro: 'Não consegui salvar o progresso. O que já estava salvo continua inteiro.',
};

/* Gravação: entra na fila; várias chamadas seguidas viram uma só gravação do estado mais recente. */
/** Registra a revisão confirmada por uma gravação desta aba. Só avança: devolve false se uma revisão igual ou mais nova já
    foi adotada (ver avGravar), caso em que o estado em memória não deve ser sobrescrito pelo resultado atrasado. */
function confirmarRevisao(rev) {
  if (REV_CONF >= rev) return false;
  REV_CONF = rev; return true;
}
function save() {
  if (GRAVAR_BLOQUEADO || !BANCO) return Promise.resolve(false);
  SUJO = true;
  if (AGENDADA) return FILA;
  AGENDADA = true;
  return enfileirar(gravarAgora);
}
async function gravarAgora() {
  AGENDADA = false;
  if (GRAVAR_BLOQUEADO || !SUJO) return !GRAVAR_BLOQUEADO;
  SUJO = false;
  const r = await BANCO.gravar(ST, REV_CONF);
  if (r.ok) {
    confirmarRevisao(r.resultado.rev);
    aviso('gravar', '');
    if (CANAL) CANAL.postMessage({ rev: r.resultado.rev, autor: BANCO.id });
    const tam = JSON.stringify(ST).length;
    if (tam > P.banco.AVISO_TAMANHO) aviso('tamanho', 'O histórico de estudo já está bem grande. Baixe uma cópia de vez em quando para não depender só deste navegador.', [['download', 'Baixar o progresso']]);
    return true;
  }
  if (r.motivo === 'conflito') { await conflito(); return false; }
  SUJO = true;
  aviso('gravar', `${MSG_GRAVAR[r.motivo] || MSG_GRAVAR.erro} As últimas mudanças desta aba ainda não foram salvas.`, [['gravar-de-novo', 'Tentar de novo'], ['download', 'Baixar o progresso']]);
  return false;
}

/* Outra aba confirmou uma gravação a partir da mesma revisão: esta aba não sobrescreve nada,
   guarda o que só ela tinha como cópia importável e oferece recarregar ou baixar. */
/* CONFLITO.copia: 'guardada' (cópia confirmada no banco), 'falhou' (só esta aba tem os dados)
   ou null (sem conflito). CONFLITO.baixou: o aluno pediu o download (não dá para saber se o
   navegador salvou o arquivo). A tela nunca diz que guardou quando a cópia falhou. */
const CONFLITO = { copia: null, baixou: false };
async function guardarCopiaDoConflito() {
  const c = BANCO ? await BANCO.guardarCopia('nao-gravado', JSON.stringify({ formato: 'palacio/copia', salvoEm: agoraIso(), estado: ST })) : { ok: false };
  CONFLITO.copia = c.ok ? 'guardada' : 'falhou';
  await atualizarCopias();
  avisoConflito();
  return c.ok;
}
function avisoConflito() {
  if (CONFLITO.copia === 'guardada') {
    aviso('conflito', 'Outra aba do site salvou progresso antes desta. Para não apagar nada, esta aba parou de salvar. O que só esta aba tinha foi guardado como cópia na tela Revisão (dá para baixar ou usar). Recarregue para continuar com o progresso salvo.',
      [['recarregar', 'Recarregar'], ['download', 'Baixar o que esta aba tem']]);
  } else {
    aviso('conflito', `Outra aba do site salvou progresso antes desta, e NÃO consegui guardar uma cópia do que só esta aba tem: esses dados estão só nesta aba. Baixe o arquivo ou tente guardar de novo antes de recarregar.${CONFLITO.baixou ? ' (Download solicitado: confira se o arquivo foi salvo.)' : ''}`,
      [['download', 'Baixar o que esta aba tem'], ['guardar-copia', 'Tentar guardar a cópia de novo']]);
  }
}
async function conflito() {
  GRAVAR_BLOQUEADO = 'conflito';
  await guardarCopiaDoConflito();
  if (location.hash === '#revisao' || location.hash === '#revisar') render();
}

/* Avisos entre abas: só atualizam a tela. A integridade vem da transação, não daqui. */
async function adotarDoBanco() {
  if (!DATA || !BANCO || GRAVAR_BLOQUEADO || SUJO || AGENDADA) return;
  const r = await BANCO.ler([P.banco.PRINCIPAL, P.banco.BACKUP]);
  if (!r.ok || !r.lidos.principal || r.lidos.principal.rev <= REV_CONF || SUJO || AGENDADA) return;
  const d = r.lidos.principal;
  if (d.formato !== P.banco.FORMATO) return;
  ST = P.estado.sanear(P.estado.migrar(d.estado, DATA.legado, agoraIso()).estado).estado;
  REV_CONF = d.rev; TEM_BACKUP = !!(r.lidos[P.banco.BACKUP]);
  EPOCA++; reiniciarRevisaoEmMemoria(); promptsInvalidar();
  await atualizarCopias();
  const l = currentLesson(), a = document.activeElement;
  const assistindo = l && (curStep[l.id] || firstOpenStep(l)) === 1;
  const digitando = a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.value;
  if (assistindo || digitando) { RENDER_PENDENTE = true; toast('Seu progresso foi atualizado em outra aba.'); }
  else render();
}
if (CANAL) CANAL.onmessage = ev => { if (ev.data && ev.data.rev > REV_CONF) adotarDoBanco(); };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { adotarDoBanco(); verificarLegado(); } });
window.addEventListener('storage', ev => { if (ev.key === LEGADO.v1 || ev.key === LEGADO.v2) verificarLegado(); });

/* Uma aba de versão anterior (que grava no localStorage) continuou sendo usada depois da
   atualização: nada daqui mudou; o aluno decide se baixa, usa ou ignora aquele progresso. */
function verificarLegado() {
  if (!BANCO || !DATA || GRAVAR_BLOQUEADO) return;
  for (const [ver, chave] of Object.entries(LEGADO)) {
    const t = lerLS(chave);
    if (t === null || P.armazem.hashTexto(t) === (META_LEGADO[ver] || null)) continue;
    LEGADO_PENDENTE = { ver, texto: t };
    aviso('v1', 'Uma aba da versão anterior do site salvou progresso depois da atualização. Esse progresso ficou guardado à parte e não mudou nada aqui.',
      [['v1-baixar', 'Baixar esse progresso'], ['v1-usar', 'Usar esse progresso'], ['v1-ignorar', 'Ignorar']]);
    return;
  }
}
/* `escolhido` é capturado no clique ({ver, texto, hash}): só ESSE hash é marcado como visto. Se
   outra versão do legado chegou depois, ela continua pendente e volta a ser apresentada. */
async function marcarLegadoVisto(escolhido) {
  const h = { [escolhido.ver]: escolhido.hash };
  const r = await BANCO.marcarLegado(h);
  if (r.ok) legadoAplicado(h);
  else toast('Não consegui registrar a escolha agora. Tente de novo.');
}
function legadoAplicado(h) {
  Object.assign(META_LEGADO, h);
  LEGADO_PENDENTE = null; aviso('v1', '');
  verificarLegado();                     // reapresenta qualquer versão posterior à escolhida
}

async function atualizarCopias() { COPIAS = BANCO ? await BANCO.listarCopias() : []; }

/* Avisos fixos no topo, um por assunto, com ações. Nunca uma falha silenciosa. */
const AVISOS = {};
function aviso(chave, msg, acoes = []) {
  if (msg) AVISOS[chave] = { msg, acoes }; else delete AVISOS[chave];
  let el = document.getElementById('aviso');
  if (!el) { el = document.createElement('div'); el.id = 'aviso'; el.className = 'aviso'; el.setAttribute('role', 'alert'); document.body.insertBefore(el, document.getElementById('app')); }
  const itens = Object.entries(AVISOS);
  el.innerHTML = itens.map(([k, a]) => `<p data-aviso="${k}">${esc(a.msg)} ${a.acoes.map(([act, rot]) => `<button class="btn ghost small" data-act="av-${act}">${esc(rot)}</button>`).join(' ')}</p>`).join('');
  el.hidden = !itens.length;
}
function baixar(nome, texto, tipo = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texto], { type: tipo }));
  a.download = nome; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
const baixarProgresso = () => {
  if (!GRAVAR_BLOQUEADO) { P.estudo.de(ST).copia = agoraIso(); save(); }      // para o aviso de "faz mais de 7 dias" (ADR 0041)
  baixar(`palacio-ingles-progresso-${today()}.json`, JSON.stringify(ST, null, 1));
};

/* Troca o progresso inteiro. Valida antes; o atual vira o backup e o novo vira o principal na
   mesma transação. Só depois do commit a tela muda e o sucesso é anunciado. */
function substituirProgresso(novo, mensagemOk, motivo = 'importar', opcoes = {}) {
  return enfileirar(async () => {
    if (GRAVAR_BLOQUEADO) { toast(GRAVAR_BLOQUEADO === 'conflito' ? 'Outra aba salvou antes desta: recarregue antes de trocar o progresso.' : 'Modo de recuperação: esta página não troca nem apaga progresso. Baixe o arquivo pelo aviso no topo.'); return false; }
    const problemas = P.estado.validarCompleto(novo);
    if (problemas.length) { toast(`Esse progresso tem problemas e não foi usado: ${problemas.slice(0, 2).join('; ')}${problemas.length > 2 ? '…' : ''}`); return false; }
    const r = await BANCO.substituir(novo, REV_CONF, motivo, opcoes);
    if (!r.ok) {
      if (r.motivo === 'conflito') await conflito();
      else toast(`${MSG_GRAVAR[r.motivo] || MSG_GRAVAR.erro} Nada foi trocado.`);
      return false;
    }
    TEM_BACKUP = true; SUJO = false;
    if (opcoes.legado) legadoAplicado(opcoes.legado);
    // só avança (ver avGravar): se uma revisão mais nova já foi adotada, o estado em memória já veio do banco
    if (confirmarRevisao(r.resultado.rev)) { ST = novo; EPOCA++; reiniciarRevisaoEmMemoria(); promptsInvalidar(); }
    if (CANAL) CANAL.postMessage({ rev: r.resultado.rev, autor: BANCO.id });
    render(); toast(mensagemOk);
    return true;
  });
}
function restaurarBackup() {
  return enfileirar(async () => {
    if (GRAVAR_BLOQUEADO) { toast('Modo de recuperação: esta página não troca nem apaga progresso.'); return false; }
    const r = await BANCO.restaurar(REV_CONF, e => P.estado.validarCompleto(e));
    if (!r.ok) {
      if (r.motivo === 'conflito') await conflito();
      else if (r.motivo === 'invalido') toast(`A cópia anterior tem problemas e não foi usada: ${r.erro}. Ela continua guardada.`);
      else toast(`${MSG_GRAVAR[r.motivo] || MSG_GRAVAR.erro} Nada foi trocado: o progresso atual e a cópia anterior continuam guardados.`);
      return false;
    }
    SUJO = false;
    if (confirmarRevisao(r.resultado.rev)) {
      ST = P.estado.sanear(P.estado.migrar(r.resultado.estado, DATA.legado, agoraIso()).estado).estado;
      EPOCA++; reiniciarRevisaoEmMemoria(); promptsInvalidar();
    }
    if (CANAL) CANAL.postMessage({ rev: r.resultado.rev, autor: BANCO.id });
    render(); toast('Cópia anterior restaurada. O progresso que estava em uso virou a cópia.');
    return true;
  });
}

/* Aceita: progresso exportado (v1 ou v2), o envelope das versões em localStorage
   ({formato: 'palacio/2', estado}), o registro do IndexedDB ({formato: 'palacio/idb1', estado})
   e as cópias que o próprio app guarda ({formato: 'palacio/copia', estado}). */
function progressoDeTexto(texto) {
  let v = null; try { v = JSON.parse(texto); } catch (e) { return { erro: 'Esse texto não é um progresso válido: não é JSON (confira se copiou o progresso inteiro).' }; }
  if (v && typeof v === 'object' && !Array.isArray(v) && v.estado && typeof v.estado === 'object' && ('formato' in v || 'salvoEm' in v)) {
    if (v.formato && !['palacio/2', 'palacio/idb1', 'palacio/copia'].includes(v.formato)) return { erro: `Formato de arquivo desconhecido (${String(v.formato).slice(0, 30)}).` };
    v = v.estado;
  }
  const ver = P.estado.versaoDe(v);
  if (ver === 'futura') return { erro: 'Esse progresso é de uma versão mais nova do site.' };
  if (ver === 'invalido') return { erro: 'Esse texto não tem o formato de um progresso do Palácio (faltam "aulas" e "videos").' };
  try { return { estado: P.estado.migrar(v, DATA.legado, agoraIso()).estado }; }
  catch (e) { return { erro: `Esse progresso não pôde ser convertido: ${e.message}` }; }
}

/* Leitura para os testes automatizados e para diagnóstico (só leitura). */
P.depuracao = {
  async lerPrincipal() {
    await P.ocioso();
    const contexto = { bloqueio: GRAVAR_BLOQUEADO, revisao: REV_CONF, pendente: SUJO || AGENDADA };
    if (!BANCO) return { ...contexto, situacao: 'sem-banco' };
    const r = await BANCO.ler([P.banco.PRINCIPAL]);
    if (!r.ok) return { ...contexto, situacao: 'falha-leitura', motivo: r.motivo };
    const doc = r.lidos.principal;
    if (!doc) return { ...contexto, situacao: 'sem-registro' };
    return { ...contexto, situacao: 'salvo', revisaoSalva: doc.rev, estado: doc.estado };
  },
  async salvo() { return (await P.depuracao.lerPrincipal()).estado ?? null; },
  async registros() {
    await P.ocioso(); if (!BANCO) return {};
    const r = await BANCO.ler([P.banco.PRINCIPAL, P.banco.BACKUP, P.banco.META]), out = {};
    if (r.ok) for (const [k, v] of Object.entries(r.lidos)) if (v) out[k] = JSON.stringify(v);
    for (const c of await BANCO.listarCopias()) out[c.nome] = c.texto;
    return out;
  },
  revisao: () => REV_CONF,
  bloqueio: () => GRAVAR_BLOQUEADO,
  previa: () => PR.texto, previaRev: () => PR.rev,               // F2: o texto da prévia de prompt (null quando descartada)
};

/* evidência de aprendizagem: cada resposta vira um evento (nunca apagado nem resumido) */
function evidencia(ev) { try { P.estado.registrarEvento(ST, { t: agoraIso(), ...ev }); } catch (e) { console.warn('[evidência]', e); } }
/* Tradução vista na prática antes de responder: fica no progresso (S(aula).ajudaVista), para a
   evidência continuar contando a ajuda depois de recarregar a página. */
const ptVisto = {
  has: ref => { const g = getEx(ref); return !!(g && (S(g.src.id).ajudaVista || []).includes(ref)); },
  add: ref => { const g = getEx(ref); if (!g) return; const s = S(g.src.id); s.ajudaVista ||= []; if (!s.ajudaVista.includes(ref)) { s.ajudaVista.push(ref); save(); } },
  delete: ref => { const g = getEx(ref); if (!g) return; const s = S(g.src.id); if (s.ajudaVista) s.ajudaVista = s.ajudaVista.filter(x => x !== ref); },
};
function S(id) {
  return ST.aulas[id] || (ST.aulas[id] = { viu: false, pct: 0, seen: '', fila: null, pos: 0, primeira: 0, pratica: false, frase: '', veredito: '', ai: null, voz: {}, status: 'pendente', data: '' });
}
const done = id => S(id).status === 'concluido';
function today(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function fmtDate(s) { if (!s) return ''; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; }
let HABITO = { chave: null, dias: new Set() };
function streak() {
  // qualquer estudo conta (ADR 0033); recalcula só quando algo foi registrado
  const e = ST.escuta && ST.escuta.dias[today()], v = Object.values(P.vocabulario.itens(ST)).reduce((n, i) => n + i.n, 0);
  const chave = [EPOCA, P.fala.doDia(ST, today()).n >= P.habito.FALAS_MINIMAS ? 1 : 0, ST.eventos.length, ST.fsrs.revlog.length, doneCount(), v, e && e[0] + e[1] >= P.habito.ESCUTA_MINIMA ? 1 : 0, today()].join('|');
  if (HABITO.chave !== chave) HABITO = { chave, dias: P.habito.dias(ST) };
  return P.habito.sequencia(HABITO.dias, new Date());
}
const doneCount = () => LESSONS.filter(l => done(l.id)).length;
// quem fez o nivelamento segue dali em diante; as aulas anteriores continuam abertas e ficam para o fim (ADR 0035)
const percurso = () => (ST.nivelamento ? P.nivelamento.ordenar(LESSONS, ST.nivelamento.comeco) : LESSONS);
const nextLesson = () => percurso().find(l => !done(l.id));
const currentDay = () => (nextLesson() || LESSONS[LESSONS.length - 1]).dia;
const dayLessons = d => LESSONS.filter(l => l.dia === d);
const envOf = l => DATA.ambientes[l.semana - 1];
const envOfDay = d => DATA.ambientes[(dayLessons(d)[0] || LESSONS[0]).semana - 1];
const videoId = l => l.video.id;

/* ---------- utilidades ---------- */
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }
async function copy(text, btn) {
  try { await navigator.clipboard.writeText(text); toast('Copiado! Agora é só colar.'); return true; }
  catch (e) {
    toast('Não deu para copiar direto: selecione o texto abaixo.');
    if (btn) {
      let ta = btn.nextElementSibling && btn.nextElementSibling.classList.contains('copybox') ? btn.nextElementSibling : null;
      if (!ta) { ta = document.createElement('textarea'); ta.className = 'copybox'; ta.readOnly = true; btn.insertAdjacentElement('afterend', ta); }
      ta.value = text; ta.select();   // sempre o texto atual, nunca o de um clique anterior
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
// O reconhecedor pode escrever “at six” como “at 6:00”. Normalizar antes
// de remover a pontuação e apenas na comparação de fala.
const horasFaladas = ['twelve','one','two','three','four','five','six','seven','eight','nine','ten','eleven'];
function textoFalado(texto) {
  return canon(texto.replace(/\bat\s+(0?[1-9]|1[0-2])(?::00)?\b(?![:.,]\d)/gi,
    (_, hora) => 'at ' + horasFaladas[Number(hora) % 12]));
}
function compareWords(target, heard) {
  const t = textoFalado(target).split(' '), h = textoFalado(heard).split(' ').filter(Boolean);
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
  const v = FALAR.escolherVoz(); if (v) u.voice = v;
  speechSynthesis.speak(u);
}
const BrowserSR = window.SpeechRecognition || window.webkitSpeechRecognition;
const canRecord = () => !!cap.dictation || (!inArtifact && !!BrowserSR);
function startRec(row) {
  recRow = row; recText = ''; paintRecButtons();
  const heard = $(`#heard-${row}`); if (heard) heard.textContent = 'Ouvindo… fale a frase em inglês.';
  if (cap.dictation) { cap.dictation.start().catch(e => { recRow = null; paintRecButtons(); toast(e && e.code === 'not_granted' ? 'Microfone não autorizado.' : 'Não consegui ouvir agora.'); }); return; }
  const campo = row === 'ditar' ? $('#frase') : null;
  const antes = campo?.value;
  browserRec = FALAR.ouvir({
    parcial: texto => { if (heard?.isConnected) heard.textContent = texto; },
    fim: ({ hipoteses, seg }) => {
      if (recRow !== row) return;
      if (campo) {
        recText = hipoteses[0] || '';
        if (recText && campo.isConnected && campo.value === antes) {
          campo.value = [antes.trimEnd(), recText].filter(Boolean).join(' ');
          campo.dispatchEvent(new Event('input', { bubbles: true }));
          campo.focus();
        } else if (recText) {
          toast('A frase mudou enquanto você falava. Tente ditar novamente.');
          recText = '';
        }
      } else {
        const [lid, idx] = row.split('-').map(Number);
        recText = P.fala.melhor(BYID.get(lid).exemplos[idx], hipoteses).ouvido;
      }
      finishRec(seg);
    },
    erro: motivo => {
      recRow = browserRec = null;
      paintRecButtons();
      if (heard) heard.textContent = FALAR.MOTIVO(motivo);
    }
  });
}
function stopRec() { if (cap.dictation) cap.dictation.stop().catch(() => {}); else browserRec?.parar(); }
function cancelarRec() {
  if (!recRow) return;
  recRow = null;
  if (cap.dictation) stopRec();
  else browserRec?.cancelar();
  browserRec = null;
  paintRecButtons();
}
function finishRec(seg = 0) {
  const row = recRow; recRow = null; browserRec = null; paintRecButtons();
  if (row == null) return;

  const h = $(`#heard-${row}`);
  if (!recText.trim()) { if (h) h.textContent = 'Não captei nada. Tente de novo, mais perto do microfone.'; return; }
  P.fala.contar(ST, today(), { n: 1, s: Math.min(seg, 90) });
  renderMeta();
  if (row === 'ditar') {
    if (h) h.textContent = 'Confira a transcrição antes de verificar a resposta.';
    save();
    return;
  }
  const [lid, idx] = row.split('-').map(Number), l = BYID.get(lid);
  const r = compareWords(l.exemplos[idx], recText);
  const s = S(lid); s.voz[idx] = Math.max(s.voz[idx] || 0, r.score); save();
  if (h) h.innerHTML = `<span class="score" id="score-${row}">${r.score}%</span> Transcrição: “${esc(recText)}”<br>${r.html}`;
}
const ICON = {
  painel: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M15 4v16"/></svg>',
  ant: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 5v14L8 12zM6 5v14" fill="currentColor" stroke="currentColor" stroke-width="2"/></svg>',
  prox: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5v14l10-7zM18 5v14" fill="currentColor" stroke="currentColor" stroke-width="2"/></svg>',
  rep: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/></svg>',
  pause: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
  play: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z" fill="currentColor"/></svg>',
  mic: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  stop: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor"/></svg>'
};
function paintRecButtons() {
  const ditar = $('[data-act=ditar]');
  if (ditar) ditar.innerHTML = recRow === 'ditar' ? ICON.stop + ' Parar ditado' : ICON.mic + ' Dizer em vez de escrever';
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
function askPrompt(l, q) {
  return `Você é meu tutor de inglês. Estou estudando a aula "${l.titulo}" (vídeo: https://www.youtube.com/watch?v=${videoId(l)}).
Regra: ${regraTxt(l)}. Exemplos: ${l.exemplos.join(' | ')}. Cena do meu Palácio da Memória: ${l.cena}
Minha dúvida: ${q}
Responda em português, em até 6 linhas, com 1 ou 2 exemplos em inglês. Se fizer sentido, use a cena do palácio para explicar.`;
}

/* ---------- prompts adaptativos (F2, ADR 0011) ----------
   Só LÊ o progresso (ST). Gerar não envia o texto. Compartilhar exige ação explícita. Nenhum
   evento é registrado e o FSRS não é tocado. A lógica fica em assets/core/{sessao,evidencias,
   dificuldades,estrategia,prompts,prompts-tela}.js; aqui só há a ligação com a tela. */
/* A prévia (PR.texto) só vale enquanto o progresso, as opções e o dia forem os de quando ela foi gerada.
   Duas camadas, ambas só LEEM o progresso:
   1) descarte explícito, logo DEPOIS de a troca do progresso ser confirmada (importar, apagar, restaurar a cópia,
      adotar o que outra aba salvou): se a gravação falha, nada muda e a prévia continua valendo;
   2) conferência na hora de mostrar, copiar ou baixar: o texto é gerado de novo com as opções usadas e comparado
      com a prévia. Cobre qualquer outra mudança nas evidências (estudo, voz, revisão) sem depender de cada ponto do app.
   Prévia inválida nunca é copiada nem baixada: a pessoa precisa gerar de novo. */
const PR = { config: {}, texto: null, gerada: null, aviso: '', rev: null };
const PR_MSG_DESATUALIZADO = 'O seu progresso mudou depois que este prompt foi gerado ou o dia virou. A prévia foi descartada. Gere o prompt de novo para ver o texto atualizado.';
function promptsFresco() {
  const agora = new Date();
  if (PR.texto === null || !PR.gerada || PR.gerada.dia !== today(agora)) return false;
  return P.prompts.gerar(ST, DATA, PR.gerada.config, agora, { sessaoId: PR.gerada.sessaoId }).texto === PR.texto;
}
/** Descarta a prévia e avisa, inclusive se ela ainda estiver na tela (renderização adiada). Não desenha a tela inteira. */
function promptsInvalidar(msg = PR_MSG_DESATUALIZADO) {
  if (PR.texto === null && !$('#pr-previa')) return;
  PR.texto = null; PR.gerada = null; PR.aviso = PR.aviso || msg;
  const pv = $('#pr-previa');
  if (pv) {
    const d = document.createElement('div');
    d.className = 'panel'; d.id = 'pr-desatualizado'; d.setAttribute('role', 'status'); d.tabIndex = -1;
    const p = document.createElement('p'); p.className = 'small'; p.textContent = PR.aviso; d.appendChild(p);
    pv.replaceWith(d);
  }
  if (location.hash === '#prompts') anunciar(PR.aviso);
}
function renderPrompts() {
  if (PR.texto !== null && !promptsFresco()) { PR.texto = null; PR.gerada = null; PR.aviso = PR.aviso || PR_MSG_DESATUALIZADO; }
  const r = P.prompts.gerar(ST, DATA, PR.config, new Date());
  app.innerHTML = P.promptsTela.html({
    conectada: conectadaPromptHTML(),
    config: { ...r.config, ...(PR.config.foco === 'tema' ? { foco: 'tema', tema: PR.config.tema || '' } : {}) },
    aulas: LESSONS.map(l => ({ id: l.id, titulo: l.titulo })), recomendacao: r.recomendacao,
    texto: PR.texto, caracteres: PR.texto ? PR.texto.length : 0, max: P.prompts.MAX_CARACTERES, aviso: PR.texto ? '' : PR.aviso,
  });
}
/* ---------- prompt de fala conectada (ADR 0048): uma lição por vez, ou as já feitas misturadas ---------- */
const CXIA = { alvo: null };
const iaModo = () => { try { return localStorage.getItem('palacio-ia-modo') === 'texto' ? 'texto' : 'voz'; } catch (e) { return CXIA.modo || 'voz'; } };
function conectadaIaBotoes(alvo) {
  const ligada = P.conversaIa.ligada(ST), feita = P.conversaIa.feitaEm(ST, today());
  const m = iaModo(), op = (v, t) => `<button type="button" class="chip${m === v ? ' on' : ''}" data-act="fc-modo" data-modo="${v}" data-alvo="${alvo}" aria-pressed="${m === v}">${t}</button>`;
  return `<div class="fc-ia"><div class="fc-modo" role="group" aria-label="Como você vai treinar">${op('voz', `${ICON.mic} Por voz`)}${op('texto', 'Digitando')}</div>
    <p class="small muted">${m === 'voz' ? 'Envie o prompt, espere a IA responder “Pronto”, toque no modo de voz do aplicativo e diga “start”. No Claude, deixe o idioma da voz em inglês.' : 'A IA escreve como a frase soa e você responde digitando. Se mudar para a voz no meio, diga “estou por voz”.'}</p>
    <div class="row">${P.promptsTela.destinos('fc-abrir', 'Treinar no', `data-alvo="${alvo}"`)}<button type="button" class="btn ghost" data-act="fc-copiar" data-alvo="${alvo}">Copiar o prompt</button></div>
    ${ligada && !feita ? `<p class="small">Quando voltar: <button type="button" class="fl-link" data-act="fc-feito">Terminei o treino</button> soma ${P.conversaIa.minutos(ST)} minutos no plano de hoje.</p>` : ligada ? '<p class="small muted">A conversa com IA de hoje já entrou no seu plano.</p>' : ''}</div>`;
}
function conectadaPromptHTML() {
  const ls = P.conectada.licoes(DATA), fs = ST.conectada?.feitas || {}, feitas = ls.filter(l => fs[l.id]);
  if (CXIA.alvo === null || (CXIA.alvo === 'feitas' && !feitas.length)) CXIA.alvo = feitas.length ? feitas.slice().sort((a, b) => fs[b.id].t.localeCompare(fs[a.id].t))[0].id : ls[0].id;
  const op = (v, t) => `<option value="${v}"${String(v) === String(CXIA.alvo) ? ' selected' : ''}>${esc(t)}</option>`, grupo = (t, g) => g.length ? `<optgroup label="${t}">${g.map(l => op(l.id, l.titulo)).join('')}</optgroup>` : '';
  return `<div class="panel" id="cx"><h2>Fala conectada</h2><p>Escolha uma lição e treine só ela: a IA mostra como soa, você reconhece, diz em voz alta e termina conversando.</p>
    <div class="pfield"><label for="fc-alvo">Lição</label><select id="fc-alvo">${feitas.length > 1 ? op('feitas', `Misturar as que já fiz (${Math.min(6, feitas.length)})`) : ''}${grupo('Já feitas', feitas)}${grupo('Ainda não feitas', ls.filter(l => !fs[l.id]))}</select></div>
    ${conectadaIaBotoes(CXIA.alvo)}
    <details><summary>Ver o prompt</summary><textarea class="wide" id="fc-texto" readonly rows="12" aria-label="Prompt de fala conectada">${esc(P.conectada.promptTreino(ST, DATA, CXIA.alvo, iaModo()))}</textarea></details></div>`;
}
document.addEventListener('change', ev => { if (ev.target.id !== 'fc-alvo') return; CXIA.alvo = ev.target.value; const aberto = $('#cx details').open; $('#cx').outerHTML = conectadaPromptHTML(); $('#cx details').open = aberto; $('#fc-alvo').focus(); });
function conectadaIaAcao(act, b) {
  if (act === 'fc-modo') {
    const { modo, alvo } = b.dataset; CXIA.modo = modo; try { localStorage.setItem('palacio-ia-modo', modo); } catch (e) { /* sem armazenamento: vale nesta visita */ }
    const cx = b.closest('.fc-ia'), t = $('#fc-texto'), pai = cx.parentElement; cx.outerHTML = conectadaIaBotoes(alvo);
    if (t) t.value = P.conectada.promptTreino(ST, DATA, alvo, modo);
    pai.querySelector(`[data-modo=${modo}]`).focus(); return;
  }
  if (act === 'fc-feito') {
    const min = conversaIaFeita(), p = b.closest('p'); if (!min) return;
    p.textContent = `${min} minutos somados no plano de hoje.`; anunciar(p.textContent); return;
  }
  const texto = P.conectada.promptTreino(ST, DATA, b.dataset.alvo, iaModo()); if (!texto) return;
  if (act === 'fc-abrir') abrirPrompt(b, texto, true); else copy(texto, b);
}
function promptsLerTema() { const t = $('#pr-tema'); if (t) PR.config.tema = t.value; }
function promptsMudou(el) {
  const campo = el.dataset.pr; let v = el.value;
  PR.gerada = null; PR.aviso = '';                       // a mudança de opção foi da própria pessoa: a prévia antiga sai sem aviso
  if (campo === 'tema') { PR.config.tema = v; PR.texto = null; const pv = $('#pr-previa') || $('#pr-desatualizado'); if (pv) pv.remove(); return; }   // sem redesenhar enquanto digita
  PR.config[campo] = campo === 'retorno' ? el.checked : (campo === 'duracao' || campo === 'aula') ? Number(v) : v;
  if (campo === 'foco' && v === 'aula' && !PR.config.aula) PR.config.aula = LESSONS[0].id;
  PR.texto = null; renderPrompts();
  const f = campo === 'modalidade' ? app.querySelector('input[name=pr-modalidade]:checked') : $(`#pr-${campo}`);
  if (f) f.focus();
}
document.addEventListener('change', ev => { const el = ev.target.closest && ev.target.closest('[data-pr]'); if (el && location.hash === '#prompts') promptsMudou(el); });
document.addEventListener('input', ev => { const el = ev.target; if (el && el.dataset && el.dataset.pr === 'tema' && location.hash === '#prompts') promptsMudou(el); });
/* Consistência entre abas (ADR 0011, "Prévia e abas"). Outra aba pode ter confirmado uma importação, um reset ou uma
   restauração, e o aviso (BroadcastChannel, visibilitychange) pode chegar tarde ou nunca. Por isso gerar, copiar e baixar
   NÃO dependem de aviso: cada um confere, numa leitura transacional do banco (BANCO.ler, a mesma da sincronização), se a
   revisão salva ainda é a que esta aba tem (REV_CONF) e se o texto ainda sai igual do progresso em memória. Só então o
   texto conferido é entregue. Divergiu → a prévia é descartada e o fluxo normal de sincronização (adotarDoBanco) roda.
   Falha de leitura → nada é entregue (a prévia fica, sem ser descartada: nada indica que esteja errada).
   Janela residual: entre o fim da leitura e a entrega, outra aba ainda pode confirmar uma troca; o que já foi copiado ou
   baixado não é revogável. A prévia só LÊ o progresso: não grava eventos nem toca o FSRS. */
const PR_MSG_NAO_CONFERIDO = 'Não consegui conferir o progresso salvo, então nada foi copiado nem baixado. Tente de novo.';
const PR_MSG_OUTRA_ABA = 'O progresso salvo mudou em outra aba. Esta aba ainda não sincronizou, então o prompt não foi gerado. Recarregue a página para ver o progresso atual.';
/** Lê a revisão salva. Devolve { estado: 'ok' | 'divergiu' | 'leitura', rev }. Sem banco não há revisão salva a conferir. */
async function promptsConferirBanco() {
  if (!BANCO) return { estado: 'ok', rev: REV_CONF };
  let rev = null;
  for (let k = 0; k < 2; k++) {                       // uma gravação desta própria aba pode terminar durante a leitura: lê de novo
    let r;
    try { r = await BANCO.ler([P.banco.PRINCIPAL]); } catch (e) { return { estado: 'leitura', rev: null }; }
    if (!r || !r.ok) return { estado: 'leitura', rev: null };
    const d = r.lidos[P.banco.PRINCIPAL];
    rev = d ? d.rev : 0;
    if (rev === REV_CONF) return { estado: 'ok', rev };
  }
  return { estado: 'divergiu', rev };
}
function promptsDescartarPorMudanca() {
  PR.texto = null; PR.gerada = null; PR.aviso = PR.aviso || PR_MSG_DESATUALIZADO;
  renderPrompts(); anunciar(PR.aviso);
}
/** Devolve o texto da prévia depois de conferido, ou null (com aviso) se não puder ser entregue. */
async function promptsVerificar() {
  const t0 = PR.texto;
  if (t0 === null) return null;
  if (!promptsFresco()) { promptsDescartarPorMudanca(); toast('O prompt estava desatualizado e foi descartado: gere de novo antes de copiar.'); return null; }
  const c = await promptsConferirBanco();
  if (PR.texto !== t0) return null;                   // a prévia mudou durante a conferência (nova geração, opção, descarte): esta ação perdeu o sentido
  if (c.estado === 'leitura') { anunciar(PR_MSG_NAO_CONFERIDO); toast(PR_MSG_NAO_CONFERIDO); return null; }
  if (c.estado === 'divergiu') {
    await adotarDoBanco();                            // fluxo normal: adota o que a outra aba salvou (e descarta a prévia)
    promptsInvalidar();                               // se não pôde adotar (alterações pendentes nesta aba), descarta do mesmo jeito
    toast('O progresso mudou em outra aba: o prompt foi descartado. Gere de novo.');
    return null;
  }
  if (c.rev !== REV_CONF || PR.texto !== t0 || !promptsFresco()) { promptsDescartarPorMudanca(); toast('O prompt estava desatualizado e foi descartado: gere de novo antes de copiar.'); return null; }
  return t0;
}
/** Id opaco da sessão (ADR 0012): só letras e números aleatórios; nada de pessoa, aparelho, evento ou progresso. */
function novoIdSessao() {
  const b = new Uint8Array(12);
  try { crypto.getRandomValues(b); } catch (e) { for (let i = 0; i < 12; i++) b[i] = Math.floor(Math.random() * 256); }
  return P.avaliacoes.idDeBytes(b);
}
async function promptsGerar() {
  promptsLerTema();
  let c = await promptsConferirBanco();
  if (c.estado === 'divergiu') { await adotarDoBanco(); c = await promptsConferirBanco(); }
  if (c.estado === 'leitura') { anunciar(PR_MSG_NAO_CONFERIDO); toast(PR_MSG_NAO_CONFERIDO); return; }
  if (c.estado === 'divergiu') { PR.texto = null; PR.gerada = null; PR.aviso = PR_MSG_OUTRA_ABA; renderPrompts(); anunciar(PR.aviso); return; }
  promptsLerTema();
  const sessaoId = novoIdSessao();                               // sorteado AQUI, fora do motor puro, e guardado com a prévia
  const agora = new Date();
  const r = P.prompts.gerar(ST, DATA, PR.config, agora, { sessaoId });   // síncrono a partir daqui: a revisão conferida é a do estado lido
  PR.texto = r.texto; PR.gerada = { config: { ...PR.config }, sessaoId, dia: today(agora) }; PR.aviso = ''; PR.rev = c.rev; renderPrompts();
  const pv = $('#pr-previa'); if (pv) pv.focus();
  anunciar(`Prompt gerado com ${r.caracteres} caracteres. Leia antes de copiar.`);
}
/** Copia só o texto conferido. A área de transferência é pedida dentro do clique, com o texto como promessa, porque o Safari
    perde a ativação do usuário ao atravessar a leitura assíncrona do banco; se a conferência falha, a promessa é rejeitada e
    nada chega à área de transferência. Sem isso, writeText e, por fim, a caixa de contingência, sempre com o texto conferido. */
async function promptsCopiar(b) {
  if (PR.texto === null) return;
  let entregar, recusar;
  const promessa = new Promise((ok, no) => { entregar = ok; recusar = no; });
  promessa.catch(() => {});
  let escrita = null;
  try {
    if (navigator.clipboard && navigator.clipboard.write && typeof ClipboardItem !== 'undefined') escrita = navigator.clipboard.write([new ClipboardItem({ 'text/plain': promessa })]);
  } catch (e) { escrita = null; }
  if (escrita) escrita.catch(() => {});
  const t = await promptsVerificar();
  if (t === null) { recusar(new Error('prompt não conferido')); return; }
  entregar(new Blob([t], { type: 'text/plain' }));
  if (escrita) {
    try { await Promise.race([escrita, new Promise((_, no) => setTimeout(() => no(new Error('tempo esgotado')), 4000))]); toast('Copiado! Agora é só colar.'); return true; }
    catch (e) { /* cai para writeText e, se preciso, para a caixa de contingência */ }
  }
  return copy(t, b);
}
async function promptsBaixar() {
  const t = await promptsVerificar();
  if (t !== null) { baixar(`palacio-ingles-prompt-${PR.config.modalidade || 'revisao'}-${today()}.txt`, t, 'text/plain;charset=utf-8'); toast('Arquivo baixado.'); }
}
// Só a ação escolhida recebe o texto. Nunca colocar uma prévia em href ou data-*.
async function abrirPrompt(b, texto, privado = false) {
  const servico = b.dataset.servico;
  const nome = { chatgpt:'ChatGPT', claude:'Claude' }[servico];
  if (!nome || !texto) return;
  const gerado = b.dataset.act === 'pr-abrir';
  const url = P.correcao.endereco(servico, texto);
  if (!url) {
    if (!confirm(`O prompt é longo demais para o link. Copiar o texto completo e abrir o ${nome} para você colar?`)) return;
    const copiado = gerado ? await promptsCopiar(b) : await copy(texto,b);
    if (!copiado) return;
    window.open(servico === 'claude' ? 'https://claude.ai/new' : 'https://chatgpt.com/', '_blank', 'noopener,noreferrer');
    return;
  }
  if (privado && !confirm(`Enviar este prompt ao ${nome}? O texto vai no endereço, pode ficar no histórico do navegador e pode ser enviado automaticamente pelo site. Se preferir, cancele e copie manualmente.`)) return;
  if (gerado && (await promptsVerificar() !== texto || !b.isConnected)) return;
  window.open(url, '_blank', 'noopener,noreferrer');
}

function atalhosPrompt(tipo, id, titulo) {
  const dados = tipo === 'super' ? `data-dia="${id}"` : `data-id="${id}"`;
  return `<h4>${esc(titulo)}</h4><div class="row">
    ${P.promptsTela.destinos('open-'+tipo, 'Enviar para', dados)}
    <button class="btn ghost" data-act="copy-${tipo}" ${dados}>Copiar prompt</button></div>`;
}

function promptsAcao(act, b) {
  if (act === 'pr-gerar') promptsGerar();
  else if (act === 'pr-abrir') abrirPrompt(b, PR.texto, true);
  else if (act === 'pr-copiar') promptsCopiar(b);
  else if (act === 'pr-baixar') promptsBaixar();
}

/* ---------- conversar com a IA (ADR 0045) ----------
   O prompt sai do mesmo motor da seção Prompts. O tempo é uma estimativa do site: soma quando a pessoa diz que terminou ou importa a avaliação. */
const CI = { texto: null, chave: '', estilo: 'livre', palavras: [] };
function conversaIaTexto() {
  const n = P.conversaIa.degrau(ST), min = P.conversaIa.tempoDaSessao(ST, today());
  const estilo = P.prompts.estilos.find(x => x.id === CI.estilo);
  const palavras = CI.palavras.filter(k => Object.hasOwn(P.vocabulario.itens(ST), k));
  const contexto = estilo.contexto || PR.config.contexto || P.sessao.PADRAO.contexto;
  const chave = JSON.stringify([today(), EPOCA, min, n, doneCount(), Object.keys(ST.conectada?.feitas || {}).length, estilo.id, contexto, palavras]);
  if (CI.chave !== chave) {
    const config = { ...P.sessao.PADRAO, modalidade: 'conversacao', foco: estilo.id === 'erros' ? 'dificuldade' : 'auto',
      duracao: min, contexto, idioma: estilo.id === 'ingles' ? 'en' : 'misto', nivel: n ? 'adequado' : 'mais_facil', retorno: true };
    CI.texto = P.prompts.gerar(ST, DATA, config, new Date(), { sessaoId: novoIdSessao(), estilo: estilo.id, palavras }).texto;
    CI.chave = chave;
  }
  return CI.texto;
}
/** Conta a conversa de hoje no plano, se a opção estiver marcada. Devolve os minutos somados. */
function conversaIaFeita() {
  if (GRAVAR_BLOQUEADO) return 0;
  const min = P.conversaIa.registrar(ST, today());
  if (min) { CI.chave = ''; save(); renderMeta(); }
  return min;
}
function renderConversaIa() {
  const C = P.conversaIa, ligada = C.ligada(ST), feita = C.feitaEm(ST, today()), min = C.tempoDaSessao(ST, today());
  const topo = `<section class="band hero"><div class="wrap ci"><h1 id="ci-t" tabindex="-1">Conversar com a IA</h1>`;
  if (feita && ligada) {
    app.innerHTML = `${topo}<p class="lead">Conversa de hoje feita. Ela já entrou no seu plano.</p>
      <div class="panel"><h2>Traga a avaliação</h2><p>Copie a última resposta da IA e cole aqui. Os erros mostram qual aula reforçar e ajudam a escolher o assunto da próxima conversa. É opcional.</p>
      <label for="ci-texto" class="sr-only">Resposta da IA com a avaliação</label><textarea id="ci-texto" class="wide" rows="6" spellcheck="false" autocomplete="off" placeholder="Cole a resposta da IA"></textarea>
      <div class="row"><button class="btn honey" data-act="ci-avaliar">Conferir a avaliação</button><a class="btn ghost" href="#plano">Ver meu plano</a></div></div></div></section>`;
    return;
  }
  const sugestoes = P.vocabulario.livre(ST, 8);
  CI.palavras = sugestoes.filter(k => CI.palavras.includes(k));
  conversaIaTexto();
  app.innerHTML = `${topo}<p class="lead">Use o que você estudou em uma conversa de verdade, no ChatGPT ou no Claude. ${ligada ? `Conta ${min} minutos no seu plano de hoje.` : `Reserve uns ${min} minutos.`}</p>
    <ol class="ci-passos">
      <li class="panel"><h2>Clique no ChatGPT ou no Claude para começar</h2><p>A conversa acontece lá, em tempo real. O pedido já vai pronto, com as suas aulas e os seus erros recentes. Se ele não for enviado sozinho, toque em enviar.</p>
        <div id="ci-opcoes">
          <label class="pfield">Estilo de conversa <select id="ci-estilo">${P.prompts.estilos.map(x => `<option value="${x.id}"${CI.estilo === x.id ? ' selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></label>
          ${sugestoes.length ? `<fieldset><legend>Praticar palavras salvas (opcional)</legend><div class="row">${sugestoes.map(k => `<label><input type="checkbox" value="${esc(k)}"${CI.palavras.includes(k) ? ' checked' : ''}> ${esc(k)}</label>`).join('')}</div></fieldset>` : ''}
        </div>
        <div class="row">${P.promptsTela.destinos('ci-abrir', 'Abrir no')}<button class="btn ghost" data-act="ci-copiar">Copiar o pedido</button></div>
        <details><summary>Ver o pedido</summary><textarea class="wide" readonly rows="10" aria-label="Pedido para a IA">${esc(CI.texto)}</textarea></details></li>
      <li class="panel"><h2>Responda e siga conversando</h2><p>A IA pergunta, você responde em inglês, e ela continua até o fim. Pode ser digitando ou pelo modo de voz do aplicativo. Quando acabar, ela manda um resumo e um bloco com a avaliação: copie essa resposta.</p></li>
      <li class="panel"><h2>Volte aqui</h2>${ligada ? `<p>Toque em Terminei para somar os ${min} minutos no seu dia.</p><button class="btn honey" data-act="ci-fim">Terminei a conversa</button>`
        : `<p>A conversa com IA está desligada no seu plano, então o tempo dela não é contado.</p><div class="row"><a class="btn" href="#plano">Abrir meu plano</a><a class="btn ghost" href="#avaliacoes">Importar a avaliação</a></div>`}</li>
    </ol></div></section>`;
  $('#ci-opcoes').onchange = () => {
    CI.estilo = $('#ci-estilo').value;
    CI.palavras = [...document.querySelectorAll('#ci-opcoes input:checked')].map(el => el.value);
    $('.ci-passos textarea').value = conversaIaTexto();
    anunciar('Pedido atualizado.');
  };
}
function conversaIaAcao(act, b) {
  if (act === 'ci-abrir') abrirPrompt(b, conversaIaTexto(), true);
  else if (act === 'ci-copiar') copy(conversaIaTexto(), b);
  else if (act === 'ci-fim') {
    const min = conversaIaFeita(); renderConversaIa(); avFocar('#ci-t');
    if (min) { toast(`${min} minutos somados no plano de hoje.`); anunciar(`${min} minutos somados no plano de hoje.`); }
  } else if (act === 'ci-avaliar') {
    const t = $('#ci-texto').value; if (!t.trim()) { avFocar('#ci-texto'); return toast('Cole a resposta da IA primeiro.'); }
    AV.texto = t.slice(0, P.avaliacoes.LIMITES.entrada + 1); AV.arquivo = ''; avConferir(); location.hash = 'avaliacoes';
  }
}

/* ---------- Avaliações de IA (F3, ADR 0012) ----------
   Fluxo: entrada (texto colado ou arquivo) → validação → prévia → confirmação explícita → gravação.
   O conteúdo é externo e não confiável: só vira texto na tela (esc) e nunca é executado nem seguido como instrução.
   Gravar e excluir usam BANCO.atualizar: a transação lê o que está salvo, decide (nova, duplicada, conflito, limite) sobre
   ESSE estado e só então grava, com a mesma checagem de revisão das demais gravações. Duas abas que confirmam a mesma
   avaliação nunca contam as duas: a segunda encontra a revisão já avançada ou a avaliação já salva. Nada aqui toca em
   eventos nativos, cartões ou histórico do FSRS. */
const AV = { texto: '', arquivo: '', previa: null, erroEntrada: null, detalhe: null, excluindo: null, mensagem: null, ocupado: false };
// Qualquer nova entrada invalida leituras de arquivo ainda em voo.
let leituraAV = 0;
const AV_ARQUIVO_MAX = 120000;
function avMensagem(tipo, texto) { AV.mensagem = { tipo, texto }; }
function avConferir() {
  AV.mensagem = null; AV.previa = null; AV.erroEntrada = null;
  const ex = P.avaliacoes.extrairJson(AV.texto);
  if (!ex.ok) { AV.erroEntrada = ex.erro; return; }
  const v = P.avaliacoes.validar(ex.valor, { curso: DATA, agora: agoraIso() });
  AV.previa = v.ok ? { ok: true, dados: v.dados, totais: v.totais, totaisDeclarados: v.totaisDeclarados, avisos: v.avisos, origem: ex.origem } : { ok: false, erros: v.erros };
}
function montarRetomada(registro) {
  const erros = registro.dados.exercicios.filter(e => e.resultado === 'erro');
  if (!erros.length) return;
  const box = document.createElement('details');
  box.id = 'ai-retomar';
  box.innerHTML = `<summary>Treinar estes erros</summary>
    <p>Escolha o que quer praticar. Confira as respostas e remova dados pessoais na prévia antes de compartilhar.</p>
    ${erros.map((e,i) => `<label class="av-alvo"><input type="checkbox" value="${i}"><span>Exercício ${esc(e.ordem)} · Aula ${esc(e.aula)}<br>${esc(e.habilidade || e.explicacao || e.evidencia || e.resposta || e.tipo || 'Revisar a aula')}</span></label>`).join('')}
    <div class="row"><label class="pfield">Duração <select><option value="5">5 min</option><option value="10" selected>10 min</option><option value="15">15 min</option></select></label>
      <button class="btn honey" id="ai-preparar">Preparar treino</button></div>
    <p role="status" id="ai-recado"></p>
    <div id="ai-pedido" hidden><label>Prévia editável<textarea class="wide" rows="8"></textarea></label>
      <div class="row">${P.promptsTela.destinos('ai-abrir-treino')}<button class="btn ghost" data-act="ai-copiar-treino">Copiar prompt</button></div>
      <p class="small muted">Ao terminar, importe o novo relatório nesta tela. Você pode comparar as duas sessões em Progresso.</p>
    </div>`;
  $('#ai-detalhe h3').after(box);
  const pedido = $('#ai-pedido'), recado = $('#ai-recado'), campo = $('textarea', pedido);
  box.onchange = e => {
    if (e.target === campo) return;
    pedido.hidden = true;
    campo.value = recado.textContent = '';
  };
  $('#ai-preparar').onclick = () => {
    const alvos = [...box.querySelectorAll('input:checked')].map(el => erros[+el.value]);
    campo.value = P.prompts.retomar(alvos, novoIdSessao(), +$('select', box).value);
    pedido.hidden = !campo.value;
    recado.textContent = !alvos.length ? 'Escolha ao menos um erro.' : !campo.value ? 'O pedido ficou longo demais. Selecione menos erros.' : '';
    if (campo.value) campo.focus();
  };
}

function renderAvaliacoes() {
  let previa = null;
  if (AV.previa) {
    previa = AV.previa;
    if (previa.ok) previa = { ...previa, status: P.avaliacoes.incorporar(ST, previa, agoraIso()).resultado };
  }
  const historico = P.avaliacoes.listar(ST).reverse();
  if (AV.detalhe && !historico.some(r => r.id === AV.detalhe)) AV.detalhe = null;
  if (AV.excluindo && !historico.some(r => r.id === AV.excluindo)) AV.excluindo = null;
  app.innerHTML = P.avaliacoesTela.html({
    historico, max: P.avaliacoes.LIMITES.sessoesGuardadas, texto: AV.texto, arquivo: AV.arquivo, previa, erroEntrada: AV.erroEntrada,
    detalhe: historico.find(r => r.id === AV.detalhe) || null, excluindo: historico.find(r => r.id === AV.excluindo) || null,
    mensagem: AV.mensagem, titulos: new Map(LESSONS.map(l => [l.id, l.titulo])), ocupado: AV.ocupado,
  });
  if (AV.detalhe) montarRetomada(historico.find(r => r.id === AV.detalhe));
  $('#av-progresso').onclick = () => { painel.fonte = 'ia'; painel.dias = 0; painel.escolha = [1, 0]; };
}
function avFocar(sel) { const el = $(sel); if (el) el.focus(); }
function avRedesenhar(foco) {
  if (location.hash === '#avaliacoes') { renderAvaliacoes(); if (foco) avFocar(foco); }
  const m = AV.mensagem; if (m) anunciar(m.texto);
}
/** Passo comum de importar e excluir: descarrega o que esta aba ainda não gravou, aplica na transação e atualiza só `avaliacoes`. */
async function avGravar(aplicar, rotuloFalha) {
  if (!BANCO) { avMensagem('erro', 'O armazenamento deste navegador não está disponível, então nada foi alterado.'); return null; }
  if (GRAVAR_BLOQUEADO) { avMensagem('erro', GRAVAR_BLOQUEADO === 'conflito' ? 'Outra aba salvou antes desta: recarregue a página. Nada foi alterado.' : 'Modo de recuperação: esta página não altera o progresso. Nada foi alterado.'); return null; }
  if (SUJO || AGENDADA) {
    if (!(await gravarAgora())) { avMensagem('erro', `Não consegui salvar o seu progresso pendente, então ${rotuloFalha}. Veja o aviso no topo.`); return null; }
  }
  // Instalação limpa (nada salvo ainda): a inicialização vira parte desta MESMA transação (revisão 0 → 1), partindo do estado
  // vazio desta aba. Sem alterações pendentes aqui (foram descarregadas acima), `ST` é exatamente o que se gravaria.
  const r = await BANCO.atualizar(REV_CONF, salvo => {
    const x = aplicar(salvo);
    if (x.estado !== salvo) { const p = P.estado.validarCompleto(x.estado); if (p.length) throw new Error(`o progresso resultante teria problemas (${p[0]})`); }
    return x;
  }, JSON.parse(JSON.stringify(ST)));
  if (!r.ok) {
    if (r.motivo === 'conflito') { await adotarDoBanco(); avMensagem('aviso', 'O progresso mudou em outra aba. Esta aba foi atualizada e nada foi alterado: confira a prévia de novo e confirme outra vez.'); }
    else avMensagem('erro', `${MSG_GRAVAR[r.motivo] || MSG_GRAVAR.erro} ${rotuloFalha[0].toUpperCase()}${rotuloFalha.slice(1)}.`);
    return null;
  }
  const res = r.resultado;
  if (res.gravou) {
    // Só avança. `adotarDoBanco` não passa pela fila: se uma revisão MAIS NOVA (outra aba gravou depois) já foi adotada antes
    // desta continuação rodar, o estado em memória já vem do banco e já inclui esta gravação; aplicar `res` agora faria a
    // revisão regredir (a próxima gravação daria conflito) e ressuscitaria avaliações apagadas por essa outra aba.
    if (confirmarRevisao(res.rev)) {
      ST.avaliacoes = res.estado.avaliacoes;                   // só esta coleção muda; o resto de ST (inclusive mudanças ainda não salvas) fica como está
      promptsInvalidar();
    }
    if (CANAL) CANAL.postMessage({ rev: res.rev, autor: BANCO.id });
  }
  return res;
}
function avImportar() {
  // O clique autoriza apenas a prévia exibida neste progresso.
  const pv = AV.previa, epoca = EPOCA;
  return enfileirar(async () => {
    if (pv !== AV.previa || epoca !== EPOCA) return false;
    if (!pv || !pv.ok || AV.ocupado) return false;
    AV.ocupado = true;
    try {
      const res = await avGravar(salvo => P.avaliacoes.incorporar(salvo, pv, agoraIso()), 'nada foi importado');
      if (!res) return false;
      if (res.resultado === 'nova') {
        avMensagem('ok', 'Avaliação importada como relato externo, não verificado. Nenhuma revisão espaçada foi criada ou alterada e o seu progresso de estudo não mudou.');
        if (pv.dados.modalidade === 'conversacao' && pv.dados.exercicios.length) { const min = conversaIaFeita(); if (min) AV.mensagem.texto += ` A conversa entrou no plano de hoje: ${min} minutos estimados.`; }
        if (pv === AV.previa) { AV.previa = null; AV.texto = ''; AV.arquivo = ''; AV.erroEntrada = null; }
      } else if (res.resultado === 'duplicada') { avMensagem('aviso', 'Esta avaliação já estava importada, com o mesmo conteúdo. Nada mudou e nada foi contado de novo.'); if (pv === AV.previa) AV.previa = null; }
      else if (res.resultado === 'conflito') avMensagem('erro', 'Já existe uma avaliação com este id e conteúdo diferente. Nada foi alterado. Exclua a anterior no histórico se quiser importar esta.');
      else avMensagem('erro', `Limite de ${P.avaliacoes.LIMITES.sessoesGuardadas} avaliações guardadas atingido. Exclua alguma para importar outra. Nada foi alterado.`);
      return res.resultado === 'nova';
    } finally { AV.ocupado = false; avRedesenhar('#ai-msg'); }
  });
}
function avExcluir(id) {
  return enfileirar(async () => {
    try {
      const res = await avGravar(salvo => P.avaliacoes.excluir(salvo, id), 'nada foi excluído');
      if (!res) return false;
      AV.excluindo = null; if (AV.detalhe === id) AV.detalhe = null;
      avMensagem(res.resultado === 'excluida' ? 'ok' : 'aviso', res.resultado === 'excluida' ? 'Avaliação excluída. Ela deixa de influenciar os próximos prompts; o seu progresso de estudo não foi tocado.' : 'Essa avaliação já não estava no histórico.');
      return res.resultado === 'excluida';
    } finally { avRedesenhar('#ai-msg'); }
  });
}
async function avLerArquivo(arq) {
  const leitura = ++leituraAV;
  AV.mensagem = null; AV.previa = null; AV.erroEntrada = null;
  if (!arq) return;
  AV.texto = ''; AV.arquivo = arq.name.slice(0, 80);
  avRedesenhar();
  if (arq.size > AV_ARQUIVO_MAX) { AV.erroEntrada = `O arquivo tem ${arq.size} bytes; o limite é ${AV_ARQUIVO_MAX}. Uma avaliação não precisa de tanto.`; avRedesenhar('#ai-previa'); return; }
  let t;
  try { t = await arq.text(); } catch (e) {
    if (leitura !== leituraAV) return;
    AV.erroEntrada = 'Não consegui ler o arquivo.';
    avRedesenhar('#ai-previa');
    return;
  }
  if (leitura !== leituraAV) return;
  AV.texto = t.slice(0, P.avaliacoes.LIMITES.entrada + 1);
  avConferir(); avRedesenhar('#ai-previa');
}
function avaliacoesAcao(act, b) {
  if (act === 'ai-abrir-treino' || act === 'ai-copiar-treino') {
    const texto = $('#ai-pedido textarea')?.value.trim();
    if (!texto) return toast('Prepare o pedido antes de compartilhar.');
    return act === 'ai-abrir-treino' ? abrirPrompt(b, texto, true) : copy(texto, b);
  }
  if (['ai-limpar', 'ai-cancelar', 'ai-conferir'].includes(act)) leituraAV++;
  if (act === 'ai-conferir') { avConferir(); avRedesenhar('#ai-previa'); }
  else if (act === 'ai-confirmar') avImportar();
  else if (act === 'ai-cancelar') { AV.previa = null; AV.erroEntrada = null; avMensagem('aviso', 'Importação cancelada. Nada foi guardado.'); avRedesenhar('#ai-texto'); }
  else if (act === 'ai-limpar') { AV.texto = ''; AV.arquivo = ''; AV.previa = null; AV.erroEntrada = null; AV.mensagem = null; avRedesenhar('#ai-texto'); }
  else if (act === 'ai-ver') { AV.detalhe = b.dataset.id; AV.excluindo = null; avRedesenhar('#ai-detalhe'); }
  else if (act === 'ai-fechar') { AV.detalhe = null; avRedesenhar('#ai-hist-t'); }
  else if (act === 'ai-excluir') { AV.excluindo = b.dataset.id; AV.mensagem = null; avRedesenhar('#ai-excluir-painel'); }
  else if (act === 'ai-excluir-nao') { AV.excluindo = null; avRedesenhar('#ai-hist-t'); }
  else if (act === 'ai-excluir-ok') avExcluir(b.dataset.id);
}
document.addEventListener('input', ev => {
  if (!ev.target || ev.target.id !== 'ai-texto') return;
  leituraAV++;
  if (AV.arquivo) {
    AV.arquivo = '';
    $('#ai-nome-arquivo').textContent = '';
  }
  AV.texto = ev.target.value;
  // editar o texto invalida a prévia: o que se confirma é sempre o que foi conferido, nunca um texto diferente do que está na caixa
  if (AV.previa || AV.erroEntrada) { AV.previa = null; AV.erroEntrada = null; const pv = $('#ai-previa'); if (pv) pv.remove(); }
});
document.addEventListener('change', ev => { if (ev.target && ev.target.id === 'ai-arquivo') { const f = ev.target.files && ev.target.files[0]; avLerArquivo(f); } });

/* ---------- sala do palácio ---------- */
/* O desenho fica em assets/core/sala.js; aqui só se monta o modelo com o progresso do aluno (ADR 0032). */
let SIMBOLOS = {};
const simbolosDe = l => { const s = ST.aulas[l.id]; return s && s.simbolos && s.simbolos.length ? s.simbolos : (SIMBOLOS[l.id] || []); };
const forcaDe = (id, agora = new Date()) => P.forca.de(ST.fsrs.cartoes[id], agora);
let PINTAR = null;            // aula recém-concluída: o móvel dela é pintado na próxima vez que o cômodo aparecer
function roomSVG(dia) {
  const env = envOfDay(dia), ls = dayLessons(dia), nx = nextLesson(), agora = new Date();
  const pontos = [1, 2, 3, 4, 5].map(n => {
    const l = ls.find(x => x.ponto === n), local = env.locais[n - 1];
    if (!l) return { n, local, aula: null };
    const f = done(l.id) ? forcaDe(l.id, agora) : null;
    // aula concluída sem cartão (progresso muito antigo) aparece como firme: não há agenda para dizer outra coisa
    return { n, local, aula: { id: l.id, titulo: l.titulo }, feita: !!f, proxima: !f && !!nx && nx.id === l.id, nivel: f ? (f.nivel === 'vazia' ? 'firme' : f.nivel) : '', nivelNome: f ? P.forca.NOME[f.nivel === 'vazia' ? 'firme' : f.nivel] : '', brilho: f ? f.brilho || .8 : 0, simbolos: simbolosDe(l) };
  });
  const pintar = PINTAR != null ? (ls.find(l => l.id === PINTAR) || {}).ponto || 0 : 0;
  if (pintar) PINTAR = null;
  return P.sala.diaSVG({ env, dia, pontos, pintar });
}

/* ---------- topo ---------- */
const FLAME = '<svg width="15" height="17" viewBox="0 0 24 27" aria-hidden="true"><path d="M13 1c1 5 8 8 8 15a9 9 0 0 1-18 0c0-4 2-6 4-8 0 3 1 4 3 5 1-4 0-8 3-12z" fill="currentColor"/></svg>';
/** A página toda toma a cor do ambiente: o do dia ou da aula aberta; nas outras telas, o do dia atual. */
function vestir(h) {
  const m = /^(dia|aula|sombra)-(\d+)/.exec(h), n = m && +m[2];
  const env = (m && (m[1] === 'dia' ? DATA.ambientes.length && LESSONS.some(l => l.dia === n) && envOfDay(n) : BYID.has(n) && envOf(BYID.get(n)))) || envOfDay(currentDay());
  document.documentElement.style.setProperty('--amb', env.parede); document.documentElement.style.setProperty('--amb-chao', env.chao);
}
function renderMeta() {
  vestir(location.hash.replace('#', ''));
  const d = currentDay(), env = envOfDay(d), feitas = dayLessons(d).filter(l => done(l.id)).length;
  const seq = streak(), dias = seq === 1 ? 'dia' : 'dias';
  $('#meta').innerHTML = `<span class="geral" title="${esc(env.nome)}">Dia <b>${d}</b>/${DAYS}</span><span title="Aulas concluídas hoje">Hoje <b>${feitas}/${dayLessons(d).length}</b></span><span class="geral" title="Aulas concluídas no curso">Total <b>${doneCount()}/${DATA.total}</b></span><span class="seq" title="Sequência: ${seq} ${dias}">${FLAME}<span class="sr-only">Sequência: </span><b>${seq}</b><span class="sr-only"> ${dias}</span></span>`;
  const h = location.hash.replace('#', '') || (ST.plano ? 'plano' : 'palacio');
  const secao = /^((dia|aula)-|estudo-fim)/.test(h) ? 'palacio' : /^(revisar|ditado|treino|passeio|palavras)/.test(h) ? 'revisao' : /^(falar|sombra|conversar|conectada)/.test(h) ? 'falar' : h;
  // celular: Palavras tem aba própria e o que não cabe na barra fica em Mais
  const aba = /^palavras/.test(h) ? 'palavras' : /^(plano|prompts|avaliacoes|nivelamento)$/.test(h) ? 'mais' : secao;
  const devidas = RV().resumo(ST, new Date(), aulaExiste).disponiveis + P.vocabulario.resumo(ST, new Date()).disponiveis;
  document.querySelectorAll('[data-selo]').forEach(x => { x.hidden = !devidas; x.textContent = devidas > 99 ? '99+' : devidas || ''; x.title = 'Para revisar agora'; });
  document.querySelectorAll('[data-nav]').forEach(a => {
    const ativa = a.dataset.nav === (a.closest('.abas') ? aba : secao);
    a.classList.toggle('on', ativa);
    if (ativa) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    if (ativa) { const nav = a.parentElement; if (nav.scrollWidth > nav.clientWidth) nav.scrollLeft = a.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2; }   // celular: o menu rola até a seção atual
  });
  ESTUDAR.atualizar();
}
function contextoPlano(p, agora) {
  const A = P.plano, chave = A.data(agora);
  const m = P.aprendizagem.analisar(ST,DATA,agora,30);
  const foco = P.aprendizagem.recomendar(m.habilidades, trPendentes());
  const aberto = foco ? getEx(foco.refs[0]).src.id : m.habilidades.find(h=>h.abertas)?.retomar;
  const alvo = aberto || m.aulas.find(a=>a.ia.erros)?.id;
  const sinais = { semanal:P.inicio.reserva(ST,chave), revisoes:m.resumo.disponiveis, parcial:ST.revisaoAtual ? A.dia(p,chave).revisao : 0, alvo, externo:!aberto, concluidas:m.concluidas,
    conectada:P.conectada.paraPlano(ST,DATA,p.config.velocidade,chave),
    conversa:{ min:P.conversaIa.minutos(ST), feita:P.conversaIa.feitaEm(ST,chave) } };
  const calcular = (plano,sim) => A.montar(plano,percurso(),ST.aulas,P.duracoes.segundos,agora,sinais,sim);
  return { sinais, calcular };
}
/** O dia de hoje no plano, para o Estudar agora (ADR 0044): minutos, previsão de término e a previsão se hoje passar em branco. */
function resumoPlano(agora = new Date()) {
  const p = ST.plano, A = P.plano; if (!p) return null;
  const { calcular } = contextoPlano(p, agora), r = calcular(p), d = r.semana[0], chave = A.data(agora);
  if (!r.carga) return null;
  const semHoje = d.meta > d.usado ? calcular({ ...p, hoje: { ...A.dia(p, chave), meta: d.usado } }).fim : null;
  // dias de estudo inteiros sem nenhum minuto desde a última vez
  let faltou = 0;
  for (const x = new Date(p.hoje.data + 'T12:00'); faltou < 999;) { x.setDate(x.getDate() + 1); if (A.data(x) >= chave) break; if (p.config.dias[x.getDay()]) faltou++; }
  return { meta: d.meta, usado: d.usado, bloco: p.config.bloco, pausa: p.config.pausa, fim: r.fim, fimSemHoje: semHoje, faltou };
}
function checkinsHTML() {
  const now = new Date(), mins = now.getHours() * 60 + now.getMinutes();
  if (ST.plano) {
    const { calcular } = contextoPlano(ST.plano, now);
    const hoje = calcular(ST.plano).semana[0];
    return P.planoTela.resumoDia(hoje, mins);
  }
  return '';
}

/* ---------- palácio (dia) ---------- */
const INICIO = P.criarInicio({ app, estado: () => ST, esc, save, today, copy, abrirPrompt, baixar });
function renderPalace(dia) {
  const atividade = atividades();
  const env = envOfDay(dia), ls = dayLessons(dia), feitas = ls.filter(l => done(l.id)).length, nx = nextLesson();
  const prox = ls.find(l => !done(l.id)), nova = !doneCount();
  const sem = ls[0].semana, semDays = [...new Set(LESSONS.filter(l => l.semana === sem).map(l => l.dia))];
  const pctTotal = Math.round(doneCount() / DATA.total * 1000) / 10;
  const desbotando = ls.filter(l => done(l.id) && forcaDe(l.id).nivel === 'apagando').length;
  const titulo = feitas === ls.length ? (desbotando ? (desbotando === 1 ? 'Um móvel está desbotando' : `${desbotando} móveis estão desbotando`) : 'Cômodo pintado') : feitas ? 'Continue o passeio pelo cômodo' : 'Entre e percorra os 5 pontos';
  const lead = nova ? 'O cômodo começa a lápis. Cada aula que você conclui pinta um móvel e deixa nele as imagens que ajudam a lembrar.'
    : desbotando ? 'A cor some quando a memória enfraquece. Revise para pintar de novo.'
    : `Foco da semana: ${env.foco}.`;
  app.innerHTML = `
  <section class="band hero casa"><div class="wrap hero-grid">
    <div class="casa-topo">
      <div class="kicker">Semana ${sem} · ${esc(env.nome)} · Dia ${dia}</div>
      <h1>${titulo}</h1>
      <p class="lead">${esc(lead)}</p>
    </div>
    <div class="casa-sala" id="sala">${roomSVG(dia)}
      <div class="casa-pe">
      <div class="row">${prox ? `<a class="btn ghost" href="#aula-${prox.id}">${feitas ? 'Continuar' : 'Começar'}: ponto ${prox.ponto}</a>` : desbotando ? `<a class="btn ghost" href="#revisar">Revisar agora</a>` : nx ? `<a class="btn ghost" href="#dia-${nx.dia}">Ir para o Dia ${nx.dia}</a>` : `<a class="btn honey" href="#revisao">Revisar o palácio</a>`}
        ${feitas ? `<a class="btn ghost" href="#passeio-dia-${dia}">Passear</a>` : nova ? '<a class="btn ghost" href="#nivelamento">Já sei um pouco</a>' : ''}</div>
      <p class="legenda-sala small" aria-hidden="true"><span class="lg firme">firme</span><span class="lg forte">bem guardada</span><span class="lg apagando">desbotando</span></p>
      <div class="dias-nav">${dia > 1 ? `<a href="#dia-${dia - 1}">← Dia ${dia - 1}</a>` : '<span></span>'}${dia < DAYS ? `<a href="#dia-${dia + 1}">Dia ${dia + 1} →</a>` : ''}</div></div></div>
    <div class="casa-acoes">
      ${!nova || ST.revisaoAtual || ST.estudo || ST.videos[nx?.id]?.t || ST.aulas[nx?.id]?.viu ? INICIO.resumo(atividade, nx) : ''}
      <div class="daybar" role="progressbar" aria-label="Aulas do dia" aria-valuemin="0" aria-valuemax="${ls.length}" aria-valuenow="${feitas}"><i style="transform:scaleX(${feitas / ls.length})"></i></div>
      <div class="daynums"><span>${feitas} de ${ls.length} aulas do dia</span><span>${pctTotal.toLocaleString('pt-BR')}% das ${DATA.total}</span></div>
    </div>
  </div></section>
  <section class="band"><div class="wrap">
    <section class="panel hoje-sessao" aria-label="Estudo de hoje">
      ${ESTUDAR.inicioHTML(true)}
      ${ST.plano ? `<details open class="hoje-agenda"><summary>Horários de hoje</summary>${checkinsHTML()}</details>` : ''}
    </section>
    ${INICIO.inicio()}
    ${hojeHTML(atividade)}
    <div class="ac-topo"><h2>As aulas do Dia ${dia}</h2><a class="btn ghost" href="#acervo">Buscar no acervo</a></div>
    <div class="lessons">${ls.map(l => { const s = S(l.id), d = done(l.id); return `
      <a class="lcard${d ? ' done' : ''}" href="#aula-${l.id}">
        ${P.sala.miniSVG(env, d ? forcaDe(l.id).brilho || .8 : 0, l.ponto)}
        <span class="n"><span class="badge">${d ? '✓' : l.ponto}</span>${esc(l.movel)}</span>
        <h3>${esc(l.titulo)}</h3>
        <span class="lsimb${d ? '' : ' fraco'}" aria-hidden="true">${simbolosDe(l).map(esc).join(' ')}</span>
        <span class="status">Aula ${l.id} · ${d ? P.forca.NOME[forcaDe(l.id).nivel === 'vazia' ? 'firme' : forcaDe(l.id).nivel] : s.viu ? 'em andamento' : 'pendente'}</span>
      </a>`; }).join('')}</div>${conectadaDoDia(ls)}
    <h2 style="margin-top:28px">Semana ${sem}</h2>
    <div class="days">${semDays.map(d => { const dl = dayLessons(d), f = dl.filter(l => done(l.id)).length; return `<a href="#dia-${d}" class="dchip${d === dia ? ' on' : ''}${f === dl.length ? ' full' : ''}"><b>Dia ${d}</b><span>${f}/${dl.length}</span></a>`; }).join('')}</div>
    <h2 style="margin-top:28px">Os 8 ambientes do palácio</h2>
    <div class="envs">${DATA.ambientes.map(a => { const al = LESSONS.filter(l => l.semana === a.n), f = al.filter(l => done(l.id)).length; const d0 = al.length ? al[0].dia : 1; return `<a href="#dia-${d0}" class="env${a.n === sem ? ' on' : ''}" style="${P.sala.cores(a)}">${P.sala.miniSVG(a, f ? Math.max(.25, f / al.length) : 0)}<b>${a.n}. ${esc(a.nome)}</b><span class="muted small">Dias ${al.length ? al[0].dia + '–' + al[al.length - 1].dia : '—'} · ${f}/${al.length}</span><i style="width:${al.length ? f / al.length * 100 : 0}%"></i></a>`; }).join('')}</div>
    <div class="cols2" style="margin-top:22px">
      <div class="panel"><h3>Como cada aula funciona</h3>
        <p><b>1. Assistir:</b> o vídeo e a cena do palácio lado a lado.</p>
        <p><b>2. Praticar:</b> 10 exercícios, 6 da aula e 4 de revisão. O que você errar volta no fim da rodada.</p>
        <p><b>3. Sua frase:</b> verifique a estrutura no app ou peça uma análise aprofundada à IA.</p>
        <p><b>4. Falar:</b> ouça os exemplos, repita no microfone e veja o que bateu.</p></div>
      <div class="panel"><h3>Seus prompts</h3>
        ${atalhosPrompt('super',dia,'Super Prompt 3.0')}
        ${prox ? atalhosPrompt('mentor',prox.id,'Mentor de Áudio · ponto '+prox.ponto) : ''}
      </div>
    </div>
  </div></section>`;
  INICIO.ligar();
  ESTUDAR.preparar();
}

/* ---------- fila de exercícios ---------- */
function poolOf(l) { return l.exercicios.map(e => e.id); }
function pzPool(l) { return (l.paradas || []).map(p => p.id); }
function buildQueue(l) {
  const own = poolOf(l).slice(0, NUCLEO);
  const prev = LESSONS.filter(x => x.id < l.id);
  const review = [];
  if (prev.length) {
    const recent = prev.slice(-15), seed = hash('rev' + l.id);
    const alvo = recent[seed % recent.length]; review.push(`C:${alvo.id}`);
    const cand = prev.flatMap(x => [...poolOf(x).slice(0, NUCLEO), ...pzPool(x)]);
    const wrong = cand.filter(r => (ST.erros[r] || 0) > 0).sort((a, b) => ST.erros[b] - ST.erros[a]);
    const rec = recent.flatMap(x => poolOf(x).slice(0, NUCLEO)).filter(r => !wrong.includes(r));
    const shuffled = perm(rec.length, seed).map(i => rec[i]);
    review.push(...[...wrong, ...shuffled].slice(0, REVISAO - 1));
  }
  // perguntas das paradas: as que você errou ou pulou no vídeo voltam primeiro (2 por aula, no lugar de 2 revisões)
  const ap = S(l.id).apostasId || {};   // apostas ligadas ao ID da pausa (sobrevive a reordenação)
  const pzq = pzPool(l).map((r, i) => [r, ap[r] === l.paradas[i].resposta ? 1 : 0]).sort((a, b) => a[1] - b[1]).map(x => x[0]).slice(0, 2);
  if (pzq.length) review.splice(pzq.length > 1 ? 2 : 3);
  const extras = poolOf(l).slice(NUCLEO).slice(0, Math.max(0, META_EX - own.length - review.length - pzq.length));
  const q = pzq.length
    ? [own[0], pzq[0], own[1], own[2], review[0], own[3], own[4], pzq[1] || review[2], own[5], review[1], ...extras]
    : [own[0], own[1], own[2], review[0], own[3], own[4], review[1], own[5], review[2], review[3], ...extras];
  return q.filter(Boolean);
}
/* Resolve uma referência de questão. Referência desconhecida (questão removida, aula que não
   existe, posição antiga sem correspondente) devolve null: o histórico dela continua guardado,
   mas ela sai das filas ativas (auditoria A5). */
function getEx(ref) {
  if (typeof ref !== 'string') return null;
  if (ref.startsWith('C:')) {
    const alvo = BYID.get(+ref.slice(2)); if (!alvo) return null;
    const dl = LESSONS.filter(x => x.semana === alvo.semana && x.id !== alvo.id);
    const seed = hash(ref), outros = perm(dl.length, seed).slice(0, 2).map(i => dl[i].titulo).filter(t => t !== alvo.titulo);
    const opcoes = perm(outros.length + 1, seed + 7).map(i => [alvo.titulo, ...outros][i]);
    return { src: alvo, ex: { tipo: 'cena', frase: `No palácio, o que está ancorado no ponto ${alvo.ponto} (${alvo.movel}) do Dia ${alvo.dia}?`, opcoes, resposta: alvo.titulo, explica: alvo.cena } };
  }
  if (ref.startsWith(P.frases.PREFIXO)) {   // ADR 0031: a frase que o aluno escreveu e acertou, como lacuna
    const alvo = BYID.get(P.frases.aulaDe(ref)); if (!alvo) return null;
    const ex = P.frases.exercicio(alvo, ST.aulas[alvo.id]);
    return ex ? { src: alvo, ex } : null;
  }
  // ID permanente (a003-x1); uma referência posicional antiga ("3:0") ainda resolve pelo mapa do curso
  const id = QBYID.has(ref) ? ref : (DATA.legado || {})[ref];
  return id && QBYID.has(id) ? QBYID.get(id) : null;
}
/* Tira da fila ativa da aula as referências que não existem mais; guarda-as em `foraDaFila`. */
function limparFila(s) {
  if (!Array.isArray(s.fila)) return;
  const fora = [];
  let pos = s.pos || 0;
  const nova = s.fila.filter((r, i) => { const ok = !!getEx(r); if (!ok) { fora.push(r); if (i < pos) pos--; } return ok; });
  if (!fora.length) return;
  s.foraDaFila = [...(s.foraDaFila || []), ...fora];
  s.fila = nova; s.pos = Math.max(0, Math.min(pos, nova.length));
  s.erradas = (s.erradas || []).filter(r => !!getEx(r));
  save();
}
function expected(e) {
  if (e.tipo === 'lacuna') return e.frase.replace('___', e.resposta[0]);
  if (e.tipo === 'escolha' || e.tipo === 'cena' || e.tipo === 'parada') return e.resposta;
  if (e.tipo === 'ordem') return e.palavras.join(' ');
  if (e.tipo === 'ditado') return e.en;
  return e.resposta[0];
}
/* Um corretor só para a prática e a revisão (segunda auditoria): mesma resposta, mesmo veredito,
   e os mesmos tipos podem ser contestados ('minha resposta também estava certa'). */
const CONTESTAVEIS = ['traduzir', 'erro', 'ditado', 'lacuna'];
const COMPARA_PALAVRAS = ['erro', 'traduzir', 'ditado'];
function checkAnswer(ref, e, given) {
  if (e.tipo === 'ordem') { const p = orderPick[ref] || []; return p.length === e.palavras.length && confere(e, p.map(k => e.palavras[k]).join(' ')); }
  return confere(e, given);
}
const TIPO = { lacuna: 'Complete', escolha: 'Escolha', ordem: 'Monte a frase', erro: 'Ache o erro', traduzir: 'Traduza', ditado: 'Ouça e escreva', cena: 'Revisão do palácio', parada: 'Pergunta do vídeo' };

function stepPractice(l, s) {
  if (!s.fila) { s.fila = buildQueue(l); s.pos = 0; s.primeira = 0; s.erradas = []; save(); }
  s.erradas ||= [];
  limparFila(s);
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
  } else if (e.tipo === 'escolha' || e.tipo === 'cena' || e.tipo === 'parada') {
    body = `<div class="q">${esc(e.frase)}</div><div class="opts">${e.opcoes.map(o => `<button data-act="opt" data-v="${esc(o)}" ${dis} class="${a && a.given === o ? 'sel' : ''} ${a && o === e.resposta ? 'right' : ''}">${esc(o)}</button>`).join('')}</div>`;
  } else if (e.tipo === 'ordem') {
    const order = perm(e.palavras.length, hash(ref)), pick = orderPick[ref] || [];
    body = `<div class="build" aria-label="Sua frase">${pick.map((k, pos) => `<button data-act="unpick" data-pos="${pos}" ${dis}>${esc(e.palavras[k])}</button>`).join('') || '<span class="muted small" style="padding:8px">Toque nas palavras abaixo, na ordem certa.</span>'}</div>
      <div class="words">${order.filter(k => !pick.includes(k)).map(k => `<button data-act="pick" data-k="${k}" ${dis}>${esc(e.palavras[k])}</button>`).join('')}</div>`;
  } else if (e.tipo === 'erro') {
    body = `<div class="q">Corrija a frase:</div><p class="wrongs">${esc(e.frase)}</p><textarea id="ans" class="wide grow" rows="1" aria-label="Frase corrigida" autocomplete="off" autocapitalize="off" spellcheck="false" ${dis}>${a ? esc(a.given) : esc(e.frase)}</textarea>`;
  } else if (e.tipo === 'traduzir') {
    body = `<div class="q">“${esc(e.pt)}”</div><textarea id="ans" class="wide grow" rows="1" aria-label="Tradução em inglês" placeholder="Escreva em inglês…" autocomplete="off" autocapitalize="off" spellcheck="false" ${dis}>${a ? esc(a.given) : ''}</textarea>`;
  } else if (e.tipo === 'ditado' && !temAudio() && !a) {
    // sem voz em inglês, o ditado não pode ser feito: pular não conta como erro nem como acerto
    body = `<div class="q">Ouça e escreva</div><p class="muted">Este navegador não tem voz em inglês instalada, então não dá para ouvir a frase. Este exercício pode ser pulado sem contar erro.</p>
      <div class="row"><button class="btn ghost" data-act="ditado-sem-voz">Pular este ditado</button></div>`;
  } else if (e.tipo === 'ditado') {
    body = `<div class="row" style="margin-top:0"><button class="btn ghost" data-act="say" data-text="${esc(e.en)}">${ICON.play} Ouvir a frase</button><button class="btn ghost" data-act="say-slow" data-text="${esc(e.en)}">Ouvir devagar</button></div>
      <input type="text" id="ans" class="wide" aria-label="O que você ouviu" placeholder="Escreva o que ouviu…" autocomplete="off" spellcheck="false" ${dis} value="${a ? esc(a.given) : ''}" style="margin-top:10px">`;
  }
  let fb = '';
  if (a) {
    const diff = !a.ok && COMPARA_PALAVRAS.includes(e.tipo) && a.given ? `<div class="small" style="margin-top:4px">${compareWords(expected(e), a.given).html}</div>` : '';
    fb = `<div class="fb ${a.ok ? 'ok' : 'no'}">${a.ok ? '<b>Correto!</b>' : `<b>Ainda não.</b> Resposta: <b>${esc(expected(e))}</b>${/[.?!]$/.test(expected(e)) ? '' : '.'}`} ${esc(e.explica)}${diff}
      ${!a.ok ? '<div class="small" style="margin-top:6px">Esse exercício volta no fim da rodada.</div>' : ''}</div>
      ${!a.ok && CONTESTAVEIS.includes(e.tipo) ? '<button class="btn ghost small" data-act="mine-ok" style="margin-top:8px">Minha resposta também estava certa</button>' : ''}`;
  }
  return `<div class="panel">
    <div class="pbar"><span><b>Exercício ${Math.min(s.pos + 1, total)} de ${total}</b>${total > META_EX ? ' (com repetições)' : ''}</span><span class="small muted">${s.primeira} acertos de primeira</span></div>
    <div class="meter"><i style="width:${s.pos / total * 100}%"></i></div>
    <div class="ex" data-ref="${esc(ref)}" data-pos="${s.pos}" data-v="${esc(e.v || '')}">
      <div class="exhead"><div class="extag${isRev ? ' rev' : ''}">${TIPO[e.tipo]}${e.tipo === 'parada' && !isRev ? ` · aos ${mmss(e.t)}` : ''}${isRev && e.tipo !== 'cena' ? ` · revisão da aula ${src.id}: ${esc(short(src.titulo, 40))}` : ''}</div>
        ${e.trad ? `<button class="icon flagbtn" data-act="extr" aria-pressed="false" aria-label="Ver a frase em português" title="Ver a frase em português">${FLAG_BR}</button>` : ''}</div>
      ${body}
      ${e.trad ? `<p class="expt extr" id="extr" lang="pt-BR" hidden>${FLAG_BR} ${esc(e.trad)}</p>` : ''}
      ${fb}
      <div class="row">${a ? `<button class="btn honey" data-act="next" id="nextbtn">${s.pos + 1 >= total && a.ok ? 'Concluir prática' : 'Próximo →'}</button>` : (['escolha', 'cena', 'parada'].includes(e.tipo) ? '' : '<button class="btn" data-act="check">Verificar</button>')}</div>
    </div></div>`;
}
function answer(l, given) {
  const s = S(l.id), ref = s.fila[s.pos], { ex: e } = getEx(ref);
  const ok = checkAnswer(ref, e, given);
  answered[l.id] = { ok, given };
  const firstTime = !s.erradas.includes(ref) && s.fila.indexOf(ref) === s.pos;
  // n: 1 = primeira vez na rodada; 2 = a questão voltou depois de um erro
  evidencia({ k: 'tentativa', q: ref, aula: getEx(ref).src.id, ctx: 'aula', n: firstTime ? 1 : 2, ok, assist: ptVisto.has(ref), v: e.v || null });
  ptVisto.delete(ref);   // a ajuda vale para esta tentativa; se a questão voltar, a nova tentativa começa sem ajuda
  if (ok) { if (firstTime) s.primeira++; if (ST.erros[ref]) { ST.erros[ref]--; if (!ST.erros[ref]) delete ST.erros[ref]; } }
  else { ST.erros[ref] = (ST.erros[ref] || 0) + 1; if (!s.erradas.includes(ref)) s.erradas.push(ref); s.fila.push(ref); }
  save(); rerenderStep(l);
  const n = $('#nextbtn'); if (n) n.focus({ preventScroll: true });
  const fb = $('#app .fb'); if (fb) anunciar(fb.textContent);
}

/* ---------- aula ---------- */
function stepAllowed(l, n) {
  const s = S(l.id);
  if (n === 1) return true;
  if (n === 2) return s.viu;
  if (n === 3) return s.viu && s.pratica;
  return s.viu && s.pratica && ['correta','pouco_natural','nao_avaliada'].includes(s.veredito);
}
function firstOpenStep(l) { if (done(l.id)) return 1; for (let n = 4; n >= 1; n--) if (stepAllowed(l, n)) return n; return 1; }

const STEP_NAMES = ['Assistir', 'Praticar', 'Sua frase', 'Falar'];
const STEP_FNS = () => [stepWatch, stepPractice, stepSentence, stepSpeak];
function stepsBar(l, s, step) {
  const okStep = n => n === 1 ? s.viu : n === 2 ? s.pratica : n === 3 ? ['correta','pouco_natural','nao_avaliada'].includes(s.veredito) : done(l.id);
  return `<ol class="steps">${STEP_NAMES.map((nm, i) => `<li><button data-act="step" data-n="${i + 1}" class="${step === i + 1 ? 'on' : ''} ${okStep(i + 1) ? 'ok' : ''}" ${stepAllowed(l, i + 1) ? '' : 'disabled'} aria-current="${step === i + 1 ? 'step' : 'false'}"><span class="badge">${okStep(i + 1) ? '✓' : i + 1}</span>${nm}</button></li>`).join('')}</ol>`;
}
/* troca só a etapa da aula, sem redesenhar a página */
function patchLesson(l, animate) {
  cancelarRec();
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
    <div class="lhead" style="--n:${l.titulo.length}">
      <div class="lnav"><div class="crumbs"><a href="#dia-${l.dia}">Dia ${l.dia}</a><span class="longe"> · ${esc(envOf(l).nome)} · Ponto ${l.ponto}, ${esc(l.movel)}</span> · Aula ${l.id} de ${DATA.total}${done(l.id) ? `<span class="longe"> · concluída em ${fmtDate(s.data)}</span>` : ''}</div>
        <div class="row">${prev ? `<a class="btn ghost" href="#aula-${prev.id}" aria-label="Aula anterior: ${prev.id}">← <span>Aula</span> ${prev.id}</a>` : `<a class="btn ghost" href="#palacio" aria-label="Voltar ao palácio">← <span>Palácio</span></a>`}${next ? `<a class="btn ghost" href="#aula-${next.id}" aria-label="Próxima aula: ${next.id}"><span>Aula</span> ${next.id} →</a>` : ''}</div></div>
      <h1>${esc(l.titulo)}</h1>
    </div>
    ${stepsBar(l, s, step)}
  </div></section>
  <section class="band"><div class="wrap lgrid${painelOculto() ? ' foco' : ''}">
    <div class="mostrar-linha">${mostrarPainelHTML()}</div>
    <div id="stepbox">${STEP_FNS()[step - 1](l, s)}</div>
    <aside id="painel">${sceneHTML(l)}${askHTML(l)}</aside>
  </div></section>`;
  if (step === 1 && !inArtifact) mountPlayer(l);
}
/* A coluna da direita (cena, regra, pronúncia e dúvida) pode ser escondida: o vídeo e os textos crescem.
   Só troca uma classe, sem redesenhar: o vídeo continua tocando e o que foi digitado na dúvida fica. */
const PAINEL_KEY = 'palacio-painel';
let painelFechado = (() => { try { return localStorage.getItem(PAINEL_KEY) === '0'; } catch (e) { return false; } })();
const painelOculto = () => painelFechado;
const mostrarPainelHTML = () => `<button class="painel-btn" data-act="painel" aria-expanded="false" aria-controls="painel">${ICON.painel} Mostrar painel</button>`;
function alternarPainel() {
  painelFechado = !painelFechado;
  try { localStorage.setItem(PAINEL_KEY, painelFechado ? '0' : '1'); } catch (e) { /* vale só nesta visita */ }
  const g = $('.lgrid'); if (!g) return;
  g.classList.toggle('foco', painelFechado);
  const alvo = painelFechado ? [...g.querySelectorAll('[data-act=painel]')].find(x => x.offsetParent && !x.closest('aside')) : $('#painel [data-act=painel]');
  if (alvo) alvo.focus({ preventScroll: true });
  const v = $('#vwrap'); if (v) v.scrollIntoView({ block: 'start', behavior: reduceMotion() ? 'auto' : 'smooth' });
  anunciar(painelFechado ? 'Painel escondido' : 'Painel visível');
}
function sceneHTML(l) {
  return `<div class="scene">
    <div class="scene-topo"><div class="where">Ponto ${l.ponto} · ${esc(l.movel)}</div>
      <button class="painel-btn" data-act="painel" aria-expanded="true" aria-controls="painel">${ICON.painel} Esconder</button></div>
    <p class="big">${esc(l.cena)}</p>
    <div class="chips">${l.ancoras.map((a, i) => `<span class="chip">${(SIMBOLOS[l.id] || [])[i] ? `<span class="chip-s" aria-hidden="true">${esc(SIMBOLOS[l.id][i])}</span> ` : ''}${esc(a)}</span>`).join('')}</div>
    ${minhaCenaHTML(l)}
    <table class="rule"><tbody>${l.regra.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('')}</tbody></table>
    <h3 style="margin-top:14px">Pronúncia</h3>
    <div class="pron">${l.pronuncia.map(p => `<button data-act="say" data-text="${esc(p.en.replace(/\s*\(.*\)/, ''))}"><b>${esc(p.en)}</b><span>${esc(p.pt)}</span></button>`).join('')}</div>
  </div>`;
}
function askHTML(l) {
  return `<div class="panel" style="margin-top:14px"><h3>Dúvida sobre o vídeo?</h3>
    <p class="muted small">Pergunte o que ficou confuso. ${cap.sample ? 'O Claude responde aqui mesmo.' : 'O prompt já vai com a aula e a cena.'}</p>
    <textarea id="ask" placeholder="Escreva sua dúvida em português…"></textarea>
    <div class="row">${P.promptsTela.destinos('ask-open')}
      <button class="btn ghost" data-act="ask-copy">Copiar prompt</button>
      ${cap.sample ? '<button class="btn" data-act="ask">Perguntar aqui</button>' : ''}</div>
    <div class="ai" id="ask-out" hidden></div></div>`;
}
const taxaTexto = n => n.toLocaleString('pt-BR') + '×';
function controleVelocidade() {
  const plano = ST.plano?.config.velocidade;
  const taxas = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
  return `<div class="vtaxa">
    <label for="vtaxa">Velocidade</label>
    <select id="vtaxa" aria-describedby="vtaxa-info" disabled>
      ${taxas.map(n => `<option value="${n}" ${n === (plano || 1) ? 'selected' : ''}>${taxaTexto(n)}</option>`).join('')}
    </select>
    <span id="vtaxa-info" class="small" role="status">${plano ? 'Seu plano prevê ' + taxaTexto(plano) + '.' : ''}</span>
    <button type="button" id="vtaxa-voltar" hidden></button>
  </div>`;
}

// O player pode recusar uma taxa ou mudá-la por conta própria.
function vincularVelocidade(seletor, plano) {
  const info = $('#vtaxa-info'), voltar = $('#vtaxa-voltar');
  let yt, atual = Number(seletor.value), espera;
  function mostrar(taxa, recusada = false) {
    if (!seletor.isConnected || !Number.isFinite(taxa) || taxa <= 0) return;
    atual = taxa;
    if (![...seletor.options].some(o => Number(o.value) === taxa)) {
      seletor.add(new Option(taxaTexto(taxa), String(taxa)));
    }
    seletor.value = String(taxa);
    const diferente = plano && taxa !== plano;
    const planejada = plano && [...seletor.options].find(o => Number(o.value) === plano);
    voltar.hidden = !diferente || planejada.disabled;
    if (diferente) voltar.textContent = 'Voltar a ' + taxaTexto(plano);
    const aviso = diferente ? 'Seu plano prevê ' + taxaTexto(plano) + '. O tempo de estudo pode mudar.' :
      plano ? 'Seu plano prevê ' + taxaTexto(plano) + '.' : '';
    info.textContent = (recusada ? 'Velocidade indisponível neste vídeo. ' : '') + aviso;
  }
  function aplicar(taxa) {
    clearTimeout(espera);
    yt.setPlaybackRate(taxa);
    // Se a solicitação for ignorada, o YouTube pode não emitir o evento de mudança.
    espera = setTimeout(() => {
      if (!seletor.isConnected) return;
      const real = yt.getPlaybackRate();
      if (real !== taxa) mostrar(real, true);
    }, 1200);
  }
  seletor.onchange = () => {
    const taxa = Number(seletor.value);
    if (plano && taxa !== plano && !confirm(`Seu plano prevê assistir a ${taxaTexto(plano)}. Mudar para ${taxaTexto(taxa)} pode alterar seu cronograma. Usar essa velocidade só neste vídeo?`)) {
      seletor.value = String(atual);
      return;
    }
    aplicar(taxa);
  };
  voltar.onclick = () => { aplicar(plano); seletor.focus(); };
  return {
    pronto(alvo) {
      if (!seletor.isConnected) return;
      yt = alvo;
      const taxas = yt.getAvailablePlaybackRates?.() || [];
      for (const o of seletor.options) o.disabled = taxas.length > 0 && !taxas.includes(Number(o.value));
      seletor.disabled = false;
      if (plano && !seletor.selectedOptions[0].disabled) aplicar(plano);
      else mostrar(yt.getPlaybackRate(), !!plano);
    },
    mudou(taxa) { mostrar(taxa); }
  };
}


function stepWatch(l, s) {
  const url = `https://www.youtube.com/watch?v=${videoId(l)}`;
  const vbox = inArtifact
    ? `<div class="vlink">${l.video.canal ? `<div class="small" style="color:#c9d0db">${esc(l.video.canal)}</div>` : ''}<h3>${esc(l.video.nome)}</h3>
       <p>Aqui dentro do Claude o vídeo abre no YouTube. Na versão do GitHub Pages ele toca embutido e o progresso é medido sozinho.</p>
       <a class="btn honey" href="${url}" target="_blank" rel="noopener">Assistir no YouTube ↗</a></div>`
    : `<div class="vwrap" id="vwrap">
        <div class="video"><div id="yt"></div></div>
        <div class="troca" id="troca" hidden></div>
        ${l.video.legenda ? `<div class="vleg" id="vleg">
          <div class="vcap" id="vcap" lang="en" aria-live="off"><span class="vcap-vazia">A legenda aparece aqui. Toque em uma palavra para ver a tradução.</span></div>
          ${l.video.traducao ? `<div class="vpt" id="vpt" lang="pt-BR" ${ptOn() ? '' : 'hidden'}><span class="vpt-tag">${FLAG_BR} Tradução</span><span id="vpt-t"></span></div>` : ''}
        </div>` : ''}
        <div class="vctl">
          ${l.video.legenda ? `<div class="vlinha" role="group" aria-label="Frase da legenda">
            <button class="icon" data-act="lin-ant" aria-label="Frase anterior" title="Frase anterior">${ICON.ant}</button>
            <button class="btn ghost small" data-act="lin-rep" id="lin-rep" aria-pressed="false">${ICON.rep} Repetir a frase</button>
            <button class="icon" data-act="lin-prox" aria-label="Próxima frase" title="Próxima frase">${ICON.prox}</button></div>
          <button class="icon cc ${ccOn() ? 'on' : ''}" data-act="cc" aria-pressed="${ccOn()}" aria-label="Legenda em inglês" title="Legenda em inglês embaixo do vídeo">CC</button>` : ''}
          ${l.video.traducao ? `<button class="icon cc pt ${ptOn() ? 'on' : ''}" data-act="pt" aria-pressed="${ptOn()}" aria-label="Tradução em português" title="Tradução em português embaixo do vídeo">${FLAG_BR}PT</button>` : ''}
          <button class="icon" data-act="vfull" aria-label="Tela cheia" title="Tela cheia, com legenda e perguntas"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>
          ${mostrarPainelHTML()}</div>
        ${controleVelocidade()}
        ${(l.paradas || []).length ? '<div class="parada" id="parada" hidden></div>' : ''}
      </div>`;
  return `${vbox}
    ${paradasHTML(l, s)}
    <div class="watch">${inArtifact ? '' : `<div class="meter" aria-label="Quanto do vídeo foi assistido"><i id="pct" style="width:${s.pct}%"></i></div><span class="small" id="pcttxt">${s.pct}% assistido</span>`}
      <button class="btn" data-act="viu" ${s.viu ? 'disabled' : ''}>${s.viu ? 'Vídeo assistido ✓' : 'Já assisti: liberar exercícios'}</button></div>
    <div class="panel" style="margin-top:16px"><h3>Exemplos-chave</h3>
      <p class="muted small">${l.fonte === 'transcricao' ? 'Tirados da transcrição do vídeo. ' : 'Criados a partir do tema da aula. '}Toque no ▶ para ouvir e na bandeira para ver em português.</p>
      ${l.exemplos.map((e, i) => { const pt = (l.exemplos_pt || [])[i];
        return `<div class="exrow"><button class="icon" data-act="say" data-text="${esc(e)}" aria-label="Ouvir">${ICON.play}</button>
          <div class="extext" data-ex="${i}"><span lang="en">${palavrasHTML(e)}</span>${pt ? `<span class="expt" id="expt-${l.id}-${i}" lang="pt-BR" hidden>${esc(pt)}</span>` : ''}</div>
          ${pt ? `<button class="icon flagbtn" data-act="expt" data-i="${i}" aria-pressed="false" aria-label="Ver em português" title="Ver em português">${FLAG_BR}</button>` : ''}</div>`; }).join('')}
    </div>`;
}
/* ---------- perguntas durante o vídeo (todas as aulas com legenda) ---------- */
const PAUSAS_KEY = 'palacio-pausas';
const pausasOn = () => { try { return localStorage.getItem(PAUSAS_KEY) !== '0'; } catch (e) { return true; } };
document.addEventListener('change', ev => { if (!ev.target.matches || !ev.target.matches('[data-pausas]')) return; try { localStorage.setItem(PAUSAS_KEY, ev.target.checked ? '1' : '0'); } catch (e) { /* vale só nesta visita */ } if (!ev.target.checked && pz && pz.fase !== 'resultado') pzClose(); toast(ev.target.checked ? 'O vídeo vai pausar nas perguntas' : 'O vídeo não vai mais pausar'); });
const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function paradasHTML(l, s) {
  const P = l.paradas || []; if (!P.length) return '';
  if (inArtifact) return `<div class="panel pzlist"><b>${P.length} perguntas do vídeo</b> <span class="muted small">No GitHub Pages o vídeo pausa sozinho nesses momentos. Aqui elas aparecem na prática.</span></div>`;
  const ap = s.apostasId || {}, rev = s.reveladasId || Object.keys(ap);
  return `<div class="pzlist"><label class="pz-liga small"><input type="checkbox" data-pausas ${pausasOn() ? 'checked' : ''}> Pausar ${P.length} vezes para eu apostar no que o professor vai dizer</label>
      ${P.map((p, i) => { const a = ap[p.id], open = rev.includes(p.id);   // ✓/✗ só depois que o professor responde
        const st = !open ? '' : a === p.resposta ? 'ok' : !a ? 'skip' : 'no';
        return `<button class="pzchip ${st}" data-act="pz-seek" data-i="${i}" ${open ? `title="Rever a pausa de ${mmss(p.t)}"` : 'disabled title="Ainda não revelada"'}>${st === 'ok' ? '✓' : st === 'no' ? '✗' : st === 'skip' ? '–' : '?'} ${mmss(p.t)}</button>`; }).join('')}</div>`;
}
function pzCard() {
  const box = $('#parada'), l = currentLesson(); if (!box || !l || !pz) return;
  const p = l.paradas[pz.i], s = S(l.id), n = `${pz.i + 1} de ${l.paradas.length}`;
  let html = '';
  if (pz.fase === 'aposta') {
    html = `<div class="kicker">Pausa ${n} · ${mmss(p.t)}</div><h3>${esc(p.frase)}</h3>
      <p class="muted small">Aposte antes de ouvir. Errar aqui não conta ponto: o que importa é procurar a resposta na memória.</p>
      <div class="opts">${p.opcoes.map(o => `<button data-act="pz-opt" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>
      <div class="row"><button class="btn ghost small" data-act="pz-skip">${ICON.play} Continuar sem responder</button></div>`;
  } else if (pz.fase === 'espera') {
    html = `<div class="kicker">Pausa ${n} · ${mmss(p.t)}</div><h3>${esc(p.frase)}</h3>
      <p>Sua aposta: <b>${esc(pz.escolha)}</b>. Continue o vídeo: a resposta vem nos próximos segundos.</p>
      <div class="row"><button class="btn honey" data-act="pz-go">${ICON.play} Continuar o vídeo</button></div>`;
  } else {
    const a = (s.apostasId || {})[p.id], ok = a === p.resposta;
    html = `<div class="kicker">Pausa ${n} · resultado</div>
      ${ok ? `<div class="yay"><span class="yaycheck" aria-hidden="true">✓${burst()}</span><div><b>Parabéns!</b><span>Você acertou antes de o professor dizer.</span></div></div>` : ''}
      <div class="fb ${ok ? 'ok' : 'no'}">${ok ? '' : a ? `<b>Não foi dessa vez.</b> Você apostou em “${esc(a)}”. Resposta: <b>${esc(p.resposta)}</b>.` : `Resposta: <b>${esc(p.resposta)}</b>.`} ${esc(p.explica)}</div>
      <div class="row"><button class="btn ghost small" data-act="pz-rever">↺ Rever o trecho</button><button class="btn ghost small" data-act="pz-close">Fechar</button></div>`;
  }
  box.innerHTML = html; box.hidden = false;
}
const BURST_C = ['var(--honey)', 'var(--teal)', 'var(--coral)', '#7c6cf2'];
function burst() {
  return `<span class="burst">${Array.from({ length: 14 }, (_, i) => { const ang = i / 14 * Math.PI * 2 + (i % 2) * .2, d = 44 + (i * 37 % 30);
    return `<i style="--x:${(Math.cos(ang) * d).toFixed(1)}px;--y:${(Math.sin(ang) * d).toFixed(1)}px;--c:${BURST_C[i % 4]};--r:${i * 47 % 360}deg"></i>`; }).join('')}</span>`;
}
function pzReveal(l) { const s = S(l.id), id = l.paradas[pz.i].id; s.reveladasId ||= []; if (!s.reveladasId.includes(id)) s.reveladasId.push(id); save(); pz.fase = 'resultado'; pzCard(); pzChips(l); }
function pzClose() { pz = null; const box = $('#parada'); if (box) { box.hidden = true; box.innerHTML = ''; } }
function pzChips(l) { const w = $('.pzlist'); if (w) w.outerHTML = paradasHTML(l, S(l.id)); }
/* Vídeo parado: o player SAI da tela e o nosso painel entra no lugar dele, do mesmo tamanho (ADR 0037). Nada é posto por
   cima: tocando, o player está inteiro; parado, não está na página. `livre` deixa o player à vista mesmo parado. */
const PAR = { tocou: false, livre: false, modo: null, t: -1, desde: 0 };
function parar(modo) {
  if (PAR.modo === modo) return;
  PAR.modo = modo;
  const w = $('#vwrap'), c = $('#troca'), l = currentLesson(); if (!w || !c || !l) return;
  w.classList.toggle('parado', !!modo); c.hidden = !modo || modo === 'pergunta';
  if (c.hidden) { c.innerHTML = ''; return; }
  const fim = modo === 'fim', simb = simbolosDe(l).map(esc).join(' ');
  c.innerHTML = `<p class="troca-simb" aria-hidden="true">${simb}</p><h3>${fim ? 'Fim do vídeo' : 'Pausado'}</h3>
    <p class="muted">${fim ? 'O que estes símbolos guardam? Lembre a regra antes de praticar.' : `${esc(l.movel)}: lembre a cena enquanto pensa.`}</p>
    <div class="row">${fim ? '<button class="btn honey" data-act="viu">Ir para os exercícios →</button><button class="btn ghost" data-act="tr0-rever">Ver de novo</button>'
      : `<button class="btn honey" data-act="tr0-ir">${ICON.play} Continuar</button><button class="btn ghost" data-act="tr0-volta">Voltar 5 s</button><button class="btn ghost" data-act="tr0-quadro">Ver a imagem parada</button>`}</div>`;
}
function vigiarParada(t) {
  const st = player.getPlayerState(), agora = performance.now();
  if (st === 1) {
    PAR.tocou = true; PAR.livre = false; PAR.desde = 0;
    const d = player.getDuration ? player.getDuration() : 0;
    // para um instante antes do fim: as sugestões do YouTube só aparecem quando o vídeo termina
    if (d > 10 && d - t < 1 && !LOOP) { player.pauseVideo(); return parar('fim'); }
    return parar(null);
  }
  if (!PAR.tocou || PAR.livre || PAR.modo === 'fim' || (st !== 2 && st !== 0)) return;
  if (st === 0) return parar('fim');
  if (pz && pz.fase !== 'resultado') return parar('pergunta');
  // arrastar a barra do YouTube também passa por "pausado": só troca quando o tempo fica quieto
  if (!PAR.desde || Math.abs(t - PAR.t) > .3) { PAR.desde = agora; PAR.t = t; return; }
  if (agora - PAR.desde > 700) parar('pausa');
}
function trocaAcao(act) {
  if (!player) return;
  if (act === 'tr0-quadro') { parar(null); PAR.livre = true; return; }
  if (act === 'tr0-volta') player.seekTo(Math.max(0, player.getCurrentTime() - 5), true);
  if (act === 'tr0-rever') player.seekTo(0, true);
  tocar();
}
function vui(t, playing) {
  vigiarParada(t);
  if (LOOP && !pz && playing && (t >= LOOP.fim || t < LOOP.ini - 1)) player.seekTo(LOOP.ini, true);
  const cl = currentLesson(); if (cl) vcaption(cl, t);
}
function pzWatch(l) {
  clearInterval(pzTick); pz = null;
  const P = l.paradas || [];
  if (!P.length) { pzTick = setInterval(() => { if (player && typeof player.getCurrentTime === 'function') vui(player.getCurrentTime(), player.getPlayerState() === 1); }, 250); return; }
  const fired = new Set(); let last = -1;
  pzTick = setInterval(() => {
    if (!player || typeof player.getCurrentTime !== 'function') return;
    const t0 = player.getCurrentTime(), playing0 = player.getPlayerState() === 1;
    try { pzStep(t0, playing0); } finally { vui(player.getCurrentTime(), player.getPlayerState() === 1); }   // legenda depois da checagem da pausa
  }, 200);
  function pzStep(t, playing) {
    if (last >= 0 && (t < last - 2 || t > last + 3)) {               // o aluno pulou no vídeo
      P.forEach((p, i) => { if (t < p.t - 8) fired.delete(i); });
      if (pz && pz.fase !== 'resultado' && t < P[pz.i].t - 8) pzClose();
    }
    last = t;
    if (pz && pz.fase === 'espera' && t >= P[pz.i].fim) { pzReveal(l); return; }
    if (pz && pz.fase === 'aposta' && playing && t >= P[pz.i].fim) { (S(l.id).apostasId ||= {})[P[pz.i].id] ??= ''; pzReveal(l); return; }
    if (!playing || !pausasOn() || LOOP || (pz && pz.fase !== 'resultado')) return;
    const i = P.findIndex((p, k) => !fired.has(k) && t >= p.t && t < p.t + 1.5);
    if (i < 0) return;
    fired.add(i); player.pauseVideo();
    pz = { i, fase: 'aposta', escolha: '' }; pzCard(); PAR.tocou = true; PAR.livre = false; parar('pergunta');
    const box = $('#parada'); if (box && box.getBoundingClientRect().bottom > innerHeight) box.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' });
  }
}

function stepSentence(l, s) {
  const v = s.veredito, labels = P.correcao.rotulos, ai = s.ai;
  const criterio = (texto, ok) => `<li>${texto} · <b>${ok ? 'Sim' : 'Não'}</b></li>`;
  const avaliacao = ai ? `<div class="ai"><b>Correção externa · não verificada</b>
    <span class="tag ${Object.hasOwn(labels,v)?v:''}">${esc(labels[v] || v)}</span>
    ${typeof ai.cumpriu_tarefa === 'boolean' ? `<ul>${criterio('Cumpriu a tarefa',ai.cumpriu_tarefa)}${criterio('Gramática correta',ai.gramatica_correta)}${criterio('Soa natural',ai.natural)}</ul>` : ''}
    <p>${esc(ai.explicacao)}</p>
    ${ai.versao_nativa ? `<p><b>Exemplo em inglês</b><br><span lang="en">${esc(ai.versao_nativa)}</span></p>` : ''}
    ${ai.dica_palacio ? `<p>${esc(ai.dica_palacio)}</p>` : ''}</div>` : '';
  return `<div class="panel correcao"><h2>Sua frase</h2>
    <p><label for="frase"><b>${esc(l.tarefa)}</b></label></p>
    ${l.id===1 ? '<p class="muted small">Escreva uma declaração negativa sobre a rotina.</p>' : ''}
    <textarea id="frase" aria-describedby="frase-aviso" placeholder="Write your sentence in English…">${esc(s.frase)}</textarea>
    ${FALAR.temMic() && !cap.dictation ? `<div class="row"><button class="btn ghost" data-act="ditar">${ICON.mic} Dizer em vez de escrever</button><span class="small muted" id="heard-ditar" role="status"></span></div>` : ''}
    <div id="frase-aviso" role="status"></div>
    <div class="row"><button class="btn honey" data-act="eval-local" ${v?'hidden':''}>Verificar resposta</button></div>
    <div id="evalout" tabindex="-1" role="status">${avaliacao || retornoLocal(l,s)}</div>
    <div id="frase-proximo">
      ${['correta','pouco_natural'].includes(v) && s.correcoes?.at(-1)?.assistida ? '<p>Acerto com ajuda. Tente outra frase sem consultar o modelo.</p>':''}
      ${v ? '<div class="row"><button class="btn ghost" data-act="eval-retry">Tentar de novo sem o modelo</button></div>' : ''}
      ${['correta','pouco_natural','nao_avaliada'].includes(v) ? '<div class="row"><button class="btn honey" data-act="step" data-n="4">Próximo: falar →</button></div>' : ''}
    </div>
    <h3>Análise aprofundada com IA</h3>
    <div class="row">
      ${P.promptsTela.destinos('eval-open')}
      <button class="btn ghost" data-act="eval-copy">Copiar prompt de correção</button>
      ${cap.sample ? '<button class="btn" data-act="eval">Avaliar com o Claude aqui</button>' : ''}
    </div>
    <p class="muted small">A IA é opcional. Para evitar sua frase no histórico de endereços, copie e cole o prompt manualmente.</p>
    <details id="frase-importar"><summary>Colar correção da IA</summary>
      <label for="frase-json">Cole a resposta em JSON gerada para esta frase.</label>
      <textarea id="frase-json" maxlength="12000" spellcheck="false"></textarea>
      <div class="row"><button class="btn ghost" data-act="eval-paste">Colar da área de transferência</button>
        <button class="btn honey" data-act="eval-import">Aplicar correção</button></div>
      <p id="frase-erro" role="alert"></p>
    </details>
  </div>`;
}

function retornoLocal(l,s) {
  if (!s.veredito || s.ai) return '';
  const ultimo = s.correcoes?.at(-1);
  if (s.veredito==='nao_avaliada') return '<p>Frase não avaliada · nenhum acerto registrado.</p>';
  if (s.veredito!=='inconclusiva' && ultimo?.origem!=='local') return '<p>Resultado anterior preservado. Edite a frase para verificar novamente.</p>';
  const r = P.correcao.verificar(l.id,s.frase);
  const titulo = { correta:'Estrutura correta', incorreta:'Revise sua frase', inconclusiva:'Verificação parcial' };
  return `<div class="ai"><b>${titulo[r.resultado]} · verificação local</b>
    ${r.avisos.map(a=>`<p>${esc(a)}</p>`).join('')}
    ${r.resultado==='inconclusiva'?'<button class="btn ghost" data-act="eval-skip">Continuar sem avaliação</button>':''}
    ${r.modelo?`<button class="btn ghost" data-act="eval-example">Ver exemplo de resposta</button><p hidden lang="en" id="frase-modelo">${esc(r.modelo)}</p>`:''}

  </div>`;
}

function registrarFrase(l, s, resultado, ai = null, local = null) {
  if (s.veredito === resultado && JSON.stringify(s.ai || null) === JSON.stringify(ai)) return;
  const motivo = local?.motivo || (resultado==='nao_avaliada' ? 'sem_avaliacao' :
    ai?.cumpriu_tarefa === false || P.correcao.falta(l.id,s.frase) ? 'tarefa' :
    ai?.gramatica_correta === false ? 'gramatica' : resultado === 'pouco_natural' ? 'naturalidade' :
    resultado === 'incorreta' ? 'rever' : 'ok');
  s.correcoes ||= [];
  // A análise aprofundada da mesma tentativa substitui a classificação provisória.
  const substitui = s.veredito && s.veredito!=='inconclusiva' && s.correcoes.length;
  const assistida = substitui ? !!s.correcoes.at(-1).assistida : !!s.ajudaFrase || P.correcao.mesmoModelo(s.frase,s.modeloFrase);
  if (resultado!=='inconclusiva') {
    const registro = { t:agoraIso(), origem:ai?'ia':'local', motivo, assistida };
    if (substitui) s.correcoes[s.correcoes.length-1] = registro;
    else s.correcoes.push(registro);
    if (ai && resultado!=='correta') s.modeloFrase=ai.versao_nativa;
    if (resultado==='incorreta' || resultado==='pouco_natural') s.ajudaFrase=true;
    else if (resultado!=='nao_avaliada') s.ajudaFrase=false;
  }
  s.ai = ai;
  s.veredito = resultado;
  save();
  rerenderStep(l);
  $('#evalout')?.focus({preventScroll:true});
}

function editarFrase(l, valor) {
  const s = S(l.id);
  if (valor === s.frase) return;
  s.frase = valor;
  s.veredito = '';
  s.ai = null;
  $('#evalout').replaceChildren();
  $('#frase-proximo').replaceChildren();
  $('#frase-json').value = '';
  $('#frase-erro').textContent = '';
  $('#frase-aviso').textContent = '';
  $('[data-act=eval-local]').hidden = false;
  $('.steps').outerHTML = stepsBar(l,s,3);
  save();
}

function stepSpeak(l, s) {
  const rec = canRecord();
  return `<div class="panel"><h2>Fale em voz alta</h2>
    <p class="muted">Ouça, repita no microfone e veja quais palavras bateram.${rec ? '' : ' (Reconhecimento de voz indisponível aqui: use o Chrome para gravar.)'}</p>
    <div class="row"><a class="btn sb-ir" href="#sombra-${l.id}">${ICON.mic} Repetir com o professor</a><a class="btn ghost sb-ir" href="#falar-minuto-aula-${l.id}">Falar da sua vida</a></div>
    ${l.exemplos_pt?.length ? '<div class="row"><button class="btn ghost" data-act="memoria-aula" aria-pressed="false">Falar de memória</button></div>' : ''}
    <div>${l.exemplos.map((e, i) => { const row = `${l.id}-${i}`, best = s.voz[i]; return `<div class="say">
      <div class="phrase">${esc(e)}</div>
      <button class="icon" data-act="say" data-text="${esc(e)}" aria-label="Ouvir">${ICON.play}</button>
      ${rec ? `<button class="icon" data-act="rec" data-row="${row}" aria-label="Gravar minha voz">${ICON.mic}</button>` : '<span></span>'}
      <div class="heard" id="heard-${row}">${best ? `Melhor resultado: <span class="score" id="score-${row}">${best}%</span>` : `<span class="score" id="score-${row}"></span>`}</div>
    </div>`; }).join('')}</div>
    <div class="row mentor-actions">
      ${P.promptsTela.destinos('open-mentor','Mentor de Áudio com')}
      <button class="btn ghost" data-act="copy-mentor" data-id="${l.id}">Copiar prompt</button>
    </div>
    <div class="row">${done(l.id) ? `<span class="fb ok">Aula concluída em ${fmtDate(s.data)}.</span>` : `<button class="btn honey" data-act="done">Concluir aula</button>`}</div>
  </div>`;
}

/* ---------- revisão ---------- */
/* O painel "Revisar hoje" se atualiza sozinho enquanto a página está aberta (cartões vencem com o
   tempo, e uma aula concluída ontem entra à meia-noite). Só troca o painel, nada mais. */
let painelTimer = null;
function atualizarPainelRevisar() {
  if (location.hash !== '#revisao') { clearInterval(painelTimer); painelTimer = null; return; }
  const atual = $('#revhoje'); if (!atual) return;
  const novo = revisarHojeHTML();
  if (atual.outerHTML !== novo) atual.outerHTML = novo;
}

let cartoesVisiveis = 8;
function renderReview() {
  clearInterval(painelTimer); painelTimer = setInterval(atualizarPainelRevisar, 30000);
  const feitas = LESSONS.filter(l => done(l.id)).sort((a, b) => (S(b.id).data || '').localeCompare(S(a.id).data || '') || b.id - a.id);
  const erros = Object.entries(ST.erros).filter(([ref]) => getEx(ref)).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([ref, n]) => { const { src, ex } = getEx(ref); return { src, ex, n }; });
  app.innerHTML = `
  <section class="band hero"><div class="wrap">
    <div class="kicker">Revisão espaçada</div>
    <h1>${esc(tituloRevisao())}</h1>
    <p class="lead">Lembrar sem olhar é o que mais fixa. Escolha como treinar hoje.</p>
  </div></section>
  <section class="band"><div class="wrap">
    ${revisarHojeHTML()}
    ${mapaMemoriaHTML()}
    ${erros.length ? `<h2 style="margin-top:24px">Pontos fracos</h2><div class="panel">${erros.map(x => `<p><b>${esc(expected(x.ex))}</b> <span class="muted small">· aula ${x.src.id}, ${esc(x.src.titulo)} · errou ${x.n}x</span></p>`).join('')}<div class="row"><a class="btn honey" href="#treino">Treinar só os meus erros</a></div></div>` : ''}
    ${feitas.length ? `<h2 class="sec">Cartões rápidos</h2><p class="muted">Olhe o móvel, lembre o que guardou ali e só então revele.</p><div class="cards">${feitas.slice(0, cartoesVisiveis).map(l => `
      <div class="panel flash" id="flash-${l.id}">
        <div class="muted small"><b>Dia ${l.dia} · ponto ${l.ponto}</b></div>
        <h3>${esc(l.movel)}</h3><p class="fsimb" aria-hidden="true">${simbolosDe(l).map(esc).join(' ')}</p>
        <div class="ans"><p><b>${esc(l.titulo)}</b></p><p>${esc(l.cena)}</p><p><b>${esc(l.regra[0][0])}:</b> ${esc(l.regra[0][1])}</p></div>
        <div class="row" style="margin-top:auto"><button class="btn ghost" data-act="flip" data-id="${l.id}">Revelar</button><a class="small" href="#aula-${l.id}">Abrir aula</a></div>
      </div>`).join('')}</div>` + (feitas.length > cartoesVisiveis ? '<div class="row"><button class="btn ghost" data-act="mais-cartoes">Mostrar mais cartões</button></div>' : '') : `<div class="panel"><h3>Nenhuma aula concluída ainda</h3><p>Conclua a primeira aula e ela aparece aqui para revisar. <a href="#palacio">Ir para o palácio</a></p></div>`}
    <div class="cols2" style="margin-top:18px">
      <div class="panel"><h3>Prompts</h3>
        ${atalhosPrompt('super',currentDay(),'Super Prompt 3.0 · dia '+currentDay())}
        ${atalhosPrompt('mentor',(nextLesson() || LESSONS[0]).id,'Mentor de Áudio')}</div>
      <div class="panel"><h3>Seu progresso</h3>
        <p class="muted small">Fica salvo neste navegador. Copie para levar a outro aparelho.</p>
        <p class="small" id="exp-aviso" role="note">${esc(P.avaliacoesTela.avisoExportacao(Object.keys((ST.avaliacoes || {}).sessoes || {}).length))}${ST.diario ? ' O arquivo inclui os textos do diário.' : ''}</p>
        <div class="row"><button class="btn ghost" data-act="export" aria-describedby="exp-aviso">Copiar progresso</button><button class="btn ghost" data-act="download" aria-describedby="exp-aviso">Baixar arquivo</button><button class="btn ghost" data-act="reset">Apagar progresso</button></div>
        ${copiasGuardadasHTML()}
        <textarea id="importbox" placeholder="Cole aqui um progresso copiado e toque em Importar" style="margin-top:10px;min-height:70px"></textarea>
        <div class="row"><button class="btn ghost" data-act="import">Importar</button>${TEM_BACKUP ? '<button class="btn ghost" data-act="restore-prev">Restaurar a cópia anterior</button>' : ''}</div></div>
    </div>
  </div></section>`;
}

/* cópias que o app guardou para não perder nada: progresso não gravado por conflito, documentos
   ilegíveis e os textos originais das versões anteriores. Todas podem ser baixadas e importadas. */
const ROTULO_COPIA = {
  'nao-gravado': 'Progresso de outra aba que não chegou a ser gravado',
  'corrompido': 'Progresso danificado ou ilegível encontrado (cópia exata)',
  'legado-v1': 'Progresso da versão 1 do site, como estava antes da atualização',
  'legado-v2': 'Progresso da versão 2 do site, como estava antes da atualização',
  'legado-backup': 'Cópia de segurança da versão 1',
  'legado-copia': 'Cópia anterior da versão 2 que não pôde ser lida',
};
function copiasGuardadasHTML() {
  if (!COPIAS.length) return '';
  return `<div class="small" style="margin-top:10px" id="copias"><b>Cópias guardadas para não perder nada</b>${COPIAS.map(c => `<div class="row copia" style="margin-top:6px" data-tipo="${esc(c.tipo)}"><span class="muted">${esc(ROTULO_COPIA[c.tipo] || c.tipo)} · ${esc(String(c.salvoEm || '').slice(0, 10))}</span>
    <button class="btn ghost small" data-act="ng-baixar" data-k="${esc(c.nome)}">Baixar</button><button class="btn ghost small" data-act="ng-importar" data-k="${esc(c.nome)}">Usar esta cópia</button><button class="btn ghost small" data-act="ng-descartar" data-k="${esc(c.nome)}">Descartar</button></div>`).join('')}</div>`;
}

/* ---------- revisão espaçada (FSRS) ----------
   Fluxo principal sem IA: a fila, a escolha das questões e a nota vêm de assets/core/revisao.js
   e classificar.js; o agendamento, do adaptador assets/core/fsrs.js (ts-fsrs local).
   A regra da aula só aparece depois das perguntas, ou se o aluno pedir (e então conta como ajuda). */
const RV = () => P.revisao;
const aulaExiste = id => BYID.has(+id);
const REV = { fb: null, pick: [], tentadas: [], tr: null, rascunho: null, resultado: null, naoSalvo: null, ocupado: false, erro: null, feitas: 0, foco: null, anunciado: null };
function reiniciarRevisaoEmMemoria() { $('#busca-global')?.close(); Object.assign(REV, { fb: null, pick: [], tentadas: [], tr: null, rascunho: null, resultado: null, naoSalvo: null, erro: null }); }
let AGENDADOR = null;
function agendador() {
  if (!AGENDADOR) AGENDADOR = P.fsrs.carregarNoNavegador(document).then(lib => P.fsrs.criarAgendador(lib)).catch(e => { AGENDADOR = null; throw e; });
  return AGENDADOR;
}
/* Ditado só quando há voz em inglês de verdade: ter speechSynthesis não basta (há navegadores sem
   nenhuma voz em inglês instalada). Consultado a cada sessão, então vozes que chegam depois valem. */
const vozIngles = () => { try { return 'speechSynthesis' in window && speechSynthesis.getVoices().some(v => /^en([-_]|$)/i.test(v.lang || '')); } catch (e) { return false; } };
const temAudio = () => !!cap.tts || vozIngles();
/* a tela agrupa por dia; o horário exato calculado pelo FSRS fica guardado sem arredondar */
function quando(isoTxt) {
  const d = new Date(isoTxt), n = P.tempo.diasDeCalendario(new Date(), d);
  const hora = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (n <= 0) return `hoje às ${hora}`;
  if (n === 1) return `amanhã às ${hora}`;
  return `em ${n} dias (${fmtDate(P.tempo.diaLocal(d))})`;
}
const NOME_RES = { independente: 'Certo de primeira', autocorrecao: 'Certo na segunda tentativa', com_traducao: 'Certo, com a tradução aberta',
  regra_revelada: 'Certo, mas depois de ver a regra', corrigida_com_ajuda: 'Certo, mas depois de errar e pedir ajuda', errada: 'Não foi desta vez', pulada: 'Pulada' };
const regraHTML = a => `<ul class="regra">${a.regra.map(([k, v]) => `<li><b>${esc(k)}:</b> ${esc(v)}</li>`).join('')}</ul>`;

function tituloRevisao() {
  const n = RV().resumo(ST, new Date(), aulaExiste).disponiveis;
  return !doneCount() ? 'Aqui você vai repintar o que esquecer' : !n ? 'Nada desbotando agora' : n === 1 ? '1 aula está desbotando' : `${n} aulas estão desbotando`;
}
function revisarHojeHTML() {
  const r = RV().resumo(ST, new Date(), aulaExiste);
  let corpo;
  if (r.disponiveis) corpo = `<p><b>${r.disponiveis} ${r.disponiveis === 1 ? 'aula' : 'aulas'}</b> para lembrar agora. Cada uma tem até ${RV().QUESTOES_POR_CARTAO} perguntas, e a regra só aparece no fim.</p>
    <div class="row"><a class="btn honey" href="#revisar" data-revisar>Começar${r.disponiveis > RV().LIMITE_POR_SESSAO ? ` (${RV().LIMITE_POR_SESSAO} por vez)` : ''}</a></div>`;
  else if (!r.total) corpo = '<p>Conclua uma aula: ela entra aqui a partir do dia seguinte.</p>';
  else corpo = '<p>Nada para revisar agora.</p>';
  const extra = [
    r.aguardandoDia ? `${r.aguardandoDia} ${r.aguardandoDia === 1 ? 'aula concluída hoje entra' : 'aulas concluídas hoje entram'} amanhã.` : '',
    r.proxima && !r.disponiveis ? `Próxima revisão marcada: ${quando(r.proxima)}.` : '',
    ST.fsrs.revlog.length ? `Revisões feitas: ${ST.fsrs.revlog.length}.` : ''
  ].filter(Boolean);
  const a = atividades(), v = a.palavras;
  const atalhos = P.treinosTela.atividadesHTML([      // ADRs 0029, 0030, 0033 e 0034
    a.estudou && { id: 'atalho-passeio', href: '#passeio', icone: 'passeio', titulo: 'Passeio pelo Palácio', texto: 'Ande pelo cômodo e lembre o que guardou em cada móvel' },
    v.total ? { id: 'atalho-palavras', href: v.disponiveis ? '#palavras-treino' : '#palavras', icone: 'palavras', n: v.disponiveis, titulo: 'Suas palavras', texto: v.disponiveis ? 'Complete a frase em que ela apareceu' : `${v.total} ${v.total === 1 ? 'guardada' : 'guardadas'}, nenhuma para hoje` }
      : a.estudou && { id: 'atalho-palavras', href: '#palavras', icone: 'palavras', titulo: 'Suas palavras', texto: 'Toque numa palavra da legenda para guardar' },
    a.erros && { id: 'atalho-treino', href: '#treino', icone: 'erros', n: a.erros, titulo: 'Treino dos erros', texto: 'Só o que você errou, até acertar' },
    { id: 'atalho-falar', href: '#falar', icone: 'falar', titulo: 'Falar', texto: 'Conversas, frases de memória e um minuto livre' },
    a.estudou && { id: 'atalho-sombra', href: '#sombra', icone: 'falar', titulo: 'Sombra', texto: 'Repita as frases logo depois do professor' },
    a.estudou && { id: 'atalho-ditado', href: '#ditado', icone: 'ditado', titulo: 'Ditado do professor', texto: 'Ouça um trecho da aula e escreva' },
  ].filter(Boolean));
  return `<div class="panel revhoje" id="revhoje" style="margin-bottom:18px"><h2>Revisar hoje</h2>${corpo}${extra.length ? `<p class="muted small">${extra.join(' ')}</p>` : ''}${atalhos}</div>`;
}

function renderRevisar() {
  const agora = new Date();
  let sx = ST.revisaoAtual;
  if (sx && RV().expirou(sx, agora)) {   // começou em outro dia: as tentativas ficam, a nota não sai
    evidencia({ k: 'interrompida', aula: sx.aula, ctx: 'revisao', questoes: sx.questoes, sessao: sx.id, motivo: 'dia' });
    ST.revisaoAtual = sx = null; REV.fb = null; save();
  }
  if (sx && (!BYID.has(sx.aula) || RV().versoesMudaram(sx, q => { const g = getEx(q); return g ? (g.ex.v || null) : undefined; }))) {
    // o catálogo mudou durante a sessão (questão sumiu ou mudou de versão): a evidência não vale para o conteúdo novo
    evidencia({ k: 'interrompida', aula: sx.aula, ctx: 'revisao', questoes: sx.questoes, sessao: sx.id, motivo: 'catalogo' });
    ST.revisaoAtual = sx = null; REV.fb = null; save();
  }
  if (REV.naoSalvo) {
    // três situações diferentes, três mensagens: cópia guardada, cópia que falhou, gravação que falhou
    const conf = GRAVAR_BLOQUEADO === 'conflito', guardada = conf && CONFLITO.copia === 'guardada';
    const texto = !conf ? 'Não consegui gravar o resultado neste navegador. Ele está só nesta aba: tente salvar de novo ou baixe o progresso.'
      : guardada ? 'Outra aba do site salvou progresso antes desta. Esta revisão foi guardada como cópia na tela Revisão (dá para usar a cópia depois de recarregar).'
      : 'Outra aba do site salvou progresso antes desta, e não consegui guardar a cópia: esta revisão está só nesta aba. Baixe o progresso ou tente guardar a cópia de novo antes de recarregar.';
    const botoes = !conf ? '<button class="btn honey" data-act="rv-salvar" id="nextbtn">Tentar salvar de novo</button><button class="btn ghost" data-act="download">Baixar o progresso</button>'
      : guardada ? '<button class="btn honey" data-act="av-recarregar" id="nextbtn">Recarregar</button><button class="btn ghost" data-act="download">Baixar o progresso</button>'
      // o foco vai para o download, nunca para recarregar (que perderia a única cópia)
      : '<button class="btn honey" data-act="download" id="nextbtn">Baixar o progresso</button><button class="btn ghost" data-act="rv-guardar-copia">Tentar guardar a cópia de novo</button>';
    app.innerHTML = `<section class="band"><div class="wrap"><div class="panel" id="rvnaosalvo" data-copia="${conf ? CONFLITO.copia : 'sem-conflito'}"><h2>Revisão feita, mas ainda não salva</h2>
      <p>${texto}</p>${conf && !guardada && CONFLITO.baixou ? '<p class="muted small">Download solicitado: confira se o arquivo foi salvo.</p>' : ''}
      <div class="row">${botoes}</div></div></div></section>`;
    const n = $('#nextbtn'); if (n) n.focus({ preventScroll: true });
    return;
  }
  if (REV.resultado) {
    app.innerHTML = resultadoHTML(REV.resultado);
    const n = $('#nextbtn'); if (n) n.focus({ preventScroll: true });
    const h = $('#rvres h2'); if (h && REV.anunciado !== 'res' + REV.feitas) { REV.anunciado = 'res' + REV.feitas; anunciar(h.textContent); }
    return;
  }
  if (!sx && revisadasNaSessao() >= RV().LIMITE_POR_SESSAO) { app.innerHTML = pausaRevisaoHTML(); return; }
  if (!sx) {
    const f = RV().fila(ST, agora, RV().LIMITE_POR_SESSAO, aulaExiste);
    if (!f.length) { app.innerHTML = fimRevisaoHTML(); return; }
    const aula = BYID.get(f[0].aula);
    const extra = P.frases.elegivel(aula, ST.aulas[aula.id], agora) ? P.frases.ref(aula.id) : undefined;   // ADR 0031
    const qs = RV().escolherQuestoes(aula, ST, { semAudio: !temAudio(), extra });
    const versoes = {}; for (const q of qs) versoes[q] = getEx(q).ex.v || null;
    ST.revisaoAtual = sx = RV().iniciarCartao(aula.id, qs, agora.toISOString(), RV().novoId(), versoes);
    REV.fb = null; REV.pick = []; REV.tentadas = []; REV.tr = null; save();
  }
  const q = REV.fb ? REV.fb.q : RV().atual(sx);
  if (!q) {
    app.innerHTML = cartaoHTML(sx, null);
    if (!REV.erro) finalizarCartao();
    return;
  }
  // rascunho: o que está no campo continua lá depois de abrir ajuda, regra ou de uma atualização da tela
  const campo = $('#ans'), atual = $('#rvcard');
  if (campo && !campo.disabled && atual && atual.dataset.sessao === String(sx.id) && atual.dataset.q === q) REV.rascunho = { sessao: sx.id, q, texto: campo.value };
  app.innerHTML = cartaoHTML(sx, q);
  focarRevisao();
  if (REV.fb && REV.fb.final && $('#rvfb')) { const g = getEx(q); clipeOferecer(g.src, g.ex, '#rvfb'); }
  const fb = $('#rvfb'), chave = fb ? `${sx.id}|${q}|${sx.regs[q].tentativas.length}|${REV.fb && REV.fb.res}` : null;
  if (fb && chave !== REV.anunciado) { REV.anunciado = chave; anunciar(fb.textContent); }
}

/* Leitor de tela: texto curto numa região viva própria (o <main> é redesenhado a cada ação). */
function anunciar(txt) {
  const r = $('#anuncio'); if (!r) return;
  r.textContent = '';
  setTimeout(() => { r.textContent = String(txt).replace(/\s+/g, ' ').trim(); }, 50);
}

/* Depois de redesenhar o cartão, o foco vai para onde o aluno continua: mesma opção ou palavra
   (ou a vizinha), o campo de resposta com o que ele escreveu, ou o botão de seguir. */
function focarRevisao() {
  const alvo = REV.foco; REV.foco = null;
  const ir = el => { if (el && !el.disabled) { el.focus({ preventScroll: true }); return true; } return false; };
  const lista = s => [...document.querySelectorAll(s)].filter(b => !b.disabled);
  if (ir($('#nextbtn'))) return;
  if (alvo) {
    if (alvo.tipo === 'opt' && ir(lista('[data-act=rv-opt]')[0])) return;
    if (alvo.tipo === 'pick') { const ps = lista('[data-act=rv-pick]'); if (ir(ps[Math.min(alvo.i, ps.length - 1)]) || ir($('[data-act=rv-check]'))) return; }
    if (alvo.tipo === 'unpick') { const us = lista('[data-act=rv-unpick]'); if (ir(us[Math.min(alvo.i, us.length - 1)]) || ir(lista('[data-act=rv-pick]')[0])) return; }
  }
  const ans = $('#ans');
  if (ans && !ans.disabled) { ans.focus({ preventScroll: true }); const n = ans.value.length; try { ans.setSelectionRange(n, n); } catch (e) { /* campo sem seleção */ } return; }
  ir(lista('[data-act=rv-opt]')[0]) || ir(lista('[data-act=rv-pick]')[0]);
}

function cartaoHTML(sx, q) {
  const aula = BYID.get(sx.aula), naFila = RV().fila(ST, new Date(), RV().LIMITE_POR_SESSAO, aulaExiste).length;
  const topo = `<section class="band hero com-movel"><div class="wrap">${P.sala.miniSVG(envOf(aula), 0, aula.ponto)}
    <div class="kicker">Revisão espaçada${naFila ? ` · ${naFila} ${naFila === 1 ? 'aula' : 'aulas'} na fila` : ''}</div>
    <h1>Dia ${aula.dia} · ${esc(aula.movel)}</h1>
    <p class="lead" style="max-width:60ch">Lembre a cena deste ponto do palácio: <b>${esc(aula.titulo)}</b>. Responda sem consultar; a regra aparece no fim.</p>
  </div></section>`;
  if (!q) {
    const msg = REV.erro
      ? `<h2>Não consegui agendar esta revisão</h2><p>${esc(REV.erro)}</p><p class="muted small">Suas respostas estão guardadas. Nada foi perdido.</p><div class="row"><button class="btn honey" data-act="rv-retry">Tentar de novo</button></div>`
      : '<p>Calculando a próxima revisão…</p>';
    return `${topo}<section class="band"><div class="wrap"><div class="panel" id="rvcalc">${msg}</div></div></section>`;
  }
  const { ex: e } = getEx(q), reg = sx.regs[q], pos = sx.questoes.indexOf(q), fb = REV.fb, final = !!(fb && fb.final);
  const dis = final ? 'disabled' : '';
  // depois de uma tentativa errada o campo mantém o que o aluno escreveu, para ele corrigir
  const rascunho = REV.rascunho && REV.rascunho.sessao === sx.id && REV.rascunho.q === q ? REV.rascunho.texto : null;
  const digitado = final ? fb.given : (rascunho != null ? rascunho : (fb && REV.tentadas.length ? REV.tentadas[REV.tentadas.length - 1] : null));
  let body = '';
  if (e.tipo === 'lacuna') {
    const [x, y] = e.frase.split('___');
    body = `<div class="q">${esc(x)}<input type="text" id="ans" aria-label="Resposta" autocomplete="off" autocapitalize="off" spellcheck="false" ${dis} value="${esc(digitado || '')}" style="width:170px;margin:0 6px">${esc(y)} <span class="muted small">(${esc(e.dica)})</span></div>`;
  } else if (e.tipo === 'escolha' || e.tipo === 'parada') {
    body = `<div class="q">${esc(e.frase)}</div><div class="opts">${e.opcoes.map(o => {
      const errada = REV.tentadas.includes(o), certa = final && o === e.resposta;
      return `<button data-act="rv-opt" data-v="${esc(o)}" ${final || errada ? 'disabled' : ''} class="${errada ? 'sel' : ''} ${certa ? 'right' : ''}">${esc(o)}</button>`;
    }).join('')}</div>`;
  } else if (e.tipo === 'ordem') {
    const order = perm(e.palavras.length, hash(q));
    body = `<div class="build" aria-label="Sua frase">${REV.pick.map((k, i) => `<button data-act="rv-unpick" data-pos="${i}" ${dis}>${esc(e.palavras[k])}</button>`).join('') || '<span class="muted small" style="padding:8px">Toque nas palavras abaixo, na ordem certa.</span>'}</div>
      <div class="words">${order.filter(k => !REV.pick.includes(k)).map(k => `<button data-act="rv-pick" data-k="${k}" ${dis}>${esc(e.palavras[k])}</button>`).join('')}</div>`;
  } else if (e.tipo === 'erro') {
    body = `<div class="q">Corrija a frase:</div><p class="wrongs">${esc(e.frase)}</p><textarea id="ans" class="wide grow" rows="1" aria-label="Frase corrigida" autocomplete="off" autocapitalize="off" spellcheck="false" ${dis}>${esc(digitado || e.frase)}</textarea>`;
  } else if (e.tipo === 'traduzir') {
    body = `<div class="q">“${esc(e.pt)}”</div><textarea id="ans" class="wide grow" rows="1" aria-label="Tradução em inglês" placeholder="Escreva em inglês…" autocomplete="off" autocapitalize="off" spellcheck="false" ${dis}>${esc(digitado || '')}</textarea>`;
  } else if (e.tipo === 'ditado') {
    body = `<div class="row" style="margin-top:0"><button class="btn ghost" data-act="say" data-text="${esc(e.en)}">${ICON.play} Ouvir a frase</button><button class="btn ghost" data-act="say-slow" data-text="${esc(e.en)}">Ouvir devagar</button></div>
      <input type="text" id="ans" class="wide" aria-label="O que você ouviu" placeholder="Escreva o que ouviu…" autocomplete="off" spellcheck="false" ${dis} value="${esc(digitado || '')}" style="margin-top:10px">`;
  }
  let fbHTML = '';
  if (fb && !fb.final) fbHTML = '<div class="fb no" id="rvfb"><b>Ainda não.</b> Tente de novo: a resposta só aparece depois.</div>';
  if (fb && fb.final) {
    const diff = !fb.ok && fb.given && COMPARA_PALAVRAS.includes(e.tipo) ? `<div class="small" style="margin-top:4px">${compareWords(expected(e), fb.given).html}</div>` : '';
    fbHTML = `<div class="fb ${fb.ok ? 'ok' : 'no'}" id="rvfb"><b>${NOME_RES[fb.res] || ''}.</b> ${fb.ok ? '' : `Resposta: <b>${esc(expected(e))}</b>`}${diff}</div>
      ${fb.contestavel ? '<button class="btn ghost small" data-act="rv-contest" style="margin-top:8px">Minha resposta também estava certa</button>' : ''}`;
  }
  const trAberta = REV.tr === q || reg.ajuda;
  const botoes = final
    ? `<button class="btn honey" data-act="rv-next" id="nextbtn">${RV().atual(sx) ? 'Próxima pergunta →' : 'Ver resultado →'}</button>`
    : `${['escolha', 'parada'].includes(e.tipo) ? '' : '<button class="btn" data-act="rv-check">Verificar</button>'}
       <button class="btn ghost" data-act="rv-skip">Pular</button>
       ${sx.regraVista ? '' : '<button class="btn ghost" data-act="rv-regra">Não lembro: mostrar a regra</button>'}`;
  return `${topo}<section class="band"><div class="wrap">
    <div class="panel" id="rvcard" data-q="${esc(q)}" data-sessao="${esc(sx.id)}" data-v="${esc(e.v || '')}">
      <div class="pbar"><span><b>Pergunta ${pos + 1} de ${sx.questoes.length}</b></span><span class="small muted">${reg.tentativas.length ? `${reg.tentativas.length}ª tentativa feita` : 'primeira tentativa'}</span></div>
      <div class="meter"><i style="width:${(pos + (final ? 1 : 0)) / sx.questoes.length * 100}%"></i></div>
      <div class="ex">
        <div class="exhead"><div class="extag">${TIPO[e.tipo]}</div>
          ${e.trad && !final ? `<button class="icon flagbtn ${trAberta ? 'on' : ''}" data-act="rv-tr" aria-pressed="${trAberta}" aria-label="Ver a frase em português (conta como ajuda)" title="Ver em português (conta como ajuda)">${FLAG_BR}</button>` : ''}</div>
        ${body}
        ${e.trad && trAberta ? `<p class="expt" lang="pt-BR">${FLAG_BR} ${esc(e.trad)}</p>` : ''}
        ${fbHTML}
        <div class="row">${botoes}</div>
      </div>
    </div>
    ${sx.regraVista ? `<div class="panel" style="margin-top:14px"><h3>A regra (as próximas respostas contam como ajuda)</h3>${regraHTML(BYID.get(sx.aula))}</div>` : ''}
  </div></section>`;
}

function confere(e, given) {
  if (['escolha', 'cena', 'parada'].includes(e.tipo)) return given === e.resposta;
  if (e.tipo === 'ordem') return sameText(given, e.palavras.join(' '));
  if (e.tipo === 'ditado') return sameText(given, e.en);
  return e.resposta.some(r => sameText(given, r));
}

function rvResponder(given) {
  const sx = ST.revisaoAtual, q = sx && RV().atual(sx); if (!q) return;
  const { ex: e, src } = getEx(q);
  const ok = confere(e, given), ajuda = RV().ajudaAtual(sx, q);
  const res = RV().tentar(sx, q, ok);
  evidencia({ k: 'tentativa', q, aula: src.id, ctx: 'revisao', sessao: sx.id, n: sx.regs[q].tentativas.length, ok, assist: !!ajuda, ajuda, v: e.v || null });
  if (res === 'pendente') { REV.tentadas.push(given); REV.pick = []; REV.fb = { q, final: false }; }
  else REV.fb = { q, final: true, ok, res, given, contestavel: !ok && CONTESTAVEIS.includes(e.tipo) };
  save(); render();
}

async function revAcao(act, b) {
  const sx = ST.revisaoAtual;
  if (act === 'rv-seguir') { REV.resultado = null; render(); window.scrollTo(0, 0); return; }
  if (act === 'rv-mais') { ST.pausaRevisao = { dia: today(), base: revisadasHoje() }; save(); render(); window.scrollTo(0, 0); return; }
  if (act === 'rv-retry') { REV.erro = null; render(); return; }
  if (act === 'rv-guardar-copia') { if (!(await guardarCopiaDoConflito())) toast('Ainda não consegui guardar a cópia. Baixe o progresso.'); render(); return; }
  if (act === 'rv-salvar') { if (await save()) { REV.resultado = REV.naoSalvo; REV.naoSalvo = null; REV.feitas++; } render(); return; }
  if (!sx) return;
  if (act === 'rv-next') { REV.fb = null; REV.tentadas = []; REV.pick = []; REV.tr = null; REV.rascunho = null; render(); window.scrollTo(0, 0); return; }
  if (act === 'rv-contest' && REV.fb) {
    const q = REV.fb.q, res = RV().contestar(sx, q);
    const ev = [...ST.eventos].reverse().find(x => x.k === 'tentativa' && x.q === q && x.ctx === 'revisao'); if (ev) { ev.ok = true; ev.contestada = true; }
    REV.fb = { ...REV.fb, ok: true, res, contestavel: false }; save(); render(); return;
  }
  const q = RV().atual(sx); if (!q || (REV.fb && REV.fb.final)) return;
  const { ex: e } = getEx(q);
  // a ação vale só para a tela da sessão, questão e versão atuais (a tela pode ter ficado para trás
  // depois de uma atualização vinda de outra aba ou de uma troca do progresso)
  const card = $('#rvcard');
  if (!card || card.dataset.sessao !== String(sx.id) || card.dataset.q !== q || card.dataset.v !== String(e.v || '')) {
    toast('A tela estava desatualizada e foi recarregada. Nada foi registrado.'); render(); return;
  }
  if (act === 'rv-opt') { REV.foco = { tipo: 'opt' }; rvResponder(b.dataset.v); }
  else if (act === 'rv-check') {
    if (e.tipo === 'ordem') { if (REV.pick.length < e.palavras.length) return toast('Use todas as palavras.'); rvResponder(REV.pick.map(k => e.palavras[k]).join(' ')); }
    else { const v = ($('#ans') || {}).value || ''; if (!v.trim()) return toast('Escreva sua resposta.'); rvResponder(v); }
  }
  else if (act === 'rv-pick') {
    const i = [...document.querySelectorAll('[data-act=rv-pick]')].indexOf(b);
    REV.pick.push(+b.dataset.k); REV.foco = { tipo: 'pick', i: Math.max(0, i) }; render();
  }
  else if (act === 'rv-unpick') { REV.pick.splice(+b.dataset.pos, 1); REV.foco = { tipo: 'unpick', i: +b.dataset.pos }; render(); }
  else if (act === 'rv-skip') {
    RV().pular(sx, q); evidencia({ k: 'pulou', q, aula: sx.aula, ctx: 'revisao', sessao: sx.id, v: (getEx(q).ex.v || null) });
    REV.fb = { q, final: true, ok: false, res: 'pulada' }; save(); render();
  }
  else if (act === 'rv-regra') { RV().marcarRegra(sx); evidencia({ k: 'regra', aula: sx.aula, ctx: 'revisao', sessao: sx.id }); save(); render(); }
  else if (act === 'rv-tr') { RV().marcarAjuda(sx, q); REV.tr = q; save(); render(); }
}

/* a nota vai uma vez só para o FSRS, quando todas as perguntas do cartão estão resolvidas */
async function finalizarCartao() {
  if (REV.ocupado) return; REV.ocupado = true;
  const sx = ST.revisaoAtual;
  if (!sx.id) sx.id = RV().novoId();
  // a operação pertence a este progresso e a esta sessão; se um deles mudar durante a espera, é descartada
  const epoca = EPOCA, sessao = sx.id;
  const valida = () => EPOCA === epoca && ST.revisaoAtual && ST.revisaoAtual.id === sessao && !ST.fsrs.revlog.some(r => r.sessao === sessao);
  try {
    const nota = RV().nota(sx); if (nota == null) throw new Error('há perguntas sem resposta');
    const ag = await agendador();
    if (!valida()) { REV.ocupado = false; if (location.hash === '#revisar') render(); return; }
    const ent = ST.fsrs.cartoes[String(sx.aula)], agora = new Date();
    const antes = ent && ent.cartao ? ent.cartao : null;
    const saida = await ag.revisar(antes, nota, agora, sx.aula);
    if (!valida()) { REV.ocupado = false; if (location.hash === '#revisar') render(); return; }
    RV().aplicarRevisao(ST, sx, nota, saida, ag.descricao, agora.toISOString(), antes);
    const resultado = { aula: sx.aula, nota, dueAt: saida.cartao.dueAt, resultados: RV().resultados(sx), questoes: sx.questoes };
    ST.revisaoAtual = null; REV.fb = null;
    if (ST.plano) ST.plano.hoje.revisao=0;
    // o resultado só aparece depois de a revisão estar gravada (transação confirmada)
    if (await save()) { REV.resultado = resultado; REV.feitas++; }
    else REV.naoSalvo = resultado;
  } catch (e) { REV.erro = e && e.message || String(e); }
  REV.ocupado = false;
  if (location.hash === '#revisar') render();
}

function resultadoHTML(r) {
  const aula = BYID.get(r.aula), maisFila = RV().fila(ST, new Date(), RV().LIMITE_POR_SESSAO, aulaExiste).length;
  const tag = { 1: 'incorreta', 2: 'pouco_natural', 3: 'correta', 4: 'correta' }[r.nota];
  return `<section class="band hero"><div class="wrap">
    <div class="kicker">Revisão espaçada</div><h1>${esc(aula.titulo)}</h1>
    <p class="lead">Dia ${aula.dia} · ponto ${aula.ponto}, ${esc(aula.movel)}</p>
  </div></section>
  <section class="band"><div class="wrap"><div class="cols2">
    <div class="panel" id="rvres" data-nota="${r.nota}">
      <h2>Resultado: <span class="tag ${tag}">${P.classificar.NOME_NOTA[r.nota]}</span></h2>
      <ul class="regra">${r.questoes.map((q, i) => { const { ex: e } = getEx(q); return `<li>${TIPO[e.tipo]}: <b>${NOME_RES[r.resultados[i]]}</b></li>`; }).join('')}</ul>
      <p>Próxima revisão desta aula: <b>${quando(r.dueAt)}</b>.</p>
      <p class="muted small">A nota sai das respostas: tudo certo de primeira e sem ajuda é Bom; acertar na segunda tentativa, sem ajuda, é Difícil; errar, pular, precisar ver a regra ou responder com a tradução aberta é Errei (a tradução entrega o que você deveria lembrar). Essa regra é uma decisão de engenharia e será revista com o histórico real.</p>
      <div class="row"><button class="btn honey" data-act="rv-seguir" id="nextbtn">${maisFila ? 'Próxima aula →' : 'Concluir'}</button><a class="btn ghost" href="#aula-${aula.id}">Abrir a aula</a></div>
    </div>
    <div class="panel"><div class="res-movel">${P.sala.movelSVG({ env: envOf(aula), n: aula.ponto, uid: 'rv', brilho: r.nota > 1 ? 1 : .45, simbolos: simbolosDe(aula), pintar: r.nota > 1 })}</div>
      <h3>${r.nota > 1 ? 'Repintado' : 'Ainda desbotando'}: ${esc(aula.movel)}</h3>${(ST.aulas[aula.id] || {}).minhaCena ? `<p><b>Sua cena:</b> ${esc(ST.aulas[aula.id].minhaCena)}</p>` : ''}<p>${esc(aula.cena)}</p>${regraHTML(aula)}
      ${r.questoes.map(q => { const { ex: e } = getEx(q); return e.explica ? `<p class="small muted">${esc(e.explica)}</p>` : ''; }).join('')}
    </div>
  </div></div></section>`;
}

/* Limite por sessão: depois de 10 aulas, uma pausa. Continuar é escolha explícita do aluno.
   A contagem vem do revlog (revisões de hoje), não da memória da página: recarregar não pula a
   pausa. 'Revisar mais 10' guarda no progresso a partir de onde contar. */
const revisadasHoje = () => ST.fsrs.revlog.filter(r => P.tempo.diaLocal(r.t) === today()).length;
function revisadasNaSessao() {
  const p = ST.pausaRevisao, base = p && p.dia === today() ? p.base : 0;
  return revisadasHoje() - base;
}
function pausaRevisaoHTML() {
  const resto = RV().fila(ST, new Date(), RV().LIMITE_POR_SESSAO, aulaExiste).length;
  return `<section class="band hero"><div class="wrap"><div class="kicker">Revisão espaçada</div>
    <h1>Boa pausa</h1>
    <p class="lead">Você revisou ${revisadasNaSessao()} aulas agora. Revisar demais de uma vez cansa e piora a memória das últimas.
    ${resto ? `Ainda ${resto === 1 ? 'há 1 aula' : `há ${resto}${resto >= RV().LIMITE_POR_SESSAO ? ' ou mais' : ''} aulas`} na fila; ela continua amanhã ou quando você voltar.` : ''}</p>
    <div class="row"><a class="btn honey" href="#palacio" id="nextbtn">Ir para o palácio</a>${resto ? '<button class="btn ghost" data-act="rv-mais">Revisar mais 10</button>' : ''}</div>
  </div></section>`;
}

function fimRevisaoHTML() {
  const r = RV().resumo(ST, new Date(), aulaExiste);
  return `<section class="band hero"><div class="wrap"><div class="kicker">Revisão espaçada</div>
    <h1>${REV.feitas ? 'Revisão em dia' : 'Nada para revisar agora'}</h1>
    <p class="lead">${REV.feitas ? `Você revisou ${REV.feitas} ${REV.feitas === 1 ? 'aula' : 'aulas'} agora.` : 'Volte quando uma revisão vencer.'}
    ${r.proxima ? ` Próxima: ${quando(r.proxima)}.` : ''}${r.aguardandoDia ? ` ${r.aguardandoDia} ${r.aguardandoDia === 1 ? 'aula entra' : 'aulas entram'} amanhã.` : ''}</p>
    <div class="row"><a class="btn honey" href="#palacio">Ir para o palácio</a><a class="btn ghost" href="#revisao">Voltar à revisão</a></div>
  </div></section>`;
}

/* ---------- player do YouTube ---------- */
/* Regras do YouTube (ADR 0037): nada fica por cima do player, os controles são os dele e o play sempre funciona.
   A legenda própria, a tradução e as perguntas ficam embaixo do vídeo. */
const CC_KEY = 'palacio-cc', caps = {};
const ccOn = () => { try { return localStorage.getItem(CC_KEY) !== '0'; } catch (e) { return true; } };
// tradução em português: desligada por padrão (o aluno tenta primeiro só com o inglês)
const PT_KEY = 'palacio-pt';
const ptOn = () => { try { return localStorage.getItem(PT_KEY) === '1'; } catch (e) { return false; } };
const FLAG_BR = '<svg class="flag" viewBox="0 0 28 20" aria-hidden="true"><rect width="28" height="20" rx="3" fill="#169c46"/><path d="M14 3 25 10 14 17 3 10z" fill="#fcd116"/><circle cx="14" cy="10" r="4.1" fill="#1f3a93"/><path d="M10.2 9.2c2.6-.6 5.3-.2 7.6 1.2" stroke="#fff" stroke-width=".8" fill="none"/></svg>';
function ytCaptionsOff() { try { player.unloadModule('captions'); player.unloadModule('cc'); } catch (e) { /* módulo já fora */ } }
function loadCaps(l) {
  if (!l.video.legenda || caps[l.video.id]) return;
  caps[l.video.id] = [];
  fetch(P.versao.dado(`data/legendas/${l.video.id}.json`)).then(r => r.ok ? r.json() : []).then(d => { caps[l.video.id] = d; }).catch(() => {});
}
/* A legenda fica com metade dentro do vídeo (ADR 0050). Com o mouse no vídeo, ou logo depois de um toque nele, ela desce: ali ficam os controles do YouTube.
   Só volta a subir quando o mouse sai do bloco inteiro, para a palavra não fugir de quem vai tocar nela. */
const TELA = '.vwrap,.cn-tela';
const descerLegenda = tela => { for (const t of document.querySelectorAll(TELA)) t.classList.toggle('baixa', t === tela); };
document.addEventListener('pointerover', e => {
  if (e.pointerType === 'touch' || !e.target.closest) return;
  const tela = e.target.closest(TELA); if (!tela) return descerLegenda(null);
  if (e.target.closest('.video,.sb-palco.tocando')) descerLegenda(tela);
});
document.documentElement.addEventListener('pointerleave', () => descerLegenda(null));
window.addEventListener('blur', () => setTimeout(() => {                 // tocar no player leva o foco para dentro dele: é o único sinal no celular
  const f = document.activeElement, tela = f && f.tagName === 'IFRAME' && f.closest(TELA);
  if (!tela || !matchMedia('(hover: none)').matches) return;
  descerLegenda(tela); setTimeout(() => { descerLegenda(null); if (document.activeElement === f) f.blur(); }, 4000);
}, 0));
let capTxt = null, ptTxt = null, espiando = null, LOOP = null;
// cada linha: [aparece, começa, termina, frase, tradução]. Parado numa pausa, nada do que vem depois dela aparece.
let linhaAlvo = null;         // frase escolhida nos botões: fica até o vídeo chegar nela (num bloco com um tempo só, o trecho começa em frases anteriores)
let linhaAtual = -1;          // última linha que passou: continua à vista no silêncio, para dar tempo de tocar numa palavra
function vcaption(l, t) {
  const box = $('#vcap'), ptb = $('#vpt-t'), c = caps[l.video.id] || [];
  if (!box && !ptb) return;
  const lim = pz && pz.fase !== 'resultado' && player && player.getPlayerState() !== 1 ? (l.paradas || [])[pz.i].t : null;
  let v = c.length ? P.legenda.visivel(c, t, lim) : null;
  if (linhaAlvo !== null) { if (lim === null && c[linhaAlvo] && P.legenda.indice(c, t) < linhaAlvo && t > c[linhaAlvo][1] - 20) v = { i: linhaAlvo, linha: c[linhaAlvo] }; else linhaAlvo = null; }
  if (v) { if (v.i !== linhaAtual) espiando = null; linhaAtual = v.i; }
  else if (c.length && (P.legenda.indice(c, t, lim) !== linhaAtual)) linhaAtual = P.legenda.indice(c, t, lim);
  const linha = c[linhaAtual] || null, mostrar = ccOn() || espiando === linhaAtual;
  const chave = !linha ? '' : mostrar ? linha[3] : '\u0000' + linhaAtual;
  if (box && chave !== capTxt) {
    capTxt = chave;
    if (linha) box.innerHTML = mostrar ? `<span class="vcap-t">${palavrasHTML(linha[3])}</span>` : '<button class="vcap-espiar" data-act="espiar">Ouça de novo ou toque para ver a frase</button>';
  }
  if (box) box.classList.toggle('passou', !v);
  const pt = linha && ptOn() ? (linha[4] || '') : '';
  if (ptb && pt !== ptTxt) { ptTxt = pt; ptb.textContent = pt; }
}
/* Texto em inglês com cada palavra tocável. */
const palavrasHTML = txt => P.vocabulario.dividir(txt).map(x => x.palavra ? `<button class="pal" data-act="palavra" data-p="${esc(x.t)}">${esc(x.t)}</button>` : esc(x.t)).join('');
function tocar() { parar(null); PAR.livre = true; if (player && player.playVideo) player.playVideo(); }
/* Repetir a frase: o trecho entre o começo e o fim da linha toca em círculo até desligar. */
function lacoPintar() { const b = $('#lin-rep'); if (b) { b.classList.toggle('sel', !!LOOP); b.setAttribute('aria-pressed', !!LOOP); b.innerHTML = `${ICON.rep} ${LOOP ? 'Parar de repetir' : 'Repetir a frase'}`; } }
function irLinha(l, i, laco) {
  const c = caps[l.video.id] || [], tr = P.legenda.trecho(c, i); if (!tr || !player || !player.seekTo) return false;
  if (laco) LOOP = { i, ...tr };
  linhaAtual = linhaAlvo = i; player.seekTo(tr.ini, true); tocar(); lacoPintar(); return true;
}
function linhaAcao(act, l) {
  const c = caps[l.video.id] || [];
  if (!c.length || !player || !player.getCurrentTime) return toast('A legenda ainda está carregando.');
  if (act === 'lin-rep') { if (LOOP) { LOOP = null; lacoPintar(); } else { if (pz && pz.fase !== 'resultado') pzClose(); irLinha(l, Math.max(0, linhaAtual), true); } return; }
  const base = LOOP ? LOOP.i : Math.max(0, linhaAtual);
  irLinha(l, Math.max(0, Math.min(c.length - 1, base + (act === 'lin-ant' ? -1 : 1))), !!LOOP);
}
function mountPlayer(l) {
  clearInterval(tick); clearInterval(pzTick); pz = null; player = null; capTxt = null; ptTxt = null;
  LOOP = null; linhaAtual = -1; linhaAlvo = null; espiando = null; Object.assign(PAR, { tocou: false, livre: false, modo: null, desde: 0 });
  loadCaps(l);
  if (!$('#yt')) return;
  if (!window.YT || !window.YT.Player) {
    if (!document.getElementById('ytapi')) { const sc = document.createElement('script'); sc.id = 'ytapi'; sc.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(sc); }
    window.onYouTubeIframeAPIReady = () => { const cur = currentLesson(); if (cur) mountPlayer(cur); };
    return;
  }
  const s = S(l.id);
  const velocidade = vincularVelocidade($('#vtaxa'), ST.plano?.config.velocidade);
  player = new YT.Player('yt', {
    videoId: videoId(l), playerVars: { rel: 0, controls: 1, fs: 0, cc_load_policy: l.video.legenda ? 0 : 1, cc_lang_pref: 'en', hl: 'pt-BR', playsinline: 1 },
    events: {
      onError: () => { const box = $('.video'); if (box) box.outerHTML = `<div class="vlink"><h3>${esc(l.video.nome)}</h3><p>Este vídeo não pôde ser carregado agora. <a href="https://www.youtube.com/watch?v=${encodeURIComponent(videoId(l))}" target="_blank" rel="noopener noreferrer">Tentar no YouTube ↗</a></p></div>`; },
      onReady: e => {
        if (l.video.legenda) ytCaptionsOff();
        velocidade.pronto(e.target);
        // com o plano ligado, o vídeo já abre no primeiro trecho que falta ver
        const de = ST.plano ? P.plano.retomar(ST.aulas[l.id], P.duracoes.segundos[l.video.id]) : 0;
        if (de > 0 && e.target.cueVideoById) e.target.cueVideoById({ videoId: videoId(l), startSeconds: de });
      },
      onPlaybackRateChange: e => velocidade.mudou(e.data),
      onStateChange: e => { if (e.data === 1 && l.video.legenda) ytCaptionsOff(); }
    }
  });
  pzWatch(l);
  let ultimoTempo = null, ouvindo = 0;
  const seen = (s.seen || '').padEnd(100, '0').split('');
  tick = setInterval(() => {
    if (!player || player.getPlayerState?.() !== 1) { ultimoTempo = null; return; }
    const dur = player.getDuration(), t = player.getCurrentTime(); if (!dur) return;
    const pctAnterior = s.pct || 0;
    P.plano.marcarTrecho(seen, dur, ultimoTempo, t, player.getPlaybackRate?.() || 1);
    ultimoTempo = t;
    if (!document.hidden && !GRAVAR_BLOQUEADO) { P.escuta.somar(ST, today(), 1); if (++ouvindo % 30 === 0) save(); }   // ADR 0036
    s.seen = seen.join(''); s.pct = seen.filter(x => x === '1').length;
    const bar = $('#pct'), txt = $('#pcttxt'); if (bar) bar.style.width = s.pct + '%'; if (txt) txt.textContent = s.pct + '% assistido';
    if (s.pct >= 80 && !s.viu) {
      s.viu = true; save(); toast('80% assistido: exercícios liberados!');
      const vb = $('[data-act=viu]'); if (vb) { vb.disabled = true; vb.textContent = 'Vídeo assistido ✓'; }
      const s1 = $('[data-act=step][data-n="1"]'); if (s1) { s1.classList.add('ok'); s1.querySelector('.badge').textContent = '✓'; }
      const s2 = $('[data-act=step][data-n="2"]'); if (s2) s2.disabled = false;
      return;
    }
    if (Math.floor(s.pct / 5) > Math.floor(pctAnterior / 5)) save();
  }, 1000);
}
function currentLesson() { const m = location.hash.match(/^#aula-(\d+)$/); return m ? BYID.get(+m[1]) : null; }

/* ---------- Passeio pelo Palácio (ADR 0029) ----------
   Autoavaliação: grava só a evidência 'passeio'. Não muda cartão FSRS e não guarda o rascunho digitado. */
const PS = { hash: null, passos: [], i: 0, mostrado: false, marcas: [], sessao: null, rascunho: '', ocupado: false };
function roteiroPasseio(dia) {
  const pa = P.passeio;
  if (dia) return pa.escolher({ aulas: LESSONS, estado: ST, dia });
  const venc = RV().fila(ST, new Date(), 50, aulaExiste).map(x => x.aula);
  if (venc.length) return pa.escolher({ aulas: LESSONS, estado: ST, vencidas: venc });
  const doDia = pa.escolher({ aulas: LESSONS, estado: ST, dia: currentDay() });
  if (doDia.length) return doDia;
  return pa.escolher({ aulas: LESSONS, estado: ST, vencidas: LESSONS.filter(a => pa.jaEstudada(ST, a.id)).map(a => a.id).slice(-pa.LIMITE) });
}
function renderPasseio() {
  const T = P.memorizacaoTela, m = location.hash.match(/^#passeio(?:-dia-(\d+))?$/);
  if (PS.hash !== location.hash) Object.assign(PS, { hash: location.hash, passos: roteiroPasseio(m && m[1] ? +m[1] : null), i: 0, mostrado: false, marcas: [], sessao: RV().novoId('p'), rascunho: '', ocupado: false, pista: false, novos: false, camera: null });
  if (!PS.passos.length) { app.innerHTML = T.passeioVazioHTML(); return; }
  if (PS.i >= PS.passos.length) {
    const rever = [...new Map(PS.passos.filter((p, k) => PS.marcas[k] <= 2).map(p => [p.aula, BYID.get(p.aula)])).values()].map(a => ({ id: a.id, titulo: a.titulo }));
    app.innerHTML = T.passeioFimHTML({ resumo: P.passeio.resumo(PS.marcas), rever });
    const h = $('#ps-fim'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); anunciar(h.textContent); }
    return;
  }
  const passo = PS.passos[PS.i], aula = BYID.get(passo.aula), env = envOf(aula), s = ST.aulas[aula.id] || {};
  const lugar = passo.formato === 'lugar', veSala = lugar || PS.mostrado;
  // na pista por âncora o lugar também faz parte da resposta: aparece só o símbolo, sem o móvel
  const palco = veSala ? P.sala.palcoSVG({ env, n: aula.ponto, uid: 'ps', simbolos: simbolosDe(aula), mostrarSimbolos: PS.mostrado || PS.pista, novos: PS.novos })
    : `<div class="palco-objeto"><span aria-hidden="true">${esc((SIMBOLOS[aula.id] || [])[passo.ancora] || '❔')}</span></div>`;
  app.innerHTML = T.passeioPassoHTML({ i: PS.i, n: PS.passos.length, pista: P.passeio.pista(passo, aula, a => envOf(a).nome), mostrado: PS.mostrado, aula, regraHTML: regraHTML(aula), exemplos: aula.exemplos.slice(0, 2), rascunho: PS.rascunho,
    palcoHTML: palco, podePista: lugar && !PS.pista && simbolosDe(aula).length > 0, minhaCena: s.minhaCena || '', simbolos: SIMBOLOS[aula.id] || [] });
  PS.novos = false;
  if (veSala) {
    const svg = $('.palco'), alvo = P.sala.camera(aula.ponto), c = PS.camera;
    if (!c || c.env !== env.n) moverCamera(svg, P.sala.INTEIRA, alvo, 1100);
    else if (c.n !== aula.ponto) moverCamera(svg, P.sala.camera(c.n), alvo, 1000);
    PS.camera = { env: env.n, n: aula.ponto };
  }
}
function passeioAcao(act, b) {
  if (act === 'ps-de-novo') { PS.hash = null; render(); const h = $('#ps-pista'); if (h) h.focus({ preventScroll: true }); return; }
  if (!PS.passos.length || PS.i >= PS.passos.length || PS.ocupado) return;
  if (act === 'ps-mostrar') {
    const campo = $('#ps-rascunho'); PS.rascunho = campo ? campo.value : '';
    PS.novos = !PS.pista; PS.mostrado = true; renderPasseio();
    const r = $('#ps-resposta'); if (r) r.focus({ preventScroll: false });
    anunciar('Resposta mostrada. Marque como foi lembrar.');
  } else if (act === 'ps-dica' && !PS.mostrado) {
    const campo = $('#ps-rascunho'); PS.rascunho = campo ? campo.value : '';
    PS.pista = true; PS.novos = true; renderPasseio(); focar('#ps-mostrar'); anunciar('Símbolos mostrados no móvel.');
  } else if (act === 'ps-marca' && PS.mostrado) {
    const marca = +b.dataset.m, passo = PS.passos[PS.i];
    try { P.passeio.registrar(ST, passo, marca, agoraIso(), PS.sessao, PS.pista); } catch (e) { console.warn('[passeio]', e); return toast('Não consegui registrar esta marca.'); }
    PS.marcas.push(marca); PS.i++; PS.mostrado = false; PS.rascunho = ''; PS.pista = false;
    save(); renderPasseio(); window.scrollTo(0, 0);
    const h = $('#ps-pista'); if (h) { h.focus({ preventScroll: true }); anunciar(h.textContent); }
  }
}

/* ---------- Ditado com trechos do vídeo (ADR 0030) ----------
   O player do YouTube toca só o trecho (início e fim). Sem o vídeo, cai na voz sintética que já existia.
   A tentativa é evidência 'tentativa' com ctx 'ditado-video'; não muda cartão FSRS. */
const DV = { hash: null, dados: null, falhou: false, trechos: [], i: 0, fase: 'ouvir', modo: 'video', pronto: false, tocando: false, ouvidas: 0, velocidade: 1,
  resposta: '', resultado: null, acertos: 0, erroPlayer: '', sessao: null, player: null, ocupado: false };
let DITADOS_P = null;
const carregarDitados = () => (DITADOS_P ||= fetch(P.versao.dado('data/ditados.json')).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(e => { DITADOS_P = null; throw e; }));
function ytPronto() {
  return new Promise((ok, falha) => {
    if (window.YT && window.YT.Player) return ok();
    const ant = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { try { if (ant) ant(); } finally { ok(); } };
    if (!document.getElementById('ytapi')) {
      const sc = document.createElement('script'); sc.id = 'ytapi'; sc.src = 'https://www.youtube.com/iframe_api'; sc.onerror = () => falha(new Error('yt')); document.head.appendChild(sc);
    }
    setTimeout(() => falha(new Error('tempo esgotado')), 10000);
  });
}
function dvEncerrar() { DV.hash = null; dvParar(); if (DV.player) { try { DV.player.destroy(); } catch (e) { /* já fora da página */ } DV.player = null; } }
const dvParar = () => { if (DV.parar) { DV.parar(); DV.parar = null; } };
const dvModelo = () => ({ i: DV.i, n: DV.trechos.length, fase: DV.fase, modo: DV.modo, pronto: DV.pronto, ouvidas: DV.ouvidas, maxOuvidas: P.ditados.MAX_OUVIDAS, velocidade: DV.velocidade,
  tocando: DV.tocando, parte: DV.trechos[DV.i] && DV.trechos[DV.i].folga ? P.ditados.parte(DV.trechos[DV.i].en) : null, resposta: DV.resposta, resultado: DV.resultado, erroPlayer: DV.erroPlayer });
function dvAtualizar() {
  const c = $('#dv-controles'); if (c) c.innerHTML = P.memorizacaoTela.ditadoControlesHTML(dvModelo());
  const v = $('#dv-player'); if (v) v.classList.toggle('parado', !DV.tocando);      // parado, o player sai da tela (ADR 0037)
}
/* Toca um trecho do começo certo ao fim certo e avisa quando para (fim, pausa ou vídeo acabado). Devolve uma função que desiste. */
function tocarTrecho(p, { ini, fim, taxa = 1 }, aoParar) {
  let viu = false, parado = 0; const t0 = Date.now(), limite = (fim - ini) * 1000 / taxa + 25000;
  try { p.setPlaybackRate(taxa); p.seekTo(ini, true); p.playVideo(); } catch (e) { /* o vigia espera o player responder */ }
  const vig = setInterval(() => {
    let x = 0, st = -1; try { x = p.getCurrentTime(); st = p.getPlayerState(); } catch (e) { /* saiu */ }
    if (st === 1 && x >= ini - 1.5 && x < fim) viu = true;             // antes disso o player ainda informa a posição anterior
    parado = viu && st === 2 ? parado + 1 : 0;
    if (!(viu && (x >= fim || st === 0 || parado > 4)) && Date.now() - t0 < limite) return;
    clearInterval(vig); try { p.pauseVideo(); } catch (e) { /* saiu */ } aoParar();
  }, 60);
  return () => clearInterval(vig);
}
function dvNovoTrecho() {
  dvParar();
  if (DV.player) { try { DV.player.destroy(); } catch (e) { /* ignorar */ } DV.player = null; }
  Object.assign(DV, { fase: 'ouvir', pronto: false, tocando: false, ouvidas: 0, resposta: '', resultado: null, erroPlayer: '', modo: 'video', ocupado: false });
}
function renderDitado() {
  const T = P.memorizacaoTela;
  if (DV.hash !== '#ditado') {
    dvEncerrar(); DV.hash = '#ditado';
    Object.assign(DV, { dados: null, falhou: false, trechos: [], i: 0, acertos: 0, sessao: RV().novoId('d') });
    dvNovoTrecho();
    app.innerHTML = T.ditadoVazioHTML('carregando');
    carregarDitados().then(d => {
      if (DV.hash !== '#ditado') return;
      DV.dados = d; DV.trechos = P.ditados.escolher({ ditados: d, estado: ST }).filter(t => P.ditados.versaoAtual(t, P.frases.hash32));
      renderDitado();
    }, () => { if (DV.hash === '#ditado') { DV.falhou = true; renderDitado(); } });
    return;
  }
  if (DV.falhou) { app.innerHTML = T.ditadoVazioHTML('erro'); return; }
  if (!DV.dados) { app.innerHTML = T.ditadoVazioHTML('carregando'); return; }
  if (!DV.trechos.length) { app.innerHTML = T.ditadoVazioHTML('nenhum'); return; }
  if (DV.i >= DV.trechos.length) {
    app.innerHTML = T.ditadoFimHTML({ acertos: DV.acertos, total: DV.trechos.length });
    const h = $('#dv-fim'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); anunciar(h.textContent); }
    return;
  }
  if (DV.modo === 'voz' && !temAudio()) { app.innerHTML = T.ditadoVazioHTML('sem-som'); return; }
  app.innerHTML = T.ditadoPassoHTML(dvModelo());
  if (DV.fase === 'ouvir' && DV.modo === 'video' && !DV.player) dvMontarPlayer();
  else if (DV.modo === 'voz') { DV.pronto = true; dvAtualizar(); }
}
async function dvMontarPlayer() {
  const t = DV.trechos[DV.i], marca = DV.i;
  const cair = msg => { if (DV.i !== marca || DV.hash !== '#ditado') return; DV.modo = 'voz'; DV.erroPlayer = msg; DV.pronto = true; renderDitado(); };
  try { await ytPronto(); } catch (e) { return cair('Não consegui carregar o vídeo. O ditado usa a voz sintética.'); }
  if (DV.i !== marca || DV.hash !== '#ditado' || !$('#dv-yt')) return;
  DV.player = new window.YT.Player('dv-yt', {
    videoId: t.vid, width: '100%', height: '200',
    playerVars: { controls: 0, rel: 0, modestbranding: 1, playsinline: 1, disablekb: 1, fs: 0, cc_load_policy: 0, iv_load_policy: 3, origin: location.origin },
    events: {
      onReady: () => { DV.pronto = true; dvAtualizar(); },
      onError: () => cair('O vídeo não pôde ser tocado aqui. O ditado usa a voz sintética.'),
    },
  });
}
function dvFalarVoz(texto, taxa) {
  if (cap.tts) { cap.tts.speak(texto, { language: 'en', rate: taxa }).catch(() => {}); return; }
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(texto); u.lang = 'en-US'; u.rate = taxa;
  const v = speechSynthesis.getVoices().find(x => /^en([-_]|$)/i.test(x.lang || '')); if (v) u.voice = v;
  speechSynthesis.speak(u);
}
function dvRegistrar(ok, given) {
  const t = DV.trechos[DV.i];
  const campo = $('#dv-resp'); DV.resposta = campo ? campo.value : DV.resposta;
  try { P.ditados.registrar(ST, t, { ok, ouvidas: DV.ouvidas, velocidade: DV.velocidade, sessao: DV.sessao, origem: DV.modo }, agoraIso()); } catch (e) { console.warn('[ditado]', e); toast('Não consegui registrar esta tentativa.'); }
  if (ok) DV.acertos++;
  DV.resultado = { ok, en: t.en, pt: t.pt, aula: t.aula, diffHTML: !ok && given ? compareWords(t.en, given).html : '' };
  DV.fase = 'resultado';
  dvParar();
  if (DV.player) { try { DV.player.stopVideo(); DV.player.destroy(); } catch (e) { /* ignorar */ } DV.player = null; }
  DV.tocando = false;
  save(); renderDitado();
  const r = $('#dv-res'); if (r) { r.focus({ preventScroll: true }); anunciar(r.textContent); }
}
function ditadoAcao(act, b) {
  const t = DV.trechos[DV.i];
  if (act === 'dv-de-novo') { dvEncerrar(); render(); return; }
  if (!t || DV.ocupado) return;
  if (act === 'dv-vel' && DV.fase === 'ouvir') { DV.velocidade = +b.dataset.v === 0.75 ? 0.75 : 1; dvAtualizar(); const o = $('#dv-ouvir'); if (o && !o.disabled) o.focus({ preventScroll: true }); }
  else if (act === 'dv-ouvir' && DV.fase === 'ouvir' && DV.pronto && !DV.tocando && DV.ouvidas < P.ditados.MAX_OUVIDAS) {
    DV.ouvidas++;
    if (DV.modo === 'voz') { dvFalarVoz(t.en, DV.velocidade === 0.75 ? 0.6 : 0.9); dvAtualizar(); }
    else if (DV.player) {
      DV.tocando = true;
      dvParar(); DV.parar = tocarTrecho(DV.player, { ini: t.ini, fim: t.fim, taxa: DV.velocidade }, () => { DV.parar = null; DV.tocando = false; dvAtualizar(); });
      dvAtualizar();
    }
    const r = $('#dv-resp'); if (r) r.focus({ preventScroll: true });
  } else if (act === 'dv-conferir' && DV.fase === 'ouvir') {
    const campo = $('#dv-resp'), given = campo ? campo.value.trim() : '';
    if (!given) { toast('Escreva o que você ouviu.'); if (campo) campo.focus(); return; }
    dvRegistrar(sameText(given, t.en), given);
  } else if (act === 'dv-desistir' && DV.fase === 'ouvir') dvRegistrar(false, '');
  else if (act === 'dv-proximo' && DV.fase === 'resultado') {
    DV.i++; dvNovoTrecho(); renderDitado();
    const h = $('#dv-titulo') || $('#dv-fim'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
}

/* ---------- sombra: repetir com o professor (ADR 0038); a tela fica em assets/sombra.js ---------- */
const legendaDe = async l => { if (l.video.legenda && !(caps[l.video.id] || []).length) { try { const r = await fetch(P.versao.dado(`data/legendas/${l.video.id}.json`)); if (r.ok) caps[l.video.id] = await r.json(); } catch (e) { /* sem legenda: valem os exemplos */ } } return caps[l.video.id] || []; };
const SOMBRA = P.telaSombra({ $, esc, ICON, toast, app, anunciar: t => anunciar(t), ytPronto, voz: (t, taxa) => dvFalarVoz(t, taxa), noArtefato: () => inArtifact,
  aulas: () => LESSONS, grupo: a => `${envOf(a).n}. ${envOf(a).nome}`, hoje: () => P.fala.doDia(ST, today()).n,
  aulaPadrao: () => LESSONS.filter(l => P.passeio.jaEstudada(ST, l.id)).sort((a, b) => (S(a.id).data || '').localeCompare(S(b.id).data || '') || a.id - b.id).at(-1) || LESSONS[0],
  movelHTML: l => P.sala.movelSVG({ env: envOf(l), n: l.ponto, uid: 'sb', brilho: 1, simbolos: simbolosDe(l) }),
  trechos: async l => { const [d, c] = await Promise.all([carregarDitados().catch(() => null), legendaDe(l)]); return P.sombra.trechos(l, d && d.aulas[l.id], c); },
  registrar: (aula, score) => { P.sombra.registrar(ST, { dia: today(), aula, score }, agoraIso()); save(); renderMeta(); },
  traducao: async w => { if (!DIC) await carregarDicionario(); const x = P.vocabulario.procurar(DIC, w); return x ? x.traducao : ''; },
  ouviu: s => P.escuta.somar(ST, today(), s) });

/* ---------- falar: conversas, frases de memória, sons e um minuto (ADR 0039); as telas ficam em assets/falar.js ---------- */
const FALAR = P.telaFalar({ $, esc, ICON, toast, anunciar: t => anunciar(t), app, cap, estado: () => ST, noArtefato: () => inArtifact,
  hoje: () => today(), diaLocal: t => P.tempo.diaLocal(t), aulas: () => LESSONS, conectadas: () => P.conectada.frases(ST, DATA), totalConectadas: () => P.conectada.licoes(DATA).length, menosMovimento: () => reduceMotion(), gravar: () => { save(); renderMeta(); },
  destinos: act => P.promptsTela.destinos(act), abrirPrompt: (b, t, privado) => abrirPrompt(b, t, privado), copiar: (t, b) => copy(t, b),
  redesenhar: () => { if (/^#falar/.test(location.hash)) render(); } });

/* ---------- fala conectada: a trilha no meio do curso (ADR 0046); a tela fica em assets/conectada.js ---------- */
const CONECTADA = P.telaConectada({ palavrasHTML: t => palavrasHTML(t), fecharConsulta: () => { CX = null; pintarConsulta(); }, FLAG_BR, ccOn, ptOn, ligar: (k, v) => { try { localStorage.setItem(k === 'cc' ? CC_KEY : PT_KEY, v ? '1' : '0'); } catch (e) { /* sem armazenamento */ } },
  legenda: async v => { if (!(caps[v] || []).length) { const r = await fetch(P.versao.dado(`data/legendas/${v}.json`)); if (!r.ok) throw new Error(r.status); caps[v] = await r.json(); } return caps[v]; },
  botoesIA: alvo => conectadaIaBotoes(alvo), $, esc, ICON, toast, app, anunciar: t => anunciar(t), estado: () => ST, curso: () => DATA, hoje: () => today(), falar: () => FALAR, ytPronto, noArtefato: () => inArtifact,
  velocidade: () => ST.plano?.config.velocidade || 1, ouviu: s => P.escuta.somar(ST, today(), s), gravar: () => { save(); renderMeta(); }, gravarSilencioso: () => save() });
/** O cartão da trilha no dia em que ela entra: depois da última aula do dia. */
function conectadaDoDia(ls) {
  return P.conectada.licoes(DATA).filter(l => ls.some(a => a.id === l.depois)).map(l => { const f = P.conectada.feita(ST, l.id);
    return `<a class="cn-dia${f ? ' ok' : ''}" href="#conectada-${l.id}"><span class="badge">${f ? '✓' : ICON.mic}</span><span><span class="small muted">Fala conectada, depois da aula ${l.depois}</span><b>${esc(l.titulo)}</b><span class="small">${esc(l.regras[0].join(' → '))}</span></span></a>`; }).join('');
}

/* ---------- estudar agora: a sessão guiada (ADR 0041); a tela e a barra ficam em assets/estudar.js ---------- */
const fimDeAmanha = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(23, 59, 59, 0); return d; };
const ESTUDAR = P.telaEstudar({ $, esc, toast, app, anunciar: t => anunciar(t), estado: () => ST, falar: () => FALAR, hoje: () => today(), atividades: () => atividades(),
  aula: id => BYID.get(id), feita: id => !!id && done(id), concluidas: () => doneCount(), passos: () => roteiroPasseio(null).length,
  /** As próximas aulas, em ordem, com os minutos que faltam de cada uma. */
  proximasAulas: () => { const ls = LESSONS.filter(l => !done(l.id)).slice(0, 6), n = nextLesson(); if (!n) return [];
    const p = ST.plano || { config: P.plano.padrao(), tempos: {} }, { lista } = P.plano.tarefas(p, LESSONS, ST.aulas, P.duracoes.segundos);
    return [n, ...ls.filter(l => l.id !== n.id)].map(l => ({ id: l.id, min: lista.filter(x => x.id === l.id).reduce((t, x) => t + x.min, 0) })); },
  conversaIa: () => P.conversaIa.ligada(ST) && !P.conversaIa.feitaEm(ST, today()) ? P.conversaIa.minutos(ST) : 0,
  conectada: () => { const l = P.conectada.daVez(ST, DATA, today()); return l && { id: l.id, min: P.conectada.minutos(l, ST.plano?.config.velocidade) }; }, licao: id => P.conectada.licoes(DATA).find(l => l.id === id),
  plano: () => resumoPlano(), dur: n => P.planoTela.dur(n), data: d => P.planoTela.data(d),
  /** A pausa entre blocos conta como intervalo do plano, até o tamanho combinado. */
  pausar: seg => { if (!ST.plano) return; const p = ST.plano, ch = today(); if (p.hoje.data !== ch) p.hoje = P.plano.novoDia(ch);
    p.hoje.intervalos = Math.min(86400, p.hoje.intervalos + Math.max(0, Math.min(seg, p.config.pausa * 60))); },
  ultimaAula: () => ultimaEstudada()?.id || null,
  volta: id => { const e = ST.fsrs.cartoes[id]; return e && e.cartao ? `volta ${quando(e.cartao.dueAt)}` : ''; },
  amanha: () => { const d = fimDeAmanha(); return { revisar: RV().resumo(ST, d, aulaExiste).disponiveis, palavras: P.vocabulario.resumo(ST, d).disponiveis }; },
  horaPadrao: () => { const m = ST.plano ? ST.plano.config.inicio : 19 * 60 + 30; return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; },
  presente: () => player?.getPlayerState?.() === 1 || CONECTADA.tocando() || performance.now() - ultimaAcao < 90000,
  gravar: () => { save(); renderMeta(); }, gravarSilencioso: () => save(), baixar: (n, t, tipo) => baixar(n, t, tipo), baixarCopia: () => baixarProgresso(),
  redesenhar: () => render() });

/* ---------- palavras: tocar, traduzir e guardar (ADR 0034) ---------- */
let DIC = null, DIC_P = null;
const carregarDicionario = () => (DIC_P ||= fetch(P.versao.dado('data/dicionario.json')).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => (DIC = d)).catch(e => { DIC_P = null; throw e; }));
let CX = null;                // consulta aberta: { palavra, achado, linha, aula, botao }
/** `fora`: origem vinda de outra tela com legenda ({ linha, vid, trecho }), sem aula do curso. */
async function abrirConsulta(b, l, fora = null) {
  const palavra = b.dataset.p;
  if (player && player.getPlayerState && player.getPlayerState() === 1 && player.pauseVideo) player.pauseVideo();
  document.querySelectorAll('.pal.sel').forEach(x => x.classList.remove('sel')); b.classList.add('sel');
  const naLegenda = !fora && !!b.closest('#vcap'), k = naLegenda ? linhaAtual : -1;
  const linha = naLegenda ? (caps[l.video.id] || [])[k] : null, ex = b.closest('[data-ex]');
  const origem = fora ? { en: fora.linha[3], enPt: fora.linha[4] || '', vid: fora.vid, ...fora.trecho } : linha ? { en: linha[3], enPt: linha[4] || '', vid: l.video.id, ...P.legenda.trecho(caps[l.video.id], k) }
    : ex ? { en: l.exemplos[+ex.dataset.ex] || '', enPt: (l.exemplos_pt || [])[+ex.dataset.ex] || '', vid: null, ini: null, fim: null } : { en: '', enPt: '', vid: null, ini: null, fim: null };
  try { if (!DIC) await carregarDicionario(); } catch (e) { return toast('Não consegui carregar o dicionário agora. Tente de novo.'); }
  CX = { palavra, achado: P.vocabulario.procurar(DIC, palavra), aula: fora ? null : l.id, ...origem };
  // o cartão abre logo abaixo da frase tocada (na legenda ou no exemplo)
  const velho = $('#consulta'); if (velho) velho.remove();
  const perto = fora ? $('#cn-cap') : naLegenda ? $('#vcap') : b.closest('.exrow'); if (!perto) return;
  const cx = document.createElement('div'); cx.id = 'consulta'; cx.className = 'consulta'; cx.setAttribute('role', 'region'); cx.setAttribute('aria-label', 'Tradução da palavra');
  perto.insertAdjacentElement('afterend', cx);
  pintarConsulta();
}
function pintarConsulta() {
  const a = $('#consulta'); if (!a) return;
  if (!CX) { a.remove(); return; }
  a.innerHTML = CX ? P.treinosTela.consultaHTML({ ...CX, guardada: !!CX.achado && P.vocabulario.guardada(ST, CX.achado.base) }) : '';
  if (CX) anunciar(CX.achado ? `${CX.palavra}: ${CX.achado.traducao}` : `${CX.palavra}: sem tradução guardada`);
}
async function consultaAcao(act) {
  if (act === 'cx-fechar') { CX = null; pintarConsulta(); document.querySelectorAll('.pal.sel').forEach(x => x.classList.remove('sel')); return; }
  if (act === 'cx-guardar' && CX && CX.achado) {
    const r = P.vocabulario.guardar(ST, { base: CX.achado.base, forma: CX.achado.forma, traducao: CX.achado.traducao, en: CX.en, enPt: CX.enPt, aula: CX.aula, vid: CX.vid, ini: CX.ini, fim: CX.fim }, agoraIso());
    if (r === 'cheio') return toast('Você já guardou 3.000 palavras. Remova algumas para guardar outras.');
    if (!(await save())) return toast('Não consegui salvar a palavra. Veja o aviso no topo.');
    pintarConsulta(); toast('Guardada. Ela entra na revisão amanhã.');
  }
}

/* ---------- trecho da aula na voz do professor ----------
   Player pequeno, só no trecho. Um por vez: abrir outro fecha o anterior. Terminou ou pausou, ele sai e um painel com “Repetir” fica no lugar (ADR 0037). */
let CLIPE = null;
function clipeFechar() {
  const c = CLIPE; if (!c) return; CLIPE = null; if (c.parar) c.parar();
  try { if (c.player) c.player.destroy(); } catch (e) { /* já saiu da página */ }
  if (c.caixa.isConnected) c.caixa.innerHTML = c.antes;
}
async function clipeAbrir(b) {
  const { vid, ajuda, en } = b.dataset, caixa = b.closest('[data-clipe]');
  if (ajuda && PV.fase === 'pergunta') PV.ajuda = true;
  clipeFechar();
  const eu = CLIPE = { caixa, antes: caixa.innerHTML, player: null, parar: null, ini: +b.dataset.ini, fim: +b.dataset.fim };
  caixa.innerHTML = P.treinosTela.clipeTelaHTML(en);
  const falhou = () => { if (CLIPE !== eu) return; clipeFechar(); toast('O vídeo não abriu agora. Confira a conexão.'); };
  try { await ytPronto(); } catch (e) { return falhou(); }
  if (CLIPE !== eu || !$('#clipe-yt')) return;
  eu.player = new window.YT.Player('clipe-yt', { videoId: vid, width: '100%', height: '100%',
    playerVars: { controls: 0, rel: 0, fs: 0, playsinline: 1, disablekb: 1, cc_load_policy: 0, iv_load_policy: 3, origin: location.origin },
    events: { onError: falhou, onReady: () => { if (CLIPE === eu) clipeTocar(1); } } });
}
/* Toca do começo do trecho. No fim (ou se o aluno pausar), o painel com "Repetir" ocupa o lugar do player. */
function clipeTocar(taxa) {
  const eu = CLIPE; if (!eu || !eu.player) return;
  const quadro = eu.caixa.querySelector('.clipe-video'); if (eu.parar) eu.parar();
  quadro.classList.remove('parado');
  eu.parar = tocarTrecho(eu.player, { ini: eu.ini, fim: eu.fim, taxa }, () => { quadro.classList.add('parado'); quadro.querySelector('[data-act=clipe-repetir]').focus({ preventScroll: true }); });
}
/* Depois da resposta: a frase certa em voz alta. Só diz "voz do professor" se ele diz mesmo esta frase na aula; senão, lê o navegador. */
async function clipeOferecer(aula, e, dentro) {
  if (inArtifact) return;
  let html = '';
  if (e.tipo === 'parada') {
    const p = Number.isFinite(e.t) && (aula.paradas || []).find(x => x.id === e.id);
    if (p) html = P.treinosTela.clipeHTML({ vid: aula.video.id, ini: Math.max(0, p.t - 4), fim: p.fim + 1 }, 'Rever este trecho da aula');
  } else {
    const fs = P.legenda.frases(e); if (!fs.length) return;
    const d = P.legenda.doExercicio(await legendaDe(aula), e);
    if (!d || d.cobre < 1) html = temAudio() ? P.treinosTela.fraseHTML(fs[0][0].replace('___', fs[0][1])) : '';
    if (d) html += P.treinosTela.clipeHTML({ vid: aula.video.id, ini: d.ini, fim: d.fim, en: d.en }, d.cobre < 1 ? 'Ouvir uma frase parecida do professor' : undefined);
  }
  const alvo = $(dentro);
  if (html && alvo && !alvo.nextElementSibling?.matches('[data-clipe]')) alvo.insertAdjacentHTML('afterend', html);
}

/* ---------- treino dos erros (ADR 0033) ---------- */
const TR = { hash: null, s: null, fim: null, pick: [], dado: '' };
function focoLocal(fila, agora) {
  if (fila.length < 2) return null;
  return P.aprendizagem.recomendar(P.aprendizagem.analisar(ST, DATA, agora, 30).habilidades, fila);
}
const trPendentes = () => P.treino.pendentes(ST, DATA, new Date(), r => { const g = getEx(r); return !!g && (g.ex.tipo !== 'ditado' || temAudio()); });
function questaoTreino(ref) {
  const { ex, src } = getEx(ref);
  if (!P.treino.temVariacao(ref)) return { ex, src };
  const dias = P.treino.recuperacoes(ST).get(ref)?.dias || 0;
  return { ex: P.treino.preparar(ex, dias), src, etapa: dias + 1 };
}
function renderTreino() {
  const T = P.treinosTela;
  if (TR.hash !== location.hash) {
    Object.assign(TR, { hash: location.hash, s: null, fim: null, pick: [], dado: '' });
    const fila = trPendentes(), foco = focoLocal(fila, new Date());
    const refs = fila.map(x => x.ref);
    if (foco) {
      const prioridade = new Set(foco.refs);
      refs.sort((a,b) => prioridade.has(b) - prioridade.has(a));
    }
    if (refs.length) TR.s = P.treino.iniciar(refs, RV().novoId('t'));
  }
  const s = TR.s; if (!s) { app.innerHTML = T.treinoVazioHTML(); return; }
  const ref = P.treino.atual(s);
  if (!ref) {
    const rever = [...new Map(s.erradas.map(r => { const a = getEx(r).src; return [a.id, { id: a.id, titulo: a.titulo }]; })).values()];
    app.innerHTML = T.treinoFimHTML({ primeira: s.primeira, base: s.base, resta: trPendentes().length, rever, aguardando: [...P.treino.recuperacoes(ST).values()].some(r => r.ativa && r.dias < 3 && r.ultimo === today()) });
    focar('#tr-fim'); return;
  }
  const f = TR.fim, { ex: e, src, etapa } = f?.questao || questaoTreino(ref);
  const dias = etapa && (P.treino.recuperacoes(ST).get(ref)?.dias || 0);
  app.innerHTML = T.treinoHTML({ i: s.pos, n: s.fila.length, recuperacao: etapa ? dias : null, tipoNome: etapa > 1 ? 'Escreva a frase completa' : TIPO[e.tipo], aula: { id: src.id, titulo: src.titulo },
    corpo: T.corpoHTML({ e, pre: 'tr', dado: f ? f.dado : TR.dado, fim: !!f, pick: TR.pick, ordem: e.tipo === 'ordem' ? perm(e.palavras.length, hash(ref)) : [] }),
    fim: !!f, ok: f && f.ok, certa: expected(e), explica: e.explica || '', contestavel: f && !f.ok && CONTESTAVEIS.includes(e.tipo), verificar: T.PRECISA_VERIFICAR.includes(e.tipo),
    diffHTML: f && !f.ok && f.dado && COMPARA_PALAVRAS.includes(e.tipo) ? compareWords(expected(e), f.dado).html : '', ultima: s.pos + 1 >= s.fila.length });
  if (f) { focar('#nextbtn'); anunciar($('#tr-fb').textContent); clipeOferecer(src, e, '#tr-fb'); } else { const c = $('#ans'); if (c) c.focus({ preventScroll: true }); }
}
function focar(sel) { const x = $(sel); if (x) { x.focus({ preventScroll: true }); if (x.tagName === 'H2') anunciar(x.textContent); } }
function treinoAcao(act, b) {
  if (act === 'tr-de-novo') { TR.hash = null; render(); window.scrollTo(0, 0); return; }
  const s = TR.s, ref = s && P.treino.atual(s); if (!ref) return;
  const questao = questaoTreino(ref), { ex: e, src, etapa } = questao;
  const responder = dado => {
    const ok = confere(e, dado), n = P.treino.responder(s, ok);
    evidencia({ k: 'tentativa', q: ref, aula: src.id, ctx: 'treino', ...(etapa ? { etapaRecuperacao: etapa } : {}), sessao: s.id, n, ok, assist: false, v: e.v || null });
    if (ok) { if (n === 1 && ST.erros[ref]) { ST.erros[ref]--; if (!ST.erros[ref]) delete ST.erros[ref]; } } else ST.erros[ref] = (ST.erros[ref] || 0) + 1;
    TR.fim = { ok, dado, questao }; save(); renderTreino();
  };
  if (act === 'tr-next' && TR.fim) { P.treino.avancar(s); TR.fim = null; TR.pick = []; TR.dado = ''; clipeFechar(); renderTreino(); window.scrollTo(0, 0); return; }
  if (act === 'tr-contest' && TR.fim && !TR.fim.ok) {
    const ev = [...ST.eventos].reverse().find(x => x.k === 'tentativa' && x.q === ref && x.sessao === s.id); if (ev) { ev.ok = true; ev.contestada = true; }
    if (s.fila[s.fila.length - 1] === ref && s.fila.length - 1 > s.pos) s.fila.pop();
    s.erradas = s.erradas.filter(r => r !== ref); s.primeira++;
    // desfaz o erro somado agora e abate um dos antigos, como um acerto de primeira
    ST.erros[ref] = Math.max(0, (ST.erros[ref] || 0) - 2); if (!ST.erros[ref]) delete ST.erros[ref];
    TR.fim.ok = true; save(); renderTreino(); return;
  }
  if (TR.fim) return;
  if (act === 'tr-opt') responder(b.dataset.v);
  else if (act === 'tr-pick') { TR.pick.push(+b.dataset.k); renderTreino(); focar('[data-act=tr-pick]') || focar('[data-act=tr-check]'); }
  else if (act === 'tr-unpick') { TR.pick.splice(+b.dataset.pos, 1); renderTreino(); }
  else if (act === 'tr-check') {
    if (e.tipo === 'ordem') { if (TR.pick.length < e.palavras.length) return toast('Use todas as palavras.'); responder(TR.pick.map(k => e.palavras[k]).join(' ')); }
    else { const v = ($('#ans') || {}).value || ''; if (!v.trim()) return toast('Escreva sua resposta.'); responder(v); }
  }
}

/* ---------- revisão das palavras guardadas (ADR 0034) ---------- */
const PV = { hash: null, fila: [], i: 0, fase: 'pergunta', tentativas: [], dado: '', res: null, ajuda: false, certas: 0, livre: false, ocupado: false, quando: '' };
function renderPalavras() {
  const V = P.vocabulario, agora = new Date(), r = V.resumo(ST, agora);
  const itens = Object.entries(V.itens(ST)).sort((a, b) => b[1].criada.localeCompare(a[1].criada)).map(([base, i]) => ({ base, i, lacuna: V.lacuna(i),
    situacao: !i.cartao ? (P.tempo.diaLocal(i.criada) < today() ? 'para revisar' : 'nova') : Date.parse(i.cartao.dueAt) <= agora.getTime() ? 'para revisar' : `volta ${quando(i.cartao.dueAt)}` }));
  app.innerHTML = P.treinosTela.palavrasHTML({ resumo: r, itens, quando: r.proxima ? quando(r.proxima) : '' });
}
function renderPalavrasTreino() {
  const T = P.treinosTela, V = P.vocabulario;
  if (PV.hash !== location.hash) {
    const livre = location.hash === '#palavras-livre';
    Object.assign(PV, { hash: location.hash, livre, fila: livre ? V.livre(ST) : V.fila(ST, new Date()), i: 0, certas: 0 }); pvNova();
  }
  if (!PV.fila.length) { location.hash = 'palavras'; return; }
  if (PV.i >= PV.fila.length) { app.innerHTML = T.palavrasFimHTML({ certas: PV.certas, n: PV.fila.length, livre: PV.livre }); focar('#pv-fim'); return; }
  const base = PV.fila[PV.i], item = V.itens(ST)[base];
  if (!item) { PV.i++; pvNova(); return renderPalavrasTreino(); }     // removida em outra aba
  app.innerHTML = T.palavraCartaoHTML({ i: PV.i, n: PV.fila.length, livre: PV.livre, item, base, lacuna: V.lacuna(item), fase: PV.fase, erros: PV.tentativas.filter(x => !x).length, dado: PV.dado, res: PV.res, quando: PV.quando, dicaLetra: PV.tentativas.length > 0 });
  if (PV.fase === 'fim') { focar('#nextbtn'); anunciar($('#pv-fb').textContent); }
  else { const c = $('#ans'); if (c) { c.focus({ preventScroll: true }); c.select(); } const a = $('#pv-aviso'); if (a) anunciar(a.textContent); }
}
function pvNova() { Object.assign(PV, { fase: 'pergunta', tentativas: [], dado: '', res: null, ajuda: false, quando: '', ocupado: false }); clipeFechar(); }
async function palavrasAcao(act, b) {
  const V = P.vocabulario;
  if (act === 'pv-remover') {
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Toque de novo para remover'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Remover'; } }, 4000); return; }
    V.remover(ST, b.dataset.k); await save(); renderPalavras(); toast('Palavra removida.'); return;
  }
  const base = PV.fila[PV.i], item = V.itens(ST)[base]; if (!item || PV.ocupado) return;
  if (act === 'pv-next' && PV.fase === 'fim') { PV.i++; pvNova(); renderPalavrasTreino(); window.scrollTo(0, 0); return; }
  if (PV.fase === 'fim') return;
  if (act === 'pv-check') {
    PV.dado = ($('#ans') || {}).value || ''; if (!PV.dado.trim()) return toast('Escreva a palavra.');
    PV.res = V.conferir(base, item, PV.dado); PV.tentativas.push(PV.res === 'certa');
    if (PV.res !== 'certa' && PV.tentativas.length < 2) return renderPalavrasTreino();
  } else if (act === 'pv-desistir') { PV.dado = ''; PV.res = 'errada'; PV.tentativas.push(false, false); }
  else return;
  // com o áudio aberto antes da resposta, a nota não passa de Difícil
  const nota = Math.min(V.nota(PV.tentativas), PV.ajuda ? 2 : 3), epoca = EPOCA;
  PV.ocupado = true;
  try {
    if (!PV.livre) {
      const ag = await agendador(), agora = new Date(), r = await ag.revisar(item.cartao, nota, agora, `palavra-${base}`);
      if (epoca !== EPOCA || V.itens(ST)[base] !== item) { PV.hash = null; return render(); }
      V.aplicar(ST, base, r.cartao, nota, agora.toISOString()); PV.quando = quando(r.cartao.dueAt);
    } else V.aplicar(ST, base, null, nota, agoraIso());
    if (nota > 1) PV.certas++;
    PV.fase = 'fim'; PV.ocupado = false;
    if (!(await save())) toast('Não consegui salvar esta resposta. Veja o aviso no topo.');
  } catch (e) { PV.ocupado = false; PV.tentativas.pop(); return toast('Não consegui agendar a revisão desta palavra. Tente de novo.'); }
  renderPalavrasTreino();
}

/* ---------- nivelamento (ADR 0035) ---------- */
const NV = { hash: null, s: null };
function renderNivelamento() {
  const T = P.treinosTela, N = P.nivelamento;
  if (NV.hash !== '#nivelamento') { NV.hash = '#nivelamento'; NV.s = null; }
  if (!NV.s) { app.innerHTML = T.nivelInicioHTML(); return; }
  const p = N.proxima(NV.s);
  if (p) {
    const { ex: e } = getEx(p.q), feitas = NV.s.respostas.length;
    app.innerHTML = T.nivelPerguntaHTML({ i: feitas + 1, ambiente: p.ambiente, corpo: T.corpoHTML({ e, pre: 'nv', fim: false, pick: [], ordem: [] }) });
    const o = $('[data-act=nv-opt]'); if (o) o.focus({ preventScroll: true });
    return;
  }
  const n = N.recomendado(NV.s), env = DATA.ambientes[n - 1], aula = LESSONS.find(l => l.semana === n);
  app.innerHTML = T.nivelFimHTML({ env, dia: aula.dia, aula: aula.id, salaHTML: P.sala.movelSVG({ env, n: 2, uid: 'nv', brilho: 1, simbolos: [], pintar: true }),
    reforcar: N.reforcar(NV.s, q => getEx(q).src.id).map(id => BYID.get(id)) });
  focar('#nv-fim');
}
async function nivelamentoAcao(act, b) {
  const N = P.nivelamento;
  if (act === 'nv-iniciar') { NV.s = N.novo(b.dataset.v); renderNivelamento(); }
  else if (act === 'nv-opt' && NV.s) { const p = N.proxima(NV.s); if (!p) return; N.responder(NV.s, confere(getEx(p.q).ex, b.dataset.v)); renderNivelamento(); }
  else if (act === 'nv-usar') {
    const id = +b.dataset.aula, l = BYID.get(id); if (!l) return;
    if (id === 1) delete ST.nivelamento; else ST.nivelamento = { v: 1, t: agoraIso(), comeco: id };
    if (!(await save())) return toast('Não consegui salvar a escolha. Veja o aviso no topo.');
    NV.hash = null; location.hash = `dia-${l.dia}`;
  }
}

/* ---------- painel de hoje, treinos e mapa ---------- */
function atividades() {
  const agora = new Date(), r = RV().resumo(ST, agora, aulaExiste), v = P.vocabulario.resumo(ST, agora), fila = trPendentes(), erros = fila.length;
  const estudou = LESSONS.some(a => P.passeio.jaEstudada(ST, a.id));
  return { revisar: r.disponiveis, palavras: v, erros, estudou, foco: focoLocal(fila, agora) };
}
function hojeHTML(a) {
  if (!a.estudou && !a.palavras.total) return '';
  const itens = [
    a.revisar && { href: '#revisar', icone: 'revisar', n: a.revisar, titulo: 'Repintar', texto: a.revisar === 1 ? '1 aula desbotando' : `${a.revisar} aulas desbotando`, quente: true },
    a.palavras.disponiveis && { href: '#palavras-treino', icone: 'palavras', n: a.palavras.disponiveis, titulo: 'Palavras', texto: 'Suas palavras de hoje' },
    a.erros && { href: '#treino', icone: 'erros', n: a.erros, titulo: 'Corrigir', texto: a.erros === 1 ? '1 questão que você errou' : 'Questões que você errou' },
    { href: '#falar', icone: 'falar', titulo: 'Falar', texto: 'Conversas do dia a dia' },
    a.estudou && { href: '#passeio', icone: 'passeio', titulo: 'Passear', texto: 'Lembre andando pelo cômodo' },
    a.estudou && { href: '#ditado', icone: 'ditado', titulo: 'Ditado', texto: 'Escreva o que o professor diz' },
  ].filter(Boolean).slice(0, 5);
  return `<h2>Para hoje</h2>${P.treinosTela.atividadesHTML(itens, 'hoje')}`;
}
function mapaMemoriaHTML() {
  const agora = new Date(), feitas = doneCount(); if (!feitas) return '';
  const amb = DATA.ambientes.map(e => {
    const ls = LESSONS.filter(l => l.semana === e.n).map(l => { const f = done(l.id) ? forcaDe(l.id, agora).nivel : 'vazia', nivel = done(l.id) && f === 'vazia' ? 'firme' : f; return { id: l.id, titulo: l.titulo, nivel, nivelNome: P.forca.NOME[nivel] }; });
    const contagem = {}; for (const l of ls) contagem[l.nivel] = (contagem[l.nivel] || 0) + 1;
    return { n: e.n, nome: e.nome, href: `#dia-${LESSONS.find(l => l.semana === e.n).dia}`, contagem, aulas: ls };
  });
  const soma = k => amb.reduce((n, a) => n + (a.contagem[k] || 0), 0), ap = soma('apagando');
  return P.treinosTela.mapaHTML(amb, ap ? `${ap === 1 ? '1 está desbotando' : `${ap} estão desbotando`}: revise para a cor voltar.` : 'Nada desbotando agora.');
}
/* ADR 0053. Os filtros sobrevivem à volta da atividade, só nesta página. */
P.ligarBusca({ curso: () => DATA, estado: () => ST, fala: FALAR, esc });
const filtrosAcervo = { q: '', tipo: '', modo: '' };
function referenciaAcervo(l) {
  return `<details class="ac-ref"><summary>Regra, exemplos e vocabulário</summary>
    <h3>${esc(P.habilidades.tema(l.id))}</h3>
    ${l.regra.map(([k,v]) => `<p><b>${esc(k)}</b> · ${esc(v)}</p>`).join('')}
    <h3>Exemplos</h3>
    ${l.exemplos.map((t,i) => `<p><span lang="en">${esc(t)}</span><br><span class="muted">${esc(l.exemplos_pt[i])}</span></p>`).join('')}
    <h3>Vocabulário e pronúncia aproximada</h3>
    <p>${l.pronuncia.map(x => `<b lang="en">${esc(x.en)}</b> (${esc(x.pt)})`).join(' · ')}</p>
  </details>`;
}
function renderAcervo() {
  const A = P.acervo, f = filtrosAcervo;
  const erros = new Set(trPendentes().map(t => getEx(t.ref).src.id));
  let itens = A.catalogo(DATA, FALAR.dados(), ST, erros), limite = 24;
  app.innerHTML = `<section class="band"><div class="wrap" id="ac-pagina">
    <h1>Acervo</h1>
    <div class="ac-filtros">
      <label>Buscar no acervo<input id="ac-q" type="search" maxlength="120" placeholder="Assunto, frase ou palavra" autocomplete="off"></label>
      <label>Atividade<select id="ac-tipo"><option value="">Todas</option>
        <option>Aula</option><option>Fala conectada</option><option>Conversa</option><option>Som</option></select></label>
      <label>Mostrar<select id="ac-modo"><option value="">Tudo</option><option value="favoritos">Favoritos</option>
        <option value="recentes">Recentes</option><option value="erros">Aulas com erros</option>
        <option value="pendentes">Pendentes</option><option value="feitos">Concluídas</option></select></label>
      <button class="btn ghost" id="ac-limpar">Limpar filtros</button>
    </div>
    <p id="ac-aviso" role="status"></p>
    <p id="ac-total" class="muted" role="status"></p>
    <div id="ac-itens"></div>
    <button class="btn ghost" id="ac-mais">Mostrar mais</button>
  </div></section>`;
  const raiz = $('#ac-pagina'), lista = $('#ac-itens'), mais = $('#ac-mais'), avisoDados = $('#ac-aviso');
  function mostrar() {
    const a = ST.acervo || A.vazio(), resultados = A.filtrar(itens, a, f);
    const n = resultados.length;
    $('#ac-total').textContent = n ? (n === 1 ? '1 atividade' : n + ' atividades') :
      f.modo === 'favoritos' && !a.favoritos.length ? 'Toque na estrela de uma atividade para guardá-la aqui.' :
      f.modo === 'recentes' && !a.recentes.length ? 'As atividades que você abrir pelo acervo aparecem aqui.' :
      'Nenhuma atividade encontrada. Tente outra busca ou limpe os filtros.';
    lista.innerHTML = resultados.slice(0, limite).map(x => {
      const fav = a.favoritos.includes(x.id);
      return `<div class="ac-item"><div class="ac-info">
        <a href="#${esc(x.id)}"><span class="small muted">${esc(x.detalhe)}${x.feito ? ' · Concluída' : ''}${x.erro ? ' · Com erros' : ''}</span>
          <b>${esc(x.titulo)}</b></a>
        ${x.tipo === 'Aula' ? referenciaAcervo(BYID.get(+x.id.slice(5))) : ''}</div>
        <button class="ac-fav" data-fav="${esc(x.id)}" aria-label="Favorito · ${esc(x.titulo)}" aria-pressed="${fav}" title="${fav ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}">${fav ? '★' : '☆'}</button>
      </div>`;
    }).join('');
    mais.hidden = n <= limite;
  }
  for (const campo of Object.keys(f)) {
    const el = $('#ac-' + campo);
    el.value = f[campo];
    el.oninput = () => { f[campo] = el.value; limite = 24; mostrar(); };
  }
  $('#ac-limpar').onclick = () => {
    for (const campo of Object.keys(f)) $('#ac-' + campo).value = f[campo] = '';
    limite = 24; mostrar(); $('#ac-q').focus();
  };
  mais.onclick = () => {
    const i = limite; limite += 24; mostrar();
    lista.children[i]?.querySelector('a').focus();
  };
  lista.onclick = e => {
    const b = e.target.closest('[data-fav]'), link = e.target.closest('a');
    if (!b && !link) return;
    const a = ST.acervo ||= A.vazio();
    if (link) A.abrir(a, link.hash.slice(1));
    else {
      const i = [...lista.querySelectorAll('button')].indexOf(b);
      if (!A.favoritar(a, b.dataset.fav)) return toast('Limite de favoritos atingido.');
      mostrar();
      const botoes = lista.querySelectorAll('button');
      (botoes[i] || botoes[i - 1] || $('#ac-modo')).focus({ preventScroll: true });
    }
    save();
  };
  mostrar();
  if (!FALAR.pronto()) {
    avisoDados.textContent = 'Carregando conversas e sons…';
    FALAR.carregar().then(d => {
      if (!raiz.isConnected) return;
      itens = A.catalogo(DATA, d, ST, erros);
      avisoDados.textContent = '';
      mostrar();
    }, () => { avisoDados.textContent = 'Conversas e sons indisponíveis. Reabra o acervo para tentar novamente.'; });
  }
}

function ultimaEstudada() {
  return LESSONS.filter(l => P.passeio.jaEstudada(ST, l.id))
    .sort((a,b) => (ST.aulas[a.id]?.data || '').localeCompare(ST.aulas[b.id]?.data || '') || a.id - b.id).at(-1);
}
function renderDiario(chave = today()) {
  const D = P.diario, itens = ST.diario?.itens || {}, hoje = today(), antigo = chave !== hoje;
  const item = itens[chave], aula = BYID.get(item?.aula) || ultimaEstudada() || LESSONS[0];
  const dias = [...new Set([hoje, ...Object.keys(itens)])].sort().reverse();
  app.innerHTML = `<section class="band"><div class="wrap" id="diario-tela">
    <h1>Diário de inglês</h1><p>Seus textos ficam neste navegador e entram no backup de progresso.</p>
    <label class="pfield">Entrada <select id="di-dia">${dias.map(d => `<option value="${d}" ${d === chave ? 'selected' : ''}>${d === hoje ? 'Hoje' : fmtDate(d)}${d < hoje && !itens[d].reescrita ? ' · para reescrever' : ''}</option>`).join('')}</select></label>
    <div class="panel"><h2>Aula ${aula.id} · ${esc(aula.titulo)}</h2>
    <p>${esc(aula.tarefa)} Acrescente dois detalhes sobre a sua vida.</p>
    ${antigo ? `<h3>Original</h3><p class="di-original" lang="en">${esc(item.original)}</p>` : ''}
    <label>${antigo ? 'Reescrita' : 'Seu texto'}<textarea id="di-texto" class="wide" rows="6" lang="en" maxlength="${D.MAX}">${esc(antigo ? item.reescrita || '' : item?.original || '')}</textarea></label>
    <div class="row"><button class="btn honey" id="di-salvar">Salvar ${antigo ? 'reescrita' : 'texto'}</button>
      <button class="btn ghost" id="di-ver">Verificar no aparelho</button>
      <button class="btn ghost" id="di-ia">Preparar correção com IA</button></div>
    <p role="status" id="di-msg"></p><div id="di-avisos"></div>
    <div id="di-previa" hidden><label>Prévia editável com apenas o texto acima<textarea class="wide" rows="6"></textarea></label>
      <div class="row">${P.promptsTela.destinos('di-enviar')}<button class="btn ghost" id="di-copiar">Copiar prompt</button></div></div>
    <div class="row" id="di-arquivo" ${item ? '' : 'hidden'}><button class="btn ghost" id="di-baixar">Baixar entrada em .txt</button>
      <button class="btn ghost" id="di-apagar">Apagar entrada</button></div>
    </div></div></section>`;
  const campo = $('#di-texto'), msg = $('#di-msg'), previa = $('#di-previa'), pedido = $('textarea', previa);
  const ler = () => {
    if (!campo.value.trim()) { msg.textContent = 'Escreva um texto primeiro.'; campo.focus(); }
    return campo.value.trim();
  };
  $('#di-dia').onchange = e => {
    if (campo.value !== campo.defaultValue && !confirm('Trocar de entrada e descartar as mudanças sem salvar?')) e.target.value = chave;
    else renderDiario(e.target.value);
  };
  campo.oninput = () => {
    previa.hidden = true;
    pedido.value = $('#di-avisos').textContent = '';
    msg.textContent = 'Alterações por salvar.';
  };
  $('#di-salvar').onclick = async () => {
    if (!ler()) return;
    if (today() !== hoje) return toast('O dia mudou. Copie seu texto antes de reabrir o diário.');
    if (!D.guardar(ST, hoje, chave, aula.id, campo.value)) return toast('Limite de 365 entradas. Exporte e remova uma para liberar espaço.');
    const texto = campo.value;
    if (!(await save())) return toast('Não consegui salvar. Confira o aviso no topo.');
    if (!campo.isConnected) return;
    $('#di-arquivo').hidden = false;
    if (campo.value === texto) {
      campo.defaultValue = texto;
      msg.textContent = antigo ? 'Reescrita salva.' : 'Texto salvo. Volte amanhã para reescrever.';
    }
  };
  $('#di-ver').onclick = () => {
    if (!ler()) return;
    const avisos = P.portingles.verificar(campo.value);
    $('#di-avisos').innerHTML = avisos.map(x => `<p><b>${esc(x.trecho)} → ${esc(x.sugestao)}</b> · ${esc(x.explica)}</p>`).join('') +
      '<p>Esta verificação procura interferências comuns do português. Um texto sem avisos ainda pode ter erros.</p>';
  };
  $('#di-ia').onclick = () => {
    if (!ler()) return;
    pedido.value = D.pedido(campo.value, aula.titulo);
    previa.hidden = false;
    pedido.focus();
  };
  $('#di-copiar').onclick = e => pedido.value.trim() && copy(pedido.value, e.currentTarget);
  previa.querySelectorAll('[data-servico]').forEach(b => { b.onclick = () => abrirPrompt(b, pedido.value, true); });
  $('#di-baixar').onclick = () => {
    if (campo.value !== campo.defaultValue) return toast('Salve as mudanças antes de baixar a entrada.');
    const x = ST.diario.itens[chave];
    baixar('diario-' + chave + '.txt', [chave, x.original, x.dia, x.reescrita].filter(Boolean).join('\n\n'), 'text/plain');
  };
  $('#di-apagar').onclick = async () => {
    if (!confirm('Apagar o original e a reescrita desta entrada? Backups anteriores mantêm sua cópia.')) return;
    delete ST.diario.itens[chave];
    if (!(await save())) return toast('Não consegui confirmar a exclusão.');
    if (campo.isConnected) renderDiario();
  };
}

const MAIS = [['diario', 'Diário de inglês', 'Escrever hoje e reescrever outro dia'], ['acervo', 'Acervo', 'Buscar atividades e rever favoritos'], ['conectada', 'Fala conectada', 'Entender e imitar quem fala rápido'], ['palavras', 'Palavras', 'As que você guardou nos vídeos'], ['sombra', 'Sombra', 'Fale junto: repita as frases do professor'], ['plano', 'Meu plano', 'Rotina, agenda e previsão de término'], ['nivelamento', 'Por onde começar', 'Poucas perguntas para achar o seu cômodo'], ['prompts', 'Prompts', 'Leve sua aula para o ChatGPT ou o Claude'], ['avaliacoes', 'Avaliações de IA', 'Guarde o resultado das conversas com a IA']];
function renderMais() {
  app.innerHTML = `<section class="band"><div class="wrap"><h1>Mais</h1><nav class="in-links">${Object.entries(P.inicio.areas).map(([h,t]) => `<a href="#${h}">${t}</a>`).join('')}</nav><div class="mais">${MAIS.map(([h, t, d]) => `<a href="#${h}"><b>${t}</b><span class="muted">${d}</span></a>`).join('')}</div></div></section>`;
}

/* ---------- câmera e comemoração ---------- */
/* Move o enquadramento do cômodo. Com movimento reduzido, corta direto. */
function moverCamera(folhas, de, para, ms = 900) {
  if (!folhas) return Promise.resolve();
  const por = v => { folhas.style.transform = P.sala.transformar(v); };
  if (reduceMotion() || document.hidden || !ms) { por(para); return Promise.resolve(); }
  return new Promise(ok => {
    const t0 = performance.now(); let fim = false;
    const acabar = () => { if (fim) return; fim = true; folhas.style.willChange = ''; por(para); ok(); };
    folhas.style.willChange = 'transform'; por(de);      // amplia a imagem pronta; no fim, redesenha nítido
    const passo = () => { if (fim) return; const k = Math.min(1, (performance.now() - t0) / ms); if (k >= 1 || !folhas.isConnected) return acabar(); por(P.sala.quadro(de, para, k)); requestAnimationFrame(passo); };
    requestAnimationFrame(passo); setTimeout(acabar, ms + 400);          // aba em segundo plano não trava o fluxo
  });
}
/* Entrar na aula pelo móvel: a câmera se aproxima e a aula abre. Clique com tecla ou do meio segue o navegador. */
document.addEventListener('click', ev => {
  const a = ev.target.closest && ev.target.closest('.casa-sala a.pin'); if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button) return;
  const svg = a.closest('.folhas'); if (!svg || reduceMotion()) return;
  ev.preventDefault(); svg.classList.add('entrando');
  moverCamera(svg, P.sala.INTEIRA, P.sala.camera(+a.dataset.ponto), 420).then(() => { location.hash = a.getAttribute('href').slice(1); });
});
/* Aula concluída: o móvel ganha cor e os símbolos caem no lugar. Não bloqueia a tela e some sozinho. */
function comemorar(l) {
  const velho = $('#conquista'); if (velho) velho.remove();
  const d = document.createElement('div'); d.id = 'conquista'; d.className = 'conquista'; d.setAttribute('aria-hidden', 'true');
  d.innerHTML = `<div class="conquista-cena">${P.sala.movelSVG({ env: envOf(l), n: l.ponto, uid: 'cq', brilho: 1, simbolos: simbolosDe(l), pintar: true })}</div><div class="conquista-txt"><b>${esc(l.movel)}, pintado</b><span>${esc(l.titulo)}</span></div>${burst()}`;
  document.body.appendChild(d); setTimeout(() => d.classList.add('sai'), 3400); setTimeout(() => d.remove(), 3900);
}

/* ---------- minha cena (ADR 0032) ---------- */
/* Separa o que o aluno digitou em símbolos inteiros (um emoji com variações conta como um). */
function separarSimbolos(txt) {
  const g = typeof Intl !== 'undefined' && Intl.Segmenter ? [...new Intl.Segmenter('pt', { granularity: 'grapheme' }).segment(txt)].map(x => x.segment) : [...txt];
  return [...new Set(g.map(x => x.trim()).filter(x => x && !/^[\p{L}\p{N}\p{P}]$/u.test(x) && x.length <= 16))].slice(0, 4);
}
async function cenaAcao(act, l) {
  const caixa = $('#mcena'); if (!caixa || !l) return;
  if (act === 'mc-editar') { caixa.outerHTML = minhaCenaHTML(l, true); const c = $('#mc-texto'); if (c) c.focus(); return; }
  if (act === 'mc-cancelar') { caixa.outerHTML = minhaCenaHTML(l); focar('#mcena button'); return; }
  if (act === 'mc-salvar') {
    const s = S(l.id), t = $('#mc-texto').value.trim().slice(0, 600), sb = separarSimbolos($('#mc-simbolos').value);
    if (t) s.minhaCena = t; else delete s.minhaCena;
    if (sb.length && sb.join() !== (SIMBOLOS[l.id] || []).join()) s.simbolos = sb; else delete s.simbolos;
    if (!(await save())) return toast('Não consegui salvar a cena. Veja o aviso no topo.');
    const cena = $('.scene'); if (cena) cena.outerHTML = sceneHTML(l);
    toast(t ? 'Sua cena está no cômodo.' : 'Cena original de volta.'); focar('#mcena button');
  }
}
function minhaCenaHTML(l, editar = false) {
  const s = ST.aulas[l.id] || {};
  if (!editar) return `<div class="mcena" id="mcena">${s.minhaCena ? `<p class="mcena-t"><b>Sua cena:</b> ${esc(s.minhaCena)}</p>` : ''}<button class="btn ghost small" data-act="mc-editar">${s.minhaCena ? 'Mudar a minha cena' : 'Criar a minha cena'}</button>${s.minhaCena ? '' : '<p class="small muted">A imagem que você mesmo inventa costuma grudar mais que a pronta.</p>'}</div>`;
  return `<div class="mcena editando" id="mcena"><label for="mc-texto"><b>O que você vê em: ${esc(l.movel)}?</b></label>
    <textarea id="mc-texto" maxlength="600" rows="3" placeholder="Ex.: minha avó, gigante, dorme em cima dele…">${esc(s.minhaCena || '')}</textarea>
    <p class="small muted">Funciona melhor com alguém que você conhece, um exagero, um som ou um cheiro.</p>
    <label for="mc-simbolos"><b>Símbolos</b> <span class="small muted">até 4 emojis, aparecem no móvel</span></label>
    <input id="mc-simbolos" type="text" value="${esc(simbolosDe(l).join(' '))}" autocomplete="off">
    <div class="row"><button class="btn honey small" data-act="mc-salvar">Guardar no cômodo</button><button class="btn ghost small" data-act="mc-cancelar">Cancelar</button></div></div>`;
}

/* ---------- ações ---------- */
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-act]'); if (!b || b.disabled) return;
  const act = b.dataset.act, l = currentLesson(), s = l ? S(l.id) : null;
  if (act.startsWith('rv-')) { revAcao(act, b); return; }
  if (act.startsWith('ps-')) { passeioAcao(act, b); return; }
  if (act.startsWith('dv-')) { ditadoAcao(act, b); return; }
  if (act.startsWith('sb-')) { SOMBRA.acao(act, b); return; }
  if (act.startsWith('fl-')) { FALAR.acao(act, b); return; }
  if (act.startsWith('fc-')) { conectadaIaAcao(act, b); return; }
  if (act.startsWith('cn-')) { CONECTADA.acao(act); return; }
  if (act.startsWith('es-')) { ESTUDAR.acao(act, b); return; }
  if (act.startsWith('tr0-')) { trocaAcao(act); return; }
  if (act.startsWith('tr-')) { treinoAcao(act, b); return; }
  if (act.startsWith('pv-')) { palavrasAcao(act, b); return; }
  if (act.startsWith('nv-')) { nivelamentoAcao(act, b); return; }
  if (act.startsWith('mc-')) { cenaAcao(act, l); return; }
  if (act.startsWith('cx-')) { consultaAcao(act); return; }
  if (act === 'palavra' && !l) { const o = CONECTADA.origem(); if (o) abrirConsulta(b, null, o); return; }
  if (act === 'palavra' && l) { abrirConsulta(b, l); return; }
  if (act === 'clipe') { clipeAbrir(b); return; }
  if (act === 'clipe-repetir') { clipeTocar(+b.dataset.taxa); return; }
  if (act.startsWith('pr-')) { promptsAcao(act, b); return; }
  if (act.startsWith('ci-')) { conversaIaAcao(act, b); return; }
  if (act.startsWith('ai-')) { avaliacoesAcao(act, b); return; }
  // prática da aula: a ação vale só para a questão, a posição e a versão que a tela mostra
  if (PRATICA_ACOES.has(act) && l && s && s.fila && !telaDaPraticaAtual(s)) {
    toast('A tela estava desatualizada e foi recarregada. Nada foi registrado.'); rerenderStep(l); return;
  }
  if (act === 'av-recarregar') return location.reload();
  if (act === 'av-baixar-bruto') { BRUTOS.forEach((x, i) => baixar(`palacio-ingles-${x.rotulo}-${today()}${i ? '-' + i : ''}.json`, x.texto)); return; }
  if (act === 'av-gravar-de-novo') { save(); return; }
  if (act === 'av-guardar-copia') { if (!(await guardarCopiaDoConflito())) toast('Ainda não consegui guardar a cópia. Baixe o progresso.'); if (location.hash === '#revisar') render(); return; }
  if (act === 'av-v1-baixar' && LEGADO_PENDENTE) return baixar(`palacio-ingles-versao-anterior-${today()}.json`, LEGADO_PENDENTE.texto);
  // o legado escolhido é capturado no clique: versão, texto e hash exatos
  const escolhido = LEGADO_PENDENTE && { ...LEGADO_PENDENTE, hash: P.armazem.hashTexto(LEGADO_PENDENTE.texto) };
  if (act === 'av-v1-ignorar' && escolhido) { await marcarLegadoVisto(escolhido); return; }
  if (act === 'av-v1-usar' && escolhido) {
    const r = progressoDeTexto(escolhido.texto);
    if (r.erro) return toast(r.erro);
    await substituirProgresso(r.estado, 'Agora você está usando o progresso da aba antiga. O que estava aqui virou a cópia anterior.', 'legado',
      { legado: { [escolhido.ver]: escolhido.hash } });
    return;
  }
  const copiaSel = act.startsWith('ng-') ? COPIAS.find(c => c.nome === b.dataset.k) : null;
  if (act === 'ng-baixar' && copiaSel) { baixar(`palacio-ingles-${copiaSel.tipo}-${String(copiaSel.salvoEm || today()).slice(0, 10)}.json`, copiaSel.texto); return; }
  if (act === 'ng-importar' && copiaSel) {
    const r = progressoDeTexto(copiaSel.texto);
    if (r.erro) return toast(`Esta cópia não pode ser usada diretamente: ${r.erro} Ela continua guardada; baixe-a para examinar.`);
    await substituirProgresso(r.estado, 'Cópia em uso. O progresso que estava em uso virou a cópia anterior.', 'copia');
    return;
  }
  if (act === 'ng-descartar' && copiaSel) {
    // a cópia pode ser a única com aquele progresso: descartar pede confirmação e oferece baixar antes
    if (!b.dataset.armed) {
      b.dataset.armed = '1'; b.textContent = 'Toque de novo: descartar sem baixar?';
      setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Descartar'; } }, 5000);
      return toast('Esta cópia pode ser o único lugar com esse progresso. Baixe antes, se tiver dúvida.');
    }
    const r = await enfileirar(() => BANCO.apagarCopia(copiaSel.nome));
    await atualizarCopias(); render();
    toast(r.ok ? 'Cópia descartada.' : 'Não consegui descartar a cópia; ela continua guardada.');
    return;
  }
  if (act === 'step') {
    curStep[l.id] = +b.dataset.n; patchLesson(l, true);
    const st = $('.steps'); if (st && st.getBoundingClientRect().top < 0) st.scrollIntoView({ block: 'start', behavior: reduceMotion() ? 'auto' : 'smooth' });
  }
  else if (act === 'viu') { s.viu = true; save(); curStep[l.id] = 2; patchLesson(l, true); toast('Exercícios liberados!'); }
  else if (act === 'theme') toggleTheme();
  else if (act === 'pz-opt' && pz) { const id = l.paradas[pz.i].id; (s.apostasId ||= {})[id] = b.dataset.v; s.reveladasId = (s.reveladasId || Object.keys(s.apostasId)).filter(x => x !== id); pzChips(l); save(); pz.escolha = b.dataset.v; pz.fase = 'espera'; pzCard(); }
  else if (act === 'pz-go') tocar();
  else if (act === 'cc') { const on = !ccOn(); try { localStorage.setItem(CC_KEY, on ? '1' : '0'); } catch (e) { /* ok */ } b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); toast(on ? 'Legenda ligada' : 'Legenda escondida: ouça primeiro'); capTxt = null; if (player && player.getCurrentTime) vcaption(l, player.getCurrentTime()); }
  else if (act === 'extr') {
    const t = $('#extr'); if (t) { t.hidden = !t.hidden; b.setAttribute('aria-pressed', !t.hidden); b.classList.toggle('on', !t.hidden); if (!t.hidden && s && s.fila) ptVisto.add(s.fila[s.pos]); }
  }
  else if (act === 'expt') {
    const t = $(`#expt-${l.id}-${b.dataset.i}`); if (t) { t.hidden = !t.hidden; b.setAttribute('aria-pressed', !t.hidden); b.classList.toggle('on', !t.hidden); }
  }
  else if (act === 'pt') {
    const on = !ptOn(); try { localStorage.setItem(PT_KEY, on ? '1' : '0'); } catch (e) { /* ok */ }
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); const v = $('#vpt'); if (v) v.hidden = !on;
    toast(on ? 'Tradução em português ligada' : 'Tradução desligada'); ptTxt = null; if (player && player.getCurrentTime) vcaption(l, player.getCurrentTime());
  }
  else if (act.startsWith('lin-')) linhaAcao(act, l);
  else if (act === 'espiar') { espiando = linhaAtual; capTxt = null; if (player && player.getCurrentTime) vcaption(l, player.getCurrentTime()); }
  else if (act === 'painel') alternarPainel();
  else if (act === 'vfull') { const w = $('#vwrap'); if (document.fullscreenElement) document.exitFullscreen(); else if (w && w.requestFullscreen) w.requestFullscreen().catch(() => {}); }
  else if (act === 'pz-skip' && pz) { const id = l.paradas[pz.i].id; (s.apostasId ||= {})[id] = ''; s.reveladasId = (s.reveladasId || []).filter(x => x !== id); pzChips(l); save(); pz.fase = 'espera'; pz.escolha = '(pulou)'; tocar(); pzCard(); }
  else if (act === 'pz-rever' && pz && player) { const p = l.paradas[pz.i]; pzClose(); player.seekTo(Math.max(0, p.t - 3), true); tocar(); }
  else if (act === 'pz-close') pzClose();
  else if (act === 'pz-seek' && player) { const p = l.paradas[+b.dataset.i]; pzClose(); player.seekTo(Math.max(0, p.t - 6), true); tocar(); }
  else if (act === 'say') speak(b.dataset.text);
  else if (act === 'say-slow') { if (cap.tts) cap.tts.speak(b.dataset.text, { language: 'en', rate: 0.7 }).catch(() => {}); else { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(b.dataset.text); u.lang = 'en-US'; u.rate = 0.65; speechSynthesis.speak(u); } }
  else if (act === 'opt') answer(l, b.dataset.v);
  else if (act === 'pick' || act === 'unpick') {
    const ref = s.fila[s.pos], p = orderPick[ref] || (orderPick[ref] = []);
    const i = act === 'pick' ? [...document.querySelectorAll('[data-act=pick]')].indexOf(b) : +b.dataset.pos;
    if (act === 'pick') p.push(+b.dataset.k); else p.splice(+b.dataset.pos, 1);
    rerenderStep(l);
    // o foco fica na palavra vizinha (ou no Verificar), em vez de cair no início da página
    const mesmas = [...document.querySelectorAll(`[data-act=${act}]`)], outras = [...document.querySelectorAll(`[data-act=${act === 'pick' ? 'unpick' : 'pick'}]`)];
    const alvo = mesmas[Math.min(Math.max(i, 0), mesmas.length - 1)] || $('[data-act=check]') || outras[0];
    if (alvo) alvo.focus({ preventScroll: true });
  } else if (act === 'check') {
    const ref = s.fila[s.pos], { ex: e } = getEx(ref);
    if (e.tipo === 'ordem') { const p = orderPick[ref] || []; if (p.length < e.palavras.length) return toast('Use todas as palavras.'); answer(l, p.map(k => e.palavras[k]).join(' ')); }
    else { const v = ($('#ans') || {}).value || ''; if (!v.trim()) return toast('Escreva sua resposta.'); answer(l, v); }
  } else if (act === 'ditado-sem-voz') {
    // sem evidência de desempenho: só avança (o ditado volta numa revisão quando houver voz)
    const ref = s.fila[s.pos]; delete answered[l.id];
    s.pos++; if (s.pos >= s.fila.length) s.pratica = true;
    evidencia({ k: 'pulou', q: ref, aula: getEx(ref).src.id, ctx: 'aula', motivo: 'sem-voz', v: getEx(ref).ex.v || null });
    save(); rerenderStep(l);
  } else if (act === 'next') {
    const ref = s.fila[s.pos]; delete orderPick[ref]; delete answered[l.id];
    s.pos++; if (s.pos >= s.fila.length) { s.pratica = true; toast('Prática concluída!'); }
    save(); rerenderStep(l);
    setTimeout(() => { const i = $('#ans'); if (i && !i.disabled) i.focus({ preventScroll: true }); }, 30);
  } else if (act === 'mine-ok') {
    const ref = s.fila[s.pos]; s.fila.pop(); s.erradas = s.erradas.filter(r => r !== ref);
    const ev = [...ST.eventos].reverse().find(x => x.k === 'tentativa' && x.q === ref && x.ctx === 'aula'); if (ev) { ev.ok = true; ev.contestada = true; }
    if (ST.erros[ref]) { ST.erros[ref]--; if (!ST.erros[ref]) delete ST.erros[ref]; }
    s.primeira++; answered[l.id].ok = true; save(); rerenderStep(l);
  } else if (act === 'redo') { s.fila = null; s.pratica = false; delete answered[l.id]; save(); rerenderStep(l); }
  else if (act === 'eval' || act.startsWith('eval-')) {
    const campo = $('#frase');
    if (!l || !campo || !b.isConnected) return;
    if (act === 'eval-retry') {
      campo.value = '';
      editarFrase(l,'');
      campo.focus();
      return;
    }
    editarFrase(l,campo.value);
    const frase = s.frase, epoca = EPOCA;
    const vigente = () => b.isConnected && epoca===EPOCA && s===ST.aulas[l.id] && s.frase===frase && campo.value===frase;
    if (!frase.trim()) { $('#frase-aviso').textContent='Escreva sua frase primeiro.'; campo.focus(); return; }
    const prompt = P.correcao.prompt(l,regraTxt(l),frase);
    if (act === 'eval-copy') return copy(prompt,b);
    if (act === 'eval-open') return abrirPrompt(b,prompt,true);
    if (act === 'eval-local' && !s.veredito) {
      const r = P.correcao.verificar(l.id,frase);
      return registrarFrase(l,s,r.resultado,null,r);
    }
    if (act === 'eval-example') {
      s.ajudaFrase = true;
      s.modeloFrase = $('#frase-modelo').textContent;
      $('#frase-modelo').hidden = false;
      b.hidden = true;
      save();
      return;
    }
    if (act === 'eval-skip' && s.veredito==='inconclusiva') {
      registrarFrase(l,s,'nao_avaliada');
      curStep[l.id]=4;
      patchLesson(l,true);
      return;
    }
    if (act === 'eval-paste') {
      const caixa = $('#frase-json'), antes = caixa.value;
      try {
        const texto = await navigator.clipboard.readText();
        if (!vigente() || caixa.value !== antes) return;
        if (texto.length>12000) throw Error();
        caixa.value = texto;
        $('#frase-erro').textContent = '';
      } catch {
        if (!vigente()) return;
        $('#frase-erro').textContent = 'Cole apenas o JSON manualmente no campo acima.';
      }
      caixa.focus();
      return;
    }
    if (act === 'eval-import') {
      let ai;
      try { ai = P.correcao.ler($('#frase-json').value,l.id,frase); }
      catch (erro) { $('#frase-erro').textContent=erro.message; return; }
      return registrarFrase(l,s,ai.veredito,ai);
    }
    b.disabled = true; b.textContent = 'Avaliando…';
    try {
      let r;
      try { r = await cap.sample.json(prompt, { modelTier:'quick' }); }
      catch (e) {
        if (!vigente() || ['not_granted','rate_limited'].includes(e?.code)) throw e;
        r = await cap.sample(prompt,{ modelTier:'quick' });
      }
      if (!vigente()) return;
      const ai = P.correcao.ler(r,l.id,frase);
      registrarFrase(l,s,ai.veredito,ai);
    } catch (e) {
      if (!vigente()) return;
      if (e?.code==='not_granted') { cap.sample=null; render(); }
      toast('Não consegui confirmar a correção. Tente novamente ou use a avaliação manual.');
    } finally {
      b.disabled=false; b.textContent='Avaliar com o Claude';
    }

  } else if (act === 'ask-open') {
    const q = $('#ask').value.trim();
    if (!q) return toast('Escreva sua dúvida primeiro.');
    return abrirPrompt(b,askPrompt(l,q),true);
  } else if (act === 'ask-copy') { const q = $('#ask').value.trim(); if (!q) return toast('Escreva sua dúvida primeiro.'); copy(askPrompt(l, q), b); }
  else if (act === 'ask') {
    const q = $('#ask').value.trim(); if (!q) return toast('Escreva sua dúvida primeiro.');
    const out = $('#ask-out'); out.hidden = false; out.textContent = 'Pensando…'; b.disabled = true;
    try { const r = await cap.sample(askPrompt(l, q), { onText: ({ text }) => { out.textContent = text; } }); out.textContent = r.text; }
    catch (e) { out.textContent = e && e.code === 'rate_limited' ? 'Muitas perguntas seguidas. Espere um pouco.' : 'Não consegui responder agora.'; if (e && e.code === 'not_granted') cap.sample = null; }
    b.disabled = false;
  } else if (act === 'memoria-aula') {
    cancelarRec();
    const ocultar = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', String(ocultar));
    b.textContent = ocultar ? 'Mostrar inglês' : 'Falar de memória';
    document.querySelectorAll('.say .phrase').forEach((el, i) => {
      el.textContent = ocultar ? l.exemplos_pt[i] || 'Diga a frase de memória' : l.exemplos[i];
      el.closest('.say').querySelector('.heard').textContent = '';
    });
  } else if (act === 'rec' || act === 'ditar') {
    const row = act === 'ditar' ? 'ditar' : b.dataset.row;
    if (recRow === row) return stopRec();
    cancelarRec();
    startRec(row);
  }
  else if (act === 'done') {
    s.status = 'concluido'; s.data = today(); P.estado.marcarParaRevisao(ST, l.id, s.data);
    // anuncia a conclusão só depois de gravada
    if (!(await save())) { rerenderStep(l); return toast('A aula foi marcada nesta aba, mas não consegui salvar. Veja o aviso no topo.'); }
    PINTAR = l.id; comemorar(l);
    if (ST.plano) { toast('Aula concluída! Plano atualizado.'); location.hash='plano'; return; }
    const nx = nextLesson();
    if (!nx) { toast('Curso completo! As 264 aulas estão no palácio.'); location.hash = 'revisao'; return; }
    const diaOk = dayLessons(l.dia).every(x => done(x.id));
    toast(diaOk ? `Dia ${l.dia} completo! Próxima aula pendente: ${nx.id}.` : `Aula concluída! Próxima: aula ${nx.id}.`);
    location.hash = diaOk ? `dia-${nx.dia}` : `aula-${nx.id}`;
  }
  else if (act === 'copy-super') copy(superPrompt(+b.dataset.dia || currentDay()), b);
  else if (act === 'open-super') abrirPrompt(b,superPrompt(+b.dataset.dia),true);
  else if (act === 'open-mentor') abrirPrompt(b,mentorPrompt(b.dataset.id ? BYID.get(+b.dataset.id) : l));
  else if (act === 'copy-mentor') copy(mentorPrompt(BYID.get(+b.dataset.id)), b);
  else if (act === 'mais-cartoes') { const y = scrollY, n = cartoesVisiveis; cartoesVisiveis += 16; renderReview(); scrollTo(0, y); const c = document.querySelectorAll('.flash [data-act=flip]')[n]; if (c) c.focus({ preventScroll: true }); }
  else if (act === 'flip') { const c = $(`#flash-${b.dataset.id}`); c.classList.toggle('open'); b.textContent = c.classList.contains('open') ? 'Esconder' : 'Revelar'; }
  else if (act === 'export') copy(JSON.stringify(ST), b);
  else if (act === 'download' || act === 'av-download') { baixarProgresso(); if (CONFLITO.copia === 'falhou') { CONFLITO.baixou = true; avisoConflito(); if (location.hash === '#revisar') render(); } }
  else if (act === 'import') {
    // aceita exportações antigas (v1) e novas (v2); o progresso atual vira a cópia anterior
    const r = progressoDeTexto($('#importbox').value);
    if (r.erro) return toast(r.erro);
    await substituirProgresso(r.estado, 'Progresso importado. O anterior ficou guardado como cópia.');
  } else if (act === 'restore-prev') {
    await restaurarBackup();
  } else if (act === 'reset') {
    if (b.dataset.armed) await substituirProgresso(fresh(), 'Progresso apagado. Dá para restaurar a cópia anterior aqui na Revisão.', 'apagar');
    else { b.dataset.armed = '1'; b.textContent = 'Toque de novo para apagar tudo'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Apagar progresso'; } }, 4000); }
  }
});
// caixas de resposta que crescem com o texto: a frase fica sempre inteira à vista
function growBox(t) { if (!t) return; t.style.height = 'auto'; t.style.height = (t.scrollHeight + t.offsetHeight - t.clientHeight) + 'px'; }
function growAll() { document.querySelectorAll('textarea.grow').forEach(growBox); }
new MutationObserver(() => growAll()).observe(document.getElementById('app'), { childList: true, subtree: true });
addEventListener('resize', growAll);
document.addEventListener('input', ev => { if (ev.target.classList && ev.target.classList.contains('grow')) growBox(ev.target); });
document.addEventListener('input', ev => { if (ev.target.id === 'frase') { const l = currentLesson(); if (l) editarFrase(l,ev.target.value); } });
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && CX) consultaAcao('cx-fechar'); });
document.addEventListener('keydown', ev => {
  if (ev.key !== 'Enter' || ev.shiftKey || ev.target.id !== 'ans') return;
  ev.preventDefault(); const btn = $('[data-act=check]') || $('[data-act=rv-check]') || $('[data-act=tr-check]') || $('[data-act=pv-check]'); if (btn) btn.click();
});
function rerenderStep(l) { patchLesson(l, false); }
const PRATICA_ACOES = new Set(['opt', 'pick', 'unpick', 'check', 'mine-ok', 'extr', 'ditado-sem-voz']);
function telaDaPraticaAtual(s) {
  const ex = $('.ex'), ref = s.fila[s.pos], g = ref && getEx(ref);
  return !!(ex && g && ex.dataset.ref === ref && ex.dataset.pos === String(s.pos) && ex.dataset.v === String(g.ex.v || ''));
}

/* ---------- roteador ---------- */
/* F4. Somente os filtros ficam em memória. Ao voltar, reler inclusive exclusões. */
const painel = { dias: 30, fonte: null, escolha: [1, 0] };
const SIMULADO = P.criarSimulado({ app, estado: () => ST, save, sameText });
function renderDesafio() {
  const D = P.desafio, mes = today().slice(0, 7), rodada = D.montar(ST, mes);
  const tela = html => { app.innerHTML = `<section class="band"><div class="wrap"><div class="panel" id="desafio"><h1 tabindex="-1">Desafio mensal</h1>${html}
    <div class="row"><a class="btn ghost" href="#progresso">Voltar ao progresso</a></div></div></div></section>`; };
  if (!rodada) return tela('<p>Para montar seis perguntas, precisamos de três aulas concluídas com exemplos inéditos. O desafio cobre as 264 aulas. Quando os exemplos se esgotam, o desafio aguarda novos conteúdos.</p>');
  const n = rodada.acertos.length;
  if (n === 6) {
    const resultado = ok => ok ? 'Acertou' : 'Rever';
    return tela(`<p>Prática do mês concluída. Veja o que vale retomar.</p>${rodada.ids.map((id, i) => {
      const par = D.buscar(id);
      return `<h2><a href="#aula-${par.aula}">${esc(BYID.get(par.aula).titulo)}</a></h2>
        <p>Leitura · ${resultado(rodada.acertos[i * 2])} · Escrita · ${resultado(rodada.acertos[i * 2 + 1])}</p>
        <p>${esc(par.explica)}</p><p lang="en">${esc(par.respostas[0])}</p>`;
    }).join('')}`);
  }
  const par = D.buscar(rodada.ids[Math.floor(n / 2)]), escrita = n % 2 === 1;
  tela(`<p class="muted">Questão ${n + 1} de 6 · ${escrita ? 'Escrita' : 'Leitura'}</p>
    <progress aria-label="Questões respondidas" max="6" value="${n}"></progress>
    <form id="ds-form">${escrita ? `<label>${esc(par.tarefa)}<textarea lang="en" class="wide" rows="3" required maxlength="300"></textarea></label>
      <p class="small muted">Siga a estrutura pedida. A conferência local reconhece apenas as formas previstas.</p>` :
      `<fieldset lang="en"><legend>${esc(par.leitura)}</legend><div class="row">${par.opcoes.map((x,i) => `<label><input type="radio" name="opcao" value="${i}" required> ${esc(x)}</label>`).join('')}</div></fieldset>`}
      <div class="row"><button class="btn honey">Conferir resposta</button></div></form>
    <div id="ds-res" role="status"></div>`);
  $('#ds-form').onsubmit = async ev => {
    ev.preventDefault();
    const form = ev.currentTarget;
    if (rodada.acertos.length !== n) return;
    if (today().slice(0, 7) !== mes) return renderDesafio();
    const valor = escrita ? $('textarea', form).value.trim() : new FormData(form).get('opcao');
    if (!valor) return toast('Responda primeiro.');
    const ok = escrita ? par.respostas.some(r => sameText(r, valor)) : +valor === par.correta;
    const d = ST.desafio ||= { v: 1, meses: [] };
    if (!d.meses.includes(rodada)) d.meses.push(rodada);
    rodada.acertos.push(ok);
    $('#desafio progress').value = rodada.acertos.length;
    form.querySelectorAll('button,textarea,input').forEach(el => { el.disabled = true; });
    const salvo = await save();
    if (!form.isConnected) return;
    $('#ds-res').innerHTML = `<p><b>${ok ? 'Acertou!' : 'Confira o modelo.'}</b> <span lang="en">${esc(escrita ? par.respostas[0] : par.opcoes[par.correta])}</span></p>
      ${salvo ? '' : '<p>Não consegui confirmar a gravação. Confira o aviso no topo.</p>'}
      <button class="btn" id="ds-seguir">${n === 5 ? 'Ver resultado' : 'Continuar'}</button>`;
    $('#ds-seguir').onclick = () => {
      renderDesafio();
      const alvo = $('#ds-form textarea, #ds-form input') || $('#desafio h1');
      if (alvo) alvo.focus();
    };
    $('#ds-seguir').focus();
  };
}
function painelMensal(raiz) {
  const m = P.aprendizagem.mensal(ST, new Date());
  const rotulo = mes => mes.split('-').reverse().join('/');
  raiz.insertAdjacentHTML('afterend', `<section class="band"><div class="wrap">
    <div class="row"><a class="btn ghost" href="#desafio">Desafio mensal</a><a class="btn ghost" href="#simulado">Simulado de 10 minutos</a></div>
    <details id="ap-mensal" class="panel"><summary>Evolução mensal</summary>
      <p>Acertos sobre tentativas. O mês atual ainda está em andamento. Um traço indica que não há dados.</p>
      <div class="av-scroll" tabindex="0" role="region" aria-label="Evolução mensal"><table class="av-tab">
        <thead><tr><th>Atividade</th>${m.meses.map(k => `<th scope="col">${rotulo(k)}</th>`).join('')}</tr></thead>
        <tbody>${m.linhas.map(l => `<tr><th scope="row">${esc(l.nome)}</th>${l.dados.map(d => `<td>${d.total ? d.acertos + '/' + d.total : '—'}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>
      <p class="small muted">Nas aulas, revisões e treinos, vale a primeira tentativa de cada rodada. As tentativas com ajuda aparecem à parte. Na escuta, vale a primeira resposta por diálogo. Áudios incompletos ficam de fora.</p>
      <p class="small muted">IA externa mostra acertos independentes sobre exercícios avaliados, pelo mês da importação. Esses relatos não são verificados. As atividades podem ter dificuldades diferentes.</p>
      <label>Resumo editável para IA<textarea class="wide" rows="6">${esc(m.resumo)}</textarea></label>
      <div class="row">${P.promptsTela.destinos('mensal-enviar')}<button class="btn ghost" id="mensal-copiar">Copiar prompt</button></div>
    </details></div></section>`);
  const pedido = $('#ap-mensal textarea');
  $('#mensal-copiar').onclick = e => pedido.value.trim() && copy(pedido.value, e.currentTarget);
  document.querySelectorAll('#ap-mensal [data-servico]').forEach(b => { b.onclick = () => abrirPrompt(b, pedido.value, true); });
}
function renderProgresso() {
  const a = P.aprendizagem;
  const m = a.analisar(ST, DATA, new Date(), painel.dias);
  const fonte = painel.fonte || (!a.avaliados(m.app) && m.sessoes.length ? 'ia' : 'app');
  app.innerHTML = P.aprendizagemTela.html(m, { ...painel, fonte, proxima: nextLesson()?.id,
    titulos: new Map(LESSONS.map(l => [l.id, l.titulo])) });
  const raiz = $('.ap');
  raiz.insertAdjacentHTML('afterend', `<section class="band escuta-sec"><div class="wrap">${P.treinosTela.escutaHTML(P.escuta.resumo(ST, today()), P.escuta.texto)}</div></section>`);
  painelMensal(raiz);
  $('#escuta-form').onsubmit = async e => {
    e.preventDefault();
    const m = Number(e.target.elements.min.value);
    if (!P.escuta.lancar(ST, today(), m)) return toast('Informe de 1 a 600 minutos.');
    if (!(await save())) return toast('Não consegui salvar. Veja o aviso no topo.');
    render(); $('#escuta')?.scrollIntoView({ block: 'center' }); toast(`${m} min somados hoje.`);
  };
  function atualizar(sel) {
    renderProgresso();
    $(sel)?.focus({ preventScroll: true });
  }
  $('#ap-periodo').onchange = e => {
    painel.dias = +e.target.value;
    painel.fonte = fonte;
    painel.escolha = [1, 0];
    atualizar('#ap-periodo');
  };
  raiz.querySelectorAll('[data-comparar]').forEach((el, i) => {
    el.onchange = () => {
      painel.escolha[i] = +el.value;
      atualizar(`[data-comparar="${el.dataset.comparar}"]`);
    };
  });
  const grafico = raiz.querySelector('.ap-grafico');
  if (grafico) grafico.scrollLeft = grafico.scrollWidth;
  raiz.onclick = e => {
    const botao = e.target.closest('button, a');
    if (!botao) return;
    const d = botao.dataset;
    if (d.fonteAp) {
      painel.fonte = d.fonteAp;
      atualizar(`[data-fonte-ap="${painel.fonte}"]`);
    } else if (d.diaAp) {
      grafico.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === botao)));
      $('#ap-dia').textContent = botao.getAttribute('aria-label');
    } else if (d.verAv) {
      AV.detalhe = d.verAv; AV.excluindo = null;
      location.hash = 'avaliacoes';
    } else if (d.focoAp && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      PR.config = { ...PR.config, modalidade: 'revisao', foco: 'aula', aula: +d.focoAp };
      PR.texto = PR.gerada = null; PR.aviso = '';
    }
  };
}

/* Plano opcional. As simulações usam cópias e nunca alteram a fila de revisão. */
function renderPlano(editar = false, indice = 0) {
  const A = P.plano, T = P.planoTela, agora = new Date(), chave = A.data(agora);
  const p = ST.plano || { v:1, config:A.padrao(), hoje:A.novoDia(chave), tempos:{} };
  const { sinais, calcular } = contextoPlano(p,agora);
  const raiz = document.createElement('section');
  raiz.className = 'wrap pl';
  app.replaceChildren(raiz);
  const epoca = EPOCA;
  async function guardar(novo) {
    if (epoca!==EPOCA || chave!==today() || GRAVAR_BLOQUEADO) {
      render(); toast('O dia ou o progresso mudou. Confira o plano novamente.'); return;
    }
    if (novo) ST.plano = novo;
    else delete ST.plano;
    if (!await save()) return toast('Não consegui salvar o plano. Veja o aviso no topo.');
    if (raiz.isConnected) { renderPlano(); renderMeta(); }
  }
  if (editar || !ST.plano) {
    raiz.innerHTML = '<h1>Meu plano de estudos</h1>'+T.formulario(p.config,!!ST.plano);
    const form = $('#pl-form');
    function previa() {
      const novo = { ...p, config:T.ler(form), hoje:{...A.dia(p,chave),meta:null} };
      const saida = $('#pl-previa');
      if (!A.valido(novo)) {
        saida.textContent='Informe o horário e reserve de 1 a 720 minutos em pelo menos um dia.';
        return null;
      }
      const r=calcular(novo);
      saida.textContent = T.dur(novo.config.dias.reduce((a,b)=>a+b,0))+' por semana · '+
        (r.carga?'Conclusão estimada em '+T.data(r.fim):'Curso concluído');
      return novo;
    }
    function aplicar() {
      const base = form.elements.base;
      if (!base.value || !base.reportValidity()) return;
      const campos = Array.from(form.querySelectorAll('[name^=dia]'));
      const todos = campos.every(x=>!+x.value);
      campos.forEach(x=>{ if (+x.value || todos) x.value=base.value; });
      previa();
    }
    $('#pl-aplicar').onclick = aplicar;
    form.elements.base.onchange = aplicar;
    form.oninput = previa;
    form.onsubmit = e=>{ e.preventDefault(); const novo=previa(); if (novo) guardar(novo); };
    if (ST.plano) {
      $('#pl-cancelar').onclick = ()=>renderPlano();
      $('#pl-desativar').onclick = ()=>{
        if (confirm('Remover a rotina e seus tempos medidos? As aulas e revisões serão mantidas.')) guardar(null);
      };
    }
    previa();
    return;
  }
  const r=calcular(p);
  const sim=[30,60,120,180,240].map(n=>[n,calcular(p,n).fim]);
  raiz.innerHTML=T.html(p,r,sinais,BYID,esc,indice,sim);
  if (!indice) {   // a sessão guiada é o caminho principal; o botão do plano continua ali, sem competir
    $('.pl-top').insertAdjacentHTML('afterend','<section class="panel est-plano-caixa" aria-label="Estudar agora">'+ESTUDAR.inicioHTML()+'</section>');
    raiz.querySelector('.pl-hoje .btn.honey')?.classList.replace('honey','ghost');
    ESTUDAR.preparar();
  }
  $('#pl-editar').onclick=()=>renderPlano(true);
  if (!indice) $('#pl-hoje').onsubmit=e=>{
    e.preventDefault();
    guardar({...p, hoje:{...A.dia(p,chave),meta:+e.target.elements.meta.value}});
  };
  raiz.onclick=e=>{
    const b=e.target.closest('button,a');
    if (!b) return;
    const d=b.dataset;
    if (d.plDia!=null) {
      renderPlano(false,+d.plDia);
      $('[data-pl-dia="'+d.plDia+'"]').focus({preventScroll:true});
    }
    const x = r.semana[0].itens[+d.plIr || 0];
    if (d.plFinal==='conversa') { conversaIaFeita(); renderPlano(); return; }
    if (d.plFinal && x.tipo===d.plFinal) {
      const hoje={...A.dia(p,chave)};
      const k=x.tipo==='pausa'?'intervalos':x.tipo;
      hoje[k]+=60*x.min;
      if (k!=='intervalos') hoje.ativo+=60*x.min;
      guardar({...p,hoje});
    }
    if (d.act?.startsWith('es-')) return;
    if (d.plIr==null || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (x.id) {
      const l=BYID.get(x.id);
      reforcoPlano=x.tipo==='reforco' ? {id:x.id,epoca:EPOCA} : null;
      curStep[x.id]=reforcoPlano?1:firstOpenStep(l);
    }
  };
}

// Só conta a reprodução ou interação recente. Relógio monotônico evita somar suspensão do aparelho.
let reforcoPlano=null;
let ultimaAcao=performance.now(), ultimaMedicao=ultimaAcao;
for (const evento of ['pointerdown','keydown','input','scroll','hashchange','focus']) {
  window.addEventListener(evento,()=>{ ultimaAcao=performance.now(); },{passive:true});
}
setInterval(()=>{
  const agora=performance.now(), segundos=Math.floor((agora-ultimaMedicao)/1000);
  if (!segundos) return;
  ultimaMedicao+=segundos*1000;
  if (!ST.plano || GRAVAR_BLOQUEADO || document.hidden || segundos>5) return;
  const l=currentLesson(), outro=/^#(falar-|sombra|conectada-|palavras-(treino|livre)|treino|passeio|ditado)/.test(location.hash);
  const reserva = P.inicio.reserva(ST,today());
  const rota = location.hash.slice(1);
  const semanal = reserva && (rota === reserva.atividade ||
    (reserva.atividade === 'ouvido' && rota.startsWith('falar-escuta-')) ||
    (reserva.atividade === 'pronuncia' && rota.startsWith('falar-som-')) ||
    (reserva.atividade === 'blocos' && rota.startsWith('falar-conversa-')) ||
    (reserva.atividade === 'falar' && rota.startsWith('falar-')));
  const etapa=l ? curStep[l.id] : (outro || semanal) ? 'outro' : null;
  if (!etapa && (location.hash!=='#revisar' || !ST.revisaoAtual)) return;
  if (etapa===1 ? (!$('#yt') || player?.getPlayerState?.()!==1) : !CONECTADA.tocando() && agora-ultimaAcao>90000) return;
  const chave=today(), d=ST.plano.hoje;
  if (d.data!==chave) ST.plano.hoje=P.plano.novoDia(chave);
  if (semanal) {
    const r = ST.inicio.plano.reserva;
    r.seg = Math.min(r.seg + segundos, 5400);
  }
  const antes=ST.plano.hoje.ativo;
  const reforco=reforcoPlano?.epoca===EPOCA && reforcoPlano.id===l?.id;
  P.plano.medir(ST.plano,chave,l?.id,reforco?'reforco':etapa,segundos);
  const depois=ST.plano.hoje.ativo;
  if (Math.floor(antes/30)!==Math.floor(depois/30)) save();
  const c=ST.plano.config, meta=ST.plano.hoje.meta ?? c.dias[new Date().getDay()];
  if (antes+ST.plano.hoje.intervalos<meta*60 && depois+ST.plano.hoje.intervalos>=meta*60) toast('Meta de hoje cumprida! Confira seu plano.');
  else if (c.pausa && Math.floor(antes/(60*c.bloco))!==Math.floor(depois/(60*c.bloco))) toast('Hora de uma pausa de '+c.pausa+' minutos. Volte ao plano para registrar.');
},1000);


function render() {
  if (!DATA) return;
  cancelarRec();
  clearInterval(tick);
  const h = location.hash.replace('#', '') || (ST.plano ? 'plano' : 'palacio');
  if (h !== 'conversar-ia') CI.palavras = [];
  if (!/^passeio/.test(h)) PS.hash = null;       // sair e voltar começa um passeio novo
  if (h !== 'ditado') dvEncerrar();
  SIMULADO.sair(); SOMBRA.sair(); FALAR.sair(); CONECTADA.sair();
  if (h !== 'treino') TR.hash = null;
  if (!/^palavras-/.test(h)) PV.hash = null;
  if (h !== 'nivelamento') NV.hash = null;
  CX = null; clipeFechar();
  let m;
  if ((m = h.match(/^aula-(\d+)$/))) renderLesson(+m[1]);
  else if ((m = h.match(/^dia-(\d+)$/)) && dayLessons(+m[1]).length) renderPalace(+m[1]);
  else if (h === 'revisao') renderReview();
  else if (h === 'revisar') renderRevisar();
  else if (/^passeio(-dia-\d+)?$/.test(h)) renderPasseio();
  else if (h === 'ditado') renderDitado();
  else if ((m = h.match(/^sombra(?:-(\d+))?$/))) SOMBRA.render(+m[1] || null);
  else if (/^falar/.test(h)) FALAR.render(h);
  else if (h === 'estudo-fim') ESTUDAR.renderFim();
  else if (/^conectada(-\d+)?$/.test(h)) CONECTADA.render(h);
  else if (h === 'conversar-ia') renderConversaIa();
  else if (h === 'treino') renderTreino();
  else if (h === 'palavras') renderPalavras();
  else if (h === 'palavras-treino' || h === 'palavras-livre') renderPalavrasTreino();
  else if (h === 'nivelamento') renderNivelamento();
  else if (h === 'simulado') SIMULADO.render();
  else if (h === 'desafio') renderDesafio();
  else if (h === 'diario') renderDiario();
  else if (/^diario-\d{4}-\d{2}-\d{2}$/.test(h)) renderDiario(ST.diario?.itens[h.slice(7)] ? h.slice(7) : today());
  else if (h === 'acervo') renderAcervo();
  else if (Object.hasOwn(P.inicio.areas, h)) INICIO.render(h);
  else if (h === 'mais') renderMais();
  else if (h === 'progresso') renderProgresso();
  else if (h === 'plano') renderPlano();
  else if (h === 'prompts') renderPrompts();
  else if (h === 'avaliacoes') renderAvaliacoes();
  else renderPalace(currentDay());
  renderMeta();
}
/* navegação sem recarregar: troca dias no lugar, mantém a rolagem e anima só o que mudou */
const viewKind = h => Object.hasOwn(P.inicio.areas, h) ? h : /^aula-/.test(h) ? 'aula' : /^sombra/.test(h) ? 'sombra' : /^falar/.test(h) ? 'falar' : /^conectada/.test(h) ? 'conectada' : /^passeio/.test(h) ? 'passeio' : h === 'revisao' || h === 'revisar' || h === 'ditado' || h === 'prompts' || h === 'avaliacoes' || h === 'conversar-ia' || h === 'progresso' || h === 'plano' || h === 'treino' || h === 'nivelamento' || h === 'mais' || h === 'acervo' || h === 'diario' || h === 'simulado' || h === 'desafio' || /^palavras/.test(h) ? h : 'palacio';
let lastHash = location.hash.replace('#', '') || (ST.plano ? 'plano' : 'palacio');
window.addEventListener('hashchange', () => {
  const h = location.hash.replace('#', '') || (ST.plano ? 'plano' : 'palacio');
  if (h!=='aula-'+reforcoPlano?.id) reforcoPlano=null;
  const sameKind = viewKind(h) === viewKind(lastHash) && viewKind(h) === 'palacio';
  const dePainel = lastHash === 'progresso';
  lastHash = h;
  const y = window.scrollY;
  render();
  if (dePainel && h === 'avaliacoes' && $('#ai-detalhe')) {
    avFocar('#ai-detalhe');
    $('#ai-detalhe').scrollIntoView({ block: 'start' });
    return;
  }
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

// Duas falhas diferentes, duas mensagens: aulas que não carregam (servidor) e progresso que não abre.
// Os símbolos das cenas são um apoio: se não carregarem, o site segue sem eles.
Promise.all([fetch(P.versao.dado('data/curso.json')).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }),
  fetch(P.versao.dado('data/simbolos.json')).then(r => (r.ok ? r.json() : null)).catch(() => null)]).then(([d, sb]) => {
  SIMBOLOS = (sb && sb.aulas) || {};
  DATA = d; LESSONS = d.aulas; P.desafio.preparar(LESSONS); BYID = new Map(LESSONS.map(l => [l.id, l])); DAYS = Math.max(...LESSONS.map(l => l.dia));
  for (const l of LESSONS) {
    l.exercicios.forEach(e => QBYID.set(e.id, { src: l, ex: e }));
    (l.paradas || []).forEach(p => QBYID.set(p.id, { src: l, ex: { tipo: 'parada', frase: p.frase, opcoes: p.opcoes, resposta: p.resposta, explica: p.explica, t: p.t, id: p.id, v: p.v } }));
  }
  return true;
}, () => {
  app.innerHTML = '<section class="band"><div class="wrap"><h2>Não consegui carregar as aulas</h2><p>Abra o site por um servidor (ex.: <code>docker compose up</code>) em vez de abrir o arquivo direto do disco.</p></div></section>';
  $('#meta').textContent = '';
  return false;
}).then(ok => {
  if (!ok) return;
  return carregarProgresso().catch(e => {
    console.error(e);
    bloquear('erro', `Erro inesperado ao abrir o progresso (${e && e.message || e}). Nada foi alterado nem apagado. Recarregue a página; se continuar, baixe os arquivos originais.`,
      [['recarregar', 'Recarregar'], ...(BRUTOS.length ? [['baixar-bruto', 'Baixar os arquivos originais']] : []), ['download', 'Baixar o progresso desta aba']]);
  }).then(() => render());
});
initArtifact();
}
