/* Palácio do Inglês — estrategia: escolhe, de forma determinística e explicável, em que a sessão deve focar (F2, ADR 0011).
   Entrada: evidências classificadas + configuração. Saída: foco (aulas e questões), motivos em texto e avisos.
   Sem aleatoriedade e sem relógio próprio: o mesmo estado e a mesma configuração dão a mesma recomendação.
   Não grava nada e não toca no agendamento FSRS: só LÊ o estado dos cartões. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'estrategia', function (raiz) {
  const dep = n => (typeof module === 'object' && module.exports) ? require(`./${n}.js`) : raiz.Palacio[n];
  const dif = dep('dificuldades'), dados = dep('dados');

  const AULAS_POR_DURACAO = { 5: 1, 10: 2, 15: 2, 20: 3, 30: 4 };
  const QUESTOES_POR_AULA = { 5: 2, 10: 2, 15: 3, 20: 3, 30: 3 };
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const NOME_SINAL = {
    recorrente: 'erro recorrente', legado_recorrente: 'erro repetido (contagem agregada da v1)',
    recuperacao_independente: 'recuperação recente com acerto independente', ajuda_apos_empate: 'acerto com ajuda após registros em ordem desconhecida', recuperacao_assistida: 'recuperação só com ajuda',
    ordem_desconhecida: 'ordem dos resultados desconhecida', isolado: 'erro isolado', legado_isolado: 'erro isolado (contagem agregada da v1)', assistido: 'acerto só com ajuda',
    fsrs_vencida: 'revisão FSRS vencida', fsrs_lapso: 'lapso no FSRS', fsrs_pendente: 'primeira revisão pendente', externa_erro: 'erro declarado em avaliação de IA importada (não verificado)', sem_evidencia: 'sem respostas registradas',
  };

  const ordemAula = (a, b) => b.pontos - a.pontos || (b.aula.data || '').localeCompare(a.aula.data || '') || a.aula.id - b.aula.id;
  const ordemRecente = (a, b) => (b.aula.data || '').localeCompare(a.aula.data || '') || b.pontos - a.pontos || a.aula.id - b.aula.id;

  function motivosDaAula(c) {
    const m = c.sinais.map(s => ({ tipo: s.tipo, motivo: s.motivo }));
    const porTipo = new Map();
    for (const { sinais } of c.questoes) for (const s of sinais) porTipo.set(s.tipo, (porTipo.get(s.tipo) || 0) + 1);
    for (const [tipo, n] of [...porTipo].sort((a, b) => a[0].localeCompare(b[0]))) m.push({ tipo, motivo: `${n} questão(ões) com sinal "${NOME_SINAL[tipo]}"` });
    return m;
  }

  /** Escolhe até `n` questões da aula: as com sinal primeiro (maior peso), tipos diferentes antes de repetir. */
  function escolherQuestoes(c, n) {
    const peso = x => x.sinais.reduce((t, s) => t + s.peso, 0);
    const base = [...c.questoes].filter(x => x.q.tipo !== 'pausa').sort((a, b) => peso(b) - peso(a) || a.q.id.localeCompare(b.q.id));
    const out = [], tipos = new Set();
    for (const x of base) if (out.length < n && !tipos.has(x.q.tipo)) { out.push(x); tipos.add(x.q.tipo); }
    for (const x of base) if (out.length < n && !out.includes(x)) out.push(x);
    return out.map(x => ({ id: x.q.id, tipo: x.q.tipo, frase: x.q.frase, sinais: x.sinais.map(s => s.tipo), motivos: x.sinais.map(s => s.motivo) }));
  }

  function recomendar(ev, classes, curso, config, agora) {
    const lista = [...classes.values()];
    const avisos = [], explicacao = [];
    const g = ev.global;
    const nAulas = AULAS_POR_DURACAO[config.duracao] || 2, nQuest = QUESTOES_POR_AULA[config.duracao] || 2;
    const estudadas = lista.filter(c => c.aula.iniciada);
    let pool = [], criterio = '', modo = config.foco;

    if (modo === 'aula') {
      const c = classes.get(config.aula);
      if (c) { pool = [c]; criterio = `aula escolhida por você (${config.aula})`; if (!c.aula.iniciada) avisos.push(`A aula ${config.aula} ainda não foi estudada no app: o prompt a apresenta como conteúdo ainda não visto aqui e não diagnostica o seu nível.`); }
      else { avisos.push(`A aula ${config.aula} não existe no curso; usei o foco automático.`); modo = 'auto'; }
    } else if (modo === 'tema') {
      const t = norm(config.tema);
      const acha = c => { const l = curso.aulas.find(x => x.id === c.aula.id); return norm([l.titulo, ...(l.regra || []).map(r => r.join(' ')), ...(l.exemplos || [])].join(' ')).includes(t); };
      pool = lista.filter(acha).sort(ordemAula);
      if (pool.length) criterio = `aulas cujo título, regra ou exemplos citam ${dados.citar(config.tema, 60)}`;
      else { avisos.push(`Nenhuma aula cita ${dados.citar(config.tema, 60)}; usei o foco automático.`); modo = 'auto'; }
    } else if (modo === 'dificuldade') {
      const tipos = dif.GRUPOS[config.dificuldade] || [];
      pool = lista.filter(c => tipos.some(t => c.tipos.has(t))).sort(ordemAula);
      if (pool.length) criterio = `aulas com o sinal "${config.dificuldade}"`;
      else { avisos.push('Nenhuma aula tem esse tipo de sinal agora; usei o foco automático.'); modo = 'auto'; }
    }

    if (modo === 'auto') {
      const comSinal = lista.filter(c => c.pontos > 0).sort(ordemAula);
      const recentes = estudadas.slice().sort(ordemRecente);
      const porDificuldade = config.modalidade === 'revisao' || config.modalidade === 'plano';
      if (porDificuldade && comSinal.length) { pool = comSinal; criterio = 'aulas com mais sinais de dificuldade (erros recorrentes, revisões vencidas, acertos só com ajuda)'; }
      else if (!porDificuldade && estudadas.length) {
        pool = recentes.slice().sort((a, b) => (b.pontos > 0) - (a.pontos > 0) || ordemRecente(a, b));
        criterio = 'aulas já estudadas, as com sinais de dificuldade primeiro e depois as mais recentes';
      } else if (recentes.length) { pool = recentes; criterio = 'aulas estudadas mais recentes (não há erros registrados)'; avisos.push('Não há erros registrados: o reforço é geral, não dirigido a um erro.'); }
    }

    // "sem progresso" é uma propriedade do ESTADO (nada estudado, nem eventos, nem legado), não de qual aula foi escolhida.
    // Ausência de histórico não diz nada sobre a proficiência anterior: a aula 1 é só o ponto de partida configurável.
    const semProgresso = !!g.semProgresso;
    if (!pool.length) {
      const primeira = lista.slice().sort((a, b) => a.aula.id - b.aula.id)[0];
      if (primeira) pool = [primeira];
      criterio = 'ponto de partida do curso (a primeira aula); não é um diagnóstico do seu nível';
    }
    if (semProgresso) avisos.push('Sem progresso registrado: a proficiência anterior é desconhecida e a aula de partida é só um ponto de partida configurável, não um diagnóstico.');

    const foco = pool.slice(0, config.modalidade === 'plano' ? Math.min(nAulas + 1, 5) : nAulas).map(c => {
      const l = curso.aulas.find(x => x.id === c.aula.id);
      return { aula: c.aula.id, titulo: l.titulo, dia: l.dia, motivos: motivosDaAula(c), questoes: escolherQuestoes(c, nQuest), evidencia: c.aula };
    });
    for (const f of foco) {
      const ms = f.motivos.map(m => m.motivo).slice(0, 3).join('; ');
      explicacao.push(`Aula ${f.aula} (${f.titulo}): ${ms || (f.evidencia.iniciada ? 'estudada, sem sinais de dificuldade' : 'ainda não estudada')}.`);
    }
    if (!avisos.length && g.temLegado && !g.temEventos) avisos.push('Seu progresso vem só da versão 1: há contagens agregadas de erros, sem o detalhe de cada tentativa.');

    // contexto do plano: pendências do FSRS e próximas aulas (só leitura)
    const pendencias = lista.filter(c => c.aula.fsrs.situacao === 'vencida').sort(ordemAula).slice(0, 5).map(c => c.aula.id);
    const proximas = lista.filter(c => !c.aula.iniciada).map(c => c.aula.id).sort((a, b) => a - b).slice(0, 3)
      .map(id => ({ id, titulo: (curso.aulas.find(x => x.id === id) || {}).titulo || '' }));
    return { modalidade: config.modalidade, criterio, foco, explicacao, avisos, semProgresso, pendencias, proximas, totais: { concluidas: g.concluidas, iniciadas: g.iniciadas, noCurso: g.aulasNoCurso, vencidas: g.vencidas, pendentes: g.pendentes } };
  }

  return { AULAS_POR_DURACAO, QUESTOES_POR_AULA, NOME_SINAL, recomendar };
});
