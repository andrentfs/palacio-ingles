// Fila do dia, escolha de questões e andamento de um cartão (com sessão interrompida).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const R = require('../../assets/core/revisao.js');
const E = require('../../assets/core/estado.js');
const F = require('../../assets/core/fsrs.js');

const RAIZ = path.resolve(__dirname, '../..');
const curso = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/curso.json'), 'utf8'));
const lib = require(path.join(RAIZ, F.CAMINHO_LIB));
const AULA = id => curso.aulas.find(a => a.id === id);

test('aula concluída hoje só entra na revisão a partir de amanhã (dia local)', () => {
  const e = E.vazio();
  E.marcarParaRevisao(e, 3, '2026-12-06');
  const hojeTarde = new Date(2026, 11, 6, 23, 59);
  const amanhaCedo = new Date(2026, 11, 7, 0, 1);
  assert.equal(R.fila(e, hojeTarde).length, 0);
  assert.deepEqual(R.resumo(e, hojeTarde), { disponiveis: 0, aguardandoDia: 1, proxima: null, total: 1 });
  assert.deepEqual(R.fila(e, amanhaCedo), [{ aula: 3, motivo: 'primeira' }]);
});

test('ordem da fila: vencidas (mais antigas primeiro), depois pendentes; limite por sessão', () => {
  const e = E.vazio();
  for (let i = 1; i <= 12; i++) E.marcarParaRevisao(e, i, `2026-11-${String(10 + i).padStart(2, '0')}`);
  e.fsrs.cartoes['20'] = { cartao: { dueAt: '2026-12-05T08:00:00.000Z' } };
  e.fsrs.cartoes['21'] = { cartao: { dueAt: '2026-12-01T08:00:00.000Z' } };
  e.fsrs.cartoes['22'] = { cartao: { dueAt: '2027-01-01T08:00:00.000Z' } };
  const agora = new Date('2026-12-06T12:00:00Z');
  const f = R.fila(e, agora);
  assert.equal(f.length, R.LIMITE_POR_SESSAO);
  assert.deepEqual(f.slice(0, 3), [{ aula: 21, motivo: 'vencida' }, { aula: 20, motivo: 'vencida' }, { aula: 1, motivo: 'primeira' }]);
  assert.equal(R.resumo(e, agora).proxima, '2027-01-01T08:00:00.000Z');
});

test('vencimento usa o horário exato do FSRS, não o dia', () => {
  const e = E.vazio();
  e.fsrs.cartoes['5'] = { cartao: { dueAt: '2026-12-06T15:30:00.000Z' } };
  assert.equal(R.fila(e, new Date('2026-12-06T15:29:59.999Z')).length, 0);
  assert.equal(R.fila(e, new Date('2026-12-06T15:30:00.000Z')).length, 1);
});

test('questões escolhidas: determinístico, sem repetir, erros primeiro, depois produção', () => {
  const e = E.vazio();
  const a = AULA(3);
  const q1 = R.escolherQuestoes(a, e);
  assert.deepEqual(q1, R.escolherQuestoes(a, e));
  assert.equal(new Set(q1).size, 3);
  const tipo = id => R.itensDa(a).find(x => x.id === id).tipo;
  assert.deepEqual(q1.map(tipo), ['traduzir', 'erro', 'lacuna']);
  // a múltipla escolha que ele errou na aula: a prática grava o evento e soma em e.erros
  E.registrarEvento(e, { k: 'tentativa', t: '2026-12-05T10:00:00.000Z', q: 'a003-x2', aula: 3, ctx: 'aula', n: 1, ok: false, assist: false, v: 1 });
  e.erros['a003-x2'] = 1;
  assert.equal(R.escolherQuestoes(a, e)[0], 'a003-x2');
  const so = E.vazio(); so.legado = { origem: 'v1', errosId: { 'a003-x2': 2 } };   // erro legado, sem evento
  assert.equal(R.escolherQuestoes(a, so)[0], 'a003-x2');
});

test('questões vistas recentemente vão para o fim', () => {
  const e = E.vazio();
  const a = AULA(3);
  const primeira = R.escolherQuestoes(a, e);
  for (const q of primeira) E.registrarEvento(e, { k: 'tentativa', t: '2026-12-06T10:00:00.000Z', q, aula: 3, ctx: 'revisao', n: 1, ok: true, assist: false, v: 1 });
  const segunda = R.escolherQuestoes(a, e);
  assert.equal(segunda.filter(q => primeira.includes(q)).length, 0);
});

