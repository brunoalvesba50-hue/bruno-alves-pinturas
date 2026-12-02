// Marca desenhada em vetor: casa + rolo, "BRUNO ALVES" e faixa dourada "PINTURAS".
// Usada no topo do app e no PDF (redesenhada com jsPDF para ficar nítida).

let n = 0;
/** Logo com o nome (SVG). light=false: texto branco (fundo azul). light=true: texto azul (fundo branco). */
export function lockupSVG({ light = false, name = 'BRUNO ALVES', sub = 'PINTURAS', width = 300 } = {}) {
  const id = `g${++n}`;
  const txt = light ? '#0b1b33' : '#ffffff';
  return `<svg class="lockup" viewBox="0 0 320 150" width="${width}" role="img" aria-label="${name} ${sub}">
  <defs>
    <linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6dc8e"/><stop offset=".5" stop-color="#d9ad4f"/><stop offset="1" stop-color="#a97f2c"/></linearGradient>
  </defs>
  <g fill="none" stroke="url(#${id})" stroke-width="9" stroke-linejoin="miter" stroke-linecap="square">
    <path d="M92 58 L160 12 L206 43"/>
  </g>
  <g fill="url(#${id})">
    <rect x="149" y="33" width="9" height="9"/><rect x="161" y="33" width="9" height="9"/>
    <rect x="149" y="45" width="9" height="9"/><rect x="161" y="45" width="9" height="9"/>
    <rect x="200" y="14" width="44" height="17" rx="6"/>
    <path d="M244 22 h6 v18 h-22 v10" fill="none" stroke="url(#${id})" stroke-width="4"/>
    <rect x="224" y="48" width="8" height="16" rx="3"/>
  </g>
  <text x="160" y="98" text-anchor="middle" font-family="'Barlow SC',Inter,Arial,sans-serif" font-weight="700" font-size="${name.length > 13 ? Math.max(26, Math.round(47 * 13 / name.length)) : 47}" fill="${txt}" transform="skewX(-10)" transform-origin="160 98" letter-spacing="-.5" style="paint-order:stroke" stroke="${light ? 'none' : '#0b1b33'}" stroke-width="2">${name}</text>
  ${sub ? `<path d="M38 106 L290 103 L282 133 L30 136 Z" fill="url(#${id})"/>
  <path d="M30 136 L18 140 L36 130 Z M290 103 L304 99 L286 110 Z" fill="url(#${id})" opacity=".8"/>` : ''}
  <text x="160" y="128" text-anchor="middle" font-family="'Barlow SC',Inter,Arial,sans-serif" font-weight="700" font-size="24" fill="#0b1b33" letter-spacing="9" transform="skewX(-10)" transform-origin="160 128">${sub}</text>
</svg>`;
}

/** Decoração: pincelada dourada e rolo de pintura (canto do topo do app). */
export function heroDecor() {
  return `<svg class="hero-decor" viewBox="0 0 200 260" aria-hidden="true">
  <defs><linearGradient id="hdg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6dc8e"/><stop offset="1" stop-color="#b8892f"/></linearGradient></defs>
  <path d="M200 20 C150 60 120 70 70 140 C60 155 40 170 30 200 C80 170 120 150 200 120 Z" fill="url(#hdg)" opacity=".55"/>
  <path d="M200 70 C160 100 130 120 100 170 C130 150 170 140 200 135 Z" fill="url(#hdg)" opacity=".35"/>
  <g transform="rotate(-28 130 150)">
    <rect x="70" y="120" width="96" height="40" rx="14" fill="url(#hdg)"/>
    <rect x="70" y="120" width="96" height="12" rx="6" fill="#fff" opacity=".25"/>
    <path d="M166 140 h14 v42 h-58 v20" fill="none" stroke="#d9dde6" stroke-width="7" stroke-linejoin="round"/>
    <rect x="112" y="200" width="20" height="46" rx="8" fill="#0f2246" stroke="#c8a04e" stroke-width="2"/>
  </g>
</svg>`;
}

/**
 * Desenha a logo com o nome no PDF (jsPDF), centralizada em cx, topo em y.
 * Largura ~ 80 mm. Retorna a altura usada (mm).
 */
