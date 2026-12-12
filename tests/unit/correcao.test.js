'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../../assets/core/correcao');
const E = require('../../assets/core/estado');
const curso = require('../../data/curso.json');
const resposta = { aula:1, frase:"She doesn't run.", cumpriu_tarefa:true, gramatica_correta:true,
  natural:true, veredito:'correta', explicacao:'OK', versao_nativa:"She doesn't run.", dica_palacio:'Porta' };
const ler = (extras={})=>C.ler({...resposta,...extras},1,resposta.frase);

test('tarefa e gramática são critérios distintos',()=>{
  assert.match(C.falta(1,'He runs.'),/doesn't/);
  assert.match(C.falta(1,"The cat doesn't run."),/he ou she/);
  assert.equal(C.falta(1,'SHE DOESN’T RUN.'),'');
  assert.equal(C.falta(6,'I read, but she slept, so I stopped.'),'');
  assert.match(C.falta(6,'Butter and soap.'),/but, so/);
  assert.equal(C.falta(100,'Hello!'),'');
  assert.match(C.falta(100,'   '),/Escreva/);
});

test('só importa os campos da correção e aceita bloco JSON',()=>{
  const texto = '```json\n'+JSON.stringify({...resposta, extra:'ignorar'})+'\n```';
  assert.deepEqual(C.ler(texto,1,resposta.frase),ler());
  assert.equal(ler().extra,undefined);
  assert.equal(ler({natural:false,veredito:'pouco_natural'}).veredito,'pouco_natural');
  assert.equal(ler({cumpriu_tarefa:false,veredito:'incorreta'}).gramatica_correta,true);
});

test('recusa critérios contraditórios e texto de outra frase ou aula',()=>{
  for (const extra of [{aula:2},{frase:'Another.'},{natural:0},{gramatica_correta:false},
    {cumpriu_tarefa:false},{explicacao:[]},{versao_nativa:' '},{dica_palacio:'a'.repeat(1201)}]) {
    assert.throws(()=>ler(extra));
  }
  assert.throws(()=>C.ler({...resposta,frase:'She runs.'},1,'She runs.'),/estrutura obrigatória/);
  assert.throws(()=>C.ler('x'.repeat(12001),1,'A'));
});

test('link codifica o prompt, não aceita destinos ou tamanhos arbitrários',()=>{
  const frase='Hi & #? "teste"';
  const prompt=C.prompt(curso.aulas[0],'regra',frase);
  assert.ok(prompt.includes(JSON.stringify(frase)));
  for (const k of ['claude','chatgpt']) assert.equal(new URL(C.endereco(k,prompt)).searchParams.get('q'),prompt);
  assert.equal(C.endereco('outro',prompt),null);
  assert.equal(C.endereco('claude','a'.repeat(8000)),null);
});

test('valida o histórico sem persistir a frase entre os indicadores',()=>{
  const estado=E.vazio();
  estado.aulas[1]={correcoes:[{t:'2026-12-14T19:10:00Z',origem:'ia',motivo:'gramatica'}]};
  assert.deepEqual(E.validarCompleto(estado),[]);
  estado.aulas[1].correcoes[0].motivo='inválido';
  assert.ok(E.validarCompleto(estado).length);
});