test('sem áudio no aparelho, o ditado não é escolhido', () => {
  const e = E.vazio();
  const a = AULA(3);
  const ids = R.escolherQuestoes(a, e, { n: 20, semAudio: true });
  assert.ok(!ids.some(id => R.itensDa(a).find(x => x.id === id).tipo === 'ditado'));
});

test('andamento de um cartão até a nota, e a nota vai uma vez para o FSRS', async () => {
  const e = E.vazio();
  E.marcarParaRevisao(e, 3, '2026-12-05');
  const agora = new Date('2026-12-06T13:00:00Z');
  const s = R.iniciarCartao(3, ['a003-x5', 'a003-x4', 'a003-x1'], agora.toISOString());
  assert.equal(R.atual(s), 'a003-x5');
  assert.equal(R.tentar(s, 'a003-x5', true), 'independente');
  assert.equal(R.tentar(s, 'a003-x4', false), 'pendente');
  assert.equal(R.tentar(s, 'a003-x4', true), 'autocorrecao');
  R.marcarAjuda(s, 'a003-x1');                       // tradução aberta nesta questão
  assert.equal(R.tentar(s, 'a003-x1', true), 'com_traducao');
  assert.throws(() => R.tentar(s, 'a003-x1', true), /resolvida/);
  assert.equal(R.atual(s), null);
  assert.equal(R.nota(s), 1, 'acerto com a tradução aberta é falha (B6); antes dava 2');
  const ag = await F.criarAgendador(lib);
  const saida = await ag.revisar(null, R.nota(s), agora, 3);
  R.aplicarRevisao(e, s, 1, saida, ag.modelo, agora.toISOString());
  assert.equal(e.fsrs.revlog.length, 1);
  assert.deepEqual(e.fsrs.revlog[0].resultados, ['independente', 'autocorrecao', 'com_traducao']);
  assert.ok(!e.fsrs.cartoes['3'].pendente);
  assert.equal(R.fila(e, agora).length, 0, 'o cartão não volta na mesma sessão sem o FSRS marcar');
});

test('ver a regra vale para as respostas seguintes; pular e contestar (ADR 0007)', () => {
  const s = R.iniciarCartao(4, ['a', 'b', 'c'], '2026-12-06T13:00:00.000Z');
  R.tentar(s, 'a', true);
  R.marcarRegra(s);
  assert.equal(R.tentar(s, 'b', true), 'regra_revelada');
  R.tentar(s, 'c', false);
  assert.equal(R.contestar(s, 'c'), 'regra_revelada', 'contestar não apaga a ajuda já usada');
  assert.equal(R.nota(s), 1, 'regra revelada é falha de recuperação');
  const s2 = R.iniciarCartao(4, ['a', 'b'], '2026-12-06T13:00:00.000Z');
  R.pular(s2, 'a');
  R.tentar(s2, 'b', false);
  assert.equal(R.contestar(s2, 'b'), 'independente', 'a 1ª tentativa estava certa');
  assert.deepEqual(R.resultados(s2), ['pulada', 'independente']);
  assert.equal(R.nota(s2), 1, 'uma questão pulada é falha material: Errei, não Difícil');
});

test('sessão interrompida: sem nota enquanto houver questão pendente; expira no dia seguinte', () => {
  const s = R.iniciarCartao(4, ['a', 'b', 'c'], new Date(2026, 11, 6, 22, 0).toISOString());
  R.tentar(s, 'a', true);
  assert.equal(R.nota(s), null);
  assert.equal(R.expirou(s, new Date(2026, 11, 6, 23, 50)), false);
  assert.equal(R.expirou(s, new Date(2026, 11, 7, 0, 10)), true);
});

test('tipos diferentes têm preferência dentro do mesmo cartão', () => {
  const e = E.vazio();
  for (const a of curso.aulas.slice(0, 40)) {
    const ids = R.escolherQuestoes(a, e);
    const tipos = ids.map(id => R.itensDa(a).find(x => x.id === id).tipo);
    const distintos = new Set(R.itensDa(a).map(x => x.tipo)).size;
    assert.equal(new Set(tipos).size, Math.min(ids.length, distintos), `aula ${a.id}: ${tipos}`);
  }
});

test('uma sessão vira no máximo uma linha do revlog', async () => {
  const e = E.vazio();
  const s = R.iniciarCartao(3, ['a003-x1'], '2026-12-06T13:00:00.000Z', 'sx1');
  R.tentar(s, 'a003-x1', true);
  const ag = await F.criarAgendador(lib);
  const saida = await ag.revisar(null, 3, new Date('2026-12-06T13:00:00Z'), 3);
  R.aplicarRevisao(e, s, 3, saida, ag.modelo, '2026-12-06T13:00:00.000Z');
  assert.throws(() => R.aplicarRevisao(e, s, 3, saida, ag.modelo, '2026-12-06T13:00:00.000Z'), /já aplicada/);
  assert.equal(e.fsrs.revlog.length, 1);
  assert.equal(e.fsrs.revlog[0].sessao, 'sx1');
});

