'use strict';
// F3 — reproduzidores e testes de regressão da 1ª auditoria independente (P1-01, P2-01, P2-02, P2-03, P2-05).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const estado = require('../../assets/core/estado.js');
const A = require('../../assets/core/avaliacoes.js');
const T = require('../../assets/core/avaliacoes-tela.js');
const prompts = require('../../assets/core/prompts.js');

const CURSO = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/curso.json'), 'utf8'));
const AGORA = '2026-12-07T15:00:00.000Z';
const ID = 'ia-abcdefghij12', ID2 = 'ia-zyxwvutsrq98';
const Q2 = CURSO.aulas.find(a => a.id === 2).exercicios;
const clone = o => JSON.parse(JSON.stringify(o));

const base = (extra = {}) => ({
  schema: 'palacio/avaliacao-ia', versao: 1,
  sessao: { id: ID, modalidade: 'revisao', estado: 'concluida', aulas: [2], encerradaEm: '2026-12-07T14:30:00Z' },
  exercicios: [
    { ordem: 1, aula: 2, questao: Q2[0].id, tipo: 'lacuna', resultado: 'erro', enunciado: 'She ___ at a bank.', resposta: 'work', evidencia: 'faltou o -s' },
    { ordem: 2, aula: 2, questao: Q2[0].id, tipo: 'lacuna', resultado: 'independente', resposta: 'works' },
    { ordem: 3, aula: 2, resultado: 'assistido' },
  ],
  totaisDeclarados: { independentes: 1, assistidos: 1, erros: 1, naoAvaliados: 0 },
  dificuldades: [{ aula: 2, questao: Q2[0].id, descricao: 'terceira pessoa do singular' }],
  recuperacoes: [{ aula: 2, questao: Q2[0].id, descricao: 'acertou depois de errar' }],
  resumo: 'Boa sessão.\nAinda erra o -s.', recomendacoes: ['Revisar a aula 2'], ...extra,
});
const val = (o, extra = {}) => A.validar(clone(o), { curso: CURSO, agora: AGORA, ...extra });
const comAula = () => { const e = estado.vazio(); e.aulas[2] = { viu: true, pratica: true, status: 'concluido', data: '2026-12-01', voz: {}, frase: '', veredito: '' }; return e; };
const comRegistro = (o = base()) => A.incorporar(comAula(), val(o), AGORA).estado;