export function drawLockupPDF(doc, cx, y, { name = 'BRUNO ALVES', sub = 'PINTURAS', scale = 1, ink = [11, 27, 51] } = {}) {
  const k = 0.25 * scale; // 1 unidade do desenho = 0,25 mm
  const X = v => cx + (v - 160) * k;
  const Y = v => y + v * k;
  const GOLD = [214, 170, 76];
  doc.setDrawColor(...GOLD);
  doc.setFillColor(...GOLD);
  doc.setLineWidth(9 * k);
  doc.setLineJoin?.('miter');
  doc.line(X(92), Y(58), X(160), Y(12));
  doc.line(X(160), Y(12), X(206), Y(43));
  [[149, 33], [161, 33], [149, 45], [161, 45]].forEach(([a, b]) => doc.rect(X(a), Y(b), 9 * k, 9 * k, 'F'));
  doc.roundedRect(X(200), Y(14), 44 * k, 17 * k, 6 * k, 6 * k, 'F');
  doc.setLineWidth(4 * k);
  doc.line(X(244), Y(22), X(250), Y(22));
  doc.line(X(250), Y(22), X(250), Y(40));
  doc.line(X(250), Y(40), X(228), Y(40));
  doc.line(X(228), Y(40), X(228), Y(50));
  doc.roundedRect(X(224), Y(48), 8 * k, 16 * k, 3 * k, 3 * k, 'F');
  // nome
  doc.setFont('helvetica', 'bolditalic');
  let fs = 47 * k / 0.3528 * 0.92;
  doc.setFontSize(fs);
  while (doc.getTextWidth(name) > 270 * k && fs > 8) { fs -= 0.5; doc.setFontSize(fs); }
  doc.setTextColor(...ink);
  doc.text(name, cx, Y(98), { align: 'center' });
  if (!sub) return 104 * k;
  // faixa dourada
  doc.setFillColor(...GOLD);
  const poly = [[38, 106], [290, 103], [282, 133], [30, 136]];
  doc.lines(poly.slice(1).map((p, i) => [(p[0] - poly[i][0]) * k, (p[1] - poly[i][1]) * k]), X(38), Y(106), [1, 1], 'F', true);
  doc.setFontSize(24 * k / 0.3528 * 0.9);
  doc.setTextColor(11, 27, 51);
  const spaced = sub.split('').join(' ');
  doc.text(spaced, cx, Y(127), { align: 'center' });
  return 140 * k;
}

/** Separa o nome da empresa para a logo: "BRUNO ALVES PINTURAS" → BRUNO ALVES + PINTURAS. */
export function brandParts(companyName = '') {
  const s = String(companyName).trim().toUpperCase();
  const m = /^(.*\S)\s+(PINTURAS?|PINTOR|SERVIÇOS)$/.exec(s);
  return m ? { name: m[1], sub: m[2] } : { name: s, sub: '' };
}

