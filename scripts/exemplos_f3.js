#!/usr/bin/env node
/* Gera docs/f3-exemplos-de-prompts-e-retornos.md: para cada modalidade, o prompt com o pedido de retorno (id de exemplo fixo)
   e um retorno VÁLIDO, mais retornos inválidos com a recusa que o validador dá. Tudo sintético; cada retorno "válido" é
   conferido pelo próprio validador ao gerar (o script falha se algum deixar de ser válido).
   Uso: node scripts/exemplos_f3.js > docs/f3-exemplos-de-prompts-e-retornos.md */
'use strict';
const fs = require('fs'), path = require('path');
const estado = require('../assets/core/estado.js'), prompts = require('../assets/core/prompts.js'), sessao = require('../assets/core/sessao.js'), A = require('../assets/core/avaliacoes.js');
const curso = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/curso.json'), 'utf8'));
const e = estado.vazio();
for (const i of [1, 2, 3]) e.aulas[i] = { viu: true, pratica: true, status: 'concluido', data: `2026-12-0${i}`, voz: {}, frase: '', veredito: '' };
const Q = (a, t) => curso.aulas.find(x => x.id === a).exercicios.filter(x => x.tipo === t)[0];
const tent = (aula, q, ok, extra = {}) => estado.registrarEvento(e, { k: 'tentativa', t: '2026-12-04T10:00:00.000Z', q: q.id, aula, ctx: 'revisao', n: 1, ok, assist: false, v: q.v, ...extra });
tent(2, Q(2, 'lacuna'), false); tent(2, Q(2, 'lacuna'), false); tent(2, Q(2, 'lacuna'), true, { n: 2 }); tent(3, Q(3, 'escolha'), true, { assist: true, ajuda: 'traducao' });
e.fsrs.cartoes[1] = { cartao: { dueAt: '2026-12-05T10:00:00.000Z', lastReviewAt: '2026-12-01T10:00:00.000Z', stability: 3, difficulty: 5, state: 2, reps: 2, lapses: 1 } };
const agora = new Date('2026-12-07T15:00:00.000Z');
const ID = 'ia-exemplo00001';
const validar = (o, rotulo) => { const v = A.validar(JSON.parse(JSON.stringify(o)), { curso, agora: agora.toISOString() }); if (!v.ok) throw new Error(`${rotulo}: ${v.erros.join('; ')}`); return v; };
const J = o => JSON.stringify(o, null, 2);

/** Um retorno plausível por modalidade, nas aulas que o próprio prompt pediu. */
function retornoDe(m, aulas) {
  const a = aulas[0], b = aulas[1] || null;
  const q = (aula, t) => { const x = Q(aula, t) || curso.aulas.find(y => y.id === aula).exercicios[0]; return x.id; };
  const base = { schema: A.SCHEMA, versao: A.VERSAO, sessao: { id: ID, modalidade: m, estado: 'concluida', aulas, encerradaEm: '2026-12-07T16:10:00Z' } };
  if (m === 'plano') return { ...base, exercicios: [], resumo: 'Plano montado: revisões vencidas primeiro, depois um bloco curto de conversa. Nenhum exercício foi feito nesta sessão.', recomendacoes: ['Começar pela revisão vencida', 'Fazer uma verificação inicial curta na próxima sessão'] };
  const ex = [
    { ordem: 1, aula: a, questao: q(a, 'lacuna'), tipo: 'lacuna', resultado: 'erro', resposta: 'She work at a bank.', habilidade: 'Terceira pessoa', tipoErro: 'Gramática', esperada: 'She works at a bank.', explicacao: 'Com she, work recebe -s.', acertoParcial: 'A expressão at a bank está correta.' },
    { ordem: 2, aula: a, questao: q(a, 'lacuna'), tipo: 'lacuna', resultado: 'independente', resposta: 'She works at a bank.' },
    ...(b ? [{ ordem: 3, aula: b, tipo: m === 'conversacao' ? 'conversa' : 'outro', resultado: 'assistido', evidencia: 'acertou depois de uma dica' }] : []),
  ];
  const r = { ...base, exercicios: ex, totaisDeclarados: { independentes: 1, assistidos: b ? 1 : 0, erros: 1, naoAvaliados: 0 },
    dificuldades: [{ aula: a, descricao: 'concordância do verbo na terceira pessoa' }],
    recuperacoes: [{ aula: a, descricao: 'acertou de forma independente depois de errar' }],
    resumo: 'A pessoa errou uma vez e depois acertou sem ajuda. Ainda vale revisar a terceira pessoa.', recomendacoes: ['Revisar a aula ' + a + ' em outra sessão'] };
  return r;
}