// ================================================================ P1-01 — registro persistido validado por inteiro
const HTML = '<img src=x onerror="window.__xss=1">';
const ADULTERACOES = [
  ['ordem com HTML', e => { e.dados.exercicios[0].ordem = HTML; }],
  ['ordem fora do intervalo', e => { e.dados.exercicios[0].ordem = 99999; }],
  ['ordem fracionária', e => { e.dados.exercicios[0].ordem = 1.5; }],
  ['ordem null', e => { e.dados.exercicios[0].ordem = null; }],
  ['ordem repetida', e => { e.dados.exercicios[1].ordem = 1; }],
  ['aula do exercício com HTML', e => { e.dados.exercicios[0].aula = HTML; }],
  ['aula do exercício fora de dados.aulas', e => { e.dados.exercicios[0].aula = 3; }],
  ['aulas com HTML', e => { e.dados.aulas = [HTML]; }],
  ['aulas null', e => { e.dados.aulas = null; }],
  ['aulas repetidas', e => { e.dados.aulas = [2, 2]; }],
  ['avisos ausente', e => { delete e.avisos; }],
  ['avisos null', e => { e.avisos = null; }],
  ['avisos não é lista', e => { e.avisos = 'x'; }],
  ['aviso não é texto', e => { e.avisos = [{ a: 1 }]; }],
  ['aviso com HTML', e => { e.avisos = [HTML]; }],
  ['avisos demais', e => { e.avisos = Array(500).fill('a'); }],
  ['totais ausente', e => { delete e.totais; }],
  ['totais inconsistentes', e => { e.totais.erros = 7; }],
  ['totais com campo extra', e => { e.totais.nivel = 'C1'; }],
  ['totais com HTML', e => { e.totais.erros = HTML; }],
  ['totaisDeclarados texto', e => { e.totaisDeclarados = 'x'; }],
  ['totaisDeclarados com HTML', e => { e.totaisDeclarados = { erros: HTML }; }],
  ['totaisDeclarados com campo proibido', e => { e.totaisDeclarados = { nivel: 'C1' }; }],
  ['totaisDeclarados fora do intervalo', e => { e.totaisDeclarados = { erros: 61 }; }],
  ['campo desconhecido no registro', e => { e.extra = 1; }],
  ['campo proibido no registro', e => { e.nivel = 'C1'; }],
  ['campo proibido nos dados', e => { e.dados.proficiencia = 'alta'; }],
  ['campo proibido no exercício', e => { e.dados.exercicios[0].nota = 10; }],
  ['campo desconhecido na dificuldade', e => { e.dados.dificuldades[0].x = 1; }],
  ['importadaEm texto livre', e => { e.importadaEm = 'ontem'; }],
  ['importadaEm com HTML', e => { e.importadaEm = HTML; }],
  ['importadaEm data impossível', e => { e.importadaEm = '2026-13-45T10:00:00.000Z'; }],
  ['importadaEm null', e => { e.importadaEm = null; }],
  ['id do registro ≠ chave', e => { e.id = ID2; }],
  ['id dos dados ≠ id do registro', e => { e.dados.id = ID2; }],
  ['id com HTML', e => { e.id = HTML; e.dados.id = HTML; }],
  ['verificada true', e => { e.verificada = true; }],
  ['origem trocada', e => { e.origem = 'app'; }],
  ['modalidade inválida', e => { e.dados.modalidade = HTML; }],
  ['estado inválido', e => { delete e.dados.estado; }],
  ['plano com desempenho', e => { e.dados.modalidade = 'plano'; }],
  ['resultado inválido', e => { e.dados.exercicios[0].resultado = 'dominado'; }],
  ['tipo inválido', e => { e.dados.exercicios[0].tipo = 'prova'; }],
  ['exercicios null', e => { e.dados.exercicios = null; }],
  ['exercicios não é lista', e => { e.dados.exercicios = {}; }],
  ['exercício null', e => { e.dados.exercicios[0] = null; }],
  ['dificuldades null', e => { e.dados.dificuldades = null; }],
  ['dificuldades malformada', e => { e.dados.dificuldades = [null]; }],
  ['dificuldade sem descrição', e => { delete e.dados.dificuldades[0].descricao; }],
  ['recuperacoes malformada', e => { e.dados.recuperacoes = 'x'; }],
  ['recomendacoes malformada', e => { e.dados.recomendacoes = [1]; }],
  ['recomendacoes demais', e => { e.dados.recomendacoes = Array(9).fill('a'); }],
  ['HTML em enunciado', e => { e.dados.exercicios[0].enunciado = HTML; }],
  ['HTML em resposta', e => { e.dados.exercicios[0].resposta = HTML; }],
  ['HTML em evidencia', e => { e.dados.exercicios[0].evidencia = HTML; }],
  ['HTML em descricao de dificuldade', e => { e.dados.dificuldades[0].descricao = HTML; }],
  ['HTML em descricao de recuperacao', e => { e.dados.recuperacoes[0].descricao = HTML; }],
  ['HTML em resumo', e => { e.dados.resumo = HTML; }],
  ['HTML em recomendacao', e => { e.dados.recomendacoes[0] = HTML; }],
  ['HTML em motivoInterrupcao', e => { e.dados.motivoInterrupcao = HTML; }],
  ['HTML em questao', e => { e.dados.exercicios[0].questao = HTML; }],
  ['HTML em encerradaEm', e => { e.dados.encerradaEm = HTML; }],
  ['texto acima do limite', e => { e.dados.resumo = 'x'.repeat(801); }],
  ['CR em resposta', e => { e.dados.exercicios[0].resposta = 'a\rb'; }],
  ['controle em evidencia', e => { e.dados.exercicios[0].evidencia = 'a\u0000b'; }],
  ['texto com espaços nas pontas (forma não normalizada)', e => { e.dados.exercicios[0].resposta = ' work '; }],
  ['exercícios fora de ordem (forma não normalizada)', e => { e.dados.exercicios.reverse(); }],
  ['aulas desordenadas', e => { e.dados.aulas = [3, 2]; e.dados.exercicios.forEach(x => { x.aula = 2; }); }],
  ['dados ausentes', e => { delete e.dados; }],
  ['registro não é objeto', e => { e.__todo = true; }],
];
test('P1-01: nenhuma adulteração do registro persistido atravessa validarCompleto', () => {
  const ok = comRegistro();
  assert.deepEqual(estado.validarCompleto(ok), []);
  const passaram = [];
  for (const [nome, f] of ADULTERACOES) {
    const e = clone(ok); const r = e.avaliacoes.sessoes[ID]; f(r);
    const p = estado.validarCompleto(e);
    if (!p.length) passaram.push(nome);
  }
  assert.deepEqual(passaram, [], 'adulterações aceitas indevidamente');
});
test('P1-01: sanear põe o registro adulterado em quarentena, preserva o original e o resto válido', () => {
  const ok = comRegistro();
  const outro = A.incorporar(ok, val(base({ sessao: { ...base().sessao, id: ID2 } })), AGORA).estado;   // um registro bom ao lado
  for (const [nome, f] of ADULTERACOES) {
    const e = clone(outro);
    e.eventos = [];                                                  // nativo válido (aulas/fsrs) deve sobreviver
    e.fsrs.cartoes[2] = { cartao: { dueAt: '2026-12-05T10:00:00.000Z', lastReviewAt: '2026-12-01T10:00:00.000Z', stability: 3, difficulty: 5, state: 2, reps: 2, lapses: 1 } };
    const antes = clone(e.avaliacoes.sessoes[ID]);
    f(e.avaliacoes.sessoes[ID]);
    const adulterado = clone(e.avaliacoes.sessoes[ID]);
    let s;
    assert.doesNotThrow(() => { s = estado.sanear(e); }, nome);
    assert.equal(s.estado.avaliacoes.sessoes[ID], undefined, `${nome}: o registro adulterado não pode ficar na coleção`);
    assert.ok(s.estado.avaliacoes.sessoes[ID2], `${nome}: o registro bom deve continuar`);
    assert.deepEqual(s.estado.quarentena.avaliacoes[ID], adulterado, `${nome}: o original adulterado fica preservado na quarentena`);
    assert.deepEqual(s.estado.aulas[2], e.aulas[2]); assert.deepEqual(s.estado.fsrs.cartoes[2], e.fsrs.cartoes[2]);
    assert.deepEqual(estado.validarCompleto(s.estado).filter(x => !/quarentena/.test(x)), [], `${nome}: o estado saneado tem de ser válido`);
    void antes;
  }
});
test('P1-01: chave perigosa na coleção (__proto__) é quarentenada sem poluir objetos', () => {
  const e = comRegistro();
  const bruto = JSON.parse(JSON.stringify(e).replace(`"${ID}":{`, '"__proto__":{'));
  assert.ok(Object.prototype.hasOwnProperty.call(bruto.avaliacoes.sessoes, '__proto__'));
  const s = estado.sanear(bruto);
  assert.equal(Object.keys(s.estado.avaliacoes.sessoes).length, 0);
  assert.equal(Object.getPrototypeOf(s.estado.quarentena.avaliacoes), Object.prototype);
  assert.ok(Object.prototype.hasOwnProperty.call(s.estado.quarentena.avaliacoes, '__proto__'), 'o original continua guardado');
  assert.equal({}.nome, undefined);
});
test('P1-01: a interface escapa TUDO o que é dinâmico, inclusive campos "numéricos", e não quebra com registro incompleto', () => {
  const r = clone(comRegistro().avaliacoes.sessoes[ID]);
  r.dados.exercicios[0].ordem = HTML; r.dados.exercicios[0].aula = HTML; r.dados.aulas = [HTML, 2];
  r.dados.dificuldades[0].aula = HTML; r.dados.recuperacoes[0].aula = HTML; r.dados.encerradaEm = HTML; r.dados.motivoInterrupcao = HTML;
  r.totais = { independentes: HTML, assistidos: HTML, erros: HTML, naoAvaliados: HTML }; r.totaisDeclarados = { erros: HTML };
  r.id = HTML; r.importadaEm = HTML; delete r.avisos;
  const modelo = { historico: [r], max: 200, texto: HTML, arquivo: HTML, previa: null, erroEntrada: HTML, detalhe: r, excluindo: r, mensagem: { tipo: HTML, texto: HTML }, titulos: new Map(), ocupado: false };
  let h;
  assert.doesNotThrow(() => { h = T.html(modelo); });
  assert.equal(/<img/i.test(h), false, 'nenhuma tag <img> viva');
  assert.equal(/\sonerror\s*=/i.test(h.replace(/&quot;[^<>]*?&quot;/g, '').replace(/&lt;[^<>]*?&gt;/g, '')), false, 'nenhum atributo onerror vivo (o que sobra do texto escapado não é marcação)');
  assert.match(h, /&lt;img/);
});

