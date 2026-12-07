/* Palácio do Inglês — dados: política ÚNICA para texto livre que entra num prompt (F2, ADR 0011).
   Todo campo escrito por uma pessoa (tema, frase do aluno) ou vindo de fora do código passa por `citar`:
   vira DADO — uma única linha, sem caracteres de controle nem marcas de direção, com tamanho limitado e entre
   aspas com escape JSON (aspas e barras escapadas). Isso mantém a moldura do prompt e preserva o significado
   legítimo do texto, mas é apenas uma delimitação: NÃO é garantia contra injeção de prompt. Por isso o prompt
   também diz à IA para tratar qualquer trecho entre aspas como dado, e o app nunca envia nada sozinho:
   a pessoa vê a prévia e copia ou baixa manualmente. Função pura, sem DOM, rede ou aleatoriedade. */
(function (raiz, nome, fabrica) {
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'dados', function () {
  const MAX_TEXTO = 160;
  // controles C0/C1 e DEL, hífen suave, espaços de largura zero, marcas e isolamentos de direção, separadores de
  // linha/parágrafo, U+2060–206F e a marca de ordem de bytes. Montado por códigos para o arquivo ficar legível e portátil.
  const FAIXAS = [[0x0, 0x1f], [0x7f, 0x9f], [0xad, 0xad], [0x200b, 0x200f], [0x2028, 0x202e], [0x2060, 0x206f], [0xfeff, 0xfeff]];
  const INVISIVEL = new RegExp('[' + FAIXAS.map(([a, b]) => String.fromCharCode(a) + (b > a ? '-' + String.fromCharCode(b) : '')).join('') + ']', 'g');

  /** Uma linha só: invisíveis viram espaço, espaços colapsam, bordas aparadas. */
  function limpar(s) { return String(s == null ? '' : s).replace(INVISIVEL, ' ').replace(/\s+/g, ' ').trim(); }

  /** Corta em, no máximo, `max` unidades UTF-16 sem partir um par substituto (emoji, caractere suplementar). Sem reticências. */
  function cortarSeguro(t, max) {
    if (t.length <= max) return t;
    let c = t.slice(0, max);
    const u = c.charCodeAt(c.length - 1);
    if (u >= 0xd800 && u <= 0xdbff) c = c.slice(0, -1);
    return c;
  }
  /** Como cortarSeguro, e marca o corte com reticências (o resultado pode ter 1 unidade além de `max`). */
  function cortar(t, max) { return t.length <= max ? t : cortarSeguro(t, max).trimEnd() + '…'; }

  /** Texto livre como DADO: literal JSON de uma linha. */
  function citar(s, max = MAX_TEXTO) { return JSON.stringify(cortar(limpar(s), max)); }

  return { MAX_TEXTO, limpar, cortar, cortarSeguro, citar };
});
