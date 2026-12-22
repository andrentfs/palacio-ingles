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
const baixarProgresso = () => baixar(`palacio-ingles-progresso-${today()}.json`, JSON.stringify(ST, null, 1));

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
  const h = $(`#heard-${row}`);
  if (!recText.trim()) { if (h) h.textContent = 'Não captei nada. Tente de novo, mais perto do microfone.'; return; }
  const r = compareWords(l.exemplos[idx], recText);
  const s = S(lid); s.voz[idx] = Math.max(s.voz[idx] || 0, r.score); save();
  if (h) h.innerHTML = `<span class="score" id="score-${row}">${r.score}%</span> Transcrição: “${esc(recText)}”<br>${r.html}`;
}
const ICON = {
  painel: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M15 4v16"/></svg>',
  pause: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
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
    config: { ...r.config, ...(PR.config.foco === 'tema' ? { foco: 'tema', tema: PR.config.tema || '' } : {}) },
    aulas: LESSONS.map(l => ({ id: l.id, titulo: l.titulo })), recomendacao: r.recomendacao,
    texto: PR.texto, caracteres: PR.texto ? PR.texto.length : 0, max: P.prompts.MAX_CARACTERES, aviso: PR.texto ? '' : PR.aviso,
  });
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

/* ---------- sala do palácio (desenho por ambiente) ---------- */
const PINS = [{ n: 1, x: 120, y: 112 }, { n: 2, x: 360, y: 252 }, { n: 3, x: 640, y: 492 }, { n: 4, x: 695, y: 160 }, { n: 5, x: 880, y: 44 }];
const TAGS = [{ x: 120, y: 300 }, { x: 360, y: 338 }, { x: 505, y: 512 }, { x: 695, y: 266 }, { x: 880, y: 230 }];
const lblSVG = (p, lbl) => p.n === 1 ? `<text class="lbl" x="14" y="${p.y - 34}" style="text-anchor:start">${esc(lbl)}</text>` : p.n === 5 ? `<text class="lbl" x="${p.x - 34}" y="${p.y + 6}" style="text-anchor:end">${esc(lbl)}</text>` : `<text class="lbl" x="${p.x}" y="${p.y - 34}">${esc(lbl)}</text>`;
/* cada ambiente tem o seu desenho; os 5 objetos ficam sempre nas mesmas regiões dos 5 pinos */
const WALLFLOOR = (extra = '') => `<rect width="1000" height="430" fill="var(--wall)"/><polygon points="0,430 1000,430 1000,600 0,600" fill="var(--floor)"/>${extra}`;
const SCENES = [
  // 1. Sua Casa: porta, sofá, mesa de centro, estante com TV, janela com relógio
  () => `${WALLFLOOR('<rect y="424" width="1000" height="10" fill="var(--wood)" opacity=".55"/>')}
  <ellipse cx="470" cy="530" rx="250" ry="48" fill="var(--coral)" opacity=".85"/><ellipse cx="470" cy="530" rx="205" ry="34" fill="none" stroke="var(--honey)" stroke-width="3" stroke-dasharray="6 8"/>
  <rect x="45" y="145" width="150" height="285" rx="6" fill="var(--wood)"/><rect x="60" y="160" width="120" height="270" rx="4" fill="color-mix(in srgb,var(--wood) 80%,#fff)"/>
  <rect x="78" y="182" width="84" height="94" rx="4" fill="none" stroke="var(--wood)" stroke-width="4"/><rect x="78" y="318" width="84" height="94" rx="4" fill="none" stroke="var(--wood)" stroke-width="4"/><circle cx="165" cy="300" r="7" fill="var(--honey)"/>
  <rect x="225" y="290" width="270" height="84" rx="22" fill="var(--sofa)"/><rect x="210" y="350" width="300" height="62" rx="18" fill="color-mix(in srgb,var(--sofa) 82%,#000)"/>
  <rect x="198" y="320" width="44" height="98" rx="16" fill="var(--sofa)"/><rect x="478" y="320" width="44" height="98" rx="16" fill="var(--sofa)"/>
  <rect x="226" y="414" width="12" height="16" fill="var(--wood)"/><rect x="482" y="414" width="12" height="16" fill="var(--wood)"/>
  <rect x="400" y="470" width="210" height="16" rx="6" fill="var(--wood)"/><rect x="414" y="486" width="10" height="56" fill="var(--wood)"/><rect x="586" y="486" width="10" height="56" fill="var(--wood)"/>
  <rect x="610" y="330" width="170" height="100" rx="8" fill="var(--wood)"/><rect x="624" y="346" width="66" height="70" rx="4" fill="color-mix(in srgb,var(--wood) 70%,#000)"/><rect x="700" y="346" width="66" height="70" rx="4" fill="color-mix(in srgb,var(--wood) 70%,#000)"/>
  <rect x="610" y="205" width="170" height="118" rx="8" fill="#1d2633"/><rect x="620" y="215" width="150" height="98" rx="4" fill="#2a6f97"/>
  <rect x="800" y="70" width="160" height="190" rx="8" fill="var(--wood)"/><rect x="812" y="82" width="136" height="166" rx="4" fill="#9fd3e8"/><circle cx="905" cy="128" r="22" fill="var(--honey)"/>
  <path d="M880 82v166M812 165h136" stroke="var(--wood)" stroke-width="8"/><rect x="790" y="258" width="180" height="14" rx="5" fill="var(--wood)"/>
  <circle cx="880" cy="345" r="34" fill="#fff" stroke="#1d2633" stroke-width="5"/><path d="M880 345v-22M880 345l15 8" stroke="#1d2633" stroke-width="4" stroke-linecap="round"/>`,

  // 2. Comércio da Rua: padaria com toldo, banco da praça, balcão do mercadinho, vitrine, ponto de ônibus
  () => `${WALLFLOOR(`<g stroke="#000" stroke-opacity=".07" stroke-width="2">${[60, 120, 180, 240, 300, 360].map(y => `<path d="M0 ${y}h1000"/>`).join('')}</g><rect y="430" width="1000" height="14" fill="#9a8f84"/><path d="M0 520h1000" stroke="#000" stroke-opacity=".08" stroke-width="2"/>`)}
  <rect x="40" y="165" width="160" height="265" rx="4" fill="#7a4a2a"/><rect x="58" y="185" width="124" height="245" fill="#c98b58"/><rect x="72" y="200" width="96" height="80" rx="4" fill="#ffe4b5"/>
  <ellipse cx="120" cy="250" rx="30" ry="14" fill="#d69a4a"/><path d="M102 246l6-6M116 246l6-6M130 246l6-6" stroke="#8a5a20" stroke-width="3" stroke-linecap="round"/><circle cx="168" cy="330" r="7" fill="var(--honey)"/>
  <path d="M25 135h190l-12 32H37z" fill="#e8553f"/><g fill="#fff">${[0, 2, 4, 6, 8].map(i => `<path d="M${37 + i * 19} 135h19l-2 32h-19z"/>`).join('')}</g>
  <circle cx="275" cy="235" r="48" fill="#3f9a5a"/><circle cx="240" cy="265" r="34" fill="#4fae69"/><rect x="268" y="270" width="14" height="70" fill="#7a4a2a"/>
  <rect x="235" y="322" width="250" height="14" rx="4" fill="#9a5b2e"/><rect x="235" y="344" width="250" height="14" rx="4" fill="#9a5b2e"/><rect x="225" y="372" width="270" height="16" rx="4" fill="#b8723c"/>
  <path d="M245 388v42M475 388v42M245 336v36M475 336v36" stroke="#3b3f47" stroke-width="8" stroke-linecap="round"/>
  <rect x="395" y="455" width="220" height="90" rx="6" fill="#2f7d6d"/><rect x="395" y="445" width="220" height="14" rx="4" fill="#9a5b2e"/>
  <rect x="410" y="415" width="70" height="32" rx="4" fill="#c98b58"/><g fill="#f29c38">${[0, 1, 2, 3].map(i => `<circle cx="${424 + i * 14}" cy="413" r="8"/>`).join('')}</g>
  <rect x="520" y="405" width="70" height="42" rx="6" fill="#3b3f47"/><rect x="530" y="413" width="50" height="14" rx="2" fill="#9fe0c9"/>
  <rect x="605" y="200" width="180" height="230" rx="6" fill="#3b3f47"/><rect x="617" y="212" width="156" height="206" rx="3" fill="#bfe3f0"/>
  <circle cx="695" cy="250" r="16" fill="#e9c9a8"/><path d="M670 380v-95q25-25 50 0v95z" fill="#e8553f"/><path d="M688 380v40M702 380v40" stroke="#e9c9a8" stroke-width="7"/>
  <rect x="728" y="226" width="38" height="22" rx="4" fill="var(--honey)"/><text x="747" y="242" text-anchor="middle" font-size="12" font-weight="800" fill="#1b1408">SALE</text>
  <path d="M630 222l40 60" stroke="#fff" stroke-opacity=".6" stroke-width="6"/>
  <rect x="805" y="250" width="170" height="14" rx="4" fill="#2f7d6d"/><rect x="815" y="264" width="150" height="150" fill="#bfe3f0" opacity=".55" stroke="#2f7d6d" stroke-width="4"/>
  <rect x="830" y="360" width="120" height="12" rx="4" fill="#9a5b2e"/><path d="M845 372v40M935 372v40" stroke="#3b3f47" stroke-width="6"/>
  <path d="M940 90v340" stroke="#3b3f47" stroke-width="8"/><circle cx="940" cy="110" r="30" fill="#1f6fb2" stroke="#fff" stroke-width="5"/><text x="940" y="116" text-anchor="middle" font-size="15" font-weight="800" fill="#fff">BUS</text>`,

  // 3. Escritório: porta de vidro da recepção, cadeira giratória, mesa de reunião, quadro branco, janela + relógio de ponto
  () => `${WALLFLOOR('<rect y="424" width="1000" height="8" fill="#5a6676" opacity=".5"/>')}
  <rect x="40" y="150" width="160" height="280" rx="4" fill="#3b4656"/><rect x="52" y="162" width="66" height="268" fill="#bcdcf0" opacity=".85"/><rect x="122" y="162" width="66" height="268" fill="#bcdcf0" opacity=".85"/>
  <path d="M106 270v60M134 270v60" stroke="#3b4656" stroke-width="6" stroke-linecap="round"/><path d="M60 175l40 60M130 175l40 60" stroke="#fff" stroke-opacity=".7" stroke-width="5"/>
  <rect x="55" y="140" width="130" height="0" fill="none"/>
  <path d="M250 430v-40" stroke="#3b4656" stroke-width="0"/><rect x="215" y="350" width="34" height="80" rx="4" fill="#c98b58"/><path d="M232 350c-30-40-10-70 0-80 10 10 30 40 0 80z" fill="#3f9a5a"/><path d="M232 350c-40-20-40-50-35-60 15 5 40 25 35 60zM232 350c40-20 40-50 35-60-15 5-40 25-35 60z" fill="#4fae69"/>
  <rect x="318" y="262" width="88" height="100" rx="24" fill="#2b3442"/><rect x="298" y="358" width="128" height="22" rx="10" fill="#2b3442"/>
  <rect x="356" y="380" width="12" height="32" fill="#59626f"/><path d="M322 422h80M362 412l-36 14M362 412l36 14" stroke="#59626f" stroke-width="8" stroke-linecap="round"/>
  <circle cx="322" cy="428" r="6" fill="#1d2633"/><circle cx="402" cy="428" r="6" fill="#1d2633"/>
  <rect x="385" y="462" width="245" height="18" rx="6" fill="#e9edf2" stroke="#9aa6b5" stroke-width="2"/><path d="M405 480v60M610 480v60" stroke="#9aa6b5" stroke-width="10"/>
  <path d="M450 462l8-38h70l8 38z" fill="#3b4656"/><rect x="462" y="430" width="62" height="26" fill="#9fd3e8"/><rect x="560" y="440" width="20" height="22" rx="4" fill="#e8553f"/>
  <rect x="605" y="200" width="180" height="130" rx="6" fill="#fff" stroke="#9aa6b5" stroke-width="6"/>
  <rect x="628" y="280" width="18" height="36" fill="#1f6fb2"/><rect x="654" y="258" width="18" height="58" fill="#13796b"/><rect x="680" y="240" width="18" height="76" fill="#e8553f"/>
  <path d="M712 300c15-40 30-10 50-60" stroke="#f2a93b" stroke-width="4" fill="none"/><path d="M640 330l-20 100M750 330l20 100" stroke="#9aa6b5" stroke-width="7"/><rect x="620" y="330" width="150" height="8" fill="#9aa6b5"/>
  <rect x="800" y="70" width="160" height="190" rx="6" fill="#3b4656"/><rect x="812" y="82" width="136" height="166" fill="#9fd3e8"/>
  <g fill="#6c88a8">${[[820, 180, 26, 68], [850, 150, 30, 98], [884, 190, 22, 58], [910, 160, 30, 88]].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`).join('')}</g>
  <rect x="845" y="300" width="70" height="90" rx="8" fill="#2b3442"/><rect x="855" y="312" width="50" height="22" rx="3" fill="#9fe0c9"/><text x="880" y="328" text-anchor="middle" font-size="13" font-weight="800" fill="#13584e">09:00</text><rect x="858" y="346" width="44" height="30" rx="3" fill="#59626f"/>`,

  // 4. Restaurante, Café e Lazer: porta do café, banquetas do balcão, mesa do jantar, palco da banda, varanda com vista
  () => `${WALLFLOOR(`<g stroke="#000" stroke-opacity=".1" stroke-width="2">${[460, 495, 530, 565].map(y => `<path d="M0 ${y}h1000"/>`).join('')}</g><rect y="424" width="1000" height="10" fill="#6b3d22" opacity=".6"/>`)}
  <rect x="40" y="160" width="160" height="270" rx="80" ry="40" fill="#3b2a22"/><rect x="56" y="178" width="128" height="252" rx="64" ry="30" fill="#7a4a2a"/><circle cx="120" cy="232" r="30" fill="#ffe4b5"/>
  <path d="M106 226h22v14a11 11 0 0 1-22 0z" fill="#7a4a2a"/><path d="M128 230a6 6 0 0 1 0 10" stroke="#7a4a2a" stroke-width="3" fill="none"/><circle cx="168" cy="320" r="7" fill="var(--honey)"/>
  <rect x="210" y="318" width="300" height="20" rx="6" fill="#6b3d22"/><rect x="220" y="338" width="280" height="92" fill="#8a5232"/><path d="M240 360h240" stroke="#000" stroke-opacity=".15" stroke-width="3"/>
  ${[290, 430].map(x => `<ellipse cx="${x}" cy="382" rx="30" ry="9" fill="#e8553f"/><rect x="${x - 4}" y="388" width="8" height="54" fill="#3b3f47"/><path d="M${x - 18} 420h36" stroke="#3b3f47" stroke-width="5"/>`).join('')}
  <ellipse cx="505" cy="468" rx="112" ry="16" fill="#fff"/><path d="M393 468q-4 40 10 64h204q14-24 10-64z" fill="#f5efe6"/><path d="M493 532v14M517 532v14" stroke="#6b3d22" stroke-width="10"/>
  <ellipse cx="462" cy="464" rx="22" ry="6" fill="#d9d9d9"/><ellipse cx="548" cy="464" rx="22" ry="6" fill="#d9d9d9"/><rect x="501" y="436" width="8" height="26" fill="#fff4cc"/><path d="M505 436q-6-10 0-16q6 6 0 16z" fill="#f2a93b"/>
  <rect x="600" y="198" width="190" height="186" fill="#8e1f2b"/><g stroke="#6b1520" stroke-width="5">${[625, 655, 685, 715, 745, 770].map(x => `<path d="M${x} 198v186"/>`).join('')}</g>
  <rect x="595" y="384" width="200" height="46" rx="4" fill="#3b2a22"/><path d="M660 384v-110" stroke="#c9ced6" stroke-width="5"/><ellipse cx="660" cy="268" rx="9" ry="12" fill="#1d2633"/>
  <path d="M720 300q30-6 30 30q0 34-30 34q-30 0-30-34q0-30 30-30z" fill="#f2a93b"/><path d="M720 302l14-80" stroke="#7a4a2a" stroke-width="6"/><circle cx="720" cy="332" r="8" fill="#3b2a22"/>
  <path d="M800 260v-140a80 70 0 0 1 160 0v140z" fill="#ffb36b"/><path d="M800 260v-140a80 70 0 0 1 160 0v140" fill="none" stroke="#6b3d22" stroke-width="10"/>
  <circle cx="880" cy="190" r="24" fill="#ffe4b5"/><path d="M805 230q40-30 75-6q40-26 75 4v32H805z" fill="#7a5a8a"/>
  <rect x="790" y="254" width="180" height="12" rx="3" fill="#6b3d22"/><g stroke="#6b3d22" stroke-width="6">${[810, 840, 870, 900, 930, 955].map(x => `<path d="M${x} 266v40"/>`).join('')}</g><rect x="790" y="304" width="180" height="10" fill="#6b3d22"/>`,

  // 5. Aeroporto, Hotel e Viagens: portão de embarque, poltrona do avião, balcão de check-in, painel de voos, quarto de hotel
  () => `${WALLFLOOR(`<g stroke="#fff" stroke-opacity=".35" stroke-width="2">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => `<path d="M${i * 110} 430l-60 170"/>`).join('')}</g>`)}
  <rect x="35" y="125" width="170" height="34" rx="6" fill="#f2c230"/><text x="120" y="148" text-anchor="middle" font-size="18" font-weight="800" fill="#1d2633">GATE 5 ✈</text>
  <rect x="40" y="165" width="160" height="265" rx="4" fill="#59626f"/><rect x="52" y="177" width="66" height="253" fill="#bcdcf0"/><rect x="122" y="177" width="66" height="253" fill="#bcdcf0"/><path d="M120 177v253" stroke="#59626f" stroke-width="6"/>
  <ellipse cx="262" cy="245" rx="26" ry="36" fill="#fff" stroke="#9aa6b5" stroke-width="7"/><ellipse cx="262" cy="245" rx="16" ry="24" fill="#9fd3e8"/>
  ${[330, 430].map(x => `<rect x="${x}" y="262" width="78" height="112" rx="18" fill="#1f6fb2"/><rect x="${x + 8}" y="262" width="62" height="26" rx="10" fill="#e9edf2"/><rect x="${x - 6}" y="360" width="90" height="30" rx="10" fill="#174f80"/><path d="M${x + 12} 390v40M${x + 66} 390v40" stroke="#3b3f47" stroke-width="7"/>`).join('')}
  <rect x="390" y="445" width="235" height="98" rx="6" fill="#e9edf2" stroke="#9aa6b5" stroke-width="3"/><rect x="390" y="445" width="235" height="20" fill="#1f6fb2"/><text x="508" y="460" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">CHECK-IN</text>
  <rect x="330" y="482" width="60" height="62" rx="8" fill="#e8553f"/><path d="M348 482v-12h24v12" stroke="#3b3f47" stroke-width="5" fill="none"/><path d="M340 500h40" stroke="#000" stroke-opacity=".2" stroke-width="4"/>
  <rect x="603" y="200" width="184" height="128" rx="6" fill="#151b24"/>
  <g font-size="14" font-weight="800" font-family="monospace" fill="#f2c230">${[['LIS', '10:30'], ['GRU', '11:05'], ['JFK', '12:40'], ['NRT', '14:15']].map(([c, t], i) => `<text x="620" y="${236 + i * 24}">${c}</text><text x="720" y="${236 + i * 24}">${t}</text>`).join('')}</g>
  <path d="M695 328v102" stroke="#59626f" stroke-width="10"/>
  <rect x="800" y="70" width="160" height="190" rx="6" fill="#fff"/><rect x="812" y="82" width="136" height="166" fill="#7fc8e0"/><rect x="812" y="200" width="136" height="48" fill="#2a8fb8"/><circle cx="910" cy="150" r="20" fill="#ffe4b5"/>
  <path d="M800 70q30 100 8 190h-14V70z" fill="#e8553f"/><path d="M960 70q-30 100-8 190h14V70z" fill="#e8553f"/>
  <rect x="800" y="345" width="175" height="60" rx="8" fill="#fff" stroke="#c9ced6" stroke-width="3"/><rect x="812" y="330" width="60" height="26" rx="10" fill="#e9edf2"/><rect x="800" y="380" width="175" height="50" fill="#13796b"/>`,

  // 6. Clínica, Academia e Bem-Estar: porta da clínica, maca, mesa do médico, espelho da academia, janela do spa
  () => `${WALLFLOOR('<rect y="424" width="1000" height="8" fill="#13796b" opacity=".35"/>')}
  <rect x="40" y="150" width="160" height="280" rx="4" fill="#cfe3dc"/><rect x="56" y="166" width="128" height="264" fill="#fff"/><rect x="70" y="182" width="100" height="70" rx="4" fill="#bcdcf0"/><circle cx="168" cy="320" r="7" fill="#9aa6b5"/>
  <rect x="84" y="112" width="72" height="30" rx="6" fill="#fff" stroke="#13796b" stroke-width="3"/><path d="M120 117v20M110 127h20" stroke="#13796b" stroke-width="6" stroke-linecap="round"/>
  <rect x="220" y="348" width="285" height="28" rx="12" fill="#13796b"/><rect x="232" y="338" width="60" height="18" rx="8" fill="#fff"/><path d="M300 352h196" stroke="#fff" stroke-opacity=".6" stroke-width="10"/>
  <path d="M245 376v54M480 376v54" stroke="#9aa6b5" stroke-width="8"/><rect x="235" y="400" width="255" height="6" fill="#9aa6b5"/>
  <path d="M470 348v-90" stroke="#c9ced6" stroke-width="5"/><rect x="455" y="248" width="30" height="40" rx="8" fill="#bcdcf0" opacity=".85"/>
  <rect x="395" y="455" width="225" height="88" rx="6" fill="#e9edf2" stroke="#9aa6b5" stroke-width="3"/><rect x="390" y="445" width="235" height="14" rx="4" fill="#c9ced6"/>
  <path d="M420 440q10-40 40-20q20 15 10 10" stroke="#1d2633" stroke-width="4" fill="none"/><circle cx="472" cy="428" r="8" fill="#9aa6b5"/>
  <rect x="540" y="414" width="44" height="32" rx="3" fill="#c98b58"/><rect x="547" y="422" width="30" height="20" fill="#fff"/>
  <rect x="612" y="198" width="166" height="232" rx="8" fill="#9aa6b5"/><rect x="622" y="208" width="146" height="212" rx="4" fill="#dff1f7"/>
  <path d="M640 230l50 80M670 220l60 100" stroke="#fff" stroke-width="10" opacity=".8"/>
  <rect x="640" y="418" width="110" height="12" rx="6" fill="#3b3f47"/><rect x="630" y="408" width="16" height="30" rx="4" fill="#1d2633"/><rect x="744" y="408" width="16" height="30" rx="4" fill="#1d2633"/>
  <rect x="800" y="70" width="160" height="190" rx="80" ry="30" fill="#fff"/><rect x="812" y="82" width="136" height="166" rx="68" ry="24" fill="#cdeee2"/>
  <path d="M880 240c-40-60-30-110 0-130c30 20 40 70 0 130z" fill="#3f9a5a"/><path d="M880 240c-60-20-70-60-60-80c25 0 60 30 60 80zM880 240c60-20 70-60 60-80c-25 0-60 30-60 80z" fill="#4fae69"/>
  <rect x="790" y="258" width="180" height="12" rx="4" fill="#c9ced6"/>${[830, 930].map(x => `<rect x="${x - 7}" y="236" width="14" height="22" fill="#fff4cc"/><path d="M${x} 236q-5-9 0-14q5 5 0 14z" fill="#f2a93b"/>`).join('')}
  <rect x="822" y="330" width="116" height="20" rx="8" fill="#fff"/><rect x="826" y="350" width="108" height="20" rx="8" fill="#f2c8c0"/><rect x="822" y="370" width="116" height="20" rx="8" fill="#cdeee2"/>`,

  // 7. Centro da Cidade, Banco e Serviços: porta giratória, cadeiras de espera, guichê, mural, saída para a praça
  () => `${WALLFLOOR(`<g stroke="#000" stroke-opacity=".08" stroke-width="2">${[90, 180, 270, 360].map(y => `<path d="M0 ${y}h1000"/>`).join('')}${[100, 300, 500, 700, 900].map(x => `<path d="M${x} 0v90M${x - 100} 90v90M${x} 180v90M${x - 100} 270v90"/>`).join('')}</g><rect y="430" width="1000" height="170" fill="#000" opacity=".03"/>`)}
  <rect x="30" y="130" width="180" height="30" rx="4" fill="#3b3f47"/><text x="120" y="151" text-anchor="middle" font-size="17" font-weight="800" fill="#f2c230">$ BANK</text>
  <rect x="35" y="160" width="170" height="270" fill="#8d8170"/><ellipse cx="120" cy="420" rx="70" ry="12" fill="#6e6457"/>
  <path d="M60 175h120v240H60z" fill="#bcdcf0" opacity=".9"/><path d="M120 175v240M60 175l60 30l60-30M60 415l60-30l60 30" stroke="#59626f" stroke-width="6" fill="none"/>
  ${[250, 340, 430].map(x => `<rect x="${x}" y="315" width="64" height="60" rx="10" fill="#1f6fb2"/><rect x="${x - 4}" y="370" width="72" height="20" rx="8" fill="#174f80"/><path d="M${x + 8} 390v40M${x + 56} 390v40" stroke="#3b3f47" stroke-width="6"/>`).join('')}
  <rect x="395" y="455" width="225" height="88" rx="4" fill="#8d8170"/><rect x="388" y="445" width="239" height="14" rx="4" fill="#6e6457"/>
  <rect x="400" y="380" width="215" height="66" fill="#bcdcf0" opacity=".6" stroke="#59626f" stroke-width="4"/><path d="M482 446v-26a26 26 0 0 1 52 0v26" fill="#fff" opacity=".7"/>
  <g fill="#f2c230" stroke="#b08a10" stroke-width="2">${[0, 1, 2].map(i => `<ellipse cx="575" cy="${440 - i * 6}" rx="16" ry="5"/>`).join('')}</g>
  <rect x="610" y="205" width="170" height="125" rx="6" fill="#c98b58" stroke="#7a4a2a" stroke-width="6"/>
  <g>${[[625, 220, '#fff'], [680, 215, '#ffe4b5'], [730, 225, '#cdeee2'], [640, 270, '#f2c8c0'], [700, 268, '#fff']].map(([x, y, c]) => `<rect x="${x}" y="${y}" width="40" height="44" fill="${c}"/><circle cx="${x + 20}" cy="${y + 4}" r="4" fill="#e8553f"/>`).join('')}</g>
  <path d="M640 330v100M750 330v100" stroke="#7a4a2a" stroke-width="7"/>
  <path d="M810 270v-150a70 60 0 0 1 140 0v150z" fill="#9fd3e8"/><path d="M810 270v-150a70 60 0 0 1 140 0v150" fill="none" stroke="#8d8170" stroke-width="12"/>
  <rect x="812" y="225" width="136" height="45" fill="#bfe3a8"/><circle cx="845" cy="190" r="28" fill="#3f9a5a"/><rect x="840" y="205" width="10" height="30" fill="#7a4a2a"/>
  <path d="M895 240h40v-10h-40z" fill="#c9ced6"/><path d="M915 230v-25" stroke="#9fd3e8" stroke-width="4"/><path d="M915 205q-10 10-14 20M915 205q10 10 14 20" stroke="#9fd3e8" stroke-width="3" fill="none"/>
  <rect x="840" y="300" width="80" height="26" rx="4" fill="#13796b"/><text x="880" y="318" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">SAÍDA →</text>`,

  // 8. Auditório, Imprensa e Grandes Debates: porta do auditório, poltronas da plateia, púlpito, telão de notícias, cabine de imprensa
  () => `${WALLFLOOR(`<g fill="#000" opacity=".06">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => `<rect x="${i * 100 + 20}" y="0" width="40" height="430"/>`).join('')}</g><rect y="424" width="1000" height="10" fill="#3b2a3a" opacity=".6"/>`)}
  <rect x="35" y="150" width="170" height="280" rx="4" fill="#4a2c45"/><rect x="48" y="163" width="70" height="267" fill="#8e1f2b"/><rect x="122" y="163" width="70" height="267" fill="#8e1f2b"/>
  <circle cx="83" cy="220" r="20" fill="#ffe4b5"/><circle cx="157" cy="220" r="20" fill="#ffe4b5"/><path d="M108 290v40M132 290v40" stroke="#f2c230" stroke-width="6" stroke-linecap="round"/>
  <rect x="45" y="122" width="150" height="24" rx="4" fill="#1d2633"/><text x="120" y="139" text-anchor="middle" font-size="12" font-weight="800" fill="#f2c230">AUDITORIUM</text>
  ${[230, 320, 410].map(x => `<rect x="${x}" y="300" width="78" height="80" rx="14" fill="#b3263a"/><rect x="${x - 4}" y="372" width="86" height="22" rx="8" fill="#8e1f2b"/><rect x="${x - 10}" y="330" width="10" height="60" rx="4" fill="#4a2c45"/><path d="M${x + 39} 394v36" stroke="#4a2c45" stroke-width="10"/>`).join('')}
  <rect x="484" y="330" width="10" height="60" rx="4" fill="#4a2c45"/>
  <path d="M455 540l12-110h76l12 110z" fill="#5a3a52"/><rect x="445" y="422" width="120" height="14" rx="4" fill="#3b2a3a"/><circle cx="505" cy="485" r="16" fill="#f2c230"/>
  <path d="M520 422q0-30 -20-40" stroke="#c9ced6" stroke-width="4" fill="none"/><ellipse cx="497" cy="378" rx="7" ry="10" fill="#1d2633"/>
  <rect x="600" y="196" width="190" height="140" rx="8" fill="#151b24"/><rect x="610" y="206" width="170" height="104" fill="#2a4f7a"/>
  <circle cx="660" cy="250" r="16" fill="#e9c9a8"/><path d="M632 310q28-40 56 0z" fill="#1d2633"/><rect x="700" y="232" width="66" height="40" rx="4" fill="#fff" opacity=".85"/>
  <rect x="610" y="288" width="170" height="22" fill="#e8553f"/><text x="618" y="304" font-size="13" font-weight="800" fill="#fff">NEWS · DEBATE TONIGHT</text><path d="M695 336v94" stroke="#59626f" stroke-width="10"/>
  <rect x="800" y="70" width="160" height="190" rx="6" fill="#1d2633"/><rect x="812" y="82" width="136" height="150" fill="#3a4a63"/>
  <rect x="822" y="238" width="116" height="16" rx="3" fill="#e8553f"/><text x="880" y="251" text-anchor="middle" font-size="12" font-weight="800" fill="#fff">PRESS</text>
  <rect x="850" y="130" width="50" height="34" rx="6" fill="#151b24"/><circle cx="908" cy="147" r="12" fill="#151b24"/><circle cx="908" cy="147" r="6" fill="#9fd3e8"/><path d="M875 164l-18 50M875 164l0 52M875 164l18 50" stroke="#c9ced6" stroke-width="4"/>
  <path d="M960 120l-90 230M960 120l-30 240" stroke="#f2c230" stroke-opacity=".25" stroke-width="22"/>`,
];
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
  ${(SCENES[env.n - 1] || SCENES[0])()}
  <path d="M120 112C200 170 280 210 360 252S600 420 640 492C760 420 730 250 695 160S820 80 880 44" fill="none" stroke="var(--ink)" stroke-width="4" stroke-dasharray="1 12" stroke-linecap="round" opacity=".5"/>
  ${tags}${pins}