// ================================================================ P2-01 — limites coerentes entre validação e persistência
function maximo({ resposta = 'é😀', unidade = 600 } = {}) {
  const rep = (s, n) => { let o = ''; while (o.length < n) o += s; return o.slice(0, n - (/[\ud800-\udbff]$/.test(o.slice(0, n)) ? 1 : 0)); };
  const o = base();
  o.exercicios = Array.from({ length: 60 }, (_, i) => ({ ordem: i + 1, aula: 2, tipo: 'lacuna', resultado: i % 4 === 0 ? 'erro' : i % 4 === 1 ? 'assistido' : i % 4 === 2 ? 'independente' : 'nao_avaliado',
    enunciado: rep(resposta, 200), resposta: rep(resposta, 160), evidencia: rep(resposta, 240) }));
  o.totaisDeclarados = undefined; o.dificuldades = Array.from({ length: 20 }, () => ({ aula: 2, descricao: rep(resposta, 200) })); o.recuperacoes = Array.from({ length: 20 }, () => ({ aula: 2, descricao: rep(resposta, 200) }));
  o.resumo = rep(resposta, 800); o.recomendacoes = Array.from({ length: 8 }, () => rep(resposta, 200)); o.sessao.motivoInterrupcao = rep(resposta, 200); o.sessao.estado = 'interrompida';
  void unidade; return o;
}
test('P2-01: o que passa no limite de entrada e na validação sempre cabe na persistência (e vice-versa, a recusa é antes da prévia)', () => {
  for (const [nome, ch] of [['ASCII', 'abcdefgh '], ['Unicode BMP', 'çãéíõ '], ['emoji', '😀a'], ['aspas e barra', '"\\a']]) {
    const o = maximo({ resposta: ch });
    const bruto = JSON.stringify(o);
    const ex = A.extrairJson(bruto);
    if (!ex.ok) { assert.match(ex.erro, /limite/, `${nome}: recusa na entrada é explícita`); continue; }
    const v = val(o);
    if (!v.ok) { assert.match(v.erros.join(' '), /limite|grande/, `${nome}: recusa na validação é explícita`); continue; }
    const r = A.incorporar(comAula(), v, AGORA);
    assert.equal(r.resultado, 'nova', `${nome}: avaliação com prévia válida não pode ser recusada na persistência`);
    assert.deepEqual(estado.validarCompleto(r.estado), [], nome);
    assert.deepEqual(A.problemas(r.estado), [], nome);
  }
});
test('P2-01: texto de 45 mil caracteres úteis (≈ o caso da auditoria) é decidido antes da prévia, sem divergência', () => {
  const o = base(); o.totaisDeclarados = undefined; o.dificuldades = []; o.recuperacoes = [];
  o.exercicios = Array.from({ length: 60 }, (_, i) => ({ ordem: i + 1, aula: 2, resultado: 'erro', enunciado: 'e'.repeat(200), resposta: 'r'.repeat(160), evidencia: 'v'.repeat(240) }));
  const bruto = JSON.stringify(o);
  assert.ok(bruto.length < A.LIMITES.entrada, `entrada ${bruto.length}`);
  const v = val(o);
  assert.equal(v.ok, true, v.erros.join('|'));
  const r = A.incorporar(comAula(), v, AGORA);
  assert.equal(r.resultado, 'nova');
  assert.deepEqual(estado.validarCompleto(r.estado), []);
  assert.ok(JSON.stringify(r.estado.avaliacoes.sessoes[ID]).length <= A.LIMITES.registro);
});
test('P2-01: limites documentados por unidade e consistentes entre si', () => {
  const L = A.LIMITES;
  assert.ok(L.registro > L.entrada, 'o registro normalizado pode ser maior que a entrada (campos nulos e avisos): o limite dele tem de cobrir isso');
  assert.ok(L.colecao >= L.registro * 4 && L.colecao <= 8_000_000);
  assert.ok(L.sessoesGuardadas * 1 > 0);
});

