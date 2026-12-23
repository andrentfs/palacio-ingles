/* Palácio do Inglês — endereço dos arquivos de data/ com a versão no fim (ADR 0040), para o navegador não misturar
   dados antigos com o site novo depois de uma atualização. A versão vem de <meta name="versao-dados">, escrita por
   scripts/versionar.js. Sem ela (testes, cópias do site), o endereço fica como está. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'versao', function (raiz) {
  const comVersao = (caminho, v) => (v ? `${caminho}?v=${v}` : caminho);
  const meta = () => { const m = raiz.document && raiz.document.querySelector('meta[name="versao-dados"]'); return m ? m.content : ''; };
  return { comVersao, dado: caminho => comVersao(caminho, meta()) };
});
