// Força da memória, sala, hábito e escuta (ADRs 0032, 0033 e 0036): só leitura, com o relógio por argumento.
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../../assets/core/forca.js');
const S = require('../../assets/core/sala.js');
const H = require('../../assets/core/habito.js');
const E = require('../../assets/core/escuta.js');
const estado = require('../../assets/core/estado.js');
const CURSO = require('../../data/curso.json');
const SIMB = require('../../data/simbolos.json');

const agora = new Date('2026-12-22T15:00:00Z');
const cartao = (ultima, vence) => ({ cartao: { dueAt: vence, lastReviewAt: ultima, stability: 5, difficulty: 5, state: 2 } });

test('força: sem cartão não tem cor; concluída hoje é tinta fresca; de ontem em diante desbota aos poucos', () => {
  assert.deepEqual(F.de(undefined, agora), { nivel: 'vazia', brilho: 0 });
  assert.equal(F.de({ pendente: true, desde: '2026-12-22' }, agora).nivel, 'nova');
  const d1 = F.de({ pendente: true, desde: '2026-12-21' }, agora), d9 = F.de({ pendente: true, desde: '2026-12-13' }, agora);
  assert.equal(d1.nivel, 'apagando'); assert.ok(d9.brilho < d1.brilho && d9.brilho >= 0.25);
});

test('força: antes de vencer é firme e perde brilho com o tempo; depois de vencer está desbotando', () => {
  const cedo = F.de(cartao('2026-12-22T10:00:00Z', '2027-01-01T10:00:00Z'), agora), tarde = F.de(cartao('2026-12-13T15:00:00Z', '2026-12-23T15:00:00Z'), agora);
  assert.equal(cedo.nivel, 'firme'); assert.equal(tarde.nivel, 'firme'); assert.ok(tarde.brilho < cedo.brilho);
  const vencida = F.de(cartao('2026-12-10T15:00:00Z', '2026-12-20T15:00:00Z'), agora);
  assert.equal(vencida.nivel, 'apagando'); assert.ok(vencida.brilho < tarde.brilho);
  assert.equal(F.de(cartao('2026-12-20T15:00:00Z', '2027-01-20T15:00:00Z'), agora).nivel, 'forte');
});

test('sala: todo ponto tem câmera dentro do desenho e o caminho entre dois pontos nunca sai dele', () => {
  for (let a = 1; a <= 5; a++) for (let b = 1; b <= 5; b++) for (const k of [0, .25, .5, .75, 1]) {
    const [x, y, w, h] = S.quadro(S.camera(a), S.camera(b), k);
    assert.ok(x >= -1e-6 && y >= -1e-6 && x + w <= S.L + 1e-6 && y + h <= S.A + 1e-6, `${a}→${b} em ${k}`);
  }
  assert.deepEqual(S.quadro(S.camera(1), S.camera(4), 1).map(Math.round), S.camera(4).map(Math.round));
});

test('sala: aula concluída mostra símbolos e o estado da memória; pendente mostra o título; texto do curso é escapado', () => {
  const ponto = (n, x) => ({ n, local: 'Porta', aula: { id: n, titulo: 'A <b> & c' }, feita: false, nivel: '', nivelNome: '', brilho: 0, simbolos: ['🐍'], ...x });
  const svg = S.diaSVG({ env: CURSO.ambientes[0], dia: 1, pontos: [ponto(1, { feita: true, nivel: 'apagando', nivelNome: 'desbotando', brilho: .4 }), ponto(2, { proxima: true }), ponto(3), ponto(4), { n: 5, local: 'x', aula: null }] });
  assert.match(svg, /Memória: desbotando/); assert.match(svg, /🐍/); assert.match(svg, /n-apagando/);
  assert.ok(!svg.includes('A <b>'), 'o título não pode virar marcação');
  assert.equal((svg.match(/class="mancha/g) || []).length, 2, 'uma mancha para a aula feita e uma chama para a próxima');
});

test('os 8 ambientes desenham sem erro e sem ids repetidos entre dois desenhos na mesma página', () => {
  for (const env of CURSO.ambientes) {
    const a = S.palcoSVG({ env, n: 3, uid: 'a', simbolos: ['1', '2'], mostrarSimbolos: true }), b = S.movelSVG({ env, n: 2, uid: 'b', brilho: 1, simbolos: [] });
    const ids = [...(a + b).matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length, env.nome);
  }
});

test('símbolos: toda aula tem um por âncora', () => {
  for (const a of CURSO.aulas) assert.equal(SIMB.aulas[a.id].length, a.ancoras.length, `aula ${a.id}`);
});

test('hábito: revisar, treinar e ouvir contam na sequência; hoje sem estudo não a quebra', () => {
  const e = estado.vazio();
  e.aulas[1] = { status: 'concluido', data: '2026-12-18' };
  e.fsrs.revlog.push({ t: '2026-12-19T15:00:00Z', aula: 1, nota: 3 });
  e.eventos.push({ id: 'e1', k: 'tentativa', t: '2026-12-20T15:00:00Z', q: 'a001-x1', ok: true });
  E.somar(e, '2026-12-21', 400);
  assert.equal(H.sequencia(H.dias(e), agora), 4);
  E.somar(e, '2026-12-22', 100);                         // menos de 5 minutos ainda não conta
  assert.equal(H.sequencia(H.dias(e), agora), 4);
  assert.equal(H.sequencia(H.dias(estado.vazio()), agora), 0);
});

test('escuta: soma, lança à mão com limite, resume e valida; o progresso com ela é importável', () => {
  const e = estado.vazio();
  E.somar(e, '2026-12-22', 1800); E.somar(e, 'ontem', 50); E.somar(e, '2026-12-22', -5);
  assert.equal(E.lancar(e, '2026-12-22', 30), true);
  for (const m of [0, 601, 1.5, NaN]) assert.equal(E.lancar(e, '2026-12-22', m), false);
  const r = E.resumo(e, '2026-12-22');
  assert.equal(r.total, 3600); assert.equal(r.hoje, 3600); assert.equal(r.proximo, 5); assert.equal(r.anterior, 1);
  assert.equal(E.texto(3900), '1h 05min'); assert.equal(E.texto(30), 'menos de 1 min');
  assert.deepEqual(estado.validarCompleto(e), []);
  e.escuta.dias['2026-12-22'] = [-1, 0];
  assert.ok(estado.validarCompleto(e).length);
  const s = estado.sanear(e); assert.ok(!s.estado.escuta && s.estado.quarentena.escuta, 'o que está estragado vai para a quarentena');
});