test('aula que não existe mais no curso fica fora da fila, mas o cartão continua guardado', () => {
  const e = E.vazio();
  E.marcarParaRevisao(e, 3, '2026-12-01'); E.marcarParaRevisao(e, 999, '2026-12-01');
  const existe = id => +id !== 999;
  const agora = new Date('2026-12-06T12:00:00Z');
  assert.deepEqual(R.fila(e, agora, 10, existe), [{ aula: 3, motivo: 'primeira' }]);
  assert.equal(R.resumo(e, agora, existe).total, 1);
  assert.ok(e.fsrs.cartoes['999']);
});

test('A8: o revlog basta para refazer cada revisão e chegar aos mesmos cartões', async () => {
  const e = E.vazio();
  const ag = await F.criarAgendador(lib);
  const notas = [[3, 3], [7, 2], [3, 1], [7, 3], [3, 2], [3, 3]];
  let t = new Date('2026-12-06T13:00:00Z');
  for (const [i, [aula, alvo]] of notas.entries()) {
    const q = `a00${aula}-x1`;
    const s = R.iniciarCartao(aula, [q], t.toISOString(), `s${i}`, { [q]: 2 });
    const resposta = ok => { E.registrarEvento(e, { k: 'tentativa', t: t.toISOString(), q, aula, ctx: 'revisao', sessao: s.id, ok, v: 2 }); R.tentar(s, q, ok); };
    if (alvo === 1) { E.registrarEvento(e, { k: 'pulou', t: t.toISOString(), q, aula, ctx: 'revisao', sessao: s.id, v: 2 }); R.pular(s, q); }
    else if (alvo === 2) { resposta(false); resposta(true); }
    else resposta(true);
    const nota = R.nota(s);
    assert.equal(nota, alvo);
    const ent = e.fsrs.cartoes[String(aula)], antes = ent ? ent.cartao : null;
    const saida = await ag.revisar(antes, nota, t, aula);
    R.aplicarRevisao(e, s, nota, saida, ag.descricao, t.toISOString(), antes);
    t = new Date(t.getTime() + (i + 1) * 26 * 3600e3);
  }
  // tudo o que a auditoria pede numa linha
  const r0 = e.fsrs.revlog[0];
  assert.equal(r0.sessao, 's0');
  assert.deepEqual(r0.eventos, ['e1']);
  assert.deepEqual(r0.questoes, [{ id: 'a003-x1', v: 2 }]);
  assert.deepEqual(r0.tentativas, [[{ ok: true, ajuda: null }]]);
  assert.equal(r0.agendador.versao, '6.0.1');
  assert.equal(r0.agendador.modelo, 'fsrs-7');
  assert.deepEqual(e.fsrs.configs[r0.agendador.configHash].learningSteps, ['1m', '10m']);
  assert.equal(Object.keys(e.fsrs.configs).length, 1, 'a configuração é guardada uma vez só');
  // refaz do zero, só com o revlog e a configuração guardada
  const cfg = e.fsrs.configs[r0.agendador.configHash];
  assert.equal(F.hashTexto(F.jsonEstavel(cfg)), r0.agendador.configHash);
  const refeitos = {};
  for (const r of e.fsrs.revlog) {
    assert.deepEqual(r.cartaoAntes, refeitos[r.aula] || null, `cartão antes da sessão ${r.sessao}`);
    const s = await ag.revisar(refeitos[r.aula] || null, r.nota, new Date(r.t), r.aula);
    assert.deepEqual(s.cartao, r.depois);
    refeitos[r.aula] = s.cartao;
  }
  for (const [aula, c] of Object.entries(refeitos)) assert.deepEqual(e.fsrs.cartoes[aula].cartao, c);
});

test('A8: sessão com questão que mudou de versão ou sumiu do catálogo é interrompida', () => {
  const s = R.iniciarCartao(3, ['a', 'b'], '2026-12-06T13:00:00.000Z', 'sx', { a: 1, b: 2 });
  assert.equal(R.versoesMudaram(s, q => ({ a: 1, b: 2 })[q]), false);
  assert.equal(R.versoesMudaram(s, q => ({ a: 1, b: 3 })[q]), true, 'versão nova');
  assert.equal(R.versoesMudaram(s, q => ({ a: 1 })[q]), true, 'questão removida');
  const antiga = R.iniciarCartao(3, ['a'], '2026-12-06T13:00:00.000Z', 'sy');
  delete antiga.versoes;                               // sessão salva antes desta versão
  assert.equal(R.versoesMudaram(antiga, () => 5), false);
});