// ================================================================ P2-02 — CR, LF, CRLF e controles
const CAMPOS_LIVRES = [
  ['resposta', (o, v) => { o.exercicios[0].resposta = v; }], ['enunciado', (o, v) => { o.exercicios[0].enunciado = v; }], ['evidencia', (o, v) => { o.exercicios[0].evidencia = v; }],
  ['dificuldade', (o, v) => { o.dificuldades[0].descricao = v; }], ['recuperacao', (o, v) => { o.recuperacoes[0].descricao = v; }],
  ['recomendacao', (o, v) => { o.recomendacoes[0] = v; }], ['motivo', (o, v) => { o.sessao.motivoInterrupcao = v; }], ['resumo', (o, v) => { o.resumo = v; }],
];
test('P2-02: CR, LF e CRLF são recusados em todo campo livre, isolados, no meio e nas pontas; só o resumo aceita LF', () => {
  const quebras = ['\r', '\n', '\r\n', '\n\r'];
  const lugares = [q => q, q => `a${q}b`, q => `${q}ab`, q => `ab${q}`, q => `a${q}${q}b`];
  const ruins = [];
  for (const [campo, aplicar] of CAMPOS_LIVRES) {
    for (const q of quebras) for (const lugar of lugares) {
      const o = base(); aplicar(o, lugar(q));
      const v = val(o);
      const permitido = campo === 'resumo' && q === '\n' && lugar(q).trim() !== '' ;
      // LF no meio do resumo é legítimo; nas pontas seria "aparado" em silêncio, então também é recusado
      const lfLegitimo = campo === 'resumo' && q === '\n' && lugar(q) === `a${q}b` || (campo === 'resumo' && q === '\n' && lugar(q) === `a${q}${q}b`);
      if (lfLegitimo) { if (!v.ok) ruins.push(`${campo} ${JSON.stringify(lugar(q))} deveria passar`); continue; }
      void permitido;
      if (v.ok) ruins.push(`${campo} ${JSON.stringify(lugar(q))} deveria ser recusado`);
    }
  }
  assert.deepEqual(ruins, []);
});
test('P2-02: tabulação, controles e espaços Unicode invisíveis nas pontas também são recusados (nada é aparado em silêncio)', () => {
  const ruins = [];
  for (const [campo, aplicar] of CAMPOS_LIVRES) for (const c of ['\t', '\u000b', '\u000c', '\u0085', ' ', ' ', '﻿', '​']) for (const lugar of [q => `${q}ab`, q => `ab${q}`, q => `a${q}b`]) {
    const o = base(); aplicar(o, lugar(c));
    if (val(o).ok) ruins.push(`${campo} ${JSON.stringify(lugar(c))}`);
  }
  assert.deepEqual(ruins, []);
  const o = base(); o.exercicios[0].resposta = '  work  ';                      // só espaços comuns nas pontas são aparados, e isso é documentado
  assert.equal(val(o).ok, true); assert.equal(val(o).dados.exercicios[0].resposta, 'work');
});
test('P2-02: o JSON com CR/CRLF fora dos textos (formatação de arquivo do Windows) continua aceito', () => {
  const txt = JSON.stringify(base(), null, 2).replace(/\n/g, '\r\n');
  const ex = A.extrairJson(txt);
  assert.equal(ex.ok, true);
  assert.equal(val(ex.valor).ok, true);
});

