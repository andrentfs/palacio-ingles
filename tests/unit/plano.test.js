'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../../assets/core/plano');
const E = require('../../assets/core/estado');
const C = require('../../assets/core/duracoes');
const aulas = require('../../data/curso.json').aulas;
const segunda = new Date(2026,11,14,12);
const novo = () => ({v:1,config:A.padrao(),tempos:{},hoje:A.novoDia('2026-12-14')});
const montar = (p, estados={}, sinais={revisoes:0}, data=segunda, sim) =>
  A.montar(p,aulas,estados,C.segundos,data,sinais,sim);

test('catálogo cobre cada aula e explicita as estimativas',()=>{
  for (const a of aulas) {
    const n=C.segundos[a.video.id];
    assert.ok(Number.isInteger(n) && n>0);
  }
  assert.equal(C.segundos[aulas[0].video.id],508);
  assert.equal(C.segundos[aulas[259].video.id],434);
});

test('3h com pausas, revisão e reforço antes da próxima aula',()=>{
  const p=novo(), r=montar(p,{}, {revisoes:3,alvo:7});
  const itens=r.semana[0].itens;
  assert.deepEqual(itens.slice(0,3).map(x=>x.tipo),['revisao','reforco','aula']);
  assert.deepEqual(itens.filter(x=>x.tipo==='pausa').map(x=>x.inicio),[1190,1250]);
  assert.equal(itens.reduce((s,x)=>s+x.min,0),180);
  assert.equal(r.semana[6].itens.length,0);
  assert.ok(r.fim>r.semana[6].data);
  assert.deepEqual(p,novo());
});

test('retomada, velocidade, fila parcial e etapas liberadas',()=>{
  const p=novo(), s={pct:50,seen:'1'.repeat(50),fila:['a','b'],pos:1};
  assert.equal(A.retomar(s,326),161);
  p.config.velocidade=1.5;
  const itens=montar(p,{1:s}).semana[0].itens;
  assert.equal(itens[0].min,3);
  assert.equal(itens[1].min,5);
  s.viu=true;
  assert.equal(A.retomar(s,326),0);
  assert.equal(montar(p,{1:s}).semana[0].itens[0].etapa,2);
  s.status='concluido';
  assert.equal(montar(p,{1:s}).semana[0].itens[0].id,2);
});

test('vídeo longo atravessa pausas e dias, sem adiantar exercícios nem duplicar minutos',()=>{
  const p=novo(), a=[aulas[0]];
  p.config.dias.fill(65);
  const r=A.montar(p,a,{}, {[a[0].video.id]:7200},segunda,{revisoes:0});
  assert.equal(r.fim,'2026-12-16');
  assert.equal(r.semana.flatMap(d=>d.itens).filter(x=>x.etapa===1).reduce((s,x)=>s+x.min,0),120);
  assert.equal(r.semana[2].itens[0].min,10);
  assert.equal(r.semana[2].itens[1].etapa,2);
});

test('meta excepcional, pausa registrada e dia seguinte sem dívida',()=>{
  const p=novo();
  p.hoje.meta=75;
  A.medir(p,p.hoje.data,1,2,51*60);
  assert.equal(montar(p).semana[0].itens[0].tipo,'pausa');
  p.hoje.intervalos=600;
  const d=montar(p).semana[0];
  assert.equal(d.itens[0].tipo,'aula');
  assert.equal(d.itens.reduce((s,x)=>s+x.min,0),14);
  const amanha=montar(p,{},{revisoes:0},new Date(2026,11,15)).semana[0];
  assert.equal(amanha.meta,180);
  assert.equal(amanha.usado,0);
  p.hoje.meta=0;
  assert.equal(montar(p).semana[0].itens.length,0);
});

test('simular não altera rotina, tempos de aulas concluídas ajustam as projeções',()=>{
  const p=novo(), s={1:{status:'concluido'}};
  assert.ok(montar(p,s,{},segunda,60).fim>montar(p,s,{},segunda,180).fim);
  A.medir(p,p.hoje.data,1,2,18*60);
  assert.equal(montar(p,s).medias[1],12);
  assert.equal(montar(p).medias[1],10);
  assert.deepEqual(p.config,A.padrao());
});

test('sem plano é compatível, rotina inválida vai para quarentena e não bloqueia aulas',()=>{
  const e=E.vazio();
  assert.deepEqual(E.validarCompleto(e),[]);
  e.plano=novo();
  assert.deepEqual(E.sanear(e).estado.plano,e.plano);
  e.plano.config.dias.fill(0);
  assert.ok(E.validarCompleto(e).includes('plano inválido'));
  const s=E.sanear(e).estado;
  assert.equal(s.plano,undefined);
  assert.deepEqual(s.quarentena.plano[0],e.plano);
  assert.deepEqual(s.fsrs,e.fsrs);
});

test('curso concluído não cria aulas extras e preserva revisão pendente',()=>{
  const s=Object.fromEntries(aulas.map(a=>[a.id,{status:'concluido'}]));
  const r=montar(novo(),s,{revisoes:1});
  assert.equal(r.carga,0);
  assert.equal(r.fim,null);
  assert.deepEqual(r.semana[0].itens.map(x=>x.tipo),['revisao']);
});

test('folga preserva revisão disponível para o próximo dia de estudo',()=>{
  const p=novo();
  p.hoje.meta=0;
  const r=montar(p,{}, {revisoes:2,alvo:4});
  assert.equal(r.semana[0].itens.length,0);
  assert.equal(r.semana[1].itens[0].tipo,'revisao');
  assert.equal(r.semana[1].itens[0].min,6);
  assert.equal(r.semana[1].itens[1].tipo,'reforco');
  assert.equal(r.semana[2].itens[0].tipo,'aula');
});

test('vídeo curto a 2× libera prática sem contar saltos ou repetições',()=>{
  const faixas=Array(100).fill('0');
  for (let i=2;i<=50;i+=2) A.marcarTrecho(faixas,60,i-2,i,2);
  const vistas=()=>faixas.filter(x=>x==='1').length;
  assert.equal(vistas(),84);
  A.marcarTrecho(faixas,60,50,10,2);
  assert.equal(vistas(),84);
  A.marcarTrecho(faixas,60,10,59,2);
  assert.equal(vistas(),85);
});

test('sessão e agenda usam o mesmo tempo por revisão e a reserva respeita o saldo', () => {
  const p = novo(), estudo = require('../../assets/core/estudo');
  const sinais = { revisoes:2, semanal:{atividade:'diario',min:15} };
  p.hoje.meta = 10;
  const d = montar(p, {}, sinais).semana[0];
  const sessao = estudo.montar({ minutos:20, revisar:2 });
  assert.equal(d.itens[0].min, sessao[0].min);
  assert.deepEqual(d.itens.map(x=>[x.tipo,x.min]), [['revisao',6],['semanal',4]]);
  assert.ok(montar(p,{},sinais).semana.slice(1).every(d=>!d.itens.some(x=>x.tipo==='semanal')));
  p.hoje.meta = 0;
  assert.equal(montar(p, {}, sinais).semana[0].itens.length, 0);
});
