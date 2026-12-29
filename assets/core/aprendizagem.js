/* F4 — projeção somente leitura. O relógio entra por parâmetro (ADRs 0013 e 0014). */
(function (raiz, fabrica) {
  const node = typeof module === 'object' && module.exports;
  const dep = nome => node ? require(`./${nome}.js`) : raiz.Palacio[nome];
  const api = fabrica(dep('tempo'), dep('evidencias'), dep('avaliacoes'), dep('revisao'));
  if (node) module.exports = api;
  else raiz.Palacio.aprendizagem = api;
})(globalThis, function (tempo, evidencias, avaliacoes, revisao) {
  'use strict';

  // A habilidade da questão descreve o que foi praticado, não a causa de um erro.
  const focoV1 = {
    'a001-x1': 'Terceira pessoa', 'a001-x2': 'Terceira pessoa', 'a001-x7': 'Terceira pessoa',
    'a001-x4': 'Negativa com doesn’t', 'a001-x5': 'Negativa com doesn’t',
    'a001-x8': 'Do e does', 'a001-x9': 'Do e does', 'a001-x10': 'Do e does',
  };
  const temas = [
    [/^present simple$/i, 'Presente simples'], [/^past simple$/i, 'Passado simples'],
    [/^present continuous/i, 'Presente contínuo'], [/^pronouns$/i, 'Pronomes'],
    [/^articles$/i, 'Artigos'], [/^prepositions of time/i, 'Preposições de tempo'],
    [/^prepositions of place/i, 'Preposições de lugar'], [/plural/i, 'Singular e plural'],
    [/^adverbs of frequency/i, 'Advérbios de frequência'], [/^adjectives$/i, 'Adjetivos'],
    [/^comparatives$/i, 'Comparativos'], [/^superlatives$/i, 'Superlativos'],
  ];
  function habilidade(q, titulo) {
    if (q.v === 1 && focoV1[q.id]) return focoV1[q.id];
    const tema = temas.find(([padrao]) => padrao.test(titulo));
    return tema ? tema[1] : titulo;
  }

  // Correspondências locais em descrições explícitas. Não interpretar a resposta do aluno.
  const catalogo = [
    ['Gramática', 'Do e does', /\bdoes\b|\bauxiliar(?:es)?\b.*\b(?:sujeito|plural|singular|conjugacao)\b/],
    ['Gramática', 'Singular e plural', /\b(?:plural|singular|plurais|concordancia)\b/],
    ['Gramática', 'Terceira pessoa', /terceira pessoa|3a pessoa/],
    ['Gramática', 'Preposições de tempo', /preposi\w+ .*?(?:tempo|temporal|temporais)/],
    ['Gramática', 'Expressões de tempo', /express\w+ (?:de tempo|tempora\w*)|every day/],
    ['Gramática', 'Artigos', /\bartigos?\b/],
    ['Gramática', 'Verbo base', /verbo (?:na forma )?base|forma base/],
    ['Ortografia', 'Escrita das palavras', /ortograf|soletr|grafia|escrev\w* (?:corretamente|incorretamente)|escrit[oa] incorret/],
    ['Interpretação', 'Compreensão do enunciado', /interpretacao|compreensao d[ao] (?:frase|pergunta|enunciado)|troca (?:do|de) sujeito/],
    ['Vocabulário', 'Escolha de palavras', /vocabulario|escolha (?:da|de) palavra/],
  ];
  function classificar(texto) {
    const normal = String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const encontrados = catalogo.filter(([, , teste]) => teste.test(normal));
    return encontrados.map(([grupo, nome]) => ({ grupo, nome }));
  }

  function classificarErro(e) {
    if (e.resultado !== 'erro') return [];
    if (e.tipoErro) return [{ grupo: e.tipoErro, nome: e.habilidade }];
    // Em relatos mistos, não atribuir o erro ao trecho elogiado.
    const trechos = String(e.evidencia || '').split(/[.;,]|\bmas\b/i)
      .filter(t => !/\b(?:corret[ao]s?|adequad[ao]s?|sem erros?)\b/i.test(t))
      .filter(t => /incorret|inadequad|errad|erro|faltou|confund|trocou|ausência|diferente|alteração/i.test(t));
    return classificar(trechos.join(' '));
  }

  const vazio = () => ({ independentes: 0, assistidos: 0, erros: 0, naoAvaliados: 0 });
  const avaliados = x => x.independentes + x.assistidos + x.erros;
  const taxa = x => avaliados(x) ? 100 * x.independentes / avaliados(x) : null;
  function somar(destino, origem) {
    for (const chave of Object.keys(vazio())) destino[chave] += origem[chave] || 0;
  }
  const chaves = { independente: 'independentes', assistido: 'assistidos', erro: 'erros', nao_avaliado: 'naoAvaliados' };

  function mapaExterno(sessoes) {
    const mapa = new Map();
    for (const s of sessoes) {
      const d = s.dados;
      const marcar = (item, recuperacao, temas = classificar(item.descricao)) => {
        for (const { grupo, nome } of temas) {
          const chave = JSON.stringify([grupo, nome]);
          if (!mapa.has(chave)) mapa.set(chave, { nome, grupo, aulas: new Set(), dificuldades: new Set(), recuperacoes: new Set() });
          const h = mapa.get(chave);
          h.aulas.add(item.aula);
          (recuperacao ? h.recuperacoes : h.dificuldades).add(s.id);
        }
      };
      for (const item of d.dificuldades) marcar(item, false);
      for (const item of d.exercicios) marcar(item, false, classificarErro(item));
      for (const item of d.recuperacoes) marcar(item, true);
    }
    return [...mapa.values()].map(h => ({ ...h, aulas: [...h.aulas], dificuldades: h.dificuldades.size,
      recuperacoes: h.recuperacoes.size })).sort((a, b) => b.dificuldades - a.dificuldades);
  }

  function analisar(estado, curso, agora, periodo = 30) {
    const dias = [7, 30, 0].includes(periodo) ? periodo : 30;
    const idade = t => tempo.diasDeCalendario(t, agora);
    const dentro = t => Number.isFinite(Date.parse(t)) && Date.parse(t) <= agora.getTime() && (!dias || idade(t) < dias);
    const eventos = estado.eventos.filter(ev => dentro(ev.t));
    const ev = evidencias.construir({ eventos }, curso, agora);
    const sessoes = avaliacoes.listar(estado).filter(r => dentro(r.importadaEm)).reverse();
    const resumo = revisao.resumo(estado, agora, id => ev.aulas.has(Number(id)));
    const revisoes = estado.fsrs.revlog.filter(r => dentro(r.t));
    const aulas = new Map(curso.aulas.map(a => [a.id, { id: a.id, titulo: a.titulo, app: vazio(), ia: vazio() }]));
    const app = vazio(), ia = vazio(), mapa = new Map(), atividade = new Map();
    function dia(t) {
      const data = tempo.diaLocal(t);
      if (!atividade.has(data)) atividade.set(data, { data, app: vazio(), ia: vazio() });
      return atividade.get(data);
    }
    for (const q of ev.questoes.values()) {
      if (!q.eventos) continue;
      const a = aulas.get(q.aula);
      const cont = { independentes: q.acertosIndependentes, assistidos: q.acertosAssistidos, erros: q.erros };
      somar(app, cont); somar(a.app, cont);
      const nome = habilidade(q, a.titulo);
      if (!mapa.has(nome)) mapa.set(nome, { nome, aulas: new Set(), ...vazio(), recuperadas: 0, comAjuda: 0, abertas: 0, retomar: null });
      const h = mapa.get(nome);
      h.aulas.add(a.id);
      somar(h, cont);
      if (q.situacao === 'recuperacao_independente') h.recuperadas++;
      if (q.situacao === 'recuperacao_assistida' || q.situacao === 'ajuda_apos_empate') h.comAjuda++;
      if (q.situacao === 'erro') { h.abertas++; h.retomar ??= a.id; }
    }
    for (const e of eventos) {
      const q = ev.questoes.get(e.q);
      if (!q || (e.v != null && q.v != null && e.v !== q.v)) continue;
      if (e.k === 'pulou' && e.motivo !== 'sem-voz') dia(e.t).app.erros++;
      if (e.k === 'tentativa') dia(e.t).app[e.ok || e.contestada ? (e.assist ? 'assistidos' : 'independentes') : 'erros']++;
    }
    for (const r of sessoes) {
      somar(ia, r.totais); somar(dia(r.importadaEm).ia, r.totais);
      for (const ex of r.dados.exercicios) {
        const a = aulas.get(ex.aula);
        if (a) a.ia[chaves[ex.resultado]]++;
      }
    }
    const habilidades = [...mapa.values()].map(h => ({ ...h, aulas: [...h.aulas] }))
      .sort((a, b) => b.abertas - a.abertas || b.erros - a.erros);
    const frases = [];
    for (const a of curso.aulas) {
      const resultados = (estado.aulas[a.id]?.correcoes || []).filter(r=>dentro(r.t));
      if (!resultados.length) continue;
      const dificuldades = resultados.filter(r=>!['ok','sem_avaliacao'].includes(r.motivo));
      const ultima = dificuldades.at(-1);
      const atual = resultados.at(-1);
      const acertos = resultados.filter(r=>r.motivo==='ok' && r.origem==='local');
      frases.push({ id:a.id, titulo:a.titulo, motivo:ultima?.motivo, origem:atual.origem,
        independentes:acertos.filter(r=>!r.assistida).length, assistidos:acertos.filter(r=>r.assistida).length,
        externas:resultados.filter(r=>r.origem==='ia').length,
        semAvaliacao:resultados.filter(r=>r.motivo==='sem_avaliacao').length,
        quantidade:dificuldades.length, atual:atual.motivo, assistida:atual.assistida });
    }
    return { dias, app, ia, resumo, frases, revisoes: revisoes.length, concluidas: curso.aulas.filter(a => estado.aulas[a.id]?.status === 'concluido').length,
      total: aulas.size, sessoes, habilidades, externas: mapaExterno(sessoes),
      aulas: [...aulas.values()].filter(a => avaliados(a.app) || avaliados(a.ia) || a.ia.naoAvaliados),
      atividade: [...atividade.values()].sort((a, b) => a.data.localeCompare(b.data)) };
  }
  /** Meses de calendário local. Só a primeira tentativa de cada rodada entra nas linhas do curso. */
  function mensal(estado, agora) {
    const meses = [-1, 0].map(i => tempo.diaLocal(new Date(agora.getFullYear(), agora.getMonth() + i, 1)).slice(0, 7));
    const linhas = ['Aula', 'Revisão', 'Treino', 'Com ajuda', 'Escuta sem texto', 'Leitura com apoio', 'IA externa'].map(nome =>
      ({ nome, dados: meses.map(() => ({ acertos: 0, total: 0 })) }));
    function somar(t, linha, acertos, total = 1) {
      if (!Number.isFinite(Date.parse(t)) || Date.parse(t) > agora.getTime()) return;
      const i = meses.indexOf(tempo.diaLocal(t).slice(0, 7));
      if (i < 0) return;
      const d = linhas[linha].dados[i];
      d.acertos += acertos;
      d.total += total;
    }
    for (const e of estado.eventos) {
      const i = ['aula', 'revisao', 'treino'].indexOf(e.ctx);
      if (i >= 0 && e.k === 'tentativa' && e.n === 1 && !e.contestada && typeof e.ok === 'boolean') {
        somar(e.t, e.assist ? 3 : i, Number(e.ok));
      }
    }
    for (const { primeira: r } of Object.values(estado.fala?.compreensao || {})) {
      if (r.modo !== 'incompleto') somar(r.t, r.modo === 'leitura' ? 5 : 4, Number(r.ok));
    }
    for (const { importadaEm, totais: t } of avaliacoes.listar(estado)) {
      somar(importadaEm, 6, t.independentes, t.independentes + t.assistidos + t.erros);
    }
    const valor = d => d.total ? d.acertos + '/' + d.total : '—';
    const resumo = ['Analise estes registros de estudo e sugira uma próxima prática. Evite inferir proficiência ou tendência com poucos dados.',
      'Acertos sobre tentativas. Mês atual parcial. Traço indica ausência de dados. A linha de IA usa apenas acertos independentes sobre o total avaliado e é externa, sem verificação.',
      meses.join(' | '), ...linhas.map(l => l.nome + ' · ' + l.dados.map(valor).join(' | '))].join('\n');
    return { meses, linhas, resumo };
  }
  return { mensal, analisar, classificar, classificarErro, mapaExterno, avaliados, taxa };
});