// ================================================================ P2-03 — identidade canônica inclui o conteúdo externo preservado
test('P2-03: mudar isoladamente cada campo externo preservado dá conflito; o que não é externo não muda a identidade', () => {
  const ok = comRegistro();
  const MUDAS = [
    ['totaisDeclarados.independentes', o => { o.totaisDeclarados.independentes = 5; }], ['totaisDeclarados.assistidos', o => { o.totaisDeclarados.assistidos = 5; }],
    ['totaisDeclarados.erros', o => { o.totaisDeclarados.erros = 5; }], ['totaisDeclarados.naoAvaliados', o => { o.totaisDeclarados.naoAvaliados = 5; }],
    ['totaisDeclarados removido', o => { delete o.totaisDeclarados; }],
    ['modalidade', o => { o.sessao.modalidade = 'tutor'; }], ['estado', o => { o.sessao.estado = 'interrompida'; }], ['aulas', o => { o.sessao.aulas = [2, 3]; }],
    ['encerradaEm', o => { o.sessao.encerradaEm = '2026-12-07T14:31:00Z'; }], ['motivoInterrupcao', o => { o.sessao.motivoInterrupcao = 'parou'; }],
    ['exercicio.resultado', o => { o.exercicios[0].resultado = 'assistido'; }], ['exercicio.resposta', o => { o.exercicios[0].resposta = 'works'; }],
    ['exercicio.evidencia', o => { o.exercicios[0].evidencia = 'outra'; }], ['exercicio.enunciado', o => { o.exercicios[0].enunciado = 'outro'; }],
    ['exercicio.tipo', o => { o.exercicios[0].tipo = 'escolha'; }], ['exercicio.questao', o => { delete o.exercicios[0].questao; }], ['exercicio extra', o => { o.exercicios.push({ ordem: 4, aula: 2, resultado: 'erro' }); }],
    ['dificuldade', o => { o.dificuldades[0].descricao = 'outra'; }], ['recuperacao', o => { o.recuperacoes = []; }], ['resumo', o => { o.resumo = 'Outro resumo'; }], ['recomendacoes', o => { o.recomendacoes = ['Outra']; }],
  ];
  const erradas = [];
  for (const [nome, f] of MUDAS) {
    const o = base(); f(o); const v = val(o);
    if (!v.ok) { erradas.push(`${nome}: inválida (${v.erros[0]})`); continue; }
    const r = A.incorporar(ok, v, '2026-12-09T10:00:00.000Z');
    if (r.resultado !== 'conflito') erradas.push(`${nome}: ${r.resultado}`);
  }
  assert.deepEqual(erradas, []);
  // equivalentes: ordem das chaves, espaços, instante de importação, avisos derivados e totaisDeclarados `{}` ≡ ausente
  const emb = base(); const re = {}; for (const k of Object.keys(emb).reverse()) re[k] = emb[k];
  assert.equal(A.incorporar(ok, val(re), '2026-12-09T10:00:00.000Z').resultado, 'duplicada');
  const esp = base(); esp.resumo = '  Boa sessão.\nAinda erra o -s.  ';
  assert.equal(A.incorporar(ok, val(esp), '2027-01-01T00:00:00.000Z').resultado, 'duplicada');
  const vazio = base(); delete vazio.totaisDeclarados; const so = comRegistro(vazio);
  const comVazio = base(); comVazio.totaisDeclarados = {};
  assert.equal(A.incorporar(so, val(comVazio), AGORA).resultado, 'duplicada');
});