let out = `# Exemplos de prompts e retornos da F3

Gerados por \`node scripts/exemplos_f3.js\` com um progresso **sintético** (aulas 1 a 3 concluídas). O id da sessão destes exemplos (\`${ID}\`) é fixo só para o documento; no app ele é sorteado a cada prompt gerado. Cada retorno "válido" abaixo é conferido pelo validador ao gerar este arquivo. Nenhum dado pessoal.\n`;
for (const m of sessao.MODALIDADES) {
  const r = prompts.gerar(e, curso, { modalidade: m.id, duracao: 10, contexto: m.id === 'conversacao' ? 'viagem' : 'cotidiano' }, agora, { sessaoId: ID });
  const aulas = r.recomendacao.foco.map(f => f.aula).sort((x, y) => x - y);
  const ret = retornoDe(m.id, aulas); const v = validar(ret, m.id);
  out += `\n## ${m.nome}\n\nConfiguração: 10 minutos${m.id === 'conversacao' ? ', contexto viagem' : ''}. ${r.caracteres} de ${prompts.MAX_CARACTERES} caracteres.\n\n### Prompt\n\n\`\`\`\`text\n${r.texto}\n\`\`\`\`\n\n### Retorno válido (${v.totais.independentes} independente(s), ${v.totais.assistidos} com ajuda, ${v.totais.erros} erro(s); avisos do validador: ${v.avisos.length})\n\n\`\`\`json\n${J(ret)}\n\`\`\`\n`;
}
// sessão interrompida: só o que foi observado
{
  const ret = { schema: A.SCHEMA, versao: A.VERSAO, sessao: { id: ID, modalidade: 'revisao', estado: 'interrompida', aulas: [2], motivoInterrupcao: 'a pessoa parou depois da primeira pergunta' },
    exercicios: [{ ordem: 1, aula: 2, tipo: 'lacuna', resultado: 'independente', resposta: 'She works at a bank.' }], recomendacoes: [] };
  const v = validar(ret, 'interrompida');
  out += `\n## Sessão interrompida\n\nA IA devolve **só o que observou**. Aqui houve um exercício; nada é inventado para completar a sessão (avisos: ${v.avisos.length}).\n\n\`\`\`json\n${J(ret)}\n\`\`\`\n`;
}
// retornos recusados
out += `\n## Retornos recusados (nada é importado)\n\nCada caso mostra a mensagem que o app dá. Uma avaliação recusada nunca vira uma avaliação válida em silêncio.\n`;
const ruins = [
  ['Afirmação de nível, nota ou proficiência', { ...retornoDe('revisao', [2]), nivel: 'C1' }],
  ['Resultado fora do contrato', { ...retornoDe('revisao', [2]), exercicios: [{ ordem: 1, aula: 2, resultado: 'dominado' }], totaisDeclarados: undefined, dificuldades: undefined, recuperacoes: undefined }],
  ['Plano com resultados de desempenho', { ...retornoDe('revisao', [2]), sessao: { id: ID, modalidade: 'plano', estado: 'concluida', aulas: [2] } }],
  ['Aula que não existe no curso', { ...retornoDe('revisao', [2]), sessao: { id: ID, modalidade: 'revisao', estado: 'concluida', aulas: [99999] } }],
  ['HTML dentro de um texto', { ...retornoDe('revisao', [2]), resumo: '<img src=x onerror=alert(1)>' }],
  ['Versão mais nova do que o site entende', { ...retornoDe('revisao', [2]), versao: 3 }],
];
for (const [titulo, o] of ruins) {
  const v = A.validar(JSON.parse(JSON.stringify(o)), { curso, agora: agora.toISOString() });
  if (v.ok) throw new Error(`deveria ser recusado: ${titulo}`);
  out += `\n### ${titulo}\n\nRecusa: ${v.erros.slice(0, 3).map(x => `\`${x}\``).join('; ')}\n`;
}
// totais declarados que divergem: aceito com aviso, usando os totais do app
{
  const o = retornoDe('revisao', [2]); o.totaisDeclarados = { independentes: 9, assistidos: 0, erros: 0, naoAvaliados: 0 };
  const v = validar(o, 'totais');
  out += `\n## Totais declarados que não batem\n\nAceito com aviso; o app usa os totais derivados dos exercícios (${v.totais.independentes} independente(s), ${v.totais.assistidos} com ajuda, ${v.totais.erros} erro(s)). Avisos: ${v.avisos.map(x => `\`${x}\``).join('; ')}\n`;
}
// próximo prompt depois de importar
{
  const o = retornoDe('revisao', [2]); const v = validar(o, 'revisao');
  const e2 = A.incorporar(e, v, agora.toISOString()).estado;
  const r = prompts.gerar(e2, curso, { modalidade: 'revisao', duracao: 10 }, agora, { sessaoId: 'ia-exemplo00002' });
  const linhas = r.texto.split('\n').filter(l => /^Avaliações de IA importadas/.test(l));
  out += `\n## Próximo prompt depois de importar a avaliação\n\nSó contagens, em linha própria e marcadas como relato externo não verificado. Nenhum texto escrito pela IA (resumo, dificuldades, recomendações, respostas) volta para o prompt. Linha adicionada ao bloco da aula:\n\n\`\`\`\`text\n${linhas.join('\n')}\n\`\`\`\`\n`;
}
process.stdout.write(out);