/** Miniatura ilustrada do serviço, escolhida pelo nome. */
export function serviceThumb(name = '') {
  const n = String(name).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const wrap = inner => `<svg viewBox="0 0 62 52" aria-hidden="true">${inner}</svg>`;
  const roller = '<g transform="rotate(-25 40 22)"><rect x="26" y="12" width="26" height="11" rx="4" fill="#e9bf55"/><path d="M52 17h4v12H40v6" fill="none" stroke="#e6e9ef" stroke-width="2.4"/><rect x="37" y="34" width="6" height="12" rx="2" fill="#123"/></g>';
  if (n.includes('fachada') || n.includes('externa')) return wrap(`<rect width="62" height="52" fill="#9cc4e8"/><rect y="38" width="62" height="14" fill="#6c9a4a"/><path d="M8 24 L31 9 L54 24 Z" fill="#b5532f"/><rect x="12" y="24" width="38" height="20" fill="${n.includes('fachada') ? '#f2efe6' : '#3c6fb4'}"/><rect x="18" y="29" width="8" height="7" fill="#24476e"/><rect x="36" y="29" width="8" height="7" fill="#24476e"/><rect x="28" y="33" width="6" height="11" fill="#7a4b2a"/>`);
  if (n.includes('muro')) return wrap(`<rect width="62" height="52" fill="#d9d4cc"/>${Array.from({ length: 6 }, (_, r) => Array.from({ length: 5 }, (_, c) => `<rect x="${c * 14 - (r % 2) * 7 + 1}" y="${r * 9 + 1}" width="12" height="7" rx="1" fill="${['#c9c1b5', '#bfb6a8', '#d2cbc0'][(r + c) % 3]}"/>`).join('')).join('')}`);
  if (n.includes('teto')) return wrap(`<rect width="62" height="52" fill="#f3f1ec"/><path d="M0 0 L14 14 L48 14 L62 0 Z" fill="#fff"/><path d="M14 14 V52 M48 14 V52" stroke="#d6d1c8"/><path d="M0 0 L14 14 L14 52 L0 52 Z" fill="#e6e1d8"/><path d="M62 0 L48 14 L48 52 L62 52 Z" fill="#e6e1d8"/><circle cx="31" cy="8" r="3" fill="#e9bf55"/>`);
  if (n.includes('grafiato')) return wrap(`<rect width="62" height="52" fill="#8d8a84"/>${Array.from({ length: 14 }, (_, i) => `<path d="M${i * 5 - 4} 0 Q${i * 5 + 2} 26 ${i * 5 - 4} 52" stroke="${i % 2 ? '#6f6c66' : '#a8a59f'}" stroke-width="2.2" fill="none"/>`).join('')}`);
  if (n.includes('textura')) { let s = 3; const r = () => (s = s * 16807 % 2147483647) / 2147483647; return wrap(`<rect width="62" height="52" fill="#e8c35a"/>${Array.from({ length: 70 }, () => `<circle cx="${(r() * 62).toFixed(1)}" cy="${(r() * 52).toFixed(1)}" r="${(0.8 + r() * 2.2).toFixed(1)}" fill="${r() > 0.5 ? '#f4d987' : '#c9a23e'}"/>`).join('')}`); }
  if (n.includes('lix') || n.includes('prepar')) return wrap(`<rect width="62" height="52" fill="#cfc8bc"/><rect x="14" y="14" width="34" height="24" rx="4" fill="#b98a4d" transform="rotate(-12 31 26)"/><rect x="14" y="14" width="34" height="8" rx="3" fill="#2b3d5e" transform="rotate(-12 31 26)"/>`);
  if (n.includes('correc') || n.includes('trinca')) return wrap(`<rect width="62" height="52" fill="#ebe7df"/><path d="M8 6 L20 18 L16 26 L30 34 L26 42 L40 50" stroke="#7d756a" stroke-width="2" fill="none"/><rect x="34" y="10" width="20" height="9" rx="2" fill="#c0c7d3" transform="rotate(20 44 14)"/><rect x="50" y="16" width="4" height="14" rx="1.5" fill="#e9bf55" transform="rotate(20 44 14)"/>`);
  if (n.includes('selador')) return wrap(`<rect width="62" height="52" fill="#dfe6ef"/><path d="M0 30 Q31 18 62 30 V52 H0 Z" fill="#f7f9fc"/><path d="M31 6 C38 16 40 20 40 24 A9 9 0 0 1 22 24 C22 20 24 16 31 6 Z" fill="#7fb2ff"/>`);
  if (n.includes('acabament')) return wrap(`<rect width="62" height="52" fill="#16305a"/><rect x="18" y="8" width="26" height="12" rx="2" fill="#c98c46" transform="rotate(30 31 26)"/><rect x="18" y="20" width="26" height="6" fill="#c0c7d3" transform="rotate(30 31 26)"/><path d="M19 26 h24 l-2 16 h-20 Z" fill="#e9bf55" transform="rotate(30 31 26)"/>`);
  return wrap(`<rect width="62" height="52" fill="#1d3b70"/><rect x="0" y="0" width="36" height="52" fill="#f2efe6"/><rect x="0" y="0" width="22" height="52" fill="#e9bf55" opacity=".9"/>${roller}`);
}

/** Ilustração de casa para obra sem foto. */
export function houseThumb(seed = 0) {
  const walls = ['#f2efe6', '#3c6fb4', '#e9d8b5', '#d9e2ec'][seed % 4];
  return `<svg viewBox="0 0 84 72" aria-hidden="true"><rect width="84" height="72" fill="#a9cdea"/><rect y="54" width="84" height="18" fill="#6c9a4a"/><path d="M12 34 L42 12 L72 34 Z" fill="#b5532f"/><rect x="18" y="34" width="48" height="24" fill="${walls}"/><rect x="24" y="40" width="10" height="8" fill="#24476e"/><rect x="50" y="40" width="10" height="8" fill="#24476e"/><rect x="38" y="44" width="8" height="14" fill="#7a4b2a"/></svg>`;
}