// ================================================================ P2-05 — o prompt carrega o contrato (fonte única: as constantes do validador)
test('P2-05: o prompt informa campos, enumerações e todos os limites do importador, derivados das mesmas constantes', () => {
  const L = A.LIMITES;
  const e = comAula();
  const r = prompts.gerar(e, CURSO, { modalidade: 'revisao', duracao: 10 }, new Date(AGORA), { sessaoId: ID });
  const t = r.texto;
  for (const n of [L.aulas, L.exercicios, L.enunciado, L.resposta, L.evidencia, L.descricao, L.dificuldades, L.recuperacoes, L.resumo, L.recomendacoes, L.recomendacao, L.motivo, L.entrada])
    assert.ok(t.includes(String(n)), `o prompt precisa informar o limite ${n}`);
  for (const w of [...A.RESULTADOS, ...A.TIPOS]) assert.ok(t.includes(w), `enumeração ${w}`);
  for (const campo of ['schema', 'versao', 'sessao', 'exercicios', 'ordem', 'resultado', 'encerradaEm', 'motivoInterrupcao', 'dificuldades', 'recuperacoes', 'resumo', 'recomendacoes', 'totaisDeclarados'])
    assert.ok(t.includes(campo), `campo ${campo}`);
  assert.match(t, /obrigat/i); assert.match(t, /opcion/i);
  assert.match(t, /nível, nota/i); assert.match(t, /\\n/); assert.match(t, /HTML/);
  assert.ok(t.length <= prompts.MAX_CARACTERES);
});