test('P2: erro da prática conta uma vez na escolha (contador vivo não soma aos eventos)', () => {
  const aula = AULA(3), ids = R.itensDa(aula).map(x => x.id);
  const [a, b] = [ids[ids.length - 1], ids[ids.length - 2]];
  const e = E.vazio();
  // a prática registra o evento E incrementa estado.erros: é o mesmo erro
  for (let i = 0; i < 2; i++) { E.registrarEvento(e, { k: 'tentativa', t: '2026-12-01T10:00:00.000Z', q: a, aula: 3, ctx: 'aula', ok: false, v: 1 }); e.erros[a] = (e.erros[a] || 0) + 1; }
  // b tem 3 erros legados (de antes dos eventos) e nenhum evento
  e.legado = { origem: 'v1', errosId: { [b]: 3 } };
  const escolha = R.escolherQuestoes(aula, e, { n: 2 });
  assert.equal(escolha[0], b, 'base legada 3 > 2 eventos; com a soma dupla a ficaria com 4');
});

test('P2: erros de outra versão da questão não puxam a versão nova para a revisão', () => {
  const aula = AULA(3), ids = R.itensDa(aula).map(x => x.id);
  const a = ids[ids.length - 1];
  const e = E.vazio();
  for (let i = 0; i < 5; i++) E.registrarEvento(e, { k: 'tentativa', t: '2026-12-01T10:00:00.000Z', q: a, aula: 3, ctx: 'aula', ok: false, v: 99 });
  const sem = R.escolherQuestoes(aula, E.vazio(), { n: 1 });
  assert.deepEqual(R.escolherQuestoes(aula, e, { n: 1 }), sem);
});

test('reconstrução usa a configuração registrada em cada revisão, com duas configurações e troca de versão', async () => {
  const e = E.vazio();
  const padrao = await F.criarAgendador(lib);
  const outra = await F.criarAgendador(lib, { ...padrao.descricao.config, maximumInterval: 2 });   // intervalo máximo de 2 dias
  assert.notEqual(outra.descricao.configHash, padrao.descricao.configHash);
  let t = new Date('2026-12-06T13:00:00Z');
  const plano = [[padrao, 3], [padrao, 3], [outra, 3], [padrao, 2], [outra, 3]];
  for (const [i, [ag, nota]] of plano.entries()) {
    const q = 'a003-x1', s = R.iniciarCartao(3, [q], t.toISOString(), `s${i}`, { [q]: 1 });
    R.tentar(s, q, true);
    const ent = e.fsrs.cartoes['3'], antes = ent && ent.cartao ? ent.cartao : null;
    R.aplicarRevisao(e, s, nota, await ag.revisar(antes, nota, t, 3), ag.descricao, t.toISOString(), antes);
    t = new Date(t.getTime() + (i + 2) * 86400e3);
  }
  assert.equal(Object.keys(e.fsrs.configs).length, 2, 'as duas configurações ficam guardadas');
  const r = await F.reconstruir(lib, e.fsrs.revlog, e.fsrs.configs);
  assert.deepEqual(r.cartoes['3'], e.fsrs.cartoes['3'].cartao);
  assert.deepEqual(r.avisos, []);
  // refazer tudo com a configuração padrão daria outro cartão: a configuração registrada importa
  const so = JSON.parse(JSON.stringify(e.fsrs.revlog)).map(x => ({ ...x, agendador: { ...x.agendador, configHash: padrao.descricao.configHash } }));
  const errado = await F.reconstruir(lib, so, e.fsrs.configs);
  assert.notDeepEqual(errado.cartoes['3'], e.fsrs.cartoes['3'].cartao);
  // linha registrada com outra versão da biblioteca: refeita com esta e avisada
  const velha = JSON.parse(JSON.stringify(e.fsrs.revlog)); velha[0].agendador.versao = '5.2.0';
  assert.match((await F.reconstruir(lib, velha, e.fsrs.configs)).avisos.join(), /registrada com ts-fsrs 5\.2\.0/);
  // configuração ausente ou adulterada: não reconstrói em silêncio
  await assert.rejects(F.reconstruir(lib, e.fsrs.revlog, {}), /não guardada/);
  const adulterada = JSON.parse(JSON.stringify(e.fsrs.configs)); adulterada[outra.descricao.configHash].maximumInterval = 7;
  await assert.rejects(F.reconstruir(lib, e.fsrs.revlog, adulterada), /não confere/);
});