</svg>`;
}

/* ---------- topo ---------- */
const FLAME = '<svg width="15" height="17" viewBox="0 0 24 27" aria-hidden="true"><path d="M13 1c1 5 8 8 8 15a9 9 0 0 1-18 0c0-4 2-6 4-8 0 3 1 4 3 5 1-4 0-8 3-12z" fill="currentColor"/></svg>';
function renderMeta() {
  const d = currentDay(), env = envOfDay(d), feitas = dayLessons(d).filter(l => done(l.id)).length;
  const seq = streak(), dias = seq === 1 ? 'dia' : 'dias';
  $('#meta').innerHTML = `<span class="geral" title="${esc(env.nome)}">Dia <b>${d}</b>/${DAYS}</span><span title="Aulas concluídas hoje">Hoje <b>${feitas}/${dayLessons(d).length}</b></span><span class="geral" title="Aulas concluídas no curso">Total <b>${doneCount()}/${DATA.total}</b></span><span class="seq" title="Sequência: ${seq} ${dias}">${FLAME}<span class="sr-only">Sequência: </span><b>${seq}</b><span class="sr-only"> ${dias}</span></span>`;
  const h = location.hash.replace('#', '') || (ST.plano ? 'plano' : 'palacio');
  const secao = /^(dia|aula)-/.test(h) ? 'palacio' : h === 'revisar' ? 'revisao' : h;
  document.querySelectorAll('[data-nav]').forEach(a => {
    const ativa = a.dataset.nav === secao;
    a.classList.toggle('on', ativa);
    if (ativa) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    if (ativa) { const nav = a.parentElement; if (nav.scrollWidth > nav.clientWidth) nav.scrollLeft = a.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2; }   // celular: o menu rola até a seção atual
  });
}
function contextoPlano(p, agora) {
  const A = P.plano, chave = A.data(agora);
  const m = P.aprendizagem.analisar(ST,DATA,agora,30);
  const aberto = m.habilidades.find(h=>h.abertas)?.retomar;
  const alvo = aberto || m.aulas.find(a=>a.ia.erros)?.id;
  const sinais = { revisoes:m.resumo.disponiveis, parcial:ST.revisaoAtual ? A.dia(p,chave).revisao : 0, alvo, externo:!aberto, concluidas:m.concluidas };
  const calcular = (plano,sim) => A.montar(plano,LESSONS,ST.aulas,P.duracoes.segundos,agora,sinais,sim);
  return { sinais, calcular };
}
function checkinsHTML() {
  const now = new Date(), mins = now.getHours() * 60 + now.getMinutes();
  if (ST.plano) {
    const { calcular } = contextoPlano(ST.plano, now);
    const hoje = calcular(ST.plano).semana[0];
    return P.planoTela.resumoDia(hoje, mins);
  }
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
        <p><b>3. Sua frase:</b> verifique a estrutura no app ou peça uma análise aprofundada à IA.</p>
        <p><b>4. Falar:</b> ouça os exemplos, repita no microfone e veja o que bateu.</p></div>
      <div class="panel"><h3>Seus prompts</h3>
        ${atalhosPrompt('super',dia,'Super Prompt 3.0')}
        ${prox ? atalhosPrompt('mentor',prox.id,'Mentor de Áudio · ponto '+prox.ponto) : ''}
      </div>
    </div>
  </div></section>`;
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
        <div class="video"><div id="yt"></div><button class="vshield" data-act="vplay" aria-label="Tocar ou pausar o vídeo"></button>
          <div class="vcap" id="vcap" aria-live="off"></div>
          <button class="vcover" id="vcover" data-act="vplay" aria-label="Tocar o vídeo"><span class="vcover-in"><span class="vcover-play">${ICON.play}</span><b id="vcover-t">Toque para assistir</b><span class="small" id="vcover-s">${esc(l.titulo)}</span></span></button></div>
        ${l.video.traducao ? `<div class="vpt" id="vpt" lang="pt-BR" ${ptOn() ? '' : 'hidden'}><span class="vpt-tag">${FLAG_BR} Tradução</span><span id="vpt-t"></span></div>` : ''}
        <div class="vctl"><button class="btn small" data-act="vplay" id="vplaybtn">${ICON.play} Assistir</button>
          <span class="small vtime" id="vtime">0:00</span><div class="vbar" aria-hidden="true"><i id="vprog"></i></div>
          ${l.video.legenda ? `<button class="icon cc ${ccOn() ? 'on' : ''}" data-act="cc" aria-pressed="${ccOn()}" aria-label="Legenda em inglês" title="Legenda em inglês no vídeo">CC</button>` : ''}
          ${l.video.traducao ? `<button class="icon cc pt ${ptOn() ? 'on' : ''}" data-act="pt" aria-pressed="${ptOn()}" aria-label="Tradução em português" title="Tradução em português embaixo do vídeo">${FLAG_BR}PT</button>` : ''}
          <button class="icon" data-act="vfull" aria-label="Tela cheia" title="Tela cheia"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>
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
          <div class="extext"><span>${esc(e)}</span>${pt ? `<span class="expt" id="expt-${l.id}-${i}" lang="pt-BR" hidden>${esc(pt)}</span>` : ''}</div>
          ${pt ? `<button class="icon flagbtn" data-act="expt" data-i="${i}" aria-pressed="false" aria-label="Ver em português" title="Ver em português">${FLAG_BR}</button>` : ''}</div>`; }).join('')}
    </div>`;
}
/* ---------- paradas no vídeo (piloto: aulas 1 a 9) ---------- */
const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function paradasHTML(l, s) {
  const P = l.paradas || []; if (!P.length) return '';
  if (inArtifact) return `<div class="panel pzlist"><b>${P.length} perguntas do vídeo</b> <span class="muted small">No GitHub Pages o vídeo pausa sozinho nesses momentos. Aqui elas aparecem na prática.</span></div>`;
  const ap = s.apostasId || {}, rev = s.reveladasId || Object.keys(ap);
  return `<div class="pzlist"><span class="small muted">O vídeo vai pausar ${P.length} vezes para você apostar no que o professor vai dizer:</span>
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
      <p class="muted small">Aposte antes de ouvir. Errar aqui não conta ponto: o que importa é o cérebro procurar a resposta.</p>
      <div class="opts">${p.opcoes.map(o => `<button data-act="pz-opt" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>
      <div class="row"><button class="btn ghost small" data-act="pz-skip">Pular e continuar</button></div>`;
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
function vui(t, playing) {
  guardTick();
  const cl = currentLesson(); if (cl) vcaption(cl, t);
  vcover(player.getPlayerState());
  const d = player.getDuration ? player.getDuration() : 0, b = $('#vplaybtn'), tm = $('#vtime'), pr = $('#vprog');
  if (tm) tm.textContent = `${mmss(t)}${d ? ' / ' + mmss(d) : ''}`;
  if (pr && d) pr.style.transform = `scaleX(${Math.min(1, t / d)})`;
  if (b && b.dataset.on !== String(playing)) { b.dataset.on = playing; b.innerHTML = playing ? `${ICON.pause} Pausar` : `${ICON.play} ${t > 1 ? 'Continuar' : 'Assistir'}`; }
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
    if (!playing || (pz && pz.fase !== 'resultado')) return;
    const i = P.findIndex((p, k) => !fired.has(k) && t >= p.t && t < p.t + 1.5);
    if (i < 0) return;
    fired.add(i); player.pauseVideo();
    pz = { i, fase: 'aposta', escolha: '' }; pzCard(); vcover(2);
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

function renderReview() {
  clearInterval(painelTimer); painelTimer = setInterval(atualizarPainelRevisar, 30000);
  const feitas = LESSONS.filter(l => done(l.id)).sort((a, b) => (S(b.id).data || '').localeCompare(S(a.id).data || '') || b.id - a.id);
  const erros = Object.entries(ST.erros).filter(([ref]) => getEx(ref)).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([ref, n]) => { const { src, ex } = getEx(ref); return { src, ex, n }; });
  app.innerHTML = `
  <section class="band hero"><div class="wrap">
    <div class="kicker">Revisão espaçada</div>
    <h1>Caminhe pelos cômodos que você já montou</h1>
    <p class="lead">Olhe o ponto, tente lembrar a cena e a regra, depois revele. Os exercícios que você errou voltam sozinhos nas próximas aulas.</p>
  </div></section>
  <section class="band"><div class="wrap">
    ${revisarHojeHTML()}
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
        ${atalhosPrompt('super',currentDay(),'Super Prompt 3.0 · dia '+currentDay())}
        ${atalhosPrompt('mentor',(nextLesson() || LESSONS[0]).id,'Mentor de Áudio')}</div>
      <div class="panel"><h3>Seu progresso</h3>
        <p class="muted small">Fica salvo neste navegador. Copie para levar a outro aparelho.</p>
        <p class="small" id="exp-aviso" role="note">${esc(P.avaliacoesTela.avisoExportacao(Object.keys((ST.avaliacoes || {}).sessoes || {}).length))}</p>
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
function reiniciarRevisaoEmMemoria() { Object.assign(REV, { fb: null, pick: [], tentadas: [], tr: null, rascunho: null, resultado: null, naoSalvo: null, erro: null }); }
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
  const estudou = LESSONS.some(a => P.passeio.jaEstudada(ST, a.id));
  const atalhos = P.memorizacaoTela.atalhosHTML({ passeio: estudou, ditado: estudou });   // ADR 0029 e 0030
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
  const topo = `<section class="band hero"><div class="wrap">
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
    <div class="panel"><h3>A cena e a regra</h3><p>${esc(aula.cena)}</p>${regraHTML(aula)}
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
/* legenda própria (aulas com legenda em data/legendas) e capa que esconde a interface do YouTube */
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
  fetch(`data/legendas/${l.video.id}.json`).then(r => r.ok ? r.json() : []).then(d => { caps[l.video.id] = d; }).catch(() => {});
}
let capTxt = null, ptTxt = null;
// cada item: [aparece, começa, termina, frase, tradução]. A frase entra quando a anterior acaba (ou antes, se houver silêncio)
// e sai quando o professor termina de falá-la. Parado numa pausa, nada do que vem depois dela aparece.
function vcaption(l, t) {
  const box = $('#vcap'), ptb = $('#vpt-t');
  const c = caps[l.video.id] || [];
  let cur = null;
  if (c.length) {
    const P = l.paradas || [];
    const lim = pz && pz.fase !== 'resultado' && player && player.getPlayerState() !== 1 ? P[pz.i].t : null;
    let lo = 0, hi = c.length - 1, k = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (c[m][0] <= t) { k = m; lo = m + 1; } else hi = m - 1; }
    while (k >= 0 && lim != null && c[k][1] >= lim - 0.05) k--;
    if (k >= 0 && (t < c[k][2] + 0.5 || (lim != null && t - c[k][1] < 20))) cur = c[k];   // parado na pergunta: a frase antes dela fica
  }
  const txt = cur && ccOn() ? cur[3] : '', pt = cur && ptOn() ? (cur[4] || '') : '';
  if (box && txt !== capTxt) { capTxt = txt; box.hidden = !txt; box.innerHTML = txt ? `<span>${esc(txt)}</span>` : ''; }
  if (ptb && pt !== ptTxt) { ptTxt = pt; ptb.textContent = pt; }
}
// Ao voltar a tocar, o YouTube mostra título, compartilhar e "Mais vídeos" por uns 3 s.
// Então a capa fica por cima nesse tempo: ao continuar, o vídeo volta 3 s (nada se perde);
// no primeiro play, ele roda 3 s sem som atrás da capa e recomeça do zero.
const GUARD_MS = 3200;
let guard = null;
function playGuarded() {
  if (!player) return;
  const st = player.getPlayerState(), t = player.getCurrentTime() || 0, first = st === -1 || st === 5 || t < 1;
  if (st === 0) player.seekTo(0, true);
  if (first || st === 0) { guard = { until: performance.now() + GUARD_MS, first: true }; try { player.mute(); } catch (e) { /* ok */ } }
  else { guard = { until: performance.now() + GUARD_MS, first: false }; player.seekTo(Math.max(0, t - 3), true); }
  player.playVideo(); vcover(1);
}
function guardTick() {
  if (!guard || performance.now() < guard.until) return;
  const g = guard; guard = null;
  if (g.first && player) {
    const l = currentLesson(), a = l && ST.aulas[l.id];
    player.seekTo(ST.plano ? P.plano.retomar(a, player.getDuration()) : 0, true);
    try { player.unMute(); } catch (e) { /* ok */ }
  }
  vcover(player ? player.getPlayerState() : 1);
}
function vcover(state) {
  const c = $('#vcover'); if (!c) return;
  const guarding = guard && (state === 1 || state === 3);
  const show = guarding || (state !== 1 && state !== 3);   // tocando ou carregando: some; parado, pausado ou fim: cobre a interface do YouTube
  c.classList.toggle('off', !show); c.tabIndex = show ? 0 : -1;
  const t = $('#vcover-t');
  if (t) t.textContent = guarding ? (guard.first ? 'Preparando o vídeo…' : 'Voltando 3 s…') : state === 0 ? 'Fim do vídeo · ver de novo' : pz && pz.fase === 'aposta' ? 'Pausa para pergunta ↓' : pz && pz.fase === 'espera' ? 'Continue para ouvir a resposta' : state === 2 ? 'Pausado · toque para continuar' : 'Toque para assistir';
}
function mountPlayer(l) {
  clearInterval(tick); clearInterval(pzTick); pz = null; player = null; capTxt = null; ptTxt = null;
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
    videoId: videoId(l), playerVars: { rel: 0, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, cc_load_policy: l.video.legenda ? 0 : 1, cc_lang_pref: 'en', hl: 'pt-BR', playsinline: 1 },
    events: {
      onError: () => { const box = $('.video'); if (box) box.outerHTML = `<div class="vlink"><h3>${esc(l.video.nome)}</h3><p>Este vídeo não pôde ser carregado agora. <a href="https://www.youtube.com/watch?v=${encodeURIComponent(videoId(l))}" target="_blank" rel="noopener noreferrer">Tentar no YouTube ↗</a></p></div>`; },
      onReady: e => {
        if (l.video.legenda) ytCaptionsOff();
        velocidade.pronto(e.target);
      },
      onPlaybackRateChange: e => velocidade.mudou(e.data),
      onStateChange: e => { if (e.data === 1 && l.video.legenda) ytCaptionsOff(); vcover(e.data); }
    }
  });
  pzWatch(l);
  let ultimoTempo = null;
  const seen = (s.seen || '').padEnd(100, '0').split('');
  tick = setInterval(() => {
    if (!player || player.getPlayerState?.() !== 1 || guard) { ultimoTempo = null; return; }
    const dur = player.getDuration(), t = player.getCurrentTime(); if (!dur) return;
    const pctAnterior = s.pct || 0;
    P.plano.marcarTrecho(seen, dur, ultimoTempo, t, player.getPlaybackRate?.() || 1);
    ultimoTempo = t;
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
  if (PS.hash !== location.hash) Object.assign(PS, { hash: location.hash, passos: roteiroPasseio(m && m[1] ? +m[1] : null), i: 0, mostrado: false, marcas: [], sessao: RV().novoId('p'), rascunho: '', ocupado: false });
  if (!PS.passos.length) { app.innerHTML = T.passeioVazioHTML(); return; }
  if (PS.i >= PS.passos.length) {
    const rever = [...new Map(PS.passos.filter((p, k) => PS.marcas[k] <= 2).map(p => [p.aula, BYID.get(p.aula)])).values()].map(a => ({ id: a.id, titulo: a.titulo }));
    app.innerHTML = T.passeioFimHTML({ resumo: P.passeio.resumo(PS.marcas), rever });
    const h = $('#ps-fim'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); anunciar(h.textContent); }
    return;
  }
  const passo = PS.passos[PS.i], aula = BYID.get(passo.aula);
  app.innerHTML = T.passeioPassoHTML({ i: PS.i, n: PS.passos.length, pista: P.passeio.pista(passo, aula, a => envOf(a).nome), mostrado: PS.mostrado, aula, regraHTML: regraHTML(aula), exemplos: aula.exemplos.slice(0, 2), rascunho: PS.rascunho });
}
function passeioAcao(act, b) {
  if (act === 'ps-de-novo') { PS.hash = null; render(); const h = $('#ps-pista'); if (h) h.focus({ preventScroll: true }); return; }
  if (!PS.passos.length || PS.i >= PS.passos.length || PS.ocupado) return;
  if (act === 'ps-mostrar') {
    const campo = $('#ps-rascunho'); PS.rascunho = campo ? campo.value : '';
    PS.mostrado = true; renderPasseio();
    const r = $('#ps-resposta'); if (r) r.focus({ preventScroll: false });
    anunciar('Resposta mostrada. Marque como foi lembrar.');
  } else if (act === 'ps-marca' && PS.mostrado) {
    const marca = +b.dataset.m, passo = PS.passos[PS.i];
    try { P.passeio.registrar(ST, passo, marca, agoraIso(), PS.sessao); } catch (e) { console.warn('[passeio]', e); return toast('Não consegui registrar esta marca.'); }
    PS.marcas.push(marca); PS.i++; PS.mostrado = false; PS.rascunho = '';
    save(); renderPasseio();
    const h = $('#ps-pista'); if (h) { h.focus({ preventScroll: true }); anunciar(h.textContent); }
  }
}

/* ---------- Ditado com trechos do vídeo (ADR 0030) ----------
   O player do YouTube toca só o trecho (início e fim). Sem o vídeo, cai na voz sintética que já existia.
   A tentativa é evidência 'tentativa' com ctx 'ditado-video'; não muda cartão FSRS. */
const DV = { hash: null, dados: null, falhou: false, trechos: [], i: 0, fase: 'ouvir', modo: 'video', pronto: false, tocando: false, ouvidas: 0, velocidade: 1,
  resposta: '', resultado: null, acertos: 0, erroPlayer: '', sessao: null, player: null, ocupado: false };
let DITADOS_P = null;
const carregarDitados = () => (DITADOS_P ||= fetch('data/ditados.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(e => { DITADOS_P = null; throw e; }));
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
function dvEncerrar() { DV.hash = null; if (DV.player) { try { DV.player.destroy(); } catch (e) { /* já fora da página */ } DV.player = null; } }
const dvModelo = () => ({ i: DV.i, n: DV.trechos.length, fase: DV.fase, modo: DV.modo, pronto: DV.pronto, ouvidas: DV.ouvidas, maxOuvidas: P.ditados.MAX_OUVIDAS, velocidade: DV.velocidade,
  tocando: DV.tocando, resposta: DV.resposta, resultado: DV.resultado, erroPlayer: DV.erroPlayer });
function dvAtualizar() { const c = $('#dv-controles'); if (c) c.innerHTML = P.memorizacaoTela.ditadoControlesHTML(dvModelo()); }
function dvNovoTrecho() {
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
      onStateChange: e => {
        if (e.data === 1) { DV.tocando = true; try { e.target.setPlaybackRate(DV.velocidade); } catch (x) { /* taxa indisponível */ } }
        else if (e.data === 0 || e.data === 2) DV.tocando = false;
        dvAtualizar();
      },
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
      try { DV.player.loadVideoById({ videoId: t.vid, startSeconds: t.ini, endSeconds: t.fim }); DV.player.setPlaybackRate(DV.velocidade); } catch (e) { DV.tocando = false; }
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

/* ---------- ações ---------- */
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-act]'); if (!b || b.disabled) return;
  const act = b.dataset.act, l = currentLesson(), s = l ? S(l.id) : null;
  if (act.startsWith('rv-')) { revAcao(act, b); return; }
  if (act.startsWith('ps-')) { passeioAcao(act, b); return; }
  if (act.startsWith('dv-')) { ditadoAcao(act, b); return; }
  if (act.startsWith('pr-')) { promptsAcao(act, b); return; }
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
  else if (act === 'pz-go' && player) playGuarded();
  else if (act === 'vplay' && player && typeof player.getPlayerState === 'function') {
    if (pz && pz.fase === 'aposta') { toast('Escolha uma resposta ou toque em Pular.'); const c = $('#parada'); if (c) c.scrollIntoView({ block: 'nearest' }); }
    else if (player.getPlayerState() === 1) { guard = null; player.pauseVideo(); } else { if (pz && pz.fase === 'resultado') pzClose(); playGuarded(); }
  }
  else if (act === 'cc') { const on = !ccOn(); try { localStorage.setItem(CC_KEY, on ? '1' : '0'); } catch (e) { /* ok */ } b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); toast(on ? 'Legenda ligada' : 'Legenda desligada'); capTxt = null; if (player && player.getCurrentTime) vcaption(l, player.getCurrentTime()); }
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
  else if (act === 'painel') alternarPainel();
  else if (act === 'vfull') { const w = $('#vwrap'); if (document.fullscreenElement) document.exitFullscreen(); else if (w && w.requestFullscreen) w.requestFullscreen().catch(() => {}); }
  else if (act === 'pz-skip' && pz) { const id = l.paradas[pz.i].id; (s.apostasId ||= {})[id] = ''; s.reveladasId = (s.reveladasId || []).filter(x => x !== id); pzChips(l); save(); pz.fase = 'espera'; pz.escolha = '(pulou)'; playGuarded(); pzCard(); }
  else if (act === 'pz-rever' && pz && player) { const p = l.paradas[pz.i]; pzClose(); player.seekTo(Math.max(0, p.t - 3), true); playGuarded(); }
  else if (act === 'pz-close') pzClose();
  else if (act === 'pz-seek' && player) { const p = l.paradas[+b.dataset.i]; pzClose(); player.seekTo(Math.max(0, p.t - 6), true); playGuarded(); }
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
  } else if (act === 'rec') { if (recRow === b.dataset.row) { stopRec(); return; } if (recRow) stopRec(); startRec(b.dataset.row); }
  else if (act === 'done') {
    s.status = 'concluido'; s.data = today(); P.estado.marcarParaRevisao(ST, l.id, s.data);
    // anuncia a conclusão só depois de gravada
    if (!(await save())) { rerenderStep(l); return toast('A aula foi marcada nesta aba, mas não consegui salvar. Veja o aviso no topo.'); }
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
document.addEventListener('keydown', ev => {
  if (ev.key !== 'Enter' || ev.shiftKey || ev.target.id !== 'ans') return;
  ev.preventDefault(); const btn = $('[data-act=check]') || $('[data-act=rv-check]'); if (btn) btn.click();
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
function renderProgresso() {
  const a = P.aprendizagem;
  const m = a.analisar(ST, DATA, new Date(), painel.dias);
  const fonte = painel.fonte || (!a.avaliados(m.app) && m.sessoes.length ? 'ia' : 'app');
  app.innerHTML = P.aprendizagemTela.html(m, { ...painel, fonte, proxima: LESSONS.find(l => ST.aulas[l.id]?.status !== 'concluido')?.id,
    titulos: new Map(LESSONS.map(l => [l.id, l.titulo])) });
  const raiz = $('.ap');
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
    if (d.plFinal && x.tipo===d.plFinal) {
      const hoje={...A.dia(p,chave)};
      const k=x.tipo==='pausa'?'intervalos':x.tipo;
      hoje[k]+=60*x.min;
      if (k!=='intervalos') hoje.ativo+=60*x.min;
      guardar({...p,hoje});
    }
    if (d.plIr==null || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (x.tipo==='conversa') {
      PR.config={...PR.config,modalidade:'conversacao',foco:'auto',duracao:x.min>=15?15:x.min>=10?10:5};
      PR.texto=PR.gerada=null; PR.aviso='';
    } else if (x.id) {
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
  const l=currentLesson(), etapa=l && curStep[l.id];
  if (!etapa && (location.hash!=='#revisar' || !ST.revisaoAtual)) return;
  if (etapa===1 ? (!$('#yt') || player?.getPlayerState?.()!==1 || guard) : agora-ultimaAcao>90000) return;
  const chave=today(), d=ST.plano.hoje;
  if (d.data!==chave) ST.plano.hoje=P.plano.novoDia(chave);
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
  if (recRow) { stopRec(); recRow = null; }
  clearInterval(tick);
  const h = location.hash.replace('#', '') || (ST.plano ? 'plano' : 'palacio');
  if (!/^passeio/.test(h)) PS.hash = null;       // sair e voltar começa um passeio novo
  if (h !== 'ditado') dvEncerrar();
  let m;
  if ((m = h.match(/^aula-(\d+)$/))) renderLesson(+m[1]);
  else if ((m = h.match(/^dia-(\d+)$/)) && dayLessons(+m[1]).length) renderPalace(+m[1]);
  else if (h === 'revisao') renderReview();
  else if (h === 'revisar') renderRevisar();
  else if (/^passeio(-dia-\d+)?$/.test(h)) renderPasseio();
  else if (h === 'ditado') renderDitado();
  else if (h === 'progresso') renderProgresso();
  else if (h === 'plano') renderPlano();
  else if (h === 'prompts') renderPrompts();
  else if (h === 'avaliacoes') renderAvaliacoes();
  else renderPalace(currentDay());
  renderMeta();
}
/* navegação sem recarregar: troca dias no lugar, mantém a rolagem e anima só o que mudou */
const viewKind = h => /^aula-/.test(h) ? 'aula' : /^passeio/.test(h) ? 'passeio' : h === 'revisao' || h === 'revisar' || h === 'ditado' || h === 'prompts' || h === 'avaliacoes' || h === 'progresso' || h === 'plano' ? h : 'palacio';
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
fetch('data/curso.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
  DATA = d; LESSONS = d.aulas; BYID = new Map(LESSONS.map(l => [l.id, l])); DAYS = Math.max(...LESSONS.map(l => l.dia));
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
