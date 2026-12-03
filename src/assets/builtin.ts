import type { AssetDef, TerrainTextureDef } from '../model/types';

// Assets provisoires, dessinés en SVG dans l'esprit « encré + aquarelle » :
// contours sombres épais, couleurs douces, ombre portée violette.
// La vraie bibliothèque arrive à l'étape 3.

const INK = '#2b2620';
const U = 100; // unités SVG par case
const SW = 4.5; // épaisseur du trait principal

/** Dégradés communs : le volume vient d'une lumière en haut à gauche */
const DEFS = `
<linearGradient id="wood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d8a46b"/><stop offset="1" stop-color="#a46a3a"/></linearGradient>
<linearGradient id="woodD" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9a6638"/><stop offset="1" stop-color="#5f3b1f"/></linearGradient>
<linearGradient id="stone" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c4beb5"/><stop offset="1" stop-color="#8a847c"/></linearGradient>
<linearGradient id="stoneD" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8f8994"/><stop offset="1" stop-color="#5c5762"/></linearGradient>
<linearGradient id="metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d8d3ca"/><stop offset="1" stop-color="#7c776f"/></linearGradient>
<linearGradient id="cloth" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7d9cc9"/><stop offset="1" stop-color="#3e5d8c"/></linearGradient>
<linearGradient id="red" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d4776a"/><stop offset="1" stop-color="#8c3a31"/></linearGradient>
<linearGradient id="green" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8fae6a"/><stop offset="1" stop-color="#4e6b3a"/></linearGradient>
<linearGradient id="linen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbf6ea"/><stop offset="1" stop-color="#d9cfbb"/></linearGradient>
<linearGradient id="straw" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ead592"/><stop offset="1" stop-color="#b8994a"/></linearGradient>
<radialGradient id="leaf" cx="0.38" cy="0.35" r="0.7"><stop offset="0" stop-color="#b6cf63"/><stop offset="0.55" stop-color="#7fa142"/><stop offset="1" stop-color="#4f7330"/></radialGradient>
<radialGradient id="leafD" cx="0.38" cy="0.35" r="0.7"><stop offset="0" stop-color="#8db04f"/><stop offset="1" stop-color="#3f6128"/></radialGradient>
<radialGradient id="fire" cx="0.5" cy="0.6" r="0.6"><stop offset="0" stop-color="#fff3b0"/><stop offset="0.45" stop-color="#f8b13d"/><stop offset="1" stop-color="#d9531e"/></radialGradient>
<radialGradient id="water" cx="0.4" cy="0.35" r="0.75"><stop offset="0" stop-color="#6d9fc0"/><stop offset="1" stop-color="#22405a"/></radialGradient>
<filter id="f" x="-20%" y="-20%" width="140%" height="140%">
<feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="3" result="n"/>
<feDisplacementMap in="SourceGraphic" in2="n" scale="2.5" xChannelSelector="R" yChannelSelector="G" result="d"/>
<feDropShadow dx="5" dy="6" stdDeviation="3.5" flood-color="#3b2a63" flood-opacity="0.42"/>
</filter>
<filter id="sh" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>
<filter id="wc" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.08" numOctaves="3" seed="8"/><feColorMatrix values="0 0 0 0 0.1  0 0 0 0 0.05  0 0 0 0 0  0 0 0 0.35 -0.05"/><feComposite in2="SourceGraphic" operator="in"/></filter>`;

function svg(wCells: number, hCells: number, body: string): string {
  const w = wCells * U;
  const h = hCells * U;
  const s = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs>${DEFS}</defs>
<g filter="url(#f)" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round" stroke-linecap="round">${body}</g>
</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
}

