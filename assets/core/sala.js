/* Palácio do Inglês — sala: o desenho dos 8 ambientes, a pintura por memória, os símbolos e a câmera (ADR 0032).
   A parede e o chão têm sempre a cor do ambiente. Os móveis são desenhados duas vezes: embaixo a lápis, em branco (o CSS troca
   preenchimento e traço em .semcor), em cima coloridos e recortados por uma máscara com uma mancha por móvel (ADR 0043).
   A opacidade de cada mancha é o `brilho` da aula daquele ponto (forca.js): aprender pinta, esquecer desbota.
   Funções puras: recebem um modelo e devolvem SVG. */
(function (raiz, nome, fabrica) {
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'sala', function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const L = 1000, A = 600;
  const PINOS = [{ x: 120, y: 112 }, { x: 360, y: 252 }, { x: 640, y: 492 }, { x: 695, y: 160 }, { x: 880, y: 44 }];
  const PLACAS = [{ x: 120, y: 300 }, { x: 360, y: 345 }, { x: 505, y: 512 }, { x: 695, y: 266 }, { x: 880, y: 225 }];
  // mancha de tinta de cada móvel (elipse que se desfaz na borda) e lugares dos símbolos
  const MANCHAS = [{ x: 118, y: 285, rx: 190, ry: 270 }, { x: 360, y: 345, rx: 250, ry: 180 }, { x: 505, y: 505, rx: 265, ry: 150 }, { x: 695, y: 310, rx: 170, ry: 215 }, { x: 882, y: 205, rx: 180, ry: 275 }];
  const LUGARES = [
    [[72, 238], [168, 238], [120, 352], [120, 295]], [[282, 340], [360, 322], [438, 340], [360, 392]], [[430, 508], [505, 526], [580, 508], [505, 470]],
    [[652, 262], [738, 262], [695, 372], [652, 372]], [[840, 132], [922, 132], [880, 212], [840, 212]],
  ];
  const ZOOM = { w: 500, h: 300 };
  const INTEIRA = [0, 0, L, A];
  const limitar = (x, a, b) => Math.max(a, Math.min(b, x));
  /** Enquadramento da câmera num ponto (1 a 5), sem sair do desenho. */
  function camera(n) {
    const m = MANCHAS[n - 1]; if (!m) return INTEIRA;
    return [limitar(m.x - ZOOM.w / 2, 0, L - ZOOM.w), limitar(m.y - ZOOM.h / 2, 0, A - ZOOM.h), ZOOM.w, ZOOM.h];
  }
  /** Câmera como transformação CSS: o navegador só amplia o que já desenhou, sem refazer filtro e máscara a cada quadro. */
  const transformar = ([x, y, w]) => `scale(${(L / w).toFixed(4)}) translate(${(-x / L * 100).toFixed(3)}%, ${(-y / A * 100).toFixed(3)}%)`;
  /** Quadro intermediário entre dois enquadramentos: afasta um pouco no meio do caminho, como quem dá passos para trás. */
  function quadro(de, para, k) {
    const e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, r = de.map((v, i) => v + (para[i] - v) * e);
    const longe = Math.hypot(para[0] + para[2] / 2 - de[0] - de[2] / 2, para[1] + para[3] / 2 - de[1] - de[3] / 2) / L;
    const folga = 1 + Math.sin(Math.PI * e) * Math.min(.45, longe * .7), w = Math.min(L, r[2] * folga), h = Math.min(A, r[3] * folga);
    return [limitar(r[0] - (w - r[2]) / 2, 0, L - w), limitar(r[1] - (h - r[3]) / 2, 0, A - h), w, h];
  }

  /* cada ambiente tem o seu desenho; os 5 objetos ficam sempre nas mesmas regiões dos 5 pinos */
  const WALLFLOOR = (extra = '') => `<g class="casco"><rect width="1000" height="430" fill="var(--wall)"/><polygon points="0,430 1000,430 1000,600 0,600" fill="var(--floor)"/>${extra}</g>`;
  const SCENES = [
    // 1. Sua Casa: porta, sofá, mesa de centro, estante com TV, janela com relógio
    () => `${WALLFLOOR('<rect y="424" width="1000" height="10" fill="var(--wood)" opacity=".55"/>')}
    <ellipse cx="470" cy="530" rx="250" ry="48" fill="var(--coral)" opacity=".85"/><ellipse cx="470" cy="530" rx="205" ry="34" fill="none" stroke="var(--honey)" stroke-width="3" stroke-dasharray="6 8"/>
    <rect x="45" y="145" width="150" height="285" rx="6" fill="var(--wood)"/><rect x="60" y="160" width="120" height="270" rx="4" fill="color-mix(in srgb,var(--wood) 80%,#fff)"/>
    <rect x="78" y="182" width="84" height="94" rx="4" fill="none" stroke="var(--wood)" stroke-width="4"/><rect x="78" y="318" width="84" height="94" rx="4" fill="none" stroke="var(--wood)" stroke-width="4"/><circle cx="165" cy="300" r="7" fill="var(--honey)"/>
    <rect x="225" y="290" width="270" height="84" rx="22" fill="var(--sofa)"/><rect x="210" y="350" width="300" height="62" rx="18" fill="color-mix(in srgb,var(--sofa) 82%,#000)"/>
    <rect x="198" y="320" width="44" height="98" rx="16" fill="var(--sofa)"/><rect x="478" y="320" width="44" height="98" rx="16" fill="var(--sofa)"/>
    <rect x="226" y="414" width="12" height="16" fill="var(--wood)"/><rect x="482" y="414" width="12" height="16" fill="var(--wood)"/>
    <rect x="400" y="470" width="210" height="16" rx="6" fill="var(--wood)"/><rect x="414" y="486" width="10" height="56" fill="var(--wood)"/><rect x="586" y="486" width="10" height="56" fill="var(--wood)"/>
    <rect x="610" y="330" width="170" height="100" rx="8" fill="var(--wood)"/><rect x="624" y="346" width="66" height="70" rx="4" fill="color-mix(in srgb,var(--wood) 70%,#000)"/><rect x="700" y="346" width="66" height="70" rx="4" fill="color-mix(in srgb,var(--wood) 70%,#000)"/>
    <rect x="610" y="205" width="170" height="118" rx="8" fill="#1d2633"/><rect x="620" y="215" width="150" height="98" rx="4" fill="#2a6f97"/>
    <rect x="800" y="70" width="160" height="190" rx="8" fill="var(--wood)"/><rect x="812" y="82" width="136" height="166" rx="4" fill="#9fd3e8"/><circle cx="905" cy="128" r="22" fill="var(--honey)"/>
    <path d="M880 82v166M812 165h136" stroke="var(--wood)" stroke-width="8"/><rect x="790" y="258" width="180" height="14" rx="5" fill="var(--wood)"/>
    <circle cx="880" cy="345" r="34" fill="#fff" stroke="#1d2633" stroke-width="5"/><path d="M880 345v-22M880 345l15 8" stroke="#1d2633" stroke-width="4" stroke-linecap="round"/>`,

    // 2. Comércio da Rua: padaria com toldo, banco da praça, balcão do mercadinho, vitrine, ponto de ônibus
    () => `${WALLFLOOR(`<g stroke="#000" stroke-opacity=".07" stroke-width="2">${[60, 120, 180, 240, 300, 360].map(y => `<path d="M0 ${y}h1000"/>`).join('')}</g><rect y="430" width="1000" height="14" fill="#9a8f84"/><path d="M0 520h1000" stroke="#000" stroke-opacity=".08" stroke-width="2"/>`)}
    <rect x="40" y="165" width="160" height="265" rx="4" fill="#7a4a2a"/><rect x="58" y="185" width="124" height="245" fill="#c98b58"/><rect x="72" y="200" width="96" height="80" rx="4" fill="#ffe4b5"/>
    <ellipse cx="120" cy="250" rx="30" ry="14" fill="#d69a4a"/><path d="M102 246l6-6M116 246l6-6M130 246l6-6" stroke="#8a5a20" stroke-width="3" stroke-linecap="round"/><circle cx="168" cy="330" r="7" fill="var(--honey)"/>
    <path d="M25 135h190l-12 32H37z" fill="#e8553f"/><g fill="#fff">${[0, 2, 4, 6, 8].map(i => `<path d="M${37 + i * 19} 135h19l-2 32h-19z"/>`).join('')}</g>
    <circle cx="275" cy="235" r="48" fill="#3f9a5a"/><circle cx="240" cy="265" r="34" fill="#4fae69"/><rect x="268" y="270" width="14" height="70" fill="#7a4a2a"/>
    <rect x="235" y="322" width="250" height="14" rx="4" fill="#9a5b2e"/><rect x="235" y="344" width="250" height="14" rx="4" fill="#9a5b2e"/><rect x="225" y="372" width="270" height="16" rx="4" fill="#b8723c"/>
    <path d="M245 388v42M475 388v42M245 336v36M475 336v36" stroke="#3b3f47" stroke-width="8" stroke-linecap="round"/>
    <rect x="395" y="455" width="220" height="90" rx="6" fill="#2f7d6d"/><rect x="395" y="445" width="220" height="14" rx="4" fill="#9a5b2e"/>
    <rect x="410" y="415" width="70" height="32" rx="4" fill="#c98b58"/><g fill="#f29c38">${[0, 1, 2, 3].map(i => `<circle cx="${424 + i * 14}" cy="413" r="8"/>`).join('')}</g>
    <rect x="520" y="405" width="70" height="42" rx="6" fill="#3b3f47"/><rect x="530" y="413" width="50" height="14" rx="2" fill="#9fe0c9"/>
    <rect x="605" y="200" width="180" height="230" rx="6" fill="#3b3f47"/><rect x="617" y="212" width="156" height="206" rx="3" fill="#bfe3f0"/>
    <circle cx="695" cy="250" r="16" fill="#e9c9a8"/><path d="M670 380v-95q25-25 50 0v95z" fill="#e8553f"/><path d="M688 380v40M702 380v40" stroke="#e9c9a8" stroke-width="7"/>
    <rect x="728" y="226" width="38" height="22" rx="4" fill="var(--honey)"/><text x="747" y="242" text-anchor="middle" font-size="12" font-weight="800" fill="#1b1408">SALE</text>
    <path d="M630 222l40 60" stroke="#fff" stroke-opacity=".6" stroke-width="6"/>
    <rect x="805" y="250" width="170" height="14" rx="4" fill="#2f7d6d"/><rect x="815" y="264" width="150" height="150" fill="#bfe3f0" opacity=".55" stroke="#2f7d6d" stroke-width="4"/>
    <rect x="830" y="360" width="120" height="12" rx="4" fill="#9a5b2e"/><path d="M845 372v40M935 372v40" stroke="#3b3f47" stroke-width="6"/>
    <path d="M940 90v340" stroke="#3b3f47" stroke-width="8"/><circle cx="940" cy="110" r="30" fill="#1f6fb2" stroke="#fff" stroke-width="5"/><text x="940" y="116" text-anchor="middle" font-size="15" font-weight="800" fill="#fff">BUS</text>`,

    // 3. Escritório: porta de vidro da recepção, cadeira giratória, mesa de reunião, quadro branco, janela + relógio de ponto
    () => `${WALLFLOOR('<rect y="424" width="1000" height="8" fill="#5a6676" opacity=".5"/>')}
    <rect x="40" y="150" width="160" height="280" rx="4" fill="#3b4656"/><rect x="52" y="162" width="66" height="268" fill="#bcdcf0" opacity=".85"/><rect x="122" y="162" width="66" height="268" fill="#bcdcf0" opacity=".85"/>
    <path d="M106 270v60M134 270v60" stroke="#3b4656" stroke-width="6" stroke-linecap="round"/><path d="M60 175l40 60M130 175l40 60" stroke="#fff" stroke-opacity=".7" stroke-width="5"/>
    <rect x="55" y="140" width="130" height="0" fill="none"/>
    <path d="M250 430v-40" stroke="#3b4656" stroke-width="0"/><rect x="215" y="350" width="34" height="80" rx="4" fill="#c98b58"/><path d="M232 350c-30-40-10-70 0-80 10 10 30 40 0 80z" fill="#3f9a5a"/><path d="M232 350c-40-20-40-50-35-60 15 5 40 25 35 60zM232 350c40-20 40-50 35-60-15 5-40 25-35 60z" fill="#4fae69"/>
    <rect x="318" y="262" width="88" height="100" rx="24" fill="#2b3442"/><rect x="298" y="358" width="128" height="22" rx="10" fill="#2b3442"/>
    <rect x="356" y="380" width="12" height="32" fill="#59626f"/><path d="M322 422h80M362 412l-36 14M362 412l36 14" stroke="#59626f" stroke-width="8" stroke-linecap="round"/>
    <circle cx="322" cy="428" r="6" fill="#1d2633"/><circle cx="402" cy="428" r="6" fill="#1d2633"/>
    <rect x="385" y="462" width="245" height="18" rx="6" fill="#e9edf2" stroke="#9aa6b5" stroke-width="2"/><path d="M405 480v60M610 480v60" stroke="#9aa6b5" stroke-width="10"/>
    <path d="M450 462l8-38h70l8 38z" fill="#3b4656"/><rect x="462" y="430" width="62" height="26" fill="#9fd3e8"/><rect x="560" y="440" width="20" height="22" rx="4" fill="#e8553f"/>
    <rect x="605" y="200" width="180" height="130" rx="6" fill="#fff" stroke="#9aa6b5" stroke-width="6"/>
    <rect x="628" y="280" width="18" height="36" fill="#1f6fb2"/><rect x="654" y="258" width="18" height="58" fill="#13796b"/><rect x="680" y="240" width="18" height="76" fill="#e8553f"/>
    <path d="M712 300c15-40 30-10 50-60" stroke="#f2a93b" stroke-width="4" fill="none"/><path d="M640 330l-20 100M750 330l20 100" stroke="#9aa6b5" stroke-width="7"/><rect x="620" y="330" width="150" height="8" fill="#9aa6b5"/>
    <rect x="800" y="70" width="160" height="190" rx="6" fill="#3b4656"/><rect x="812" y="82" width="136" height="166" fill="#9fd3e8"/>
    <g fill="#6c88a8">${[[820, 180, 26, 68], [850, 150, 30, 98], [884, 190, 22, 58], [910, 160, 30, 88]].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`).join('')}</g>
    <rect x="845" y="300" width="70" height="90" rx="8" fill="#2b3442"/><rect x="855" y="312" width="50" height="22" rx="3" fill="#9fe0c9"/><text x="880" y="328" text-anchor="middle" font-size="13" font-weight="800" fill="#13584e">09:00</text><rect x="858" y="346" width="44" height="30" rx="3" fill="#59626f"/>`,

    // 4. Restaurante, Café e Lazer: porta do café, banquetas do balcão, mesa do jantar, palco da banda, varanda com vista
    () => `${WALLFLOOR(`<g stroke="#000" stroke-opacity=".1" stroke-width="2">${[460, 495, 530, 565].map(y => `<path d="M0 ${y}h1000"/>`).join('')}</g><rect y="424" width="1000" height="10" fill="#6b3d22" opacity=".6"/>`)}
    <rect x="40" y="160" width="160" height="270" rx="80" ry="40" fill="#3b2a22"/><rect x="56" y="178" width="128" height="252" rx="64" ry="30" fill="#7a4a2a"/><circle cx="120" cy="232" r="30" fill="#ffe4b5"/>
    <path d="M106 226h22v14a11 11 0 0 1-22 0z" fill="#7a4a2a"/><path d="M128 230a6 6 0 0 1 0 10" stroke="#7a4a2a" stroke-width="3" fill="none"/><circle cx="168" cy="320" r="7" fill="var(--honey)"/>
    <rect x="210" y="318" width="300" height="20" rx="6" fill="#6b3d22"/><rect x="220" y="338" width="280" height="92" fill="#8a5232"/><path d="M240 360h240" stroke="#000" stroke-opacity=".15" stroke-width="3"/>
    ${[290, 430].map(x => `<ellipse cx="${x}" cy="382" rx="30" ry="9" fill="#e8553f"/><rect x="${x - 4}" y="388" width="8" height="54" fill="#3b3f47"/><path d="M${x - 18} 420h36" stroke="#3b3f47" stroke-width="5"/>`).join('')}
    <ellipse cx="505" cy="468" rx="112" ry="16" fill="#fff"/><path d="M393 468q-4 40 10 64h204q14-24 10-64z" fill="#f5efe6"/><path d="M493 532v14M517 532v14" stroke="#6b3d22" stroke-width="10"/>
    <ellipse cx="462" cy="464" rx="22" ry="6" fill="#d9d9d9"/><ellipse cx="548" cy="464" rx="22" ry="6" fill="#d9d9d9"/><rect x="501" y="436" width="8" height="26" fill="#fff4cc"/><path d="M505 436q-6-10 0-16q6 6 0 16z" fill="#f2a93b"/>
    <rect x="600" y="198" width="190" height="186" fill="#8e1f2b"/><g stroke="#6b1520" stroke-width="5">${[625, 655, 685, 715, 745, 770].map(x => `<path d="M${x} 198v186"/>`).join('')}</g>
    <rect x="595" y="384" width="200" height="46" rx="4" fill="#3b2a22"/><path d="M660 384v-110" stroke="#c9ced6" stroke-width="5"/><ellipse cx="660" cy="268" rx="9" ry="12" fill="#1d2633"/>
    <path d="M720 300q30-6 30 30q0 34-30 34q-30 0-30-34q0-30 30-30z" fill="#f2a93b"/><path d="M720 302l14-80" stroke="#7a4a2a" stroke-width="6"/><circle cx="720" cy="332" r="8" fill="#3b2a22"/>
    <path d="M800 260v-140a80 70 0 0 1 160 0v140z" fill="#ffb36b"/><path d="M800 260v-140a80 70 0 0 1 160 0v140" fill="none" stroke="#6b3d22" stroke-width="10"/>
    <circle cx="880" cy="190" r="24" fill="#ffe4b5"/><path d="M805 230q40-30 75-6q40-26 75 4v32H805z" fill="#7a5a8a"/>
    <rect x="790" y="254" width="180" height="12" rx="3" fill="#6b3d22"/><g stroke="#6b3d22" stroke-width="6">${[810, 840, 870, 900, 930, 955].map(x => `<path d="M${x} 266v40"/>`).join('')}</g><rect x="790" y="304" width="180" height="10" fill="#6b3d22"/>`,

    // 5. Aeroporto, Hotel e Viagens: portão de embarque, poltrona do avião, balcão de check-in, painel de voos, quarto de hotel
    () => `${WALLFLOOR(`<g stroke="#fff" stroke-opacity=".35" stroke-width="2">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => `<path d="M${i * 110} 430l-60 170"/>`).join('')}</g>`)}
    <rect x="35" y="125" width="170" height="34" rx="6" fill="#f2c230"/><text x="120" y="148" text-anchor="middle" font-size="18" font-weight="800" fill="#1d2633">GATE 5 ✈</text>
    <rect x="40" y="165" width="160" height="265" rx="4" fill="#59626f"/><rect x="52" y="177" width="66" height="253" fill="#bcdcf0"/><rect x="122" y="177" width="66" height="253" fill="#bcdcf0"/><path d="M120 177v253" stroke="#59626f" stroke-width="6"/>
    <ellipse cx="262" cy="245" rx="26" ry="36" fill="#fff" stroke="#9aa6b5" stroke-width="7"/><ellipse cx="262" cy="245" rx="16" ry="24" fill="#9fd3e8"/>
    ${[330, 430].map(x => `<rect x="${x}" y="262" width="78" height="112" rx="18" fill="#1f6fb2"/><rect x="${x + 8}" y="262" width="62" height="26" rx="10" fill="#e9edf2"/><rect x="${x - 6}" y="360" width="90" height="30" rx="10" fill="#174f80"/><path d="M${x + 12} 390v40M${x + 66} 390v40" stroke="#3b3f47" stroke-width="7"/>`).join('')}
    <rect x="390" y="445" width="235" height="98" rx="6" fill="#e9edf2" stroke="#9aa6b5" stroke-width="3"/><rect x="390" y="445" width="235" height="20" fill="#1f6fb2"/><text x="508" y="460" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">CHECK-IN</text>
    <rect x="330" y="482" width="60" height="62" rx="8" fill="#e8553f"/><path d="M348 482v-12h24v12" stroke="#3b3f47" stroke-width="5" fill="none"/><path d="M340 500h40" stroke="#000" stroke-opacity=".2" stroke-width="4"/>
    <rect x="603" y="200" width="184" height="128" rx="6" fill="#151b24"/>
    <g font-size="14" font-weight="800" font-family="monospace" fill="#f2c230">${[['LIS', '10:30'], ['GRU', '11:05'], ['JFK', '12:40'], ['NRT', '14:15']].map(([c, t], i) => `<text x="620" y="${236 + i * 24}">${c}</text><text x="720" y="${236 + i * 24}">${t}</text>`).join('')}</g>
    <path d="M695 328v102" stroke="#59626f" stroke-width="10"/>
    <rect x="800" y="70" width="160" height="190" rx="6" fill="#fff"/><rect x="812" y="82" width="136" height="166" fill="#7fc8e0"/><rect x="812" y="200" width="136" height="48" fill="#2a8fb8"/><circle cx="910" cy="150" r="20" fill="#ffe4b5"/>
    <path d="M800 70q30 100 8 190h-14V70z" fill="#e8553f"/><path d="M960 70q-30 100-8 190h14V70z" fill="#e8553f"/>
    <rect x="800" y="345" width="175" height="60" rx="8" fill="#fff" stroke="#c9ced6" stroke-width="3"/><rect x="812" y="330" width="60" height="26" rx="10" fill="#e9edf2"/><rect x="800" y="380" width="175" height="50" fill="#13796b"/>`,

    // 6. Clínica, Academia e Bem-Estar: porta da clínica, maca, mesa do médico, espelho da academia, janela do spa
    () => `${WALLFLOOR('<rect y="424" width="1000" height="8" fill="#13796b" opacity=".35"/>')}
    <rect x="40" y="150" width="160" height="280" rx="4" fill="#cfe3dc"/><rect x="56" y="166" width="128" height="264" fill="#fff"/><rect x="70" y="182" width="100" height="70" rx="4" fill="#bcdcf0"/><circle cx="168" cy="320" r="7" fill="#9aa6b5"/>
    <rect x="84" y="112" width="72" height="30" rx="6" fill="#fff" stroke="#13796b" stroke-width="3"/><path d="M120 117v20M110 127h20" stroke="#13796b" stroke-width="6" stroke-linecap="round"/>
    <rect x="220" y="348" width="285" height="28" rx="12" fill="#13796b"/><rect x="232" y="338" width="60" height="18" rx="8" fill="#fff"/><path d="M300 352h196" stroke="#fff" stroke-opacity=".6" stroke-width="10"/>
    <path d="M245 376v54M480 376v54" stroke="#9aa6b5" stroke-width="8"/><rect x="235" y="400" width="255" height="6" fill="#9aa6b5"/>
    <path d="M470 348v-90" stroke="#c9ced6" stroke-width="5"/><rect x="455" y="248" width="30" height="40" rx="8" fill="#bcdcf0" opacity=".85"/>
    <rect x="395" y="455" width="225" height="88" rx="6" fill="#e9edf2" stroke="#9aa6b5" stroke-width="3"/><rect x="390" y="445" width="235" height="14" rx="4" fill="#c9ced6"/>
    <path d="M420 440q10-40 40-20q20 15 10 10" stroke="#1d2633" stroke-width="4" fill="none"/><circle cx="472" cy="428" r="8" fill="#9aa6b5"/>
    <rect x="540" y="414" width="44" height="32" rx="3" fill="#c98b58"/><rect x="547" y="422" width="30" height="20" fill="#fff"/>
    <rect x="612" y="198" width="166" height="232" rx="8" fill="#9aa6b5"/><rect x="622" y="208" width="146" height="212" rx="4" fill="#dff1f7"/>
    <path d="M640 230l50 80M670 220l60 100" stroke="#fff" stroke-width="10" opacity=".8"/>
    <rect x="640" y="418" width="110" height="12" rx="6" fill="#3b3f47"/><rect x="630" y="408" width="16" height="30" rx="4" fill="#1d2633"/><rect x="744" y="408" width="16" height="30" rx="4" fill="#1d2633"/>
    <rect x="800" y="70" width="160" height="190" rx="80" ry="30" fill="#fff"/><rect x="812" y="82" width="136" height="166" rx="68" ry="24" fill="#cdeee2"/>
    <path d="M880 240c-40-60-30-110 0-130c30 20 40 70 0 130z" fill="#3f9a5a"/><path d="M880 240c-60-20-70-60-60-80c25 0 60 30 60 80zM880 240c60-20 70-60 60-80c-25 0-60 30-60 80z" fill="#4fae69"/>
    <rect x="790" y="258" width="180" height="12" rx="4" fill="#c9ced6"/>${[830, 930].map(x => `<rect x="${x - 7}" y="236" width="14" height="22" fill="#fff4cc"/><path d="M${x} 236q-5-9 0-14q5 5 0 14z" fill="#f2a93b"/>`).join('')}
    <rect x="822" y="330" width="116" height="20" rx="8" fill="#fff"/><rect x="826" y="350" width="108" height="20" rx="8" fill="#f2c8c0"/><rect x="822" y="370" width="116" height="20" rx="8" fill="#cdeee2"/>`,

    // 7. Centro da Cidade, Banco e Serviços: porta giratória, cadeiras de espera, guichê, mural, saída para a praça
    () => `${WALLFLOOR(`<g stroke="#000" stroke-opacity=".08" stroke-width="2">${[90, 180, 270, 360].map(y => `<path d="M0 ${y}h1000"/>`).join('')}${[100, 300, 500, 700, 900].map(x => `<path d="M${x} 0v90M${x - 100} 90v90M${x} 180v90M${x - 100} 270v90"/>`).join('')}</g><rect y="430" width="1000" height="170" fill="#000" opacity=".03"/>`)}
    <rect x="30" y="130" width="180" height="30" rx="4" fill="#3b3f47"/><text x="120" y="151" text-anchor="middle" font-size="17" font-weight="800" fill="#f2c230">$ BANK</text>
    <rect x="35" y="160" width="170" height="270" fill="#8d8170"/><ellipse cx="120" cy="420" rx="70" ry="12" fill="#6e6457"/>
    <path d="M60 175h120v240H60z" fill="#bcdcf0" opacity=".9"/><path d="M120 175v240M60 175l60 30l60-30M60 415l60-30l60 30" stroke="#59626f" stroke-width="6" fill="none"/>
    ${[250, 340, 430].map(x => `<rect x="${x}" y="315" width="64" height="60" rx="10" fill="#1f6fb2"/><rect x="${x - 4}" y="370" width="72" height="20" rx="8" fill="#174f80"/><path d="M${x + 8} 390v40M${x + 56} 390v40" stroke="#3b3f47" stroke-width="6"/>`).join('')}
    <rect x="395" y="455" width="225" height="88" rx="4" fill="#8d8170"/><rect x="388" y="445" width="239" height="14" rx="4" fill="#6e6457"/>
    <rect x="400" y="380" width="215" height="66" fill="#bcdcf0" opacity=".6" stroke="#59626f" stroke-width="4"/><path d="M482 446v-26a26 26 0 0 1 52 0v26" fill="#fff" opacity=".7"/>
    <g fill="#f2c230" stroke="#b08a10" stroke-width="2">${[0, 1, 2].map(i => `<ellipse cx="575" cy="${440 - i * 6}" rx="16" ry="5"/>`).join('')}</g>
    <rect x="610" y="205" width="170" height="125" rx="6" fill="#c98b58" stroke="#7a4a2a" stroke-width="6"/>
    <g>${[[625, 220, '#fff'], [680, 215, '#ffe4b5'], [730, 225, '#cdeee2'], [640, 270, '#f2c8c0'], [700, 268, '#fff']].map(([x, y, c]) => `<rect x="${x}" y="${y}" width="40" height="44" fill="${c}"/><circle cx="${x + 20}" cy="${y + 4}" r="4" fill="#e8553f"/>`).join('')}</g>
    <path d="M640 330v100M750 330v100" stroke="#7a4a2a" stroke-width="7"/>
    <path d="M810 270v-150a70 60 0 0 1 140 0v150z" fill="#9fd3e8"/><path d="M810 270v-150a70 60 0 0 1 140 0v150" fill="none" stroke="#8d8170" stroke-width="12"/>
    <rect x="812" y="225" width="136" height="45" fill="#bfe3a8"/><circle cx="845" cy="190" r="28" fill="#3f9a5a"/><rect x="840" y="205" width="10" height="30" fill="#7a4a2a"/>
    <path d="M895 240h40v-10h-40z" fill="#c9ced6"/><path d="M915 230v-25" stroke="#9fd3e8" stroke-width="4"/><path d="M915 205q-10 10-14 20M915 205q10 10 14 20" stroke="#9fd3e8" stroke-width="3" fill="none"/>
    <rect x="840" y="300" width="80" height="26" rx="4" fill="#13796b"/><text x="880" y="318" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">SAÍDA →</text>`,

    // 8. Auditório, Imprensa e Grandes Debates: porta do auditório, poltronas da plateia, púlpito, telão de notícias, cabine de imprensa
    () => `${WALLFLOOR(`<g fill="#000" opacity=".06">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => `<rect x="${i * 100 + 20}" y="0" width="40" height="430"/>`).join('')}</g><rect y="424" width="1000" height="10" fill="#3b2a3a" opacity=".6"/>`)}
    <rect x="35" y="150" width="170" height="280" rx="4" fill="#4a2c45"/><rect x="48" y="163" width="70" height="267" fill="#8e1f2b"/><rect x="122" y="163" width="70" height="267" fill="#8e1f2b"/>
    <circle cx="83" cy="220" r="20" fill="#ffe4b5"/><circle cx="157" cy="220" r="20" fill="#ffe4b5"/><path d="M108 290v40M132 290v40" stroke="#f2c230" stroke-width="6" stroke-linecap="round"/>
    <rect x="45" y="122" width="150" height="24" rx="4" fill="#1d2633"/><text x="120" y="139" text-anchor="middle" font-size="12" font-weight="800" fill="#f2c230">AUDITORIUM</text>
    ${[230, 320, 410].map(x => `<rect x="${x}" y="300" width="78" height="80" rx="14" fill="#b3263a"/><rect x="${x - 4}" y="372" width="86" height="22" rx="8" fill="#8e1f2b"/><rect x="${x - 10}" y="330" width="10" height="60" rx="4" fill="#4a2c45"/><path d="M${x + 39} 394v36" stroke="#4a2c45" stroke-width="10"/>`).join('')}
    <rect x="484" y="330" width="10" height="60" rx="4" fill="#4a2c45"/>
    <path d="M455 540l12-110h76l12 110z" fill="#5a3a52"/><rect x="445" y="422" width="120" height="14" rx="4" fill="#3b2a3a"/><circle cx="505" cy="485" r="16" fill="#f2c230"/>
    <path d="M520 422q0-30 -20-40" stroke="#c9ced6" stroke-width="4" fill="none"/><ellipse cx="497" cy="378" rx="7" ry="10" fill="#1d2633"/>
    <rect x="600" y="196" width="190" height="140" rx="8" fill="#151b24"/><rect x="610" y="206" width="170" height="104" fill="#2a4f7a"/>
    <circle cx="660" cy="250" r="16" fill="#e9c9a8"/><path d="M632 310q28-40 56 0z" fill="#1d2633"/><rect x="700" y="232" width="66" height="40" rx="4" fill="#fff" opacity=".85"/>
    <rect x="610" y="288" width="170" height="22" fill="#e8553f"/><text x="618" y="304" font-size="13" font-weight="800" fill="#fff">NEWS · DEBATE TONIGHT</text><path d="M695 336v94" stroke="#59626f" stroke-width="10"/>
    <rect x="800" y="70" width="160" height="190" rx="6" fill="#1d2633"/><rect x="812" y="82" width="136" height="150" fill="#3a4a63"/>
    <rect x="822" y="238" width="116" height="16" rx="3" fill="#e8553f"/><text x="880" y="251" text-anchor="middle" font-size="12" font-weight="800" fill="#fff">PRESS</text>
    <rect x="850" y="130" width="50" height="34" rx="6" fill="#151b24"/><circle cx="908" cy="147" r="12" fill="#151b24"/><circle cx="908" cy="147" r="6" fill="#9fd3e8"/><path d="M875 164l-18 50M875 164l0 52M875 164l18 50" stroke="#c9ced6" stroke-width="4"/>
    <path d="M960 120l-90 230M960 120l-30 240" stroke="#f2c230" stroke-opacity=".25" stroke-width="22"/>`,
  ];

  const rotulo = (n, txt) => { const p = PINOS[n - 1];
    return n === 1 ? `<text class="lbl" x="14" y="${p.y - 36}" style="text-anchor:start">${esc(txt)}</text>` : n === 5 ? `<text class="lbl" x="${p.x - 36}" y="${p.y + 6}" style="text-anchor:end">${esc(txt)}</text>` : `<text class="lbl" x="${p.x}" y="${p.y - 36}">${esc(txt)}</text>`; };
  /** Quebra o título em até duas linhas de ~16 letras; o que sobrar vira reticências. */
  function linhas(txt, max = 17) {
    const ps = String(txt).split(' '), r = [''];
    for (const p of ps) { const u = r.length - 1; if (!r[u]) r[u] = p; else if ((r[u] + ' ' + p).length <= max) r[u] += ' ' + p; else r.push(p); }
    if (r.length <= 2) return r;
    return [r[0], r[1].replace(/[,;:]$/, '') + '…'];
  }
  function placa(n, titulo) {
    const t = PLACAS[n - 1], ls = linhas(titulo), w = Math.max(70, Math.max(...ls.map(x => x.length)) * 8.3 + 26), h = ls.length > 1 ? 48 : 30;
    return `<g class="tag"><rect x="${t.x - w / 2}" y="${t.y - h / 2}" width="${w}" height="${h}" rx="15" fill="var(--ink)" opacity=".88"/>${ls.map((x, i) => `<text x="${t.x}" y="${t.y + 5 + (ls.length > 1 ? (i ? 9 : -9) : 0)}" text-anchor="middle" font-size="14" font-weight="700" fill="var(--bg)">${esc(x)}</text>`).join('')}</g>`;
  }
  const simbolos = (n, lista, classe = '') => `<g class="simbolos ${classe}" aria-hidden="true">${(lista || []).slice(0, 4).map((s, i) => { const [x, y] = LUGARES[n - 1][i]; return `<g class="simb" style="--i:${i}"><text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="46">${esc(s)}</text></g>`; }).join('')}</g>`;

  const cores = env => { // à noite a parede escurece para o tom do chão, que não vira oliva como o amarelo
    return `--amb:${env.parede};--amb-chao:${env.chao};--wall:light-dark(var(--amb),color-mix(in srgb,var(--amb-chao) 36%,#141a2a));--floor:light-dark(var(--amb-chao),color-mix(in srgb,var(--amb-chao) 17%,#0e131c))`; };
  const cena = env => (SCENES[env.n - 1] || SCENES[0])();
  /** As duas camadas do cômodo. `manchas`: brilho por ponto (0 a 1); `uid` separa máscaras quando há mais de um desenho na página. */
  function camadas(env, manchas, uid, { pintar = 0, chama = 0 } = {}) {
    const todas = manchas.length === 5 && manchas.every(b => b > 0) ? Math.min(...manchas) : 0;
    return `<defs>
      <radialGradient id="borda-${uid}"><stop offset="0" stop-color="#fff"/><stop offset=".58" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <mask id="tinta-${uid}" maskUnits="userSpaceOnUse" x="0" y="0" width="${L}" height="${A}"><rect width="${L}" height="${A}" fill="#000"/>
        ${todas ? `<rect width="${L}" height="${A}" fill="#fff" opacity="${todas.toFixed(2)}"/>` : ''}
        ${manchas.map((b, i) => { const m = MANCHAS[i], n = i + 1; if (!(b > 0) && chama !== n) return '';
          return `<ellipse class="mancha${pintar === n ? ' pintando' : ''}${!(b > 0) ? ' chama' : ''}" style="--b:${(b > 0 ? b : .5).toFixed(2)};--i:${i}" cx="${m.x}" cy="${m.y}" rx="${m.rx}" ry="${m.ry}" fill="url(#borda-${uid})"/>`; }).join('')}
      </mask></defs>
      <g class="semcor">${cena(env)}</g>
      <g class="comcor" mask="url(#tinta-${uid})">${cena(env)}</g>`;
  }
  const TRILHA = '<path class="trilha" d="M120 112C200 170 280 210 360 252S600 420 640 492C760 420 730 250 695 160S820 80 880 44" fill="none" stroke="var(--ink)" stroke-width="4" stroke-dasharray="1 12" stroke-linecap="round"/>';

  /**
   * O cômodo de um dia. modelo: { env, dia, uid, pintar, pontos: [{ n, local, aula: {id, titulo}|null, feita, proxima, nivel, nivelNome, brilho, simbolos }] }
   * Aula feita mostra os símbolos (a pista) no lugar do título: ver o móvel já é um convite a lembrar.
   */
  function diaSVG(m) {
    const pinos = m.pontos.map(p => {
      const q = PINOS[p.n - 1];
      if (!p.aula) return `<g opacity=".35"><circle class="ring" cx="${q.x}" cy="${q.y}" r="24" style="fill:var(--card);stroke:var(--ink);stroke-width:3"/>${rotulo(p.n, p.local)}</g>`;
      return `<a href="#aula-${p.aula.id}" data-ponto="${p.n}" class="pin${p.feita ? ` done n-${p.nivel}` : ''}${p.proxima ? ' next' : ''}" aria-label="Ponto ${p.n}, ${esc(p.local)}: ${esc(p.aula.titulo)}${p.feita ? `. Memória: ${esc(p.nivelNome)}` : ''}">
        <title>${esc(p.aula.titulo)}${p.feita ? ` · ${esc(p.nivelNome)}` : ''}</title>
        <ellipse class="alvo" cx="${MANCHAS[p.n - 1].x}" cy="${MANCHAS[p.n - 1].y}" rx="${MANCHAS[p.n - 1].rx * .6}" ry="${MANCHAS[p.n - 1].ry * .62}" fill="transparent"/>
        ${p.feita ? simbolos(p.n, p.simbolos) : placa(p.n, p.aula.titulo)}
        ${p.proxima || p.nivel === 'apagando' ? `<circle class="pulse" cx="${q.x}" cy="${q.y}" r="24"/>` : ''}
        <circle class="ring" cx="${q.x}" cy="${q.y}" r="24"/><text class="num" x="${q.x}" y="${q.y + 1}">${p.feita ? (p.nivel === 'forte' ? '★' : p.nivel === 'apagando' ? '↻' : '✓') : p.n}</text>
        ${rotulo(p.n, p.local)}</a>`;
    }).join('');
    const prox = m.pontos.find(p => p.proxima);
    // duas folhas: o fundo (filtro e máscara, caro) fica parado; só a da frente se move
    return `<div class="folhas"><svg class="room fundo" viewBox="0 0 ${L} ${A}" aria-hidden="true" style="${cores(m.env)}">
      ${camadas(m.env, m.pontos.map(p => (p.feita ? p.brilho : 0)), m.uid || 'dia', { pintar: m.pintar, chama: prox ? prox.n : 0 })}</svg>
      <svg class="room frente" viewBox="0 0 ${L} ${A}" role="group" aria-label="${esc(m.env.nome)}: os 5 pontos do palácio do dia ${m.dia}" style="${cores(m.env)}">${TRILHA}${pinos}</svg></div>`;
  }

  /**
   * O palco do Passeio: câmera num móvel, resto na penumbra. modelo: { env, n, uid, brilho, simbolos, mostrarSimbolos, novos }
   * Os outros móveis ficam sem cor: a pista é o lugar, não a cor.
   */
  function palcoSVG(m) {
    const f = MANCHAS[m.n - 1], v = camera(m.n);
    return `<div class="folhas palco" role="img" aria-label="${esc(m.env.nome)}: ${esc(m.env.locais[m.n - 1])}" style="transform:${transformar(v)}"><svg class="room fundo" viewBox="0 0 ${L} ${A}" aria-hidden="true" style="${cores(m.env)}">
      ${camadas(m.env, [1, 2, 3, 4, 5].map(k => (k === m.n ? 1 : 0)), m.uid || 'palco')}
      <defs><radialGradient id="foco-${m.uid || 'palco'}" gradientUnits="userSpaceOnUse" cx="${f.x}" cy="${f.y}" r="330" gradientTransform="translate(${f.x} ${f.y}) scale(1 .8) translate(${-f.x} ${-f.y})"><stop offset=".45" stop-color="#0b0f18" stop-opacity="0"/><stop offset="1" stop-color="#0b0f18" stop-opacity=".62"/></radialGradient></defs>
      <rect class="penumbra" width="${L}" height="${A}" fill="url(#foco-${m.uid || 'palco'})"/>
      </svg><svg class="room frente" viewBox="0 0 ${L} ${A}" aria-hidden="true">${m.mostrarSimbolos ? simbolos(m.n, m.simbolos, m.novos ? 'novos' : '') : ''}</svg></div>`;
  }
  /** Um móvel só, enquadrado: usado na comemoração e nos cartões. */
  function movelSVG(m) {
    return `<svg class="room movel" viewBox="${camera(m.n).join(' ')}" preserveAspectRatio="xMid${m.n === 3 ? 'YMax' : 'YMid'} slice" aria-hidden="true" style="${cores(m.env)}">
      ${camadas(m.env, [1, 2, 3, 4, 5].map(k => (k === m.n ? m.brilho : 0)), m.uid, { pintar: m.pintar ? m.n : 0 })}${simbolos(m.n, m.simbolos, m.pintar ? 'novos' : '')}</svg>`;
  }

  /**
   * Miniatura de um ambiente, para cartões: sem máscara nem ids. `n` enquadra um móvel; sem ele, o cômodo inteiro.
   * `brilho` de 0 (só o lápis) a 1 (pintado).
   */
  function miniSVG(env, brilho, n) {
    return `<svg class="mini" viewBox="${(n ? camera(n) : INTEIRA).join(' ')}" preserveAspectRatio="xMid${n === 3 ? 'YMax' : 'YMid'} slice" aria-hidden="true" style="${cores(env)}"><g class="semcor">${cena(env)}</g>${brilho > 0 ? `<g class="comcor" opacity="${brilho.toFixed(2)}">${cena(env)}</g>` : ''}</svg>`;
  }

  return { miniSVG, cores, L, A, PINOS, INTEIRA, camera, transformar, quadro, linhas, diaSVG, palcoSVG, movelSVG };
});
