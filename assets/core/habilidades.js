/* ADR 0063. Tema principal de cada aula, sem inferir a causa do erro. */
(function (raiz, criar) {
  const m = criar();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio ||= {}).habilidades = m;
})(globalThis, function () {
  const grupos = [
    ['Presente simples', 1], ['Pronomes', 2, 110, 233], ['Artigos', 3],
    ['Preposições de lugar', 4], ['Preposições de tempo', 5], ['Conectores', 6, 127, 129, 205],
    ['Singular e plural', 7], ['Números e medidas', 8, 33, 135], ['Dinheiro e preços', 9, 16, 73, 241],
    ['Países, idiomas e nacionalidades', 10, 11], ['Horas e datas', 12, 13],
    ['Lojas e compras', 14, 72, 82, 168, 199], ['Apresentações e dados pessoais', 15, 17, 121],
    ['Descrever pessoas e objetos', 18, 34, 76, 81, 90, 114, 158, 163, 173, 248, 249],
    ['Falar de hábitos e rotinas', 19, 58, 74, 133, 150, 211, 253], ['Frequência e duração', 20, 43, 238],
    ['Gostos e preferências', 21, 141, 142, 164], ['Posse', 22, 190], ['Adjetivos', 23, 68, 243],
    ['Intensidade e modificadores', 24, 66, 69, 111, 170], ['Expressar capacidade', 25, 77, 130, 131, 174],
    ['Respostas curtas e concordância', 26, 152], ['Planos e intenções', 27, 59, 60, 85, 120, 214],
    ['Fazer ofertas', 28, 101, 146], ['Esportes e lazer', 29, 138, 224],
    ['Trabalho e carreira', 30, 93, 137, 203], ['Casa, móveis e tarefas', 31, 117, 161, 179],
    ['Cores', 32], ['Alimentação e cozinha', 35, 71, 178], ['Expressar opiniões', 36, 42, 57, 226],
    ['Relatar experiências', 37, 61, 62, 122, 251], ['Convites e recusas', 38, 79, 183],
    ['Pedidos educados', 39, 67, 162], ['Pedir e dar permissão', 40, 191], ['Fazer sugestões', 41, 103, 145],
    ['Dar instruções', 44, 100, 225], ['Passado simples', 45], ['Presente contínuo', 46, 70],
    ['Comparativos', 47, 78, 86, 247], ['Superlativos', 48], ['Advérbios', 49, 65, 259],
    ['Tempo e clima', 50, 113, 240], ['Transporte', 51, 94, 219], ['Saúde e doenças', 52, 115, 177],
    ['Sentimentos e reações', 53, 63, 206, 245, 246], ['Pedir e dar direções', 54, 123],
    ['Roupas e acessórios', 55, 134], ['Família e relacionamentos', 56, 197, 220],
    ['Substantivos contáveis e quantidades', 64, 192], ['Personalidade', 75, 124, 159, 260],
    ['Tomar decisões', 80], ['Possibilidade e probabilidade', 83, 166, 167, 231],
    ['Esperanças e desejos', 84, 232], ['Present perfect', 87, 108, 151, 172, 212, 254],
    ['Dar conselhos', 88, 102], ['Regras e obrigações', 89, 99, 147],
    ['Fatos futuros', 91, 106], ['Formação de palavras', 92, 201, 218],
    ['Máquinas e invenções', 96], ['Viagens e turismo', 95, 125, 136, 176],
    ['Festas e celebrações', 97, 105], ['Hospedagem', 98, 200], ['Pedir desculpas', 104],
    ['Narrar no passado', 107, 175, 196, 213, 258], ['Fazer previsões', 109, 144],
    ['Voz passiva', 112], ['Música e entretenimento', 116, 180], ['Biografias e mudanças de vida', 118, 140],
    ['Edifícios e monumentos', 119], ['Restaurantes', 126, 157], ['Fazer deduções', 128, 143, 186],
    ['Condicionais', 132, 169, 217, 235, 236], ['Educação', 139, 252],
    ['Orações relativas', 148], ['Contraste e concessão', 149, 193, 204, 234],
    ['Verbos modais', 153, 237, 257], ['Discurso indireto', 154, 165],
    ['Política', 155, 182, 264], ['Animais', 156, 198], ['Combinações de palavras', 160, 202],
    ['Conotação e escolha de palavras', 171, 221, 222, 239], ['Crime e justiça', 181],
    ['Resumir e parafrasear', 184, 228], ['Expressar arrependimento', 185],
    ['Causa, efeito e finalidade', 187, 188], ['Dar ênfase', 189], ['Perguntas de confirmação', 194],
    ['Futuro perfeito', 195, 215], ['Esclarecer informações', 207, 227], ['Argumentação', 208, 210, 230],
    ['Exemplificar e desenvolver ideias', 209, 229], ['Phrasal verbs', 216],
    ['Expressões idiomáticas e gírias', 223, 242], ['Crenças e religião', 244], ['Descrever situações', 250],
    ['Particípios', 255], ['Tempos contínuos', 256], ['Criatividade', 261], ['Cultura e sociedade', 262, 263]
  ];
  const porAula = new Map();
  for (const [nome, ...ids] of grupos) for (const id of ids) porAula.set(id, nome);
  return { grupos, tema: id => porAula.get(id) };
});
