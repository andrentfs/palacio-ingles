// ADRs 0015–0019. Minutos no calendário, segundos nas medições.
(function (root, criar) {
  const api = criar();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Palacio.plano = api;
})(globalThis, function () {
  'use strict';
  const MIN_REVISAO = 3;
  const inteiro = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
  const padrao = () => ({ dias: [0,180,180,180,180,180,180], inicio: 1140, velocidade: 1,
    bloco: 50, pausa: 10, objetivo: 'geral', ritmo: 'regular', conversa: false });
  function valido(p) {
    const c = p?.config, d = p?.hoje;
    return p?.v === 1 && !!c && Array.isArray(c.dias) && c.dias.length === 7 &&
      c.dias.every(n => inteiro(n,720)) && c.dias.some(Boolean) && inteiro(c.inicio,1439) &&
      [1,1.25,1.5,1.75,2].includes(c.velocidade) && [25,50,90].includes(c.bloco) &&
      [0,5,10,15].includes(c.pausa) && ['geral','fala','escrita'].includes(c.objetivo) &&
      ['leve','regular','intensivo'].includes(c.ritmo) && typeof c.conversa === 'boolean' &&
      !!d && typeof d.data === 'string' && /^\d{4}-\d\d-\d\d$/.test(d.data) &&
      ['ativo','intervalos','reforco','conversa','revisao'].every(k => inteiro(d[k],86400)) &&
      (d.meta == null || inteiro(d.meta,720)) && !!p.tempos && typeof p.tempos === 'object' &&
      !Array.isArray(p.tempos) && Object.entries(p.tempos).every(([k,v]) => /^[1-9]\d{0,4}$/.test(k) &&
        Array.isArray(v) && v.length === 4 && v.every(x => inteiro(x,864000)));
  }
  const data = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const novoDia = chave => ({ data: chave, ativo: 0, intervalos: 0, reforco: 0, conversa: 0, revisao: 0 });
  function dia(p, chave) { return p.hoje.data === chave ? p.hoje : novoDia(chave); }
  function medir(p, chave, id, etapa, segundos) {
    const d = p.hoje = dia(p,chave);
    d.ativo = Math.min(86400,d.ativo + segundos);
    if (etapa==='reforco') d.reforco = Math.min(86400,d.reforco+segundos);
    else if (id) {
      const t = p.tempos[id] ||= [0,0,0,0];
      t[etapa-1] = Math.min(864000,t[etapa-1]+segundos);
    } else if (etapa!=='outro') d.revisao = Math.min(86400,d.revisao+segundos);   // 'outro': conversa, palavras, treino… só somam no dia
  }
  // Uma amostra por segundo pode atravessar várias faixas de 1% a 2×.
  // Nunca preencher um salto maior que a reprodução normal entre duas amostras.
  function marcarTrecho(mapa, duracao, anterior, atual, taxa) {
    const inicio = anterior != null && atual > anterior && atual-anterior <= taxa*1.5 ? anterior : atual;
    const faixa = t => Math.max(0, Math.min(99, Math.floor(t*100/duracao)));
    mapa.fill('1', faixa(inicio), faixa(atual)+1);
  }
  function retomar(s,duracao) {
    if (typeof s?.seen !== 'string' || s.viu || !duracao) return 0;
    const primeiro = s.seen.padEnd(100,'0').indexOf('0');
    return Math.max(0,Math.floor(duracao*primeiro/100)-2);
  }
  function tarefas(p, aulas, estados, catalogo, conectada = []) {
    const c = p.config, lista = [], amostras = [[],[],[],[]];
    for (const a of aulas) {
      const t = p.tempos[a.id];
      if (!t || estados[a.id]?.status !== 'concluido') continue;
      t.forEach((s,i) => {
        if (s < 30) return;
        const valor = i ? s/60 : s*c.velocidade/catalogo[a.video.id];
        if (i || (valor >= .75 && valor <= 2)) amostras[i].push(valor);
      });
    }
    // Três amostras iniciais suavizam o impacto de uma aula atípica.
    const medias = [1,10,c.objetivo==='escrita'?6:4,c.objetivo==='fala'?6:3].map((base,i) => (3*base+amostras[i].reduce((s,v)=>s+v,0))/(3+amostras[i].length));
    const adicionar = (a,etapa,min) => lista.push({ id:a.id, titulo:a.titulo, etapa, min:Math.max(1,Math.ceil(min)) });
    // Fala conectada (ADR 0046): cada lição entra depois da aula que a libera. As que já estavam liberadas entram espaçadas, uma a cada 5 aulas.
    const licao = x => lista.push({ lic:x.lic, titulo:x.titulo, min:x.min }), espera = conectada.filter(x=>x.agora), porAula = new Map();
    for (const x of conectada) if (!x.agora) porAula.set(x.depois,[...(porAula.get(x.depois)||[]),x]);
    let abertas = conectada[0]?.adiar ? 1 : 0;                // a de hoje já foi feita
    for (const a of aulas) {
      const s = estados[a.id] || {};
      if (s.status === 'concluido') continue;
      if (espera.length && abertas++ % 5 === 0) licao(espera.shift());
      const dur = catalogo[a.video.id] || 600;
      if (!s.viu) adicionar(a,1,dur*(1-(s.pct||0)/100)*medias[0]/60/c.velocidade);
      if (!s.pratica) adicionar(a,2,medias[1]*(s.fila?.length ? 1-(s.pos||0)/s.fila.length : 1));
      if (!['correta','pouco_natural','nao_avaliada'].includes(s.veredito)) adicionar(a,3,medias[2]);
      adicionar(a,4,medias[3]);
      (porAula.get(a.id)||[]).forEach(licao);
    }
    espera.forEach(licao);
    return { lista, medias };
  }

  // Uma tarefa longa atravessa intervalos e dias sem perder minutos.
  function montar(p, aulas, estados, catalogo, agora, sinais, simular) {
    const c = p.config, { lista, medias } = tarefas(p,aulas,estados,catalogo,sinais.conectada);
    const carga = lista.reduce((s,x)=>s+x.min,0);
    const semana = [], cursor = new Date(agora);
    cursor.setHours(12,0,0,0);
    let indice = 0, parcial = 0, fim = null, diasEstudo = 0;
    const hoje = dia(p,data(cursor));
    const ritmo = {leve:15,regular:10,intensivo:5}[c.ritmo];
    let revisao = sinais.revisoes ? Math.max(1,sinais.revisoes*MIN_REVISAO-Math.floor((sinais.parcial || 0)/60)) : 0;
    let reforco = sinais.alvo ? Math.max(0,ritmo-Math.floor(hoje.reforco/60)) : 0;
    const conversa = c.conversa ? sinais.conversa?.min ?? (c.objetivo==='fala'?15:10) : 0;
    const conversaHoje = sinais.conversa ? (sinais.conversa.feita?0:conversa) : Math.max(0,conversa-Math.floor(hoje.conversa/60));
    // Limite para calendários inviáveis (ex. um minuto por semana).
    for (let n=0; n<3660 && (n<7 || indice<lista.length); n++,cursor.setDate(cursor.getDate()+1)) {
      const semanal = c.dias[cursor.getDay()];
      const meta = simular != null ? (semanal ? simular : 0) : n ? semanal : hoje.meta ?? semanal;
      const ativo = n ? 0 : Math.floor(hoje.ativo/60);
      const usado = ativo + (n ? 0 : Math.floor(hoje.intervalos/60));
      const itens = [];
      let tempo = Math.max(0,meta-usado), bloco = ativo % c.bloco;
      let pausaPendente = !n && hoje.intervalos/60 < Math.floor(ativo/c.bloco)*c.pausa;
      function encaixar(x, min) {
        let feito = 0;
        while (tempo && feito<min) {
          if (bloco===c.bloco || pausaPendente) {
            if (tempo<=c.pausa) {
              // Não terminar o dia com uma pausa. O último bloco absorve os minutos finais.
              bloco=0; pausaPendente=false;
              continue;
            }
            if (c.pausa && n<7) itens.push({tipo:'pausa',inicio:c.inicio+meta-tempo,min:c.pausa});
            tempo-=c.pausa; pausaPendente=false;
            if (bloco===c.bloco) bloco=0;
          }
          const parte = Math.min(tempo,c.bloco-bloco,min-feito);
          if (n<7) itens.push({...x,inicio:c.inicio+meta-tempo,min:parte,continua:feito+parte<min});
          feito+=parte; bloco+=parte; tempo-=parte;
        }
        return feito;
      }
      // Em dias curtos ou de folga, projetar o saldo já conhecido no próximo dia ativo.
      revisao -= encaixar({tipo:'revisao'},revisao);
      // Uma sugestão aceita ocupa somente o saldo de hoje, depois do FSRS.
      if (!n && sinais.semanal && tempo) {
        const { atividade, min } = sinais.semanal;
        encaixar({tipo:'semanal', atividade}, min);
      }
      reforco -= encaixar({tipo:'reforco',id:sinais.alvo},reforco);
      if (tempo && indice<lista.length) {
        diasEstudo++;
        const reserva = Math.min(Math.floor(tempo/3),n ? conversa : conversaHoje);
        if (reserva>=5) encaixar({tipo:'conversa'},5*Math.floor(reserva/5));
        while (tempo && indice<lista.length) {
          const x = lista[indice];
          parcial+=encaixar({...x,tipo:x.lic?'conectada':'aula'},x.min-parcial);
          if (parcial===x.min) { indice++; parcial=0; }
        }
        if (indice===lista.length) fim=data(cursor);
      }
      if (n<7) semana.push({data:data(cursor),meta,ativo,usado,itens});
    }
    return {semana, fim, carga, diasEstudo, medias};
  }
  return { MIN_REVISAO, padrao, valido, data, dia, novoDia, medir, marcarTrecho, retomar, montar, tarefas };
});
