/* Palácio do Inglês — avaliacoes: contrato, validação e registro das avaliações de sessões com IA externa (F3, ADR 0012).
   Funções puras: sem DOM, rede, relógio nem aleatoriedade (o instante e os bytes aleatórios entram como argumento).

   Princípios:
   - o que vem da IA é DECLARADO e NÃO VERIFICADO: a validação confere forma e coerência, nunca prova que a IA avaliou
     bem a pessoa. O app só comprova o que consegue conferir (o contrato, a existência das aulas e das questões, os totais);
   - os totais são DERIVADOS das evidências individuais; os que a IA declarar ficam à parte e só geram aviso se divergirem;
   - afirmações de nível, nota ou proficiência não são aceitas como campos;
   - nada inválido vira válido em silêncio: cada problema é recusa (erro) ou aviso explícito, e nenhum texto é cortado;
   - todo texto externo continua texto: nunca é HTML, nunca é instrução, e nenhum texto livre da IA volta para os prompts. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'avaliacoes', function (raiz) {
  const SCHEMA = 'palacio/avaliacao-ia';
  const VERSAO = 1;
  const MODALIDADES = ['revisao', 'conversacao', 'avaliacao', 'palacio', 'plano', 'tutor'];
  const ESTADOS = ['concluida', 'interrompida'];
  const RESULTADOS = ['independente', 'assistido', 'erro', 'nao_avaliado'];
  const TIPOS = ['lacuna', 'escolha', 'ordem', 'erro', 'traduzir', 'ditado', 'conversa', 'outro'];
  const LIMITES = {
    entrada: 60000, profundidade: 6, sessoesGuardadas: 200,
    aulas: 10, exercicios: 60, dificuldades: 20, recuperacoes: 20, recomendacoes: 8,
    resumo: 800, recomendacao: 200, descricao: 200, enunciado: 200, resposta: 160, evidencia: 240, motivo: 200,
  };
  const ID_SESSAO = /^ia-[a-z0-9]{12}$/;
  const ID_QUESTAO = /^[A-Za-z0-9._-]{1,40}$/;
  // palavras que NÃO viram campo: o app não registra nível, nota nem proficiência declarados por uma IA
  const CAMPOS_DE_NIVEL = /^(nivel|nível|level|cefr|nota|notas|score|grade|proficiencia|proficiência|proficiency|dominio|domínio|mastery|fluencia|fluência|fluency)$/i;

  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const OBJ = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const INT = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  const ISO = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(x) && !isNaN(Date.parse(x));

  // ---------------------------------------------------------------- leitura estrita do JSON (sem eval, sem chave duplicada)
  class ErroJson extends Error {}
  /** JSON estrito: recusa chave duplicada, caractere de controle em texto, aninhamento profundo e sobra no fim. Objetos sem protótipo. */
  function lerJson(txt) {
    let i = 0; const n = txt.length;
    const falha = msg => { throw new ErroJson(`${msg} (posição ${i})`); };
    const ws = () => { while (i < n && (txt[i] === ' ' || txt[i] === '\t' || txt[i] === '\n' || txt[i] === '\r')) i++; };
    function texto() {
      i++; let s = '';
      for (;;) {
        if (i >= n) falha('texto sem aspas de fechamento');
        const c = txt[i];
        if (c === '"') { i++; return s; }
        if (c.charCodeAt(0) < 0x20) falha('caractere de controle dentro de um texto');
        if (c !== '\\') { s += c; i++; continue; }
        i++; const e = txt[i];
        const simples = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
        if (e && own(simples, e)) { s += simples[e]; i++; }
        else if (e === 'u' && /^[0-9a-fA-F]{4}$/.test(txt.slice(i + 1, i + 5))) { s += String.fromCharCode(parseInt(txt.slice(i + 1, i + 5), 16)); i += 5; }
        else falha('sequência de escape inválida');
      }
    }
    function valor(d) {
      if (d > LIMITES.profundidade) falha('aninhamento profundo demais');
      ws(); const c = txt[i];
      if (c === '{') {
        i++; const o = Object.create(null); ws();
        if (txt[i] === '}') { i++; return o; }
        for (;;) {
          ws(); if (txt[i] !== '"') falha('esperava o nome de um campo entre aspas');
          const k = texto(); ws();
          if (txt[i] !== ':') falha('esperava ":"');
          i++;
          if (k in o) falha(`campo repetido: "${k.slice(0, 40)}"`);
          o[k] = valor(d + 1); ws();
          if (txt[i] === ',') { i++; continue; }
          if (txt[i] === '}') { i++; return o; }
          falha('esperava "," ou "}"');
        }
      }
      if (c === '[') {
        i++; const a = []; ws();
        if (txt[i] === ']') { i++; return a; }
        for (;;) {
          a.push(valor(d + 1)); ws();
          if (txt[i] === ',') { i++; continue; }
          if (txt[i] === ']') { i++; return a; }
          falha('esperava "," ou "]"');
        }
      }
      if (c === '"') return texto();
      if (txt.startsWith('true', i)) { i += 4; return true; }
      if (txt.startsWith('false', i)) { i += 5; return false; }
      if (txt.startsWith('null', i)) { i += 4; return null; }
      const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(txt.slice(i, i + 40));
      if (m) { i += m[0].length; return Number(m[0]); }
      return falha('JSON malformado');
    }
    try { const v = valor(0); ws(); if (i < n) falha('há texto depois do JSON'); return { ok: true, valor: v }; }
    catch (e) { if (e instanceof ErroJson) return { ok: false, erro: e.message }; throw e; }
  }

  /**
   * Do texto colado ou do arquivo para o objeto. Aceita JSON puro ou UM único bloco de código Markdown (``` ou ```json) com
   * o JSON; o resto do texto (o resumo legível) é ignorado. Zero blocos, mais de um, bloco de outra linguagem ou cercas
   * desbalanceadas são recusados: nunca se adivinha qual JSON usar.
   */
  function extrairJson(bruto) {
    if (typeof bruto !== 'string') return { ok: false, erro: 'a entrada não é um texto' };
    if (bruto.length > LIMITES.entrada) return { ok: false, erro: `a entrada tem ${bruto.length} caracteres; o limite é ${LIMITES.entrada}` };
    const t = bruto.replace(/^﻿/, '').trim();
    if (!t) return { ok: false, erro: 'a entrada está vazia' };
    let candidato = t, origem = 'json';
    if (t[0] !== '{') {
      const cercas = t.match(/```/g) || [];
      if (cercas.length === 0) return { ok: false, erro: 'não encontrei JSON: cole só o JSON ou a resposta inteira, que deve ter um bloco ```json' };
      if (cercas.length % 2 === 1) return { ok: false, erro: 'o texto tem uma cerca de código ``` sem fechamento' };
      const blocos = [...t.matchAll(/```[ \t]*([A-Za-z0-9_+-]*)[ \t]*\r?\n([\s\S]*?)\r?\n?```/g)];
      if (blocos.length !== cercas.length / 2) return { ok: false, erro: 'não consegui separar os blocos de código do texto' };
      if (blocos.length > 1) return { ok: false, erro: `há ${blocos.length} blocos de código no texto; deixe só o bloco com o JSON da avaliação` };
      const lang = blocos[0][1].toLowerCase();
      if (lang && lang !== 'json') return { ok: false, erro: `o único bloco de código é "${lang.slice(0, 20)}", não JSON` };
      candidato = blocos[0][2].trim(); origem = 'bloco-markdown';
    }
    const r = lerJson(candidato);
    return r.ok ? { ok: true, valor: r.valor, origem } : { ok: false, erro: `JSON inválido: ${r.erro}` };
  }

  // ---------------------------------------------------------------- texto externo: limpo, limitado, nunca HTML
  const CONTROLE = new RegExp('[\\u0000-\\u0009\\u000b\\u000c\\u000e-\\u001f\\u007f-\\u009f\\u200b-\\u200f\\u2028\\u2029\\u202a-\\u202e\\u2060-\\u2064\\u2066-\\u2069\\ufeff]');   // montada com escapes: nenhum caractere invisível no código-fonte
  const MARCACAO = /<\s*\/?\s*[a-zA-Z!?]|javascript\s*:|data\s*:\s*text\/html|&#x?[0-9a-fA-F]+;/i;
  const PARECE_INSTRUCAO = /(ignore|ignora|desconsidere|esqueça|forget|disregard)[^.\n]{0,40}(instru|regras|rules|instructions|prompt)|system\s*prompt|you are now|a partir de agora (você|voce)/i;
  const LINK = /https?:\/\/|www\./i;
  function substitutoIsolado(s) {
    for (let k = 0; k < s.length; k++) {
      const u = s.charCodeAt(k);
      if (u >= 0xd800 && u <= 0xdbff) { const v = s.charCodeAt(k + 1); if (v >= 0xdc00 && v <= 0xdfff) k++; else return true; }
      else if (u >= 0xdc00 && u <= 0xdfff) return true;
    }
    return false;
  }

  /** Conferência de forma e limites de UM texto; devolve o texto sem espaços nas pontas, ou registra o erro. */
  function texto(ctx, caminho, v, max, { obrigatorio = false, multilinha = false } = {}) {
    if (v === undefined || v === null) { if (obrigatorio) ctx.erro(caminho, 'é obrigatório'); return null; }
    if (typeof v !== 'string') { ctx.erro(caminho, 'deveria ser um texto'); return null; }
    const t = v.trim();
    if (!t) { if (obrigatorio) ctx.erro(caminho, 'não pode ficar vazio'); return null; }
    if (t.length > max) { ctx.erro(caminho, `tem ${t.length} caracteres; o limite é ${max} (o app não corta o texto em silêncio)`); return null; }
    if (substitutoIsolado(t)) { ctx.erro(caminho, 'tem um caractere Unicode incompleto'); return null; }
    const ctrl = multilinha ? t.replace(/\n/g, '') : t;
    if (CONTROLE.test(ctrl) || (!multilinha && /\n/.test(t))) { ctx.erro(caminho, 'tem caractere de controle, quebra de linha ou texto invisível'); return null; }
    if (MARCACAO.test(t)) { ctx.erro(caminho, 'tem marcação parecida com HTML ou script; avaliações são só texto'); return null; }
    if (PARECE_INSTRUCAO.test(t)) ctx.aviso(`${caminho}: parece uma instrução dirigida a uma IA; é só texto e nunca será usado como instrução`);
    if (LINK.test(t)) ctx.aviso(`${caminho}: tem um endereço da web; o app não abre links`);
    return t;
  }

  function indiceCurso(curso) {
    const aulas = new Map(), questoes = new Map();
    for (const a of (curso && curso.aulas) || []) {
      aulas.set(a.id, a);
      for (const e of a.exercicios || []) questoes.set(e.id, a.id);
    }
    return { aulas, questoes };
  }

  /** Campos permitidos; tudo o mais é recusa, e os de nível/nota/proficiência têm mensagem própria. */
  function soCampos(ctx, caminho, o, permitidos) {
    for (const k of Object.keys(o)) {
      if (permitidos.includes(k)) continue;
      if (CAMPOS_DE_NIVEL.test(k)) ctx.erro(`${caminho}.${k.slice(0, 30)}`, 'o app não aceita nível, nota nem proficiência declarados por uma IA');
      else ctx.erro(`${caminho}.${k.slice(0, 30)}`, 'campo desconhecido');
    }
  }
  function lista(ctx, caminho, v, max, obrigatoria = false) {
    if (v === undefined) { if (obrigatoria) ctx.erro(caminho, 'é obrigatória'); return []; }
    if (!Array.isArray(v)) { ctx.erro(caminho, 'deveria ser uma lista'); return []; }
    if (v.length > max) { ctx.erro(caminho, `tem ${v.length} itens; o limite é ${max}`); return v.slice(0, max); }
    return v;
  }

  // ---------------------------------------------------------------- totais derivados das evidências
  function totaisDe(exercicios) {
    const t = { independentes: 0, assistidos: 0, erros: 0, naoAvaliados: 0 };
    for (const e of exercicios) {
      if (e.resultado === 'independente') t.independentes++; else if (e.resultado === 'assistido') t.assistidos++;
      else if (e.resultado === 'erro') t.erros++; else t.naoAvaliados++;
    }
    return t;
  }

  /**
   * Valida o objeto lido e devolve o registro normalizado. Nunca altera a entrada.
   * @returns {{ok, erros: string[], avisos: string[], dados}} `dados` só existe quando ok
   */
  function validar(obj, { curso, agora } = {}) {
    const erros = [], avisos = [];
    const ctx = { erro: (c, m) => { if (erros.length < 40) erros.push(`${c}: ${m}`); }, aviso: m => { if (avisos.length < 40) avisos.push(m); } };
    const idx = indiceCurso(curso);
    if (!OBJ(obj)) return { ok: false, erros: ['a avaliação precisa ser um objeto JSON'], avisos };
    soCampos(ctx, 'avaliação', obj, ['schema', 'versao', 'sessao', 'exercicios', 'totaisDeclarados', 'dificuldades', 'recuperacoes', 'resumo', 'recomendacoes']);
    if (obj.schema !== SCHEMA) ctx.erro('schema', `deveria ser "${SCHEMA}"`);
    if (!Number.isInteger(obj.versao)) ctx.erro('versao', 'deveria ser o número inteiro da versão do contrato');
    else if (obj.versao > VERSAO) ctx.erro('versao', `a versão ${obj.versao} é mais nova do que este site entende (${VERSAO}); atualize o site`);
    else if (obj.versao !== VERSAO) ctx.erro('versao', `versão ${obj.versao} não suportada (a atual é ${VERSAO})`);

    // sessão
    const s = obj.sessao; let aulas = [];
    const sessao = { id: null, modalidade: null, estado: null, aulas: [], encerradaEm: null, motivoInterrupcao: null };
    if (!OBJ(s)) ctx.erro('sessao', 'é obrigatória e deveria ser um objeto');
    else {
      soCampos(ctx, 'sessao', s, ['id', 'modalidade', 'estado', 'aulas', 'encerradaEm', 'motivoInterrupcao']);
      if (typeof s.id === 'string' && ID_SESSAO.test(s.id)) sessao.id = s.id;
      else ctx.erro('sessao.id', 'deveria ter o formato do app (ia- e 12 letras minúsculas ou números); copie o id exatamente como está no prompt');
      if (MODALIDADES.includes(s.modalidade)) sessao.modalidade = s.modalidade; else ctx.erro('sessao.modalidade', `deveria ser uma de: ${MODALIDADES.join(', ')}`);
      if (ESTADOS.includes(s.estado)) sessao.estado = s.estado; else ctx.erro('sessao.estado', 'deveria ser "concluida" ou "interrompida"');
      aulas = lista(ctx, 'sessao.aulas', s.aulas, LIMITES.aulas, true);
      const vistas = new Set();
      for (const [k, a] of aulas.entries()) {
        if (!Number.isInteger(a) || !idx.aulas.has(a)) { ctx.erro(`sessao.aulas[${k}]`, 'não é uma aula que existe no curso'); continue; }
        if (vistas.has(a)) { ctx.erro(`sessao.aulas[${k}]`, `a aula ${a} está repetida`); continue; }
        vistas.add(a);
      }
      if (!aulas.length && Array.isArray(s.aulas)) ctx.erro('sessao.aulas', 'precisa citar ao menos uma aula');
      sessao.aulas = [...vistas].sort((x, y) => x - y);
      if (s.encerradaEm !== undefined) {
        if (!ISO(s.encerradaEm)) ctx.erro('sessao.encerradaEm', 'deveria ser uma data e hora ISO 8601 com fuso, por exemplo 2026-12-07T21:10:00Z');
        else {
          sessao.encerradaEm = s.encerradaEm;
          if (agora && Date.parse(s.encerradaEm) > Date.parse(agora) + 864e5) ctx.aviso('sessao.encerradaEm: está no futuro; a data declarada pela IA não é verificada');
        }
      }
      sessao.motivoInterrupcao = texto(ctx, 'sessao.motivoInterrupcao', s.motivoInterrupcao, LIMITES.motivo);
      if (sessao.motivoInterrupcao && s.estado === 'concluida') ctx.aviso('sessao.motivoInterrupcao: foi informado para uma sessão concluída');
    }
    const noConjunto = a => sessao.aulas.includes(a);

    // exercícios
    const exercicios = [], ordens = new Set();
    for (const [k, e] of lista(ctx, 'exercicios', obj.exercicios, LIMITES.exercicios, true).entries()) {
      const c = `exercicios[${k}]`;
      if (!OBJ(e)) { ctx.erro(c, 'deveria ser um objeto'); continue; }
      soCampos(ctx, c, e, ['ordem', 'aula', 'questao', 'tipo', 'resultado', 'enunciado', 'resposta', 'evidencia']);
      const x = { ordem: null, aula: null, questao: null, tipo: null, resultado: null, enunciado: null, resposta: null, evidencia: null };
      if (INT(e.ordem, 1, LIMITES.exercicios)) { if (ordens.has(e.ordem)) ctx.erro(`${c}.ordem`, `a ordem ${e.ordem} está repetida`); ordens.add(e.ordem); x.ordem = e.ordem; }
      else ctx.erro(`${c}.ordem`, `deveria ser um inteiro de 1 a ${LIMITES.exercicios}`);
      if (Number.isInteger(e.aula) && idx.aulas.has(e.aula)) {
        if (noConjunto(e.aula)) x.aula = e.aula; else ctx.erro(`${c}.aula`, `a aula ${e.aula} não está em sessao.aulas`);
      } else ctx.erro(`${c}.aula`, 'não é uma aula que existe no curso');
      if (e.questao !== undefined && e.questao !== null) {
        if (typeof e.questao !== 'string' || !ID_QUESTAO.test(e.questao) || !idx.questoes.has(e.questao)) ctx.erro(`${c}.questao`, 'não é uma questão que existe no curso');
        else if (idx.questoes.get(e.questao) !== e.aula) ctx.erro(`${c}.questao`, `a questão pertence à aula ${idx.questoes.get(e.questao)}, não à ${e.aula}`);
        else x.questao = e.questao;
      }
      if (e.tipo !== undefined && e.tipo !== null) { if (TIPOS.includes(e.tipo)) x.tipo = e.tipo; else ctx.erro(`${c}.tipo`, `deveria ser um de: ${TIPOS.join(', ')}`); }
      if (RESULTADOS.includes(e.resultado)) x.resultado = e.resultado; else ctx.erro(`${c}.resultado`, `deveria ser um de: ${RESULTADOS.join(', ')}`);
      x.enunciado = texto(ctx, `${c}.enunciado`, e.enunciado, LIMITES.enunciado);
      x.resposta = texto(ctx, `${c}.resposta`, e.resposta, LIMITES.resposta);
      x.evidencia = texto(ctx, `${c}.evidencia`, e.evidencia, LIMITES.evidencia);
      if (x.resultado === 'nao_avaliado' && x.resposta) ctx.aviso(`${c}: um exercício "nao_avaliado" tem resposta; a resposta não foi avaliada`);
      exercicios.push(x);
    }
    exercicios.sort((a, b) => (a.ordem || 0) - (b.ordem || 0));

    // dificuldades e recuperações (citam aulas e, se quiserem, questões)
    const observacoes = (campo, max) => {
      const out = [];
      for (const [k, d] of lista(ctx, campo, obj[campo], max).entries()) {
        const c = `${campo}[${k}]`;
        if (!OBJ(d)) { ctx.erro(c, 'deveria ser um objeto'); continue; }
        soCampos(ctx, c, d, ['aula', 'questao', 'descricao']);
        const x = { aula: null, questao: null, descricao: texto(ctx, `${c}.descricao`, d.descricao, LIMITES.descricao, { obrigatorio: true }) };
        if (Number.isInteger(d.aula) && noConjunto(d.aula)) x.aula = d.aula; else ctx.erro(`${c}.aula`, 'deveria ser uma das aulas de sessao.aulas');
        if (d.questao !== undefined && d.questao !== null) {
          if (typeof d.questao !== 'string' || !idx.questoes.has(d.questao)) ctx.erro(`${c}.questao`, 'não é uma questão que existe no curso');
          else if (idx.questoes.get(d.questao) !== d.aula) ctx.erro(`${c}.questao`, 'a questão não pertence a essa aula');
          else x.questao = d.questao;
        }
        out.push(x);
      }
      return out;
    };
    const dificuldades = observacoes('dificuldades', LIMITES.dificuldades);
    const recuperacoes = observacoes('recuperacoes', LIMITES.recuperacoes);

    // coerência das evidências
    const porAula = new Map();
    for (const e of exercicios) { const l = porAula.get(e.aula) || []; l.push(e.resultado); porAula.set(e.aula, l); }
    for (const r of recuperacoes) {
      const rs = r.questao ? exercicios.filter(e => e.questao === r.questao).map(e => e.resultado) : (porAula.get(r.aula) || []);
      if (!rs.includes('independente')) avisos.push(`recuperação declarada na aula ${r.aula} sem nenhum acerto independente nos exercícios informados; ela não será tratada como recuperação comprovada`);
    }
    for (const d of dificuldades) {
      const rs = d.questao ? exercicios.filter(e => e.questao === d.questao).map(e => e.resultado) : (porAula.get(d.aula) || []);
      if (rs.length && !rs.some(x => x === 'erro' || x === 'assistido')) avisos.push(`dificuldade declarada na aula ${d.aula}, mas os exercícios informados dela não têm erro nem acerto com ajuda`);
    }
    if (sessao.modalidade === 'plano' && exercicios.some(e => e.resultado !== 'nao_avaliado')) ctx.erro('exercicios', 'no plano de estudo não há exercícios realizados; use "nao_avaliado" ou deixe a lista vazia (resultados não podem ser inventados)');
    if (sessao.estado === 'concluida' && sessao.modalidade !== 'plano' && !exercicios.length) ctx.aviso('sessão concluída sem nenhum exercício informado; não há evidência de desempenho nela');
    if (sessao.estado === 'concluida' && exercicios.some(e => e.resultado === 'nao_avaliado')) ctx.aviso('sessão concluída com exercícios "nao_avaliado"');
    if (sessao.estado === 'interrompida' && !exercicios.length) ctx.aviso('sessão interrompida sem exercícios: só o registro de que ela existiu será guardado');

    // totais: os do app vêm dos exercícios; os declarados só são comparados
    const totais = totaisDe(exercicios);
    let totaisDeclarados = null;
    if (obj.totaisDeclarados !== undefined) {
      if (!OBJ(obj.totaisDeclarados)) ctx.erro('totaisDeclarados', 'deveria ser um objeto');
      else {
        soCampos(ctx, 'totaisDeclarados', obj.totaisDeclarados, ['independentes', 'assistidos', 'erros', 'naoAvaliados']);
        totaisDeclarados = {};
        for (const k of ['independentes', 'assistidos', 'erros', 'naoAvaliados']) {
          const v = obj.totaisDeclarados[k];
          if (v === undefined) continue;
          if (!INT(v, 0, LIMITES.exercicios)) { ctx.erro(`totaisDeclarados.${k}`, `deveria ser um inteiro de 0 a ${LIMITES.exercicios}`); continue; }
          totaisDeclarados[k] = v;
          if (v !== totais[k]) ctx.aviso(`totaisDeclarados.${k}: a IA declarou ${v}, mas os exercícios informados dão ${totais[k]}; o app usa ${totais[k]}`);
        }
      }
    }

    const resumo = texto(ctx, 'resumo', obj.resumo, LIMITES.resumo, { multilinha: true });
    const recomendacoes = [];
    for (const [k, r] of lista(ctx, 'recomendacoes', obj.recomendacoes, LIMITES.recomendacoes).entries()) {
      const t = texto(ctx, `recomendacoes[${k}]`, r, LIMITES.recomendacao, { obrigatorio: true });
      if (t) recomendacoes.push(t);
    }
    if (erros.length) return { ok: false, erros, avisos };
    return { ok: true, erros, avisos, dados: { ...sessao, exercicios, dificuldades, recuperacoes, resumo, recomendacoes }, totais, totaisDeclarados };
  }

  /** Forma canônica (chaves ordenadas) do conteúdo normalizado: duas importações do mesmo conteúdo dão o mesmo texto. */
  function canonico(v) {
    if (Array.isArray(v)) return `[${v.map(canonico).join(',')}]`;
    if (v && typeof v === 'object') return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonico(v[k])}`).join(',')}}`;
    return JSON.stringify(v === undefined ? null : v);
  }

  // ---------------------------------------------------------------- coleção no progresso (estado.avaliacoes)
  const vazia = () => ({ v: 1, sessoes: {} });
  const clonar = o => JSON.parse(JSON.stringify(o));
  const sessoesDe = estado => (estado && OBJ(estado.avaliacoes) && OBJ(estado.avaliacoes.sessoes)) ? estado.avaliacoes.sessoes : {};
  /** Registros em ordem estável: mais antigo primeiro. A ordem é a da IMPORTAÇÃO (instante do app); a data que a IA declara
      só desempata, porque é um dado externo não verificado e não pode decidir qual avaliação é "a mais recente". */
  function listar(estado) {
    const k = r => [r.importadaEm || '', r.dados.encerradaEm || '', r.id];
    return Object.values(sessoesDe(estado)).sort((a, b) => { const x = k(a), y = k(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return 0; });
  }

  /**
   * Incorpora uma avaliação validada. Idempotente: mesma sessão e mesmo conteúdo = 'duplicada' (nada muda); mesma sessão com
   * conteúdo diferente = 'conflito' (nada muda: a pessoa decide); senão 'nova'. Devolve um estado NOVO, sem tocar nos eventos
   * nativos nem no FSRS. É pura: roda dentro da transação do banco, sobre o que está salvo.
   */
  function incorporar(estado, validada, agoraIso) {
    const sessoes = sessoesDe(estado), id = validada.dados.id, atual = sessoes[id];
    if (atual) return { resultado: canonico(atual.dados) === canonico(validada.dados) ? 'duplicada' : 'conflito', estado, registro: atual };
    if (Object.keys(sessoes).length >= LIMITES.sessoesGuardadas) return { resultado: 'limite', estado };
    const novo = clonar(estado);
    novo.avaliacoes = OBJ(novo.avaliacoes) ? novo.avaliacoes : vazia();
    novo.avaliacoes.sessoes = OBJ(novo.avaliacoes.sessoes) ? novo.avaliacoes.sessoes : {};
    const registro = {
      id, importadaEm: agoraIso, origem: 'ia-externa', verificada: false,
      dados: clonar(validada.dados), totais: validada.totais, totaisDeclarados: validada.totaisDeclarados, avisos: validada.avisos.slice(),
    };
    novo.avaliacoes.sessoes[id] = registro;
    return { resultado: 'nova', estado: novo, registro };
  }
  /** Remove uma avaliação. Só mexe em `avaliacoes`. */
  function excluir(estado, id) {
    if (!sessoesDe(estado)[id]) return { resultado: 'inexistente', estado };
    const novo = clonar(estado); delete novo.avaliacoes.sessoes[id];
    return { resultado: 'excluida', estado: novo };
  }

  /** Integridade de um registro já guardado (importação de progresso, restauração). Não depende do curso. */
  function problemasRegistro(r, chave) {
    const p = [];
    if (!OBJ(r)) return ['não é um objeto'];
    if (r.id !== chave || !ID_SESSAO.test(String(r.id))) p.push('id inválido');
    if (typeof r.importadaEm !== 'string' || isNaN(Date.parse(r.importadaEm))) p.push('importadaEm inválido');
    if (r.origem !== 'ia-externa' || r.verificada !== false) p.push('uma avaliação externa não pode constar como verificada');
    const d = r.dados;
    if (!OBJ(d)) return [...p, 'dados ausentes'];
    if (d.id !== r.id) p.push('id dos dados diferente');
    if (!MODALIDADES.includes(d.modalidade)) p.push('modalidade inválida');
    if (!ESTADOS.includes(d.estado)) p.push('estado inválido');
    if (!Array.isArray(d.aulas) || d.aulas.length > LIMITES.aulas || !d.aulas.every(a => Number.isInteger(a) && a > 0)) p.push('aulas inválidas');
    if (!Array.isArray(d.exercicios) || d.exercicios.length > LIMITES.exercicios) p.push('exercícios inválidos');
    else {
      for (const e of d.exercicios) if (!OBJ(e) || !RESULTADOS.includes(e.resultado) || !Number.isInteger(e.aula) || !(d.aulas || []).includes(e.aula)) { p.push('exercício inválido'); break; }
      if (!p.length && !OBJ(r.totais)) p.push('totais ausentes');
      else if (!p.length && canonico(r.totais) !== canonico(totaisDe(d.exercicios))) p.push('totais não batem com os exercícios');
    }
    const longos = (v, max) => Array.isArray(v) && v.length <= max;
    if (!longos(d.recomendacoes, LIMITES.recomendacoes) || !longos(d.dificuldades, LIMITES.dificuldades) || !longos(d.recuperacoes, LIMITES.recuperacoes)) p.push('listas inválidas');
    if (JSON.stringify(r).length > 40000) p.push('registro grande demais');
    return p;
  }
  function problemas(estado) {
    const out = [];
    if (estado.avaliacoes === undefined) return out;
    const a = estado.avaliacoes;
    if (!OBJ(a) || a.v !== 1 || !OBJ(a.sessoes)) return ['avaliacoes: formato inválido'];
    const ids = Object.keys(a.sessoes);
    if (ids.length > LIMITES.sessoesGuardadas) out.push(`avaliacoes: mais de ${LIMITES.sessoesGuardadas} sessões`);
    for (const [k, r] of Object.entries(a.sessoes)) for (const x of problemasRegistro(r, k)) out.push(`avaliacoes.${String(k).slice(0, 20)}: ${x}`);
    return out;
  }

  // ---------------------------------------------------------------- uso nas próximas sessões (F2): resumo SEPARADO do nativo
  /**
   * Resumo das avaliações externas por aula, para o prompt e para a priorização. Nunca se mistura com tentativas nativas
   * e nunca vira domínio: guarda só contagens declaradas e qual foi o resultado na sessão externa mais recente da aula.
   */
  function resumir(estado) {
    const aulas = new Map();
    for (const r of listar(estado)) {
      const porAula = new Map();
      for (const e of r.dados.exercicios) {
        const t = porAula.get(e.aula) || { independentes: 0, assistidos: 0, erros: 0, naoAvaliados: 0 };
        if (e.resultado === 'independente') t.independentes++; else if (e.resultado === 'assistido') t.assistidos++; else if (e.resultado === 'erro') t.erros++; else t.naoAvaliados++;
        porAula.set(e.aula, t);
      }
      for (const [a, t] of porAula) {
        const x = aulas.get(a) || { sessoes: 0, independentes: 0, assistidos: 0, erros: 0, naoAvaliados: 0, ultima: null };
        x.sessoes++; x.independentes += t.independentes; x.assistidos += t.assistidos; x.erros += t.erros; x.naoAvaliados += t.naoAvaliados;
        x.ultima = t;                                   // listar() vai do mais antigo ao mais recente: a última a entrar é a mais recente
        aulas.set(a, x);
      }
    }
    return { sessoes: Object.keys(sessoesDe(estado)).length, aulas };
  }

  /** Id opaco da sessão a partir de bytes aleatórios fornecidos por QUEM CHAMA (o motor de prompts continua puro). */
  function idDeBytes(bytes) {
    const A = 'abcdefghijklmnopqrstuvwxyz0123456789';
    if (!bytes || bytes.length < 12) throw new Error('são necessários 12 bytes');
    let s = 'ia-';
    for (let k = 0; k < 12; k++) s += A[bytes[k] % 36];
    return s;
  }

  return { SCHEMA, VERSAO, MODALIDADES, ESTADOS, RESULTADOS, TIPOS, LIMITES, ID_SESSAO, lerJson, extrairJson, validar, canonico, totaisDe, vazia, listar, incorporar, excluir, problemas, problemasRegistro, resumir, idDeBytes };
});
