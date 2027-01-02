/* ADRs 0082–0084. As decisões da narrativa não são respostas avaliadas. */
(function (raiz, criar) {
  if (typeof module === 'object' && module.exports) module.exports = criar();
  else raiz.Palacio.imersao = criar();
})(globalThis, function () {
  const vazio = () => ({ v: 1, modo: 'texto', caminhos: ['', '', ''], apoio: [false,false,false], resultados: {}, conversas: {} });
  const chaves = ['h0','h1','h2','e0','e1','e2'];
  function valido(s) {
    return !!s && s.v === 1 && ['traducao','texto','audio'].includes(s.modo) &&
      Array.isArray(s.caminhos) && s.caminhos.length === 3 && s.caminhos.every(c => typeof c === 'string' && /^[01]{0,2}$/.test(c)) &&
      Array.isArray(s.apoio) && s.apoio.length === 3 && s.apoio.every(x => typeof x === 'boolean') &&
      !!s.conversas && typeof s.conversas === 'object' && !Array.isArray(s.conversas) &&
      Object.entries(s.conversas).every(([id,x]) => /^(?:[1-9]|[1-3]\d|40)$/.test(id) &&
        Array.isArray(x) && x.length > 0 && x.length <= 50 && x.every(a => typeof a === 'boolean')) &&
      !!s.resultados && typeof s.resultados === 'object' && !Array.isArray(s.resultados) &&
      Object.entries(s.resultados).every(([k,r]) => chaves.includes(k) && r && typeof r.apoio === 'boolean' &&
        Array.isArray(r.respostas) && r.respostas.length <= (k[0] === 'h' ? 1 : 2) &&
        r.respostas.every(x => typeof x === 'boolean'));
  }
  function registrar(estado, id, turnos) {
    const s = estado.imersao ||= vazio();
    const anterior = s.conversas[id];
    const atual = s.conversas[id] = turnos.map(t => !!t.apoio);
    return anterior?.length === atual.length ? anterior.filter(a => !a).length : null;
  }
  return { vazio, valido, registrar };
});