/** Petit générateur déterministe, pour des détails variés mais stables */
function rand(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Texture « grain d'aquarelle » posée sur une forme (même tracé, sans contour) */
const wash = (shape: string) => shape.replace(/fill="[^"]*"/, 'fill="#000"').replace('/>', ' stroke="none" filter="url(#wc)"/>');

/** Veinage du bois : traits fins et ondulés dans une zone */
function grain(x: number, y: number, w: number, h: number, seed: number, vertical = false, count = 0): string {
  const r = rand(seed);
  const n = count || Math.max(2, Math.round((vertical ? w : h) / 9));
  let out = '';
  for (let i = 0; i < n; i++) {
    if (vertical) {
      const gx = x + ((i + 0.5) / n) * w + (r() - 0.5) * 3;
      const y0 = y + r() * h * 0.3;
      const y1 = y + h - r() * h * 0.3;
      out += `<path d="M${gx} ${y0} Q${gx + (r() - 0.5) * 6} ${(y0 + y1) / 2} ${gx} ${y1}" fill="none" stroke="#6b4423" stroke-width="1.3" stroke-opacity="0.55"/>`;
    } else {
      const gy = y + ((i + 0.5) / n) * h + (r() - 0.5) * 3;
      const x0 = x + r() * w * 0.3;
      const x1 = x + w - r() * w * 0.3;
      out += `<path d="M${x0} ${gy} Q${(x0 + x1) / 2} ${gy + (r() - 0.5) * 6} ${x1} ${gy}" fill="none" stroke="#6b4423" stroke-width="1.3" stroke-opacity="0.55"/>`;
    }
  }
  return out;
}

/** Reflet clair le long du bord éclairé */
const shine = (d: string, color = '#fff3dc', op = 0.55) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="2.5" stroke-opacity="${op}"/>`;

/** Chope vue de dessus */
const mug = (x: number, y: number) =>
  `<circle cx="${x}" cy="${y}" r="7" fill="url(#woodD)" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="4.2" fill="#e9d9a8" stroke-width="1.5"/><path d="M${x + 7} ${y - 3} h4 v6 h-4" fill="none" stroke-width="2.5"/>`;
/** Assiette */
const plate = (x: number, y: number, r = 9) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#linen)" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="${r * 0.6}" fill="none" stroke="#b9ad97" stroke-width="1.5"/>`;
/** Bougie allumée */
const candle = (x: number, y: number) =>
  `<circle cx="${x}" cy="${y}" r="9" fill="#f6c45a" fill-opacity="0.35" stroke="none"/><circle cx="${x}" cy="${y}" r="4.5" fill="#f3ead2" stroke-width="2"/><circle cx="${x}" cy="${y}" r="1.8" fill="#f8a531" stroke="none"/>`;

/** Planches d'un plateau rectangulaire */
function planks(x: number, y: number, w: number, h: number, n: number, vertical: boolean, seed: number): string {
  let out = '';
  for (let i = 1; i < n; i++) {
    out += vertical
      ? `<path d="M${x + (w * i) / n} ${y + 2} V${y + h - 2}" stroke="#6b4423" stroke-width="2"/>`
      : `<path d="M${x + 2} ${y + (h * i) / n} H${x + w - 2}" stroke="#6b4423" stroke-width="2"/>`;
  }
  return out + grain(x, y, w, h, seed, vertical);
}

interface Src {
  id: string;
  name: string;
  category: AssetDef['category'];
  tags: string[];
  w: number;
  h: number;
  blocksSight?: boolean;
  body: string;
}

function treeCanopy(cx: number, cy: number, R: number, seed: number, grad = 'leaf'): string {
  const r = rand(seed);
  const lobes = Math.max(11, Math.round(R / 5.5));
  let d = '';
  for (let i = 0; i <= lobes; i++) {
    const a = (i / lobes) * Math.PI * 2;
    const rr = R * (0.86 + r() * 0.14);
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    if (i === 0) d += `M${x.toFixed(1)} ${y.toFixed(1)}`;
    else {
      const am = a - Math.PI / lobes;
      const bulge = R * (1.08 + r() * 0.08);
      d += ` Q${(cx + Math.cos(am) * bulge).toFixed(1)} ${(cy + Math.sin(am) * bulge).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
    }
  }
  const cid = `cc${seed}`;
  let out = `<clipPath id="${cid}"><path d="${d} Z"/></clipPath>`;
  // grande ombre portée au sol
  out += `<circle cx="${cx + R * 0.26}" cy="${cy + R * 0.32}" r="${R * 0.9}" fill="#141226" fill-opacity="0.62" stroke="none" filter="url(#sh)"/>`;
  out += `<path d="${d} Z" fill="url(#${grad})" stroke="none"/>`;
  out += `<g clip-path="url(#${cid})">`;
  // ombre propre en bas à droite (la lumière vient du haut à gauche)
  out += `<circle cx="${cx + R * 0.55}" cy="${cy + R * 0.55}" r="${R * 0.95}" fill="#1f3a1a" fill-opacity="0.28" stroke="none"/>`;
  // hachures en petites boucles, plus serrées dans l'ombre
  for (let i = 0; i < Math.round(R * 0.9); i++) {
    const a = r() * Math.PI * 2;
    const dist = R * Math.sqrt(r()) * 0.95;
    const x = cx + Math.cos(a) * dist;
    const y = cy + Math.sin(a) * dist;
    const shadow = (x - cx + y - cy) / (R * 1.4); // -1 … 1
    if (r() > 0.35 + shadow * 0.55) continue;
    const s = R * (0.05 + r() * 0.04);
    out += `<path d="M${(x - s).toFixed(1)} ${y.toFixed(1)} a${s.toFixed(1)} ${(s * 0.8).toFixed(1)} 0 1 1 ${(s * 1.6).toFixed(1)} ${(s * 0.3).toFixed(1)}" fill="none" stroke="#2c4a1c" stroke-width="1.5" stroke-opacity="0.7"/>`;
  }
  // festons intérieurs : un second contour de bosses, côté ombre
  {
    const ri = R * 0.62;
    const n = Math.max(7, Math.round(ri / 6));
    let inner = '';
    for (let i = 0; i <= n; i++) {
      const a = Math.PI * -0.15 + (i / n) * Math.PI * 1.25;
      const x = cx + Math.cos(a) * ri;
      const y = cy + Math.sin(a) * ri;
      if (i === 0) inner += `M${x.toFixed(1)} ${y.toFixed(1)}`;
      else {
        const am = a - (Math.PI * 1.25) / n / 2;
        const bulge = ri * 1.09;
        inner += ` Q${(cx + Math.cos(am) * bulge).toFixed(1)} ${(cy + Math.sin(am) * bulge).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
      }
    }
    out += `<path d="${inner}" fill="none" stroke="#2c4a1c" stroke-width="1.8" stroke-opacity="0.6"/>`;
  }
  out += `</g>`;
  out += `<path d="${d} Z" fill="#000" stroke="none" filter="url(#wc)"/>`;
  out += `<path d="${d} Z" fill="none" stroke-width="${SW + 1}"/>`;
  // touffes de feuillage plus claires, et petites encoches d'encre
  for (let i = 0; i < 7; i++) {
    const a = r() * Math.PI * 2;
    const dist = R * (0.15 + r() * 0.5);
    const x = cx + Math.cos(a) * dist - R * 0.1;
    const y = cy + Math.sin(a) * dist - R * 0.1;
    const s = R * (0.16 + r() * 0.12);
    out += `<path d="M${x - s} ${y} q${s / 2} ${-s * 0.9} ${s} 0 q${s / 2} ${-s * 0.9} ${s} 0" fill="none" stroke="#3c5a24" stroke-width="2.2" stroke-opacity="0.75"/>`;
    out += `<circle cx="${x + s * 0.2}" cy="${y - s * 0.45}" r="${s * 0.55}" fill="#c9de7a" fill-opacity="0.35" stroke="none"/>`;
  }
  return out;
}

const SOURCES: Src[] = [
  // ─── Mobilier ───
  {
    id: 'table-ronde', name: 'Table ronde', category: 'mobilier', tags: ['table', 'taverne'], w: 2, h: 2,
    body: `<clipPath id="ct"><circle cx="100" cy="100" r="62"/></clipPath>
<circle cx="100" cy="100" r="62" fill="url(#wood)"/>
<g clip-path="url(#ct)">${planks(38, 38, 124, 124, 5, false, 11)}</g>
<circle cx="100" cy="100" r="62" fill="#000" stroke="none" filter="url(#wc)"/>
<circle cx="100" cy="100" r="62" fill="none" stroke-width="${SW + 1}"/>
<circle cx="100" cy="100" r="55" fill="none" stroke="#7a4d28" stroke-width="2" stroke-opacity="0.6"/>
${shine('M60 70 A55 55 0 0 1 120 46')}
${plate(78, 86)}<circle cx="78" cy="86" r="4" fill="#c98f4a" stroke-width="1.5"/>
${mug(124, 82)}${mug(112, 128)}${candle(92, 118)}`,
  },
  {
    id: 'table-longue', name: 'Table longue', category: 'mobilier', tags: ['table', 'taverne', 'banquet'], w: 3, h: 1,
    body: `<rect x="10" y="16" width="280" height="68" rx="5" fill="url(#wood)"/>
${planks(10, 16, 280, 68, 3, false, 12)}
<rect x="10" y="16" width="280" height="68" rx="5" fill="#000" stroke="none" filter="url(#wc)"/>
<rect x="10" y="16" width="280" height="68" rx="5" fill="none" stroke-width="${SW + 1}"/>
<path d="M22 16 V84 M278 16 V84" stroke="#6b4423" stroke-width="3"/>
${shine('M16 22 H284')}
${plate(60, 50)}${mug(92, 40)}${plate(150, 52)}${candle(185, 46)}${plate(232, 50)}${mug(262, 60)}`,
  },
  {
    id: 'table-carree', name: 'Table carrée', category: 'mobilier', tags: ['table', 'cuisine'], w: 1, h: 1,
    body: `<rect x="12" y="12" width="76" height="76" rx="4" fill="url(#wood)"/>
${planks(12, 12, 76, 76, 3, true, 13)}
<rect x="12" y="12" width="76" height="76" rx="4" fill="none" stroke-width="${SW + 0.5}"/>
${shine('M17 17 H82')}${mug(36, 40)}${candle(62, 64)}`,
  },
  {
    id: 'chaise', name: 'Chaise', category: 'mobilier', tags: ['chaise', 'siège'], w: 1, h: 1,
    body: `<rect x="26" y="32" width="48" height="44" rx="4" fill="url(#wood)"/>
${grain(26, 32, 48, 44, 21, true, 3)}
<rect x="26" y="32" width="48" height="44" rx="4" fill="none"/>
<rect x="22" y="18" width="56" height="16" rx="5" fill="url(#woodD)"/>
<path d="M36 20 V32 M50 20 V32 M64 20 V32" stroke="#3e2614" stroke-width="2"/>
${shine('M30 37 H70')}`,
  },
  {
    id: 'tabouret', name: 'Tabouret', category: 'mobilier', tags: ['tabouret', 'siège', 'taverne'], w: 1, h: 1,
    body: `<circle cx="50" cy="50" r="22" fill="url(#wood)"/>
<circle cx="50" cy="50" r="15" fill="none" stroke="#7a4d28" stroke-width="1.6" stroke-opacity="0.7"/>
<circle cx="50" cy="50" r="8" fill="none" stroke="#7a4d28" stroke-width="1.4" stroke-opacity="0.6"/>
<circle cx="50" cy="50" r="22" fill="none"/>${shine('M34 42 A18 18 0 0 1 50 30')}`,
  },
  {
    id: 'banc', name: 'Banc', category: 'mobilier', tags: ['banc', 'siège', 'taverne'], w: 2, h: 1,
    body: `<rect x="8" y="34" width="184" height="32" rx="4" fill="url(#wood)"/>
${planks(8, 34, 184, 32, 2, false, 14)}
<rect x="8" y="34" width="184" height="32" rx="4" fill="none"/>
<path d="M24 34 V66 M176 34 V66" stroke="#6b4423" stroke-width="3"/>${shine('M14 39 H186')}`,
  },
  {
    id: 'lit', name: 'Lit', category: 'mobilier', tags: ['lit', 'chambre'], w: 1, h: 2,
    body: `<rect x="8" y="8" width="84" height="184" rx="6" fill="url(#woodD)"/>
<rect x="8" y="8" width="84" height="20" rx="6" fill="url(#wood)"/>
<rect x="16" y="28" width="68" height="156" rx="4" fill="url(#linen)" stroke-width="3"/>
<path d="M22 46 q14 -10 28 0 q14 -10 28 0 l0 10 q-14 8 -28 0 q-14 8 -28 0 z" fill="#fffdf7" stroke-width="3"/>
<path d="M14 74 H86 V182 Q50 188 14 182 Z" fill="url(#cloth)" stroke-width="3.5"/>
<path d="M14 74 H86 V88 H14 Z" fill="#e9e2d0" stroke-width="3"/>
<path d="M28 100 Q36 130 30 170 M58 96 Q66 140 62 176" fill="none" stroke="#2f4a73" stroke-width="2" stroke-opacity="0.7"/>
<path d="M20 120 H80 M20 150 H80" stroke="#c9b27a" stroke-width="3" stroke-dasharray="6 5"/>
${shine('M14 14 H86', '#f2c896')}`,
  },
  {
    id: 'lit-double', name: 'Lit double', category: 'mobilier', tags: ['lit', 'chambre', 'auberge'], w: 2, h: 2,
    body: `<rect x="10" y="8" width="180" height="184" rx="6" fill="url(#woodD)"/>
<rect x="10" y="8" width="180" height="22" rx="6" fill="url(#wood)"/>
<rect x="18" y="30" width="164" height="154" rx="4" fill="url(#linen)" stroke-width="3"/>
<rect x="26" y="38" width="66" height="26" rx="10" fill="#fffdf7" stroke-width="3"/>
<rect x="108" y="38" width="66" height="26" rx="10" fill="#fffdf7" stroke-width="3"/>
<path d="M16 78 H184 V182 Q100 190 16 182 Z" fill="url(#red)" stroke-width="3.5"/>
<path d="M16 78 H184 V92 H16 Z" fill="#efe6d2" stroke-width="3"/>
<path d="M40 104 Q60 140 48 176 M120 100 Q140 130 150 178" fill="none" stroke="#6f2a22" stroke-width="2" stroke-opacity="0.6"/>
<path d="M24 130 H176" stroke="#e8c37a" stroke-width="4" stroke-dasharray="10 6"/>`,
  },
  {
    id: 'tonneau', name: 'Tonneau', category: 'mobilier', tags: ['tonneau', 'taverne', 'cave'], w: 1, h: 1,
    body: `<circle cx="50" cy="50" r="38" fill="url(#wood)" stroke-width="${SW + 0.5}"/>
${Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2;
      return `<path d="M${50 + Math.cos(a) * 30} ${50 + Math.sin(a) * 30} L${50 + Math.cos(a) * 38} ${50 + Math.sin(a) * 38}" stroke="#6b4423" stroke-width="2"/>`;
    }).join('')}
<circle cx="50" cy="50" r="34" fill="none" stroke="url(#metal)" stroke-width="4.5"/>
<circle cx="50" cy="50" r="34" fill="none" stroke-width="1.3"/>
<circle cx="50" cy="50" r="27" fill="url(#woodD)" stroke-width="3"/>
<path d="M25 44 H75 M24 56 H76" stroke="#3e2614" stroke-width="1.8"/>
<circle cx="62" cy="62" r="4" fill="#3e2614" stroke-width="1.5"/>
${shine('M28 32 A28 28 0 0 1 48 23', '#ffe2b8', 0.7)}`,
  },
  {
    id: 'caisse', name: 'Caisse', category: 'mobilier', tags: ['caisse', 'entrepôt'], w: 1, h: 1,
    body: `<rect x="14" y="14" width="72" height="72" rx="3" fill="url(#wood)"/>
${planks(14, 14, 72, 72, 4, false, 31)}
<path d="M22 22 L78 78" stroke="url(#woodD)" stroke-width="12"/><path d="M22 22 L78 78" stroke-width="1.5" stroke="#3e2614" stroke-opacity="0.6"/>
<rect x="14" y="14" width="72" height="72" rx="3" fill="none" stroke-width="${SW + 0.5}"/>
<rect x="19" y="19" width="62" height="62" fill="none" stroke="#5e3b1f" stroke-width="5"/>
${[22, 78].flatMap((x) => [22, 78].map((y) => `<circle cx="${x}" cy="${y}" r="2.2" fill="#3a3530" stroke="none"/>`)).join('')}
${shine('M18 17 H82', '#ffe2b8')}`,
  },
  {
    id: 'sacs', name: 'Sacs de grain', category: 'mobilier', tags: ['sac', 'grain', 'entrepôt', 'ferme'], w: 1, h: 1,
    body: `<path d="M18 30 Q14 14 34 16 Q50 12 52 30 Q56 52 36 54 Q16 54 18 30 Z" fill="url(#straw)"/>
<path d="M28 20 Q34 26 42 20" fill="none" stroke-width="2.5"/>
<path d="M44 52 Q40 36 62 36 Q84 34 84 56 Q86 82 62 84 Q40 84 44 52 Z" fill="url(#straw)"/>
<path d="M56 42 Q63 48 72 42" fill="none" stroke-width="2.5"/>
<path d="M50 64 Q62 70 78 62 M30 34 Q38 40 48 34" fill="none" stroke="#8a6d2a" stroke-width="1.6"/>
<circle cx="24" cy="70" r="2" fill="#e6cf86" stroke-width="1"/><circle cx="30" cy="76" r="2" fill="#e6cf86" stroke-width="1"/>`,
  },
  {
    id: 'coffre', name: 'Coffre', category: 'donjon', tags: ['coffre', 'trésor'], w: 1, h: 1,
    body: `<rect x="12" y="22" width="76" height="56" rx="6" fill="url(#wood)"/>
${planks(12, 22, 76, 56, 3, false, 41)}
<rect x="12" y="22" width="76" height="56" rx="6" fill="none" stroke-width="${SW + 0.5}"/>
<path d="M26 22 V78 M74 22 V78" stroke="url(#metal)" stroke-width="7"/><path d="M26 22 V78 M74 22 V78" stroke-width="1.2"/>
<path d="M12 22 H88 M12 78 H88" stroke="url(#metal)" stroke-width="4"/>
<rect x="41" y="40" width="18" height="18" rx="2" fill="#e0b040" stroke-width="3"/><path d="M50 46 V52" stroke-width="2.5"/>
${[30, 70].flatMap((y) => [26, 74].map((x) => `<circle cx="${x}" cy="${y}" r="1.8" fill="#3a3530" stroke="none"/>`)).join('')}
${shine('M18 26 H82', '#ffe2b8')}`,
  },
  {
    id: 'comptoir', name: 'Comptoir', category: 'mobilier', tags: ['comptoir', 'bar', 'taverne', 'boutique'], w: 3, h: 1,
    body: `<rect x="6" y="18" width="288" height="64" rx="4" fill="url(#woodD)"/>
<rect x="6" y="18" width="288" height="30" rx="4" fill="url(#wood)" stroke-width="3.5"/>
${grain(6, 18, 288, 30, 51, false, 3)}
<path d="M6 48 H294" stroke-width="3.5"/>
<path d="M60 52 V80 M120 52 V80 M180 52 V80 M240 52 V80" stroke="#3e2614" stroke-width="2.5"/>
<rect x="6" y="18" width="288" height="64" rx="4" fill="none" stroke-width="${SW + 0.5}"/>
${mug(40, 33)}${mug(70, 30)}${plate(150, 33, 8)}${candle(205, 32)}
<circle cx="258" cy="33" r="12" fill="url(#wood)" stroke-width="3"/><circle cx="258" cy="33" r="7" fill="url(#woodD)" stroke-width="2"/>
${shine('M12 22 H288', '#ffe2b8')}`,
  },
  {
    id: 'etagere', name: 'Étagère', category: 'mobilier', tags: ['étagère', 'bibliothèque', 'livres'], w: 2, h: 1,
    body: `<rect x="6" y="26" width="188" height="50" rx="3" fill="url(#woodD)" stroke-width="${SW + 0.5}"/>
<rect x="12" y="32" width="176" height="38" fill="#3e2614" stroke-width="2"/>
${(() => {
      const r = rand(61);
      const cols = ['#9c3d36', '#3e6a8c', '#5c7a3a', '#c9a24a', '#6e4b8a', '#b8643a'];
      let x = 14;
      let out = '';
      while (x < 182) {
        const w = 7 + r() * 8;
        if (r() < 0.12) {
          out += `<circle cx="${x + 6}" cy="51" r="6" fill="#d9cfbb" stroke-width="2"/>`;
          x += 14;
          continue;
        }
        const h = 26 + r() * 10;
        out += `<rect x="${x.toFixed(1)}" y="${(51 - h / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${cols[Math.floor(r() * cols.length)]}" stroke-width="1.8"/>`;
        out += `<path d="M${(x + 2).toFixed(1)} ${(51 - h / 2 + 3).toFixed(1)} V${(51 + h / 2 - 3).toFixed(1)}" stroke="#fff" stroke-opacity="0.3" stroke-width="1.5"/>`;
        x += w + 1;
      }
      return out;
    })()}
${shine('M10 29 H190', '#ffe2b8')}`,
  },
  {
    id: 'cheminee', name: 'Cheminée', category: 'mobilier', tags: ['cheminée', 'feu', 'taverne'], w: 2, h: 1,
    body: `<rect x="6" y="6" width="188" height="88" rx="4" fill="url(#stone)" stroke-width="${SW + 0.5}"/>
${(() => {
      const r = rand(71);
      let out = '';
      for (const [y, h] of [[6, 26], [32, 30], [62, 32]] as const) {
        let x = 6 + (y === 32 ? 18 : 0);
        out += `<path d="M6 ${y + h} H194" stroke-width="2"/>`;
        while (x < 194) {
          const w = 30 + r() * 20;
          out += `<path d="M${x.toFixed(1)} ${y} V${y + h}" stroke-width="2"/>`;
          out += `<rect x="${(x + 3).toFixed(1)}" y="${y + 3}" width="${Math.max(0, w - 6).toFixed(1)}" height="${h - 6}" fill="#fff" fill-opacity="${(r() * 0.12).toFixed(2)}" stroke="none"/>`;
          x += w;
        }
      }
      return out;
    })()}
<path d="M40 94 V44 Q100 30 160 44 V94 Z" fill="#2e2620" stroke-width="${SW}"/>
<path d="M50 94 V52 Q100 40 150 52 V94" fill="#000" fill-opacity="0.35" stroke="none"/>
<path d="M66 84 L132 70 M68 70 L134 86" stroke="url(#woodD)" stroke-width="9"/><path d="M66 84 L132 70 M68 70 L134 86" stroke-width="1.5"/>
<path d="M78 82 C76 64 88 60 90 50 C96 62 100 58 102 46 C108 58 116 62 118 76 C116 88 82 90 78 82 Z" fill="url(#fire)" stroke="#a8431a" stroke-width="2.5"/>
<path d="M92 80 C92 70 98 68 100 60 C104 70 108 72 106 80 Z" fill="#fff3b0" stroke="none"/>`,
  },
  {
    id: 'tapis', name: 'Tapis', category: 'mobilier', tags: ['tapis', 'décor'], w: 2, h: 3,
    body: `<rect x="22" y="22" width="156" height="256" rx="3" fill="url(#red)" stroke-width="${SW - 0.5}"/>
<rect x="22" y="22" width="156" height="256" rx="3" fill="#000" stroke="none" filter="url(#wc)"/>
<rect x="34" y="34" width="132" height="232" fill="none" stroke="#efd9a6" stroke-width="6"/>
<rect x="44" y="44" width="112" height="212" fill="none" stroke="#5b2620" stroke-width="2"/>
<path d="M100 74 L140 150 L100 226 L60 150 Z" fill="#efd9a6" stroke="#5b2620" stroke-width="3"/>
<path d="M100 104 L124 150 L100 196 L76 150 Z" fill="#3e5d8c" stroke="#5b2620" stroke-width="2.5"/>
<circle cx="100" cy="150" r="9" fill="#efd9a6" stroke="#5b2620" stroke-width="2"/>
${[56, 144].flatMap((x) => [62, 238].map((y) => `<path d="M${x - 8} ${y} L${x} ${y - 8} L${x + 8} ${y} L${x} ${y + 8} Z" fill="#efd9a6" stroke="#5b2620" stroke-width="2"/>`)).join('')}
${Array.from({ length: 14 }, (_, i) => `<path d="M${28 + i * 11} 22 V12 M${28 + i * 11} 278 V288" stroke="#d9c08a" stroke-width="2.5"/>`).join('')}`,
  },
  {
    id: 'chaudron', name: 'Chaudron', category: 'mobilier', tags: ['chaudron', 'cuisine', 'sorcière'], w: 1, h: 1,
    body: `<circle cx="50" cy="52" r="34" fill="#3a3632" stroke-width="${SW + 0.5}"/>
<circle cx="50" cy="52" r="27" fill="#5e8f3a" stroke-width="3"/>
<circle cx="42" cy="46" r="5" fill="#a6cf6a" stroke-width="1.5"/><circle cx="58" cy="58" r="3.5" fill="#a6cf6a" stroke-width="1.5"/><circle cx="56" cy="42" r="2.5" fill="#a6cf6a" stroke-width="1.2"/>
<path d="M18 40 Q50 4 82 40" fill="none" stroke-width="3"/>
${shine('M26 36 A30 30 0 0 1 46 22', '#d8d3ca', 0.6)}`,
  },
  // ─── Paysage ───
  {
    id: 'arbre', name: 'Arbre', category: 'paysage', tags: ['arbre', 'forêt', 'végétation'], w: 3, h: 3, blocksSight: true,
    body: treeCanopy(150, 150, 118, 7),
  },
  {
    id: 'sapin', name: 'Sapin', category: 'paysage', tags: ['sapin', 'conifère', 'forêt', 'neige'], w: 2, h: 2, blocksSight: true,
    body: `${(() => {
      let out = '';
      for (const [R, col] of [[78, '#3f6128'], [58, '#4f7330'], [36, '#6a8f3c']] as const) {
        let d = '';
        const n = 9;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 - Math.PI / 2;
          const b = a + Math.PI / n;
          d += `${i ? 'L' : 'M'}${(100 + Math.cos(a) * R).toFixed(1)} ${(100 + Math.sin(a) * R).toFixed(1)} L${(100 + Math.cos(b) * R * 0.62).toFixed(1)} ${(100 + Math.sin(b) * R * 0.62).toFixed(1)} `;
        }
        out += `<path d="${d}Z" fill="${col}" stroke-width="${SW}"/>`;
      }
      return out;
    })()}<circle cx="100" cy="100" r="7" fill="#5e3b1f" stroke-width="2.5"/>`,
  },
  {
    id: 'buisson', name: 'Buisson', category: 'paysage', tags: ['buisson', 'végétation'], w: 1, h: 1,
    body: treeCanopy(50, 50, 36, 17, 'leafD') + `<circle cx="40" cy="58" r="3" fill="#c0453a" stroke-width="1.2"/><circle cx="62" cy="40" r="3" fill="#c0453a" stroke-width="1.2"/><circle cx="58" cy="64" r="2.6" fill="#c0453a" stroke-width="1.2"/>`,
  },
  {
    id: 'rocher', name: 'Rocher', category: 'paysage', tags: ['rocher', 'pierre'], w: 2, h: 2, blocksSight: true,
    body: `<ellipse cx="108" cy="112" rx="80" ry="74" fill="#141226" fill-opacity="0.55" stroke="none" filter="url(#sh)"/>
<path d="M36 64 L76 26 L136 28 L176 66 L172 136 L124 176 L58 170 L22 122 Z" fill="url(#stoneD)" stroke-width="${SW + 1}"/>
<path d="M36 64 L76 26 L136 28 L176 66 L172 136 L124 176 L58 170 L22 122 Z" fill="#000" stroke="none" filter="url(#wc)"/>
<path d="M76 26 L96 82 L36 64 Z" fill="#c3c9d3" stroke-width="3"/>
<path d="M96 82 L136 28 L176 66 Z" fill="#a9b0bc" stroke-width="3"/>
<path d="M96 82 L176 66 L172 136 L132 128 Z" fill="#8a91a0" stroke-width="3"/>
<path d="M96 82 L132 128 L124 176 L58 170 Z" fill="#737a88" stroke-width="3"/>
<path d="M96 82 L58 170 L22 122 L36 64 Z" fill="#9aa1ae" stroke-width="3"/>
<path d="M48 62 L76 34 L120 34" fill="none" stroke="#eef2f6" stroke-width="3" stroke-opacity="0.8"/>
<clipPath id="rk1"><path d="M96 82 L132 128 L124 176 L58 170 Z"/></clipPath>
<g clip-path="url(#rk1)" stroke-width="1.4" stroke-opacity="0.55">${Array.from({ length: 12 }, (_, i) => `<path d="M${50 + i * 9} 190 L${90 + i * 9} 80"/>`).join('')}</g>
<clipPath id="rk2"><path d="M96 82 L176 66 L172 136 L132 128 Z"/></clipPath>
<g clip-path="url(#rk2)" stroke-width="1.2" stroke-opacity="0.4">${Array.from({ length: 10 }, (_, i) => `<path d="M${100 + i * 9} 150 L${130 + i * 9} 60"/>`).join('')}</g>
<path d="M120 120 l14 10 M70 120 l-8 14 M150 90 l10 -4" stroke-width="2"/>
<path d="M40 150 q8 -6 14 2 M150 150 q6 -8 14 -2" fill="none" stroke="#6e8f3c" stroke-width="4"/>`,
  },
  {
    id: 'souche', name: 'Souche', category: 'paysage', tags: ['souche', 'bois', 'forêt'], w: 1, h: 1,
    body: `<path d="M50 14 C66 12 72 22 84 26 C82 38 92 48 84 60 C88 74 72 84 60 84 C50 94 34 88 28 80 C14 76 10 60 16 50 C8 38 20 28 30 24 C34 16 42 14 50 14 Z" fill="url(#woodD)" stroke-width="${SW}"/>
<circle cx="50" cy="50" r="25" fill="#ddb983" stroke-width="3.5"/>
<circle cx="50" cy="50" r="18" fill="none" stroke="#a9794a" stroke-width="1.6"/>
<circle cx="50" cy="50" r="11" fill="none" stroke="#a9794a" stroke-width="1.5"/>
<circle cx="50" cy="50" r="4" fill="#a9794a" stroke="none"/>
<path d="M50 50 L66 36" stroke="#6b4423" stroke-width="1.8"/>`,
  },
  // ─── Bâtiments, ponts ───
  {
    id: 'puits', name: 'Puits', category: 'batiments', tags: ['puits', 'village', 'eau'], w: 2, h: 2,
    body: `<circle cx="100" cy="100" r="70" fill="url(#stone)" stroke-width="${SW + 1}"/>
${Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI * 2;
      return `<path d="M${100 + Math.cos(a) * 46} ${100 + Math.sin(a) * 46} L${100 + Math.cos(a) * 70} ${100 + Math.sin(a) * 70}" stroke-width="2.5"/>`;
    }).join('')}
<circle cx="100" cy="100" r="58" fill="none" stroke-width="2"/>
<circle cx="100" cy="100" r="46" fill="url(#water)" stroke-width="${SW}"/>
<path d="M78 92 q8 -4 16 0 M104 116 q8 -4 16 0" fill="none" stroke="#bfe0f2" stroke-width="2"/>
<rect x="20" y="90" width="160" height="20" rx="3" fill="url(#woodD)" stroke-width="3.5"/>
<rect x="14" y="84" width="16" height="32" rx="2" fill="url(#wood)" stroke-width="3"/><rect x="170" y="84" width="16" height="32" rx="2" fill="url(#wood)" stroke-width="3"/>
<circle cx="128" cy="100" r="11" fill="url(#wood)" stroke-width="3"/><circle cx="128" cy="100" r="7" fill="none" stroke="url(#metal)" stroke-width="2.5"/>`,
  },
  {
    id: 'pont-bois', name: 'Pont en bois', category: 'ponts', tags: ['pont', 'bois', 'rivière'], w: 2, h: 4,
    body: `<rect x="24" y="8" width="152" height="384" fill="#3e2614" stroke-width="${SW}"/>
${(() => {
      const r = rand(81);
      let out = '';
      for (let y = 10; y < 388; y += 25) {
        const o = (r() - 0.5) * 8;
        out += `<rect x="${(26 + o).toFixed(1)}" y="${y}" width="148" height="21" rx="2" fill="url(#wood)" stroke-width="2.5"/>`;
        out += grain(28 + o, y, 140, 21, y, false, 2);
        out += `<circle cx="${(36 + o).toFixed(1)}" cy="${y + 10.5}" r="1.8" fill="#3a3530" stroke="none"/><circle cx="${(164 + o).toFixed(1)}" cy="${y + 10.5}" r="1.8" fill="#3a3530" stroke="none"/>`;
      }
      return out;
    })()}
<rect x="14" y="4" width="16" height="392" rx="3" fill="url(#woodD)" stroke-width="3.5"/>
<rect x="170" y="4" width="16" height="392" rx="3" fill="url(#woodD)" stroke-width="3.5"/>
${[4, 130, 266, 380].flatMap((y) => [10, 166].map((x) => `<rect x="${x}" y="${y}" width="24" height="18" rx="3" fill="#5e3d22" stroke-width="3"/>`)).join('')}`,
  },
  // ─── Donjon ───
  {
    id: 'escalier', name: 'Escalier', category: 'donjon', tags: ['escalier', 'marches'], w: 2, h: 2,
    body: `<rect x="14" y="14" width="172" height="172" fill="#2e2a30" stroke-width="${SW + 0.5}"/>
${Array.from({ length: 7 }, (_, i) => {
      const y = 14 + i * 24.5;
      const c = 196 - i * 17;
      return `<rect x="14" y="${y}" width="172" height="24.5" fill="rgb(${c},${c - 6},${c - 12})" stroke-width="2.5"/><path d="M18 ${y + 3} H182" stroke="#fff" stroke-opacity="${(0.45 - i * 0.05).toFixed(2)}" stroke-width="2"/>`;
    }).join('')}
<path d="M14 14 V186 M186 14 V186" stroke-width="${SW + 2}"/>
<path d="M100 40 V160 M86 146 L100 162 L114 146" fill="none" stroke="#e0a458" stroke-width="3" stroke-opacity="0.0"/>`,
  },
  {
    id: 'statue', name: 'Statue', category: 'donjon', tags: ['statue', 'temple'], w: 1, h: 1, blocksSight: true,
    body: `<rect x="10" y="10" width="80" height="80" rx="3" fill="url(#stoneD)" stroke-width="${SW}"/>
<rect x="18" y="18" width="64" height="64" fill="url(#stone)" stroke-width="2.5"/>
<path d="M28 60 Q50 44 72 60 Q72 74 50 76 Q28 74 28 60 Z" fill="#d9d4cb" stroke-width="3"/>
<circle cx="50" cy="46" r="13" fill="#e8e4dc" stroke-width="3"/>
<path d="M42 40 q8 -6 16 0" fill="none" stroke="#9a948a" stroke-width="2"/>
<path d="M26 56 L18 40 M74 56 L84 38" stroke="#c7c1b6" stroke-width="7"/><path d="M26 56 L18 40 M74 56 L84 38" stroke-width="1.5"/>`,
  },
  {
    id: 'autel', name: 'Autel', category: 'donjon', tags: ['autel', 'temple', 'rituel'], w: 2, h: 1,
    body: `<rect x="10" y="16" width="180" height="68" rx="4" fill="url(#stone)" stroke-width="${SW + 0.5}"/>
<path d="M10 40 H190 M70 16 V40 M130 16 V40 M40 40 V84 M100 40 V84 M160 40 V84" stroke-width="2"/>
<path d="M60 16 H140 V84 H60 Z" fill="url(#red)" stroke-width="3"/>
<path d="M60 74 H140" stroke="#efd9a6" stroke-width="3"/>
<path d="M92 34 H108 M100 26 V54" stroke="#e0b040" stroke-width="5"/><path d="M92 34 H108 M100 26 V54" stroke-width="1.2"/>
${candle(28, 30)}${candle(172, 30)}${candle(30, 66)}${candle(170, 66)}`,
  },
  // ─── Lumières ───
  {
    id: 'torche', name: 'Torche murale', category: 'lumieres', tags: ['torche', 'lumière'], w: 1, h: 1,
    body: `<circle cx="50" cy="40" r="26" fill="#f6c45a" fill-opacity="0.25" stroke="none"/>
<rect x="43" y="46" width="14" height="40" rx="4" fill="url(#woodD)" stroke-width="3.5"/>
<rect x="40" y="46" width="20" height="8" rx="2" fill="url(#metal)" stroke-width="2.5"/>
<path d="M50 12 C64 26 66 40 50 50 C34 40 36 26 50 12 Z" fill="url(#fire)" stroke="#a8431a" stroke-width="3"/>
<path d="M50 28 C56 34 56 42 50 46 C44 42 44 34 50 28 Z" fill="#fff3b0" stroke="none"/>`,
  },
  {
    id: 'brasero', name: 'Brasero', category: 'lumieres', tags: ['brasero', 'feu', 'lumière', 'temple'], w: 1, h: 1,
    body: `<circle cx="50" cy="50" r="36" fill="url(#metal)" stroke-width="${SW + 0.5}"/>
<circle cx="50" cy="50" r="27" fill="#3a3632" stroke-width="3"/>
<circle cx="50" cy="50" r="22" fill="url(#fire)" stroke="#a8431a" stroke-width="2.5"/>
<circle cx="44" cy="46" r="5" fill="#fff3b0" stroke="none"/><circle cx="56" cy="56" r="3.5" fill="#fff3b0" stroke="none"/>
${[0, 1, 2].map((i) => { const a = (i / 3) * Math.PI * 2 - Math.PI / 2; return `<circle cx="${50 + Math.cos(a) * 36}" cy="${50 + Math.sin(a) * 36}" r="5" fill="#5e5952" stroke-width="2.5"/>`; }).join('')}`,
  },
  {
    id: 'feu-camp', name: 'Feu de camp', category: 'lumieres', tags: ['feu', 'camp', 'lumière'], w: 1, h: 1,
    body: `<circle cx="50" cy="50" r="28" fill="#2e2620" fill-opacity="0.6" stroke="none"/>
${Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * Math.PI * 2;
      const r = 7 + (i % 3) * 1.5;
      return `<circle cx="${(50 + Math.cos(a) * 34).toFixed(1)}" cy="${(50 + Math.sin(a) * 34).toFixed(1)}" r="${r}" fill="url(#stone)" stroke-width="2.5"/>`;
    }).join('')}
<path d="M30 66 L70 36 M30 36 L70 66 M50 28 V72" stroke="url(#woodD)" stroke-width="9"/><path d="M30 66 L70 36 M30 36 L70 66 M50 28 V72" stroke-width="1.5"/>
<path d="M50 24 C66 36 68 54 50 64 C32 54 34 36 50 24 Z" fill="url(#fire)" stroke="#a8431a" stroke-width="3"/>
<path d="M50 40 C56 46 56 54 50 58 C44 54 44 46 50 40 Z" fill="#fff3b0" stroke="none"/>`,
  },
  {
    id: 'chandelier', name: 'Chandelier', category: 'lumieres', tags: ['bougie', 'chandelier', 'lumière'], w: 1, h: 1,
    body: `<circle cx="50" cy="50" r="30" fill="none" stroke="url(#metal)" stroke-width="6"/><circle cx="50" cy="50" r="30" fill="none" stroke-width="1.5"/>
<path d="M50 20 V80 M20 50 H80" stroke="url(#metal)" stroke-width="4"/>
${candle(50, 20)}${candle(50, 80)}${candle(20, 50)}${candle(80, 50)}${candle(50, 50)}`,
  },
];

void wash;

export const BUILTIN_ASSETS: AssetDef[] = SOURCES.map((s) => ({
  id: s.id,
  name: s.name,
  category: s.category,
  tags: s.tags,
  footprint: { w: s.w, h: s.h },
  blocksSight: s.blocksSight,
  builtin: true,
  url: svg(s.w, s.h, s.body),
}));

export const TERRAIN_TEXTURES: TerrainTextureDef[] = [
  { id: 'grass', name: 'Herbe', color: '#8fae4f' },
  { id: 'dirt', name: 'Terre', color: '#b89a72' },
  { id: 'stone', name: 'Dalles', color: '#a39e96' },
  { id: 'cobble', name: 'Pavés', color: '#9d9386' },
  { id: 'flagstone', name: 'Pierres plates', color: '#b2a99c' },
  { id: 'planks', name: 'Plancher', color: '#a8794a' },
  { id: 'sand', name: 'Sable', color: '#dcc690' },
  { id: 'water', name: 'Eau', color: '#5d8fb0' },
  { id: 'snow', name: 'Neige', color: '#eef2f5' },
  { id: 'cave', name: 'Roche de grotte', color: '#6b6560' },
];

export const CATEGORY_LABELS: Record<AssetDef['category'], string> = {
  mobilier: 'Mobilier',
  paysage: 'Paysage',
  ponts: 'Ponts',
  routes: 'Routes',
  batiments: 'Bâtiments',
  donjon: 'Donjon',
  lumieres: 'Lumières',
  perso: 'Mes assets',
};
