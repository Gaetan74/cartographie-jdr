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
<linearGradient id="iron" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6d6873"/><stop offset="1" stop-color="#2f2c33"/></linearGradient>
<linearGradient id="brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1d58a"/><stop offset="1" stop-color="#a5772c"/></linearGradient>
<radialGradient id="paper" cx="0.4" cy="0.38" r="0.7"><stop offset="0" stop-color="#ffd59a"/><stop offset="0.5" stop-color="#ee7a4e"/><stop offset="1" stop-color="#b23a2a"/></radialGradient>
<radialGradient id="paperY" cx="0.4" cy="0.38" r="0.7"><stop offset="0" stop-color="#fff2b8"/><stop offset="0.55" stop-color="#f2c14c"/><stop offset="1" stop-color="#c0862a"/></radialGradient>
<radialGradient id="paperB" cx="0.4" cy="0.38" r="0.7"><stop offset="0" stop-color="#e6f6ff"/><stop offset="0.55" stop-color="#7fb7d9"/><stop offset="1" stop-color="#3d6f99"/></radialGradient>
<linearGradient id="crystal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e8fdff"/><stop offset="0.5" stop-color="#6cc6ee"/><stop offset="1" stop-color="#2a6aa8"/></linearGradient>
<radialGradient id="orb" cx="0.4" cy="0.38" r="0.7"><stop offset="0" stop-color="#ffffff"/><stop offset="0.35" stop-color="#d9bcff"/><stop offset="1" stop-color="#6a3fb5"/></radialGradient>
<radialGradient id="mush" cx="0.4" cy="0.38" r="0.7"><stop offset="0" stop-color="#e2fff2"/><stop offset="0.5" stop-color="#6fe3c0"/><stop offset="1" stop-color="#2a8f83"/></radialGradient>
<radialGradient id="haloY"><stop offset="0" stop-color="#ffd977" stop-opacity="0.55"/><stop offset="0.5" stop-color="#ffc35a" stop-opacity="0.22"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>
<radialGradient id="haloR"><stop offset="0" stop-color="#ffb27a" stop-opacity="0.55"/><stop offset="0.5" stop-color="#ff8a5c" stop-opacity="0.22"/><stop offset="1" stop-color="#ff6a4a" stop-opacity="0"/></radialGradient>
<radialGradient id="haloB"><stop offset="0" stop-color="#bff0ff" stop-opacity="0.6"/><stop offset="0.5" stop-color="#7fd8ff" stop-opacity="0.25"/><stop offset="1" stop-color="#4fb3e8" stop-opacity="0"/></radialGradient>
<radialGradient id="haloV"><stop offset="0" stop-color="#e6d4ff" stop-opacity="0.6"/><stop offset="0.5" stop-color="#c69bff" stop-opacity="0.25"/><stop offset="1" stop-color="#9a6aff" stop-opacity="0"/></radialGradient>
<radialGradient id="haloG"><stop offset="0" stop-color="#c8ffe8" stop-opacity="0.6"/><stop offset="0.5" stop-color="#7dffc8" stop-opacity="0.25"/><stop offset="1" stop-color="#3fdca8" stop-opacity="0"/></radialGradient>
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

// ─── Objets lumineux ───
/** Halo de lumière doux, peint sous l'objet */
const halo = (x: number, y: number, r: number, id = 'haloY') => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})" stroke="none"/>`;
/** Octogone (verre de réverbère, socle…) */
function oct(cx: number, cy: number, r: number, fill: string, sw: number): string {
  const pts = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    return `${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
  }).join(' ');
  return `<polygon points="${pts}" fill="${fill}" stroke-width="${sw}"/>`;
}
/** Tête de lanterne vue de dessus : verre allumé et toit de fer */
const lampHead = (x: number, y: number, r: number) =>
  `${oct(x, y, r, 'url(#fire)', 3)}${oct(x, y, r * 0.62, 'url(#iron)', 2.5)}<circle cx="${x}" cy="${y}" r="${(r * 0.22).toFixed(1)}" fill="url(#brass)" stroke-width="1.5"/>`;
/** Petite flamme en goutte */
const flame = (x: number, y: number, s: number) =>
  `<path d="M${x} ${y - s} C${x + s * 0.8} ${y - s * 0.2} ${x + s * 0.6} ${y + s * 0.7} ${x} ${y + s * 0.7} C${x - s * 0.6} ${y + s * 0.7} ${x - s * 0.8} ${y - s * 0.2} ${x} ${y - s} Z" fill="url(#fire)" stroke="#a8431a" stroke-width="1.6"/><circle cx="${x}" cy="${y + s * 0.25}" r="${(s * 0.28).toFixed(1)}" fill="#fff3b0" stroke="none"/>`;
/** Lanterne de papier ronde (guirlandes) */
const paperLantern = (x: number, y: number, r: number, grad: string) =>
  `<path d="M${x} ${y - r - 8} V${y - r}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${grad})" stroke-width="2.8"/><path d="M${x} ${y - r} C${x - r * 0.5} ${y - r * 0.4} ${x - r * 0.5} ${y + r * 0.4} ${x} ${y + r} M${x} ${y - r} C${x + r * 0.5} ${y - r * 0.4} ${x + r * 0.5} ${y + r * 0.4} ${x} ${y + r}" fill="none" stroke-width="1.3" stroke-opacity="0.8"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.3}" r="${(r * 0.32).toFixed(1)}" fill="#fff3c4" fill-opacity="0.6" stroke="none"/>`;
/** Prisme de cristal vu de dessus, à facettes */
function crystal(x: number, y: number, angleDeg: number, len: number, w: number): string {
  return `<g transform="translate(${x} ${y}) rotate(${angleDeg})"><path d="M0 ${-w} L${len * 0.75} ${-w * 0.8} L${len} 0 L${len * 0.75} ${w * 0.8} L0 ${w} Z" fill="url(#crystal)" stroke="#1d4a74" stroke-width="2.5"/><path d="M0 0 L${len} 0 M${len * 0.75} ${-w * 0.8} L${len * 0.6} 0 L${len * 0.75} ${w * 0.8}" fill="none" stroke="#e9fbff" stroke-width="1.3" stroke-opacity="0.85"/></g>`;
}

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

// ─── Symboles de carte de région (vus de côté, comme sur les cartes anciennes) ───

/** Montagne : versant éclairé à gauche, versant à l'ombre hachuré à droite */
function mountain(seed: number, o: { snow?: number; sharp?: boolean; twin?: boolean } = {}): string {
  const r = rand(seed);
  const base = 172;
  const peaks = o.twin
    ? [{ x: 74 + r() * 8, y: 40 + r() * 10, l: 14, rr: 122 }, { x: 128 + r() * 8, y: 62 + r() * 10, l: 70, rr: 188 }]
    : [{ x: 92 + r() * 16, y: (o.sharp ? 18 : 30) + r() * 10, l: 12, rr: 188 }];
  let out = `<ellipse cx="104" cy="${base}" rx="92" ry="12" fill="#141226" fill-opacity="0.32" stroke="none" filter="url(#sh)"/>`;
  // du plus lointain au plus proche : le second pic passe devant
  for (const pk of peaks) {
    const jag = (x0: number, y0: number, x1: number, y1: number, n: number) => {
      let d = '';
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        const j = i < n ? (r() - 0.5) * 10 : 0;
        d += ` L${(x0 + (x1 - x0) * t + j * 0.4).toFixed(1)} ${(y0 + (y1 - y0) * t + j).toFixed(1)}`;
      }
      return d;
    };
    const left = `M${pk.l} ${base}${jag(pk.l, base, pk.x, pk.y, 4)}`;
    const right = jag(pk.x, pk.y, pk.rr, base, 4);
    const ridgeX = pk.x + (pk.rr - pk.x) * 0.18;
    const ridge = `M${pk.x.toFixed(1)} ${pk.y.toFixed(1)} L${(pk.x + 4).toFixed(1)} ${(pk.y + 40).toFixed(1)} L${ridgeX.toFixed(1)} ${(base - 50).toFixed(1)} L${(ridgeX + 6).toFixed(1)} ${base}`;
    out += `<path d="${left}${right} Z" fill="#e4d6b6" stroke="none"/>`;
    // versant à l'ombre
    out += `<path d="${ridge} L${pk.rr} ${base}${jag(pk.rr, base, pk.x, pk.y, 1).replace(/^ L/, ' L')} Z" fill="#a8988c" stroke="none"/>`;
    // hachures de l'ombre, parallèles à la pente
    for (let i = 0; i < 9; i++) {
      const t = (i + 1) / 10;
      const x0 = pk.x + (pk.rr - pk.x) * t * 0.92;
      const y0 = pk.y + (base - pk.y) * t * 0.92;
      out += `<path d="M${(x0 - 4).toFixed(1)} ${(y0 + 4).toFixed(1)} l${(-10 - r() * 8).toFixed(1)} ${(14 + r() * 10).toFixed(1)}" stroke-width="1.8" stroke-opacity="0.75"/>`;
    }
    if (o.snow) {
      const s = o.snow;
      const sl = { x: pk.x + (pk.l - pk.x) * s, y: pk.y + (base - pk.y) * s };
      const sr = { x: pk.x + (pk.rr - pk.x) * s, y: pk.y + (base - pk.y) * s };
      out += `<path d="M${pk.x.toFixed(1)} ${pk.y.toFixed(1)} L${sl.x.toFixed(1)} ${sl.y.toFixed(1)} l8 -6 l6 8 l8 -10 l6 6 L${(pk.x + 4).toFixed(1)} ${(sl.y - 2).toFixed(1)} l8 8 l6 -6 L${sr.x.toFixed(1)} ${sr.y.toFixed(1)} Z" fill="#f7f9fb" stroke-width="2.5"/>`;
    }
    out += `<path d="${left}${right}" fill="none" stroke-width="${SW}"/>`;
    out += `<path d="${ridge}" fill="none" stroke-width="2.5"/>`;
    // petits ressauts sur le versant éclairé
    out += `<path d="M${(pk.l + (pk.x - pk.l) * 0.5).toFixed(1)} ${(base - (base - pk.y) * 0.45).toFixed(1)} l10 6 M${(pk.l + (pk.x - pk.l) * 0.7).toFixed(1)} ${(base - (base - pk.y) * 0.7).toFixed(1)} l8 5" stroke-width="1.8" stroke-opacity="0.7"/>`;
  }
  return out;
}

/** Colline arrondie, herbeuse, hachurée côté ombre */
function hill(seed: number): string {
  const r = rand(seed);
  const top = 22 + r() * 14;
  const cx = 92 + r() * 16;
  let out = `<ellipse cx="104" cy="86" rx="90" ry="9" fill="#141226" fill-opacity="0.3" stroke="none" filter="url(#sh)"/>`;
  out += `<path d="M10 86 C30 ${top + 20} ${cx - 40} ${top} ${cx} ${top} C${cx + 44} ${top} 170 ${top + 26} 190 86 Z" fill="#b9c77e" stroke="none"/>`;
  out += `<path d="M${cx + 6} ${top + 2} C${cx + 46} ${top + 4} 170 ${top + 28} 190 86 L${cx + 24} 86 C${cx + 30} 60 ${cx + 22} ${top + 20} ${cx + 6} ${top + 2} Z" fill="#8ea25a" stroke="none"/>`;
  for (let i = 0; i < 7; i++) {
    const t = (i + 1) / 8;
    const x = cx + 14 + (176 - cx) * t;
    const y = top + 6 + (80 - top) * t * t;
    out += `<path d="M${x.toFixed(1)} ${y.toFixed(1)} l-8 ${(8 + r() * 6).toFixed(1)}" stroke-width="1.8" stroke-opacity="0.7"/>`;
  }
  out += `<path d="M10 86 C30 ${top + 20} ${cx - 40} ${top} ${cx} ${top} C${cx + 44} ${top} 170 ${top + 26} 190 86" fill="none" stroke-width="${SW}"/>`;
  out += `<path d="M${cx - 30} ${top + 18} q6 -4 12 0 M${cx - 56} ${top + 34} q5 -3 10 0" fill="none" stroke-width="1.8" stroke-opacity="0.7"/>`;
  return out;
}

/** Petit arbre feuillu (une case) : houppier rond sur un tronc */
function smallTree(seed: number): string {
  const r = rand(seed);
  const cx = 48 + r() * 6;
  const cy = 38 + r() * 6;
  const R = 24 + r() * 6;
  let d = '';
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = R * (0.88 + r() * 0.14);
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr * 0.92;
    if (!i) d = `M${x.toFixed(1)} ${y.toFixed(1)}`;
    else {
      const am = a - Math.PI / n;
      d += ` Q${(cx + Math.cos(am) * R * 1.18).toFixed(1)} ${(cy + Math.sin(am) * R * 1.1).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
    }
  }
  const cid = `st${seed}`;
  return `<ellipse cx="${cx + 6}" cy="88" rx="${R * 0.8}" ry="7" fill="#141226" fill-opacity="0.35" stroke="none" filter="url(#sh)"/>
<path d="M${cx - 3} ${cy + R * 0.6} L${cx - 4} 88 L${cx + 5} 88 L${cx + 3} ${cy + R * 0.6} Z" fill="#7a5a36" stroke-width="3"/>
<clipPath id="${cid}"><path d="${d} Z"/></clipPath>
<path d="${d} Z" fill="url(#leaf)" stroke="none"/>
<g clip-path="url(#${cid})"><circle cx="${cx + R * 0.6}" cy="${cy + R * 0.6}" r="${R}" fill="#2f4a1f" fill-opacity="0.35" stroke="none"/>
${Array.from({ length: 5 }, (_, i) => `<path d="M${(cx + R * 0.1 + i * 4).toFixed(1)} ${(cy + R * 0.2 + i * 3).toFixed(1)} l6 6" stroke-width="1.6" stroke-opacity="0.6"/>`).join('')}</g>
<path d="${d} Z" fill="none" stroke-width="3.5"/>`;
}

/** Petit conifère : étages triangulaires */
function smallPine(seed: number): string {
  const r = rand(seed);
  const cx = 50 + (r() - 0.5) * 6;
  const top = 10 + r() * 8;
  let out = `<ellipse cx="${cx + 6}" cy="88" rx="18" ry="6" fill="#141226" fill-opacity="0.35" stroke="none" filter="url(#sh)"/>`;
  out += `<rect x="${cx - 3}" y="76" width="6" height="12" fill="#6b4a2a" stroke-width="2.5"/>`;
  const tiers = 3;
  for (let i = 0; i < tiers; i++) {
    const y0 = top + i * 18;
    const y1 = y0 + 34;
    const half = 12 + i * 7;
    out += `<path d="M${cx} ${y0} L${cx + half} ${y1} Q${cx} ${y1 - 5} ${cx - half} ${y1} Z" fill="${i % 2 ? '#3f6a3a' : '#4f7d45'}" stroke-width="3"/>`;
    out += `<path d="M${cx} ${y0 + 4} L${cx + half * 0.8} ${y1 - 2} Q${cx + 4} ${y1 - 4} ${cx} ${y0 + 4} Z" fill="#203a1c" fill-opacity="0.35" stroke="none"/>`;
  }
  return out;
}

/** Petite maison vue de face, toit rouge, pour villes et villages */
function house(x: number, y: number, k = 1): string {
  const w = 22 * k;
  const h = 14 * k;
  return `<rect x="${(x - w / 2).toFixed(1)}" y="${(y - h / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="#efe4cc" stroke-width="2.5"/>
<path d="M${(x - w / 2 - 3 * k).toFixed(1)} ${(y - h / 2).toFixed(1)} L${x.toFixed(1)} ${(y - h / 2 - 12 * k).toFixed(1)} L${(x + w / 2 + 3 * k).toFixed(1)} ${(y - h / 2).toFixed(1)} Z" fill="#b5523f" stroke-width="2.5"/>
<rect x="${(x - 3 * k).toFixed(1)}" y="${(y - 1 * k).toFixed(1)}" width="${(6 * k).toFixed(1)}" height="${(8 * k).toFixed(1)}" fill="#5e3d22" stroke-width="1.5"/>`;
}

/** Tour ronde à toit conique ; (x, y) = pied de la tour */
function tower(x: number, y: number, k = 1): string {
  const w = 18 * k;
  const h = 30 * k;
  return `<rect x="${(x - w / 2).toFixed(1)}" y="${(y - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="url(#stone)" stroke-width="3"/>
<path d="M${(x - w / 2 - 3 * k).toFixed(1)} ${(y - h).toFixed(1)} L${x.toFixed(1)} ${(y - h - 20 * k).toFixed(1)} L${(x + w / 2 + 3 * k).toFixed(1)} ${(y - h).toFixed(1)} Z" fill="#4e5a7a" stroke-width="3"/>
<rect x="${(x - 2.5 * k).toFixed(1)}" y="${(y - h * 0.7).toFixed(1)}" width="${(5 * k).toFixed(1)}" height="${(8 * k).toFixed(1)}" rx="2" fill="#2b2620" stroke="none"/>`;
}

/** Créneaux le long du haut d'un mur */
function crenels(x: number, y: number, w: number): string {
  const n = Math.max(3, Math.round(w / 14));
  const step = w / n;
  return Array.from({ length: n }, (_, i) => (i % 2 ? '' : `<rect x="${(x + i * step).toFixed(1)}" y="${y - 8}" width="${step.toFixed(1)}" height="8" fill="#b7b2aa" stroke-width="2.5"/>`)).join('');
}

/** Voilier vu de côté ; (x, y) = ligne de flottaison */
function ship(x: number, y: number, k = 1): string {
  const s = (v: number) => (v * k).toFixed(1);
  return `<path d="M${x - 30 * k} ${y - 10 * k} Q${x} ${y + 8 * k} ${x + 32 * k} ${y - 12 * k} L${x + 26 * k} ${y} Q${x} ${y + 10 * k} ${x - 24 * k} ${y} Z" fill="#7a4a2a" stroke-width="3"/>
<path d="M${x} ${y - 8 * k} V${y - 56 * k}" stroke-width="3"/>
<path d="M${x + 2 * k} ${y - 52 * k} Q${x + 24 * k} ${y - 36 * k} ${x + 2 * k} ${y - 14 * k} Z" fill="#f4ead2" stroke-width="2.5"/>
<path d="M${x - 2 * k} ${y - 46 * k} Q${x - 18 * k} ${y - 32 * k} ${x - 2 * k} ${y - 16 * k} Z" fill="#e6d8b8" stroke-width="2.5"/>
<path d="M${x} ${y - 56 * k} l${s(12)} ${s(4)} l${s(-12)} ${s(4)}" fill="#c4453a" stroke-width="2"/>
<path d="M${x - 34 * k} ${y + 4 * k} q8 -4 16 0 M${x + 18 * k} ${y + 6 * k} q8 -4 16 0" fill="none" stroke="#2f6d86" stroke-width="2"/>`;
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
  // ─── Forêt ───
  {
    id: 'bosquet', name: 'Bosquet', category: 'paysage', tags: ['arbres', 'forêt', 'végétation', 'bosquet'], w: 4, h: 3, blocksSight: true,
    body: treeCanopy(120, 175, 92, 301, 'leafD') + treeCanopy(285, 190, 88, 302) + treeCanopy(200, 105, 86, 303),
  },
  {
    id: 'arbre-mort', name: 'Arbre mort', category: 'paysage', tags: ['arbre', 'mort', 'forêt', 'marais', 'racines'], w: 3, h: 3,
    body: (() => {
      const r = rand(311);
      let out = `<ellipse cx="168" cy="172" rx="62" ry="56" fill="#141226" fill-opacity="0.3" stroke="none" filter="url(#sh)"/>`;
      const branch = (x: number, y: number, a: number, len: number, w: number, depth: number): string => {
        const x2 = x + Math.cos(a) * len;
        const y2 = y + Math.sin(a) * len;
        const mx = (x + x2) / 2 + (r() - 0.5) * len * 0.35;
        const my = (y + y2) / 2 + (r() - 0.5) * len * 0.35;
        let s = `<path d="M${x.toFixed(1)} ${y.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="${INK}" stroke-width="${(w + 3).toFixed(1)}"/>`;
        s += `<path d="M${x.toFixed(1)} ${y.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="#b39770" stroke-width="${w.toFixed(1)}"/>`;
        if (w > 5) s += `<path d="M${x.toFixed(1)} ${y.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="#e2cfa6" stroke-width="${(w * 0.25).toFixed(1)}" stroke-opacity="0.7"/>`;
        if (depth > 0) {
          const n = 2 + (r() < 0.3 ? 1 : 0);
          for (let i = 0; i < n; i++) s += branch(x2, y2, a + (r() - 0.5) * 1.3, len * (0.55 + r() * 0.2), w * 0.6, depth - 1);
        }
        return s;
      };
      for (let i = 0; i < 6; i++) out += branch(150, 150, (i / 6) * Math.PI * 2 + r() * 0.5, 48 + r() * 18, 14, 3);
      out += `<circle cx="150" cy="150" r="26" fill="#a68a63" stroke-width="${SW}"/>`;
      out += `<circle cx="150" cy="150" r="17" fill="none" stroke="#6b5232" stroke-width="2"/><circle cx="150" cy="150" r="8" fill="none" stroke="#6b5232" stroke-width="2"/>`;
      return out;
    })(),
  },
  {
    id: 'buche', name: 'Bûche', category: 'paysage', tags: ['bûche', 'bois', 'tronc', 'forêt'], w: 2, h: 1,
    body: `<ellipse cx="104" cy="62" rx="86" ry="20" fill="#141226" fill-opacity="0.35" stroke="none" filter="url(#sh)"/>
<rect x="18" y="30" width="160" height="40" rx="14" fill="url(#woodD)"/>
${Array.from({ length: 9 }, (_, i) => `<path d="M${34 + i * 16} ${33 + (i % 2) * 4} q6 14 -2 32" fill="none" stroke="#3e2614" stroke-width="1.6" stroke-opacity="0.7"/>`).join('')}
<rect x="18" y="30" width="160" height="40" rx="14" fill="none" stroke-width="${SW}"/>
<ellipse cx="176" cy="50" rx="12" ry="20" fill="#d9b682" stroke-width="3.5"/>
<ellipse cx="176" cy="50" rx="6" ry="11" fill="none" stroke="#a9794a" stroke-width="1.6"/>
<path d="M60 30 l-10 -14 l4 -2 M120 70 l8 12" fill="none" stroke-width="3"/>
${shine('M30 36 H160', '#e2c49a', 0.6)}`,
  },
  {
    id: 'branches', name: 'Branches mortes', category: 'paysage', tags: ['branches', 'bois', 'forêt', 'débris'], w: 1, h: 1,
    body: (() => {
      const r = rand(321);
      let out = '';
      for (let i = 0; i < 6; i++) {
        const x = 15 + r() * 60;
        const y = 15 + r() * 60;
        const a = r() * Math.PI;
        const l = 22 + r() * 22;
        const x2 = x + Math.cos(a) * l;
        const y2 = y + Math.sin(a) * l;
        out += `<path d="M${x.toFixed(1)} ${y.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${INK}" stroke-width="6"/><path d="M${x.toFixed(1)} ${y.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="#a3845a" stroke-width="3"/>`;
        const fx = x + (x2 - x) * 0.6;
        const fy = y + (y2 - y) * 0.6;
        out += `<path d="M${fx.toFixed(1)} ${fy.toFixed(1)} l${(Math.cos(a + 0.7) * 10).toFixed(1)} ${(Math.sin(a + 0.7) * 10).toFixed(1)}" stroke="${INK}" stroke-width="4"/>`;
      }
      return out;
    })(),
  },
  {
    id: 'fleurs', name: 'Fleurs', category: 'paysage', tags: ['fleurs', 'prairie', 'jardin', 'végétation'], w: 1, h: 1,
    body: (() => {
      const r = rand(331);
      const cols = ['#e58fa0', '#9bb7e8', '#f2d26b', '#f4f0e4', '#d46b6b'];
      let out = '';
      for (let i = 0; i < 7; i++) {
        const x = 18 + r() * 64;
        const y = 18 + r() * 64;
        const c = cols[Math.floor(r() * cols.length)];
        const s = 4 + r() * 3;
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 + r();
          out += `<circle cx="${(x + Math.cos(a) * s).toFixed(1)}" cy="${(y + Math.sin(a) * s).toFixed(1)}" r="${(s * 0.7).toFixed(1)}" fill="${c}" stroke-width="1.4"/>`;
        }
        out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(s * 0.5).toFixed(1)}" fill="#e8b23a" stroke-width="1.2"/>`;
      }
      for (let i = 0; i < 6; i++) {
        const x = 10 + r() * 80;
        const y = 10 + r() * 80;
        out += `<path d="M${x.toFixed(1)} ${y.toFixed(1)} q4 -6 9 -3 q-4 6 -9 3 z" fill="#7fa142" stroke-width="1.2"/>`;
      }
      return out;
    })(),
  },
  {
    id: 'mousse', name: 'Mousse', category: 'paysage', tags: ['mousse', 'forêt', 'sol', 'végétation'], w: 2, h: 1,
    body: `<path d="M18 52 C14 30 44 18 70 26 C92 12 130 16 150 28 C178 24 192 44 180 60 C186 80 150 88 126 80 C100 92 66 88 48 78 C26 80 12 68 18 52 Z" fill="#a9c46a" fill-opacity="0.9" stroke="#4f6b30" stroke-width="2.5"/>
<ellipse cx="70" cy="50" rx="10" ry="6" fill="#6f8a3e" stroke="#4f6b30" stroke-width="1.6"/><ellipse cx="128" cy="56" rx="8" ry="5" fill="#6f8a3e" stroke="#4f6b30" stroke-width="1.6"/><ellipse cx="104" cy="38" rx="5" ry="3" fill="#6f8a3e" stroke="#4f6b30" stroke-width="1.4"/>
${Array.from({ length: 14 }, (_, i) => `<circle cx="${30 + ((i * 37) % 140)}" cy="${34 + ((i * 23) % 40)}" r="2" fill="#d4e39a" stroke="none"/>`).join('')}`,
  },
  {
    id: 'herbes-hautes', name: 'Herbes hautes', category: 'paysage', tags: ['herbe', 'végétation', 'prairie'], w: 1, h: 1,
    body: (() => {
      const r = rand(341);
      let out = `<ellipse cx="54" cy="56" rx="30" ry="24" fill="#141226" fill-opacity="0.25" stroke="none" filter="url(#sh)"/>`;
      for (let i = 0; i < 26; i++) {
        const a = r() * Math.PI * 2;
        const l = 16 + r() * 22;
        const bx = 50 + Math.cos(a) * 6;
        const by = 50 + Math.sin(a) * 6;
        const tx = 50 + Math.cos(a) * l;
        const ty = 50 + Math.sin(a) * l;
        const c = r() < 0.5 ? '#7fa142' : '#a9c46a';
        out += `<path d="M${(bx - 4).toFixed(1)} ${by.toFixed(1)} Q${((bx + tx) / 2 + 3).toFixed(1)} ${((by + ty) / 2).toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)} Q${((bx + tx) / 2 - 1).toFixed(1)} ${((by + ty) / 2 + 3).toFixed(1)} ${(bx + 4).toFixed(1)} ${(by + 2).toFixed(1)} Z" fill="${c}" stroke="#3f5a26" stroke-width="1.1"/>`;
      }
      return out;
    })(),
  },
  {
    id: 'feuilles', name: 'Tas de feuilles', category: 'paysage', tags: ['feuilles', 'automne', 'forêt', 'sol'], w: 1, h: 1,
    body: (() => {
      const r = rand(351);
      const cols = ['#d98b3a', '#c4622d', '#e6b04a', '#a8532a'];
      let out = '';
      for (let i = 0; i < 30; i++) {
        const d = Math.sqrt(r()) * 32;
        const a = r() * Math.PI * 2;
        const x = 50 + Math.cos(a) * d;
        const y = 50 + Math.sin(a) * d;
        const rot = r() * 360;
        out += `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(0)})" d="M-6 0 Q0 -5 6 0 Q0 5 -6 0 Z" fill="${cols[Math.floor(r() * cols.length)]}" stroke-width="1.2"/>`;
      }
      return out;
    })(),
  },
  {
    id: 'champignons', name: 'Champignons', category: 'paysage', tags: ['champignons', 'forêt', 'sous-bois'], w: 1, h: 1,
    body: [[38, 40, 13, '#c4453a'], [62, 52, 9, '#c4453a'], [46, 66, 7, '#d9b682'], [68, 30, 6, '#d9b682']]
      .map(([x, y, s, c]) => `<circle cx="${x}" cy="${y}" r="${s}" fill="${c}" stroke-width="2.5"/><circle cx="${(x as number) - (s as number) * 0.3}" cy="${(y as number) - (s as number) * 0.3}" r="${(s as number) * 0.22}" fill="#fff6e6" stroke="none"/><circle cx="${(x as number) + (s as number) * 0.35}" cy="${(y as number) + (s as number) * 0.1}" r="${(s as number) * 0.15}" fill="#fff6e6" stroke="none"/>`)
      .join(''),
  },
  // ─── Rochers et ruines ───
  {
    id: 'gros-rocher', name: 'Gros rocher', category: 'paysage', tags: ['rocher', 'pierre', 'falaise', 'montagne'], w: 3, h: 2, blocksSight: true,
    body: (() => {
      const blob = (cx: number, cy: number, rx: number, ry: number, seed: number, fill: string) => {
        const r = rand(seed);
        let d = '';
        const n = 9;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const k = 0.85 + r() * 0.2;
          d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rx * k).toFixed(1)} ${(cy + Math.sin(a) * ry * k).toFixed(1)} `;
        }
        return `<path d="${d}Z" fill="${fill}" stroke-width="${SW}" stroke-linejoin="round"/>
<path d="M${cx - rx * 0.55} ${cy - ry * 0.35} Q${cx} ${cy - ry * 0.75} ${cx + rx * 0.45} ${cy - ry * 0.45}" fill="none" stroke="#f2f4f7" stroke-width="3" stroke-opacity="0.8"/>
<path d="M${cx - rx * 0.2} ${cy + ry * 0.1} l${rx * 0.25} ${ry * 0.3} M${cx + rx * 0.3} ${cy} l${rx * 0.15} ${-ry * 0.25}" stroke-width="2"/>
<path d="M${cx + rx * 0.1} ${cy + ry * 0.75} Q${cx + rx * 0.7} ${cy + ry * 0.5} ${cx + rx * 0.85} ${cy}" fill="none" stroke="#5c6577" stroke-width="6" stroke-opacity="0.45"/>`;
      };
      return `<ellipse cx="165" cy="120" rx="128" ry="72" fill="#141226" fill-opacity="0.45" stroke="none" filter="url(#sh)"/>`
        + blob(95, 112, 72, 62, 361, '#a9b2c0') + blob(205, 95, 78, 66, 362, '#bcc4d0') + blob(160, 150, 54, 36, 363, '#959fb0')
        + `<path d="M60 70 q10 -8 22 -2 M230 40 q12 -6 22 2" fill="none" stroke="#8fae4f" stroke-width="5"/>`;
    })(),
  },
  {
    id: 'eboulis', name: 'Éboulis', category: 'paysage', tags: ['éboulis', 'pierres', 'ruine', 'gravats'], w: 2, h: 2,
    body: (() => {
      const r = rand(371);
      let out = `<ellipse cx="106" cy="108" rx="72" ry="64" fill="#141226" fill-opacity="0.3" stroke="none" filter="url(#sh)"/>`;
      const stones: string[] = [];
      for (let i = 0; i < 34; i++) {
        const d = Math.pow(r(), 0.7) * 70;
        const a = r() * Math.PI * 2;
        const x = 100 + Math.cos(a) * d;
        const y = 100 + Math.sin(a) * d * 0.9;
        const s = 14 - d / 7 + r() * 6;
        let p = '';
        for (let k = 0; k < 6; k++) {
          const b = (k / 6) * Math.PI * 2 + r() * 0.4;
          p += `${k ? 'L' : 'M'}${(x + Math.cos(b) * s).toFixed(1)} ${(y + Math.sin(b) * s * 0.85).toFixed(1)} `;
        }
        const c = ['#b7b2aa', '#a19b92', '#c6c1b8', '#8f8a83'][Math.floor(r() * 4)];
        stones.push(`<path d="${p}Z" fill="${c}" stroke-width="2.4"/><path d="M${(x - s * 0.5).toFixed(1)} ${(y - s * 0.3).toFixed(1)} l${(s * 0.6).toFixed(1)} ${(-s * 0.2).toFixed(1)}" stroke="#f4f1ea" stroke-width="2" stroke-opacity="0.8"/>`);
      }
      return out + stones.reverse().join('');
    })(),
  },
  {
    id: 'cailloux', name: 'Cailloux', category: 'paysage', tags: ['cailloux', 'pierres', 'chemin', 'sol'], w: 1, h: 1,
    body: (() => {
      const r = rand(381);
      let out = '';
      for (let i = 0; i < 12; i++) {
        const x = 12 + r() * 76;
        const y = 12 + r() * 76;
        const s = 2.5 + r() * 4.5;
        out += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${s.toFixed(1)}" ry="${(s * 0.75).toFixed(1)}" fill="${r() < 0.5 ? '#b7b2aa' : '#9d978e'}" stroke-width="1.6"/>`;
      }
      return out;
    })(),
  },
  {
    id: 'colonne', name: 'Colonne', category: 'donjon', tags: ['colonne', 'pilier', 'temple', 'ruine'], w: 1, h: 1, blocksSight: true,
    body: `<rect x="10" y="10" width="80" height="80" rx="4" fill="url(#stoneD)" stroke-width="${SW}"/>
<rect x="17" y="17" width="66" height="66" rx="3" fill="url(#stone)" stroke-width="2.5"/>
<circle cx="50" cy="50" r="28" fill="url(#stone)" stroke-width="${SW}"/>
${Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return `<path d="M${(50 + Math.cos(a) * 18).toFixed(1)} ${(50 + Math.sin(a) * 18).toFixed(1)} L${(50 + Math.cos(a) * 28).toFixed(1)} ${(50 + Math.sin(a) * 28).toFixed(1)}" stroke-width="1.6" stroke-opacity="0.6"/>`; }).join('')}
<circle cx="50" cy="50" r="18" fill="#d9d4cb" stroke-width="2.5"/>
${shine('M30 36 A24 24 0 0 1 48 26', '#ffffff', 0.8)}`,
  },
  {
    id: 'pilier-brise', name: 'Pilier brisé', category: 'donjon', tags: ['colonne', 'pilier', 'ruine', 'débris'], w: 1, h: 3,
    body: `<ellipse cx="58" cy="156" rx="34" ry="128" fill="#141226" fill-opacity="0.35" stroke="none" filter="url(#sh)"/>
<path d="M26 40 L74 40 L74 210 L66 222 L58 212 L48 226 L38 214 L26 220 Z" fill="url(#stone)" stroke-width="${SW}"/>
<ellipse cx="50" cy="40" rx="24" ry="9" fill="#d9d4cb" stroke-width="3"/>
<path d="M34 50 V205 M42 50 V210 M58 50 V208 M66 50 V206" stroke="#8a847c" stroke-width="2" stroke-opacity="0.8"/>
<path d="M28 58 Q50 64 72 58" fill="none" stroke-width="2.5"/>
${shine('M30 52 V200', '#ffffff', 0.7)}
<path d="M34 244 l12 -6 l10 8 l-4 12 l-14 2 z" fill="url(#stone)" stroke-width="2.5"/>
<path d="M62 262 l10 -4 l6 8 l-8 8 z" fill="#b7b2aa" stroke-width="2"/>
<path d="M22 270 l6 -4 l5 5 l-5 5 z" fill="#b7b2aa" stroke-width="2"/>`,
  },
  {
    id: 'escalier-colimacon', name: 'Escalier en colimaçon', category: 'donjon', tags: ['escalier', 'tour', 'colimaçon', 'marches'], w: 2, h: 2,
    body: (() => {
      let out = `<circle cx="100" cy="100" r="84" fill="#2e2a30" stroke-width="${SW + 1}"/>`;
      const n = 12;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2 - Math.PI / 2;
        const a1 = a0 + (Math.PI * 2) / n;
        const c = 205 - i * 11;
        const P = (a: number, rr: number) => `${(100 + Math.cos(a) * rr).toFixed(1)} ${(100 + Math.sin(a) * rr).toFixed(1)}`;
        out += `<path d="M${P(a0, 16)} L${P(a0, 80)} A80 80 0 0 1 ${P(a1, 80)} L${P(a1, 16)} Z" fill="rgb(${c},${c - 6},${c - 12})" stroke-width="2.5"/>`;
        out += `<path d="M${P(a0 + 0.04, 20)} L${P(a0 + 0.04, 76)}" stroke="#fff" stroke-opacity="${(0.5 - i * 0.035).toFixed(2)}" stroke-width="2"/>`;
      }
      out += `<circle cx="100" cy="100" r="84" fill="none" stroke-width="${SW + 2}"/><circle cx="100" cy="100" r="17" fill="url(#stone)" stroke-width="${SW}"/>`;
      return out;
    })(),
  },
  // ─── Mobilier (suite) ───
  {
    id: 'canape', name: 'Canapé', category: 'mobilier', tags: ['canapé', 'salon', 'siège', 'manoir'], w: 2, h: 1,
    body: `<rect x="8" y="12" width="184" height="78" rx="18" fill="#7a3a2e" stroke-width="${SW}"/>
<rect x="8" y="12" width="184" height="26" rx="13" fill="#8f4636" stroke-width="3"/>
<rect x="8" y="24" width="28" height="66" rx="13" fill="#8f4636" stroke-width="3"/><rect x="164" y="24" width="28" height="66" rx="13" fill="#8f4636" stroke-width="3"/>
<rect x="38" y="40" width="61" height="44" rx="9" fill="url(#red)" stroke-width="3"/><rect x="101" y="40" width="61" height="44" rx="9" fill="url(#red)" stroke-width="3"/>
${[60, 80, 120, 140].map((x) => `<circle cx="${x}" cy="25" r="2.4" fill="#e0b040" stroke-width="1"/>`).join('')}
${shine('M44 46 H94 M107 46 H156', '#f6c6b6', 0.5)}`,
  },
  {
    id: 'fauteuil', name: 'Fauteuil', category: 'mobilier', tags: ['fauteuil', 'salon', 'siège'], w: 1, h: 1,
    body: `<rect x="10" y="12" width="80" height="78" rx="18" fill="#7a3a2e" stroke-width="${SW}"/>
<rect x="10" y="12" width="80" height="24" rx="12" fill="#8f4636" stroke-width="3"/>
<rect x="10" y="24" width="20" height="66" rx="10" fill="#8f4636" stroke-width="3"/><rect x="70" y="24" width="20" height="66" rx="10" fill="#8f4636" stroke-width="3"/>
<rect x="31" y="38" width="38" height="46" rx="8" fill="url(#red)" stroke-width="3"/>${shine('M36 44 H64', '#f6c6b6', 0.5)}`,
  },
  {
    id: 'baignoire', name: 'Baignoire', category: 'mobilier', tags: ['baignoire', 'bain', 'manoir'], w: 2, h: 1,
    body: `<rect x="10" y="10" width="180" height="80" rx="38" fill="url(#metal)" stroke-width="${SW}"/>
<rect x="22" y="20" width="156" height="60" rx="29" fill="#e9ecef" stroke-width="3"/>
<rect x="30" y="27" width="140" height="46" rx="22" fill="#8fc9d6" stroke-width="2"/>
<path d="M60 44 q10 -5 20 0 M110 58 q10 -5 20 0" fill="none" stroke="#e8f8fb" stroke-width="2.5"/>
<circle cx="164" cy="50" r="5" fill="#7c776f" stroke-width="2"/>
${[22, 178].flatMap((x) => [16, 84].map((y) => `<circle cx="${x}" cy="${y}" r="5" fill="#c9a24a" stroke-width="2"/>`)).join('')}`,
  },
  {
    id: 'armoire', name: 'Armoire', category: 'mobilier', tags: ['armoire', 'chambre', 'rangement'], w: 2, h: 1,
    body: `<rect x="8" y="22" width="184" height="62" rx="4" fill="url(#woodD)" stroke-width="${SW}"/>
<rect x="16" y="28" width="168" height="50" rx="3" fill="url(#wood)" stroke-width="2.5"/>
${planks(16, 28, 168, 50, 2, true, 391)}
<rect x="16" y="28" width="168" height="50" rx="3" fill="none" stroke-width="2.5"/>
<path d="M8 22 L20 10 H180 L192 22" fill="#5e3d22" stroke-width="3"/>
${shine('M20 31 H180', '#ffe2b8')}`,
  },
  {
    id: 'bureau', name: 'Bureau', category: 'mobilier', tags: ['bureau', 'écrire', 'bibliothèque', 'mage'], w: 2, h: 1,
    body: `<rect x="8" y="14" width="184" height="72" rx="5" fill="url(#wood)"/>
${planks(8, 14, 184, 72, 3, false, 401)}
<rect x="8" y="14" width="184" height="72" rx="5" fill="none" stroke-width="${SW}"/>
<rect x="40" y="30" width="42" height="32" fill="#f3ead2" stroke-width="2" transform="rotate(-8 61 46)"/>
<path d="M46 38 h28 M46 44 h24 M46 50 h28" stroke="#8a7a5a" stroke-width="1.5" transform="rotate(-8 61 46)"/>
<rect x="96" y="34" width="44" height="32" rx="2" fill="#6e4b8a" stroke-width="2.5"/><path d="M118 34 V66" stroke-width="2"/>
<circle cx="150" cy="30" r="6" fill="#2e2a30" stroke-width="2"/><path d="M152 28 l14 -12" stroke="#f3ead2" stroke-width="2.5"/>
${candle(170, 62)}${shine('M14 19 H186', '#ffe2b8')}`,
  },
  {
    id: 'poele', name: 'Poêle', category: 'mobilier', tags: ['poêle', 'feu', 'cuisine', 'chauffage'], w: 1, h: 1,
    body: `<rect x="16" y="20" width="68" height="64" rx="10" fill="#3a3632" stroke-width="${SW}"/>
<circle cx="50" cy="52" r="20" fill="#2a2724" stroke-width="3"/>
<circle cx="50" cy="52" r="12" fill="url(#fire)" stroke="#a8431a" stroke-width="2"/>
<circle cx="72" cy="28" r="9" fill="#5e5952" stroke-width="3"/><circle cx="72" cy="28" r="4" fill="#2a2724" stroke-width="1.5"/>
${shine('M22 26 H60', '#d8d3ca', 0.4)}`,
  },
  {
    id: 'echelle', name: 'Échelle', category: 'mobilier', tags: ['échelle', 'grenier', 'puits'], w: 1, h: 3,
    body: `<rect x="22" y="10" width="10" height="280" rx="3" fill="url(#wood)" stroke-width="3.5"/><rect x="68" y="10" width="10" height="280" rx="3" fill="url(#wood)" stroke-width="3.5"/>
${Array.from({ length: 10 }, (_, i) => `<rect x="30" y="${24 + i * 27}" width="40" height="7" rx="2" fill="url(#woodD)" stroke-width="2.5"/>`).join('')}`,
  },
  {
    id: 'foin', name: 'Botte de foin', category: 'mobilier', tags: ['foin', 'paille', 'ferme', 'écurie'], w: 2, h: 1,
    body: `<rect x="12" y="16" width="176" height="68" rx="10" fill="url(#straw)" stroke-width="${SW}"/>
${(() => { const r = rand(411); let o = ''; for (let i = 0; i < 46; i++) { const x = 18 + r() * 164; const y = 20 + r() * 60; o += `<path d="M${x.toFixed(1)} ${y.toFixed(1)} l${(8 + r() * 10).toFixed(1)} ${((r() - 0.5) * 4).toFixed(1)}" stroke="#a8862f" stroke-width="1.4" stroke-opacity="0.8"/>`; } return o; })()}
<path d="M62 16 V84 M138 16 V84" stroke="#7a5a26" stroke-width="4"/>
${shine('M20 22 H180', '#fff4c4', 0.6)}`,
  },
  {
    id: 'peau-ours', name: "Peau d'ours", category: 'mobilier', tags: ['tapis', 'peau', 'chalet', 'trophée'], w: 2, h: 2,
    body: `<path d="M100 26 C118 26 126 40 124 52 C142 50 160 40 176 52 C168 62 150 66 140 70 C146 92 146 116 140 134 C154 140 170 150 172 168 C156 168 140 160 128 152 C120 170 112 180 100 182 C88 180 80 170 72 152 C60 160 44 168 28 168 C30 150 46 140 60 134 C54 116 54 92 60 70 C50 66 32 62 24 52 C40 40 58 50 76 52 C74 40 82 26 100 26 Z" fill="#7a5a3e" stroke-width="${SW}"/>
<path d="M100 60 C116 70 120 110 114 140 C108 150 92 150 86 140 C80 110 84 70 100 60 Z" fill="#9a7650" stroke="none"/>
<circle cx="100" cy="40" r="15" fill="#6b4c32" stroke-width="3"/><circle cx="94" cy="37" r="2.2" fill="${INK}" stroke="none"/><circle cx="106" cy="37" r="2.2" fill="${INK}" stroke="none"/>
<ellipse cx="100" cy="47" rx="5" ry="3.5" fill="${INK}" stroke="none"/>
${Array.from({ length: 18 }, (_, i) => `<path d="M${64 + ((i * 29) % 72)} ${76 + ((i * 41) % 70)} l4 6" stroke="#4e3422" stroke-width="1.6"/>`).join('')}`,
  },
  {
    id: 'corde', name: 'Rouleau de corde', category: 'mobilier', tags: ['corde', 'bateau', 'entrepôt'], w: 1, h: 1,
    body: `${[30, 23, 16, 9].map((r) => `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${INK}" stroke-width="8"/><circle cx="50" cy="50" r="${r}" fill="none" stroke="#c9a868" stroke-width="5"/><circle cx="50" cy="50" r="${r}" fill="none" stroke="#8a6d3a" stroke-width="5" stroke-dasharray="2 4"/>`).join('')}
<path d="M80 50 q10 10 4 24" fill="none" stroke="${INK}" stroke-width="8"/><path d="M80 50 q10 10 4 24" fill="none" stroke="#c9a868" stroke-width="5"/>`,
  },
  {
    id: 'palissade', name: 'Palissade', category: 'batiments', tags: ['palissade', 'clôture', 'barrière', 'camp', 'bois'], w: 3, h: 1, blocksSight: true,
    body: (() => {
      const r = rand(421);
      let out = `<rect x="4" y="56" width="292" height="16" rx="4" fill="#141226" fill-opacity="0.3" stroke="none" filter="url(#sh)"/>`;
      for (let i = 0; i < 18; i++) {
        const x = 6 + i * 16;
        const w = 14 + r() * 2;
        const off = (r() - 0.5) * 6;
        out += `<rect x="${x.toFixed(1)}" y="${(34 + off).toFixed(1)}" width="${w.toFixed(1)}" height="32" rx="6" fill="url(#wood)" stroke-width="2.6"/>`;
        out += `<circle cx="${(x + w / 2).toFixed(1)}" cy="${(50 + off).toFixed(1)}" r="${(w * 0.3).toFixed(1)}" fill="none" stroke="#7a4d28" stroke-width="1.4"/>`;
      }
      out += `<path d="M4 50 H296" stroke="#5e3d22" stroke-width="4" stroke-opacity="0.7"/>`;
      return out;
    })(),
  },
  // ─── Nature (série 2) ───
  {
    id: 'arbuste-fleuri', name: 'Arbuste fleuri', category: 'paysage', tags: ['arbuste', 'fleurs', 'jardin', 'buisson'], w: 1, h: 1,
    body: treeCanopy(50, 50, 34, 501, 'leafD') + (() => {
      const r = rand(502);
      let o = '';
      for (let i = 0; i < 9; i++) {
        const a = r() * Math.PI * 2;
        const d = Math.sqrt(r()) * 24;
        const x = 50 + Math.cos(a) * d;
        const y = 50 + Math.sin(a) * d;
        o += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.2" fill="${r() < 0.5 ? '#d9677c' : '#f0a3b2'}" stroke-width="1.4"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.4" fill="#f6d36b" stroke="none"/>`;
      }
      return o;
    })(),
  },
  {
    id: 'buisson-sec', name: 'Buisson sec', category: 'paysage', tags: ['buisson', 'sec', 'désert', 'ronces', 'automne'], w: 2, h: 1,
    body: (() => {
      const r = rand(511);
      let o = `<ellipse cx="104" cy="56" rx="78" ry="32" fill="#141226" fill-opacity="0.3" stroke="none" filter="url(#sh)"/>`;
      o += `<ellipse cx="100" cy="50" rx="74" ry="30" fill="#b99a66" stroke="none" fill-opacity="0.85"/>`;
      for (let i = 0; i < 70; i++) {
        const a = r() * Math.PI * 2;
        const d = Math.sqrt(r());
        const x = 100 + Math.cos(a) * d * 70;
        const y = 50 + Math.sin(a) * d * 28;
        const b = a + (r() - 0.5) * 1.2;
        const l = 8 + r() * 12;
        o += `<path d="M${x.toFixed(1)} ${y.toFixed(1)} l${(Math.cos(b) * l).toFixed(1)} ${(Math.sin(b) * l * 0.7).toFixed(1)}" stroke="${r() < 0.4 ? INK : '#7a5a32'}" stroke-width="1.5"/>`;
      }
      return o;
    })(),
  },
  {
    id: 'arbre-noueux', name: 'Arbre noueux', category: 'paysage', tags: ['arbre', 'vieux', 'tordu', 'forêt', 'marais'], w: 3, h: 3, blocksSight: true,
    body: (() => {
      let o = `<ellipse cx="172" cy="176" rx="96" ry="80" fill="#141226" fill-opacity="0.4" stroke="none" filter="url(#sh)"/>`;
      // tronc tordu et grosses branches
      const limbs = ['M150 160 C140 120 120 110 90 92', 'M150 160 C170 130 200 120 222 88', 'M150 160 C160 190 190 205 222 214', 'M150 160 C128 180 104 196 80 214'];
      for (const d of limbs) o += `<path d="${d}" fill="none" stroke="${INK}" stroke-width="20"/><path d="${d}" fill="none" stroke="#a8875a" stroke-width="14"/><path d="${d}" fill="none" stroke="#d8bf8e" stroke-width="3" stroke-opacity="0.7"/>`;
      o += `<circle cx="150" cy="160" r="30" fill="#9c7a4c" stroke-width="${SW}"/><path d="M134 150 q16 -10 30 4 M140 172 q12 6 24 -4" fill="none" stroke="#5e4426" stroke-width="2.5"/>`;
      // coussins de feuillage au bout des branches
      o += treeCanopy(88, 88, 38, 521) + treeCanopy(224, 86, 34, 522) + treeCanopy(226, 214, 30, 523, 'leafD') + treeCanopy(78, 214, 32, 524, 'leafD');
      return o;
    })(),
  },
  {
    id: 'racines', name: 'Racines', category: 'paysage', tags: ['racines', 'forêt', 'souche', 'sol'], w: 2, h: 2,
    body: (() => {
      const r = rand(531);
      let o = '';
      const root = (x: number, y: number, a: number, len: number, w: number, depth: number): string => {
        const x2 = x + Math.cos(a) * len;
        const y2 = y + Math.sin(a) * len;
        const mx = (x + x2) / 2 + (r() - 0.5) * len * 0.5;
        const my = (y + y2) / 2 + (r() - 0.5) * len * 0.5;
        const d = `M${x.toFixed(1)} ${y.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
        let s = `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${(w + 3).toFixed(1)}"/><path d="${d}" fill="none" stroke="#a3845a" stroke-width="${w.toFixed(1)}"/>`;
        if (depth > 0) for (let i = 0; i < 2; i++) s += root(x2, y2, a + (r() - 0.5) * 1.4, len * 0.6, w * 0.6, depth - 1);
        return s;
      };
      for (let i = 0; i < 7; i++) o += root(100, 100, (i / 7) * Math.PI * 2 + r() * 0.4, 36 + r() * 16, 10, 2);
      o += `<circle cx="100" cy="100" r="22" fill="#8a6a40" stroke-width="${SW}"/><circle cx="100" cy="100" r="12" fill="#2e2418" stroke-width="2"/>`;
      return o;
    })(),
  },
  {
    id: 'menhir', name: 'Menhir', category: 'paysage', tags: ['menhir', 'pierre dressée', 'rocher', 'rituel'], w: 1, h: 1, blocksSight: true,
    body: `<ellipse cx="60" cy="62" rx="34" ry="26" fill="#141226" fill-opacity="0.45" stroke="none" filter="url(#sh)"/>
<path d="M50 12 L74 40 L70 76 L44 86 L24 66 L28 32 Z" fill="#b4bcc8" stroke-width="${SW}"/>
<path d="M50 12 L50 52 L28 32 M50 52 L74 40 M50 52 L44 86" fill="none" stroke-width="2.5"/>
<path d="M50 12 L74 40 L50 52 Z" fill="#dfe4ea"/><path d="M50 52 L70 76 L44 86 Z" fill="#8790a0"/>
<path d="M50 12 L74 40 L70 76 L44 86 L24 66 L28 32 Z" fill="none" stroke-width="${SW}"/>
<path d="M32 46 q6 -4 10 2" fill="none" stroke="#8fae4f" stroke-width="4"/>`,
  },
  {
    id: 'rocher-moussu', name: 'Rocher moussu', category: 'paysage', tags: ['rocher', 'mousse', 'forêt', 'pierre'], w: 2, h: 2, blocksSight: true,
    body: `<ellipse cx="112" cy="114" rx="76" ry="66" fill="#141226" fill-opacity="0.45" stroke="none" filter="url(#sh)"/>
<path d="M40 90 L62 40 L120 26 L166 58 L172 118 L134 166 L70 164 L34 130 Z" fill="#aab3bf" stroke-width="${SW}"/>
<path d="M62 40 L96 80 L120 26 M96 80 L166 58 M96 80 L134 166 M96 80 L34 130" fill="none" stroke-width="2.5" stroke-opacity="0.8"/>
<path d="M62 40 L120 26 L96 80 Z" fill="#dde2e8"/><path d="M96 80 L172 118 L134 166 Z" fill="#7f8898"/>
<path d="M40 90 L62 40 L120 26 L166 58 L172 118 L134 166 L70 164 L34 130 Z" fill="none" stroke-width="${SW}"/>
<path d="M58 48 C72 38 96 34 112 34 C104 52 88 60 70 70 C60 66 54 58 58 48 Z" fill="#8fae4f" fill-opacity="0.85" stroke="#4f6b30" stroke-width="2"/>
<path d="M120 150 C136 146 150 136 160 124 C164 140 150 158 132 160 Z" fill="#7fa142" fill-opacity="0.85" stroke="#4f6b30" stroke-width="2"/>
${Array.from({ length: 10 }, (_, i) => `<circle cx="${66 + ((i * 13) % 40)}" cy="${44 + ((i * 7) % 20)}" r="1.8" fill="#d4e39a" stroke="none"/>`).join('')}`,
  },
  {
    id: 'fagot', name: 'Fagot', category: 'paysage', tags: ['fagot', 'bois', 'bûcheron', 'feu'], w: 1, h: 1,
    body: (() => {
      const r = rand(541);
      let o = `<ellipse cx="54" cy="56" rx="38" ry="18" fill="#141226" fill-opacity="0.3" stroke="none" filter="url(#sh)"/>`;
      for (let i = 0; i < 9; i++) {
        const y = 38 + i * 3 + (r() - 0.5) * 2;
        const a = (r() - 0.5) * 0.25;
        const x0 = 12 + r() * 6;
        const x1 = 88 - r() * 6;
        o += `<path d="M${x0.toFixed(1)} ${y.toFixed(1)} L${x1.toFixed(1)} ${(y + (x1 - x0) * a).toFixed(1)}" stroke="${INK}" stroke-width="6"/><path d="M${x0.toFixed(1)} ${y.toFixed(1)} L${x1.toFixed(1)} ${(y + (x1 - x0) * a).toFixed(1)}" stroke="${r() < 0.5 ? '#a3845a' : '#8a6a40'}" stroke-width="3"/>`;
      }
      o += `<path d="M36 32 V70 M64 32 V70" stroke="#c9a868" stroke-width="4"/>`;
      return o;
    })(),
  },
  {
    id: 'tas-bois', name: 'Tas de bois', category: 'paysage', tags: ['bûches', 'bois', 'réserve', 'ferme', 'hiver'], w: 2, h: 1,
    body: `<rect x="10" y="22" width="184" height="66" rx="8" fill="#141226" fill-opacity="0.3" stroke="none" filter="url(#sh)"/>
${[0, 1, 2].map((row) => Array.from({ length: 8 - row }, (_, i) => { const cx = 22 + row * 11 + i * 22; const cy = 70 - row * 18; return `<circle cx="${cx}" cy="${cy}" r="11" fill="#d9b682" stroke-width="3"/><circle cx="${cx}" cy="${cy}" r="6" fill="none" stroke="#a9794a" stroke-width="1.4"/><circle cx="${cx}" cy="${cy}" r="2" fill="#a9794a" stroke="none"/>`; }).join('')).join('')}`,
  },
  {
    id: 'barriere-cassee', name: 'Barrière cassée', category: 'batiments', tags: ['barrière', 'clôture', 'bois', 'ruine', 'ferme'], w: 3, h: 1,
    body: `<path d="M8 48 L120 46 M170 52 L292 50" stroke="${INK}" stroke-width="11"/><path d="M8 48 L120 46 M170 52 L292 50" stroke="#b08a5a" stroke-width="7"/>
<path d="M10 62 L96 60 M196 64 L290 62" stroke="${INK}" stroke-width="9"/><path d="M10 62 L96 60 M196 64 L290 62" stroke="#9a7650" stroke-width="5"/>
<path d="M120 46 L138 70 M96 60 l12 22" stroke="${INK}" stroke-width="9"/><path d="M120 46 L138 70 M96 60 l12 22" stroke="#b08a5a" stroke-width="5"/>
${[14, 98, 186, 284].map((x) => `<rect x="${x - 7}" y="${x === 98 ? 47 : 45}" width="14" height="22" rx="4" fill="url(#woodD)" stroke-width="3"/><circle cx="${x}" cy="${x === 98 ? 50 : 48}" r="3" fill="#6b4423" stroke="none"/>`).join('')}
<path d="M150 74 l10 -4 l4 6 z" fill="#b08a5a" stroke-width="2"/>`,
  },
  // ─── Pierre (série 2) ───
  {
    id: 'muret', name: 'Muret de pierre', category: 'batiments', tags: ['muret', 'mur', 'pierre', 'champ', 'ruine'], w: 3, h: 1,
    body: (() => {
      const r = rand(551);
      let o = `<rect x="6" y="40" width="292" height="34" rx="10" fill="#141226" fill-opacity="0.35" stroke="none" filter="url(#sh)"/>`;
      let x = 8;
      while (x < 288) {
        const w = Math.min(290 - x, 22 + r() * 18);
        const top = 30 + r() * 4;
        o += `<rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${w.toFixed(1)}" height="${(20 - (top - 30)).toFixed(1)}" rx="6" fill="${r() < 0.5 ? '#b7b2aa' : '#c6c1b8'}" stroke-width="2.6"/>`;
        x += w + 1;
      }
      x = 14;
      while (x < 284) {
        const w = Math.min(288 - x, 20 + r() * 18);
        o += `<rect x="${x.toFixed(1)}" y="50" width="${w.toFixed(1)}" height="20" rx="6" fill="${r() < 0.5 ? '#a19b92' : '#b2ada4'}" stroke-width="2.6"/>`;
        x += w + 1;
      }
      return o + shine('M12 33 H288', '#ffffff', 0.5);
    })(),
  },
  {
    id: 'dalle-fissuree', name: 'Dalle fissurée', category: 'donjon', tags: ['dalle', 'sol', 'fissure', 'ruine', 'piège'], w: 1, h: 1,
    body: `<path d="M8 10 L92 8 L90 92 L10 90 Z" fill="url(#stone)" stroke-width="3.5"/>
<path d="M30 10 L42 38 L34 56 L52 70 L48 90 M42 38 L70 30 L90 46 M52 70 L72 66" fill="none" stroke-width="2.6"/>
<path d="M42 38 L70 30 L90 46 L90 8 L30 10 Z" fill="#d4cfc6" fill-opacity="0.7" stroke="none"/>
<path d="M8 10 L92 8 L90 92 L10 90 Z" fill="none" stroke-width="3.5"/>`,
  },
  {
    id: 'fontaine', name: 'Fontaine', category: 'batiments', tags: ['fontaine', 'bassin', 'place', 'eau', 'village'], w: 2, h: 2, blocksSight: false,
    body: `<circle cx="104" cy="106" r="88" fill="#141226" fill-opacity="0.35" stroke="none" filter="url(#sh)"/>
<circle cx="100" cy="100" r="88" fill="url(#stone)" stroke-width="${SW + 1}"/>
${Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return `<path d="M${(100 + Math.cos(a) * 72).toFixed(1)} ${(100 + Math.sin(a) * 72).toFixed(1)} L${(100 + Math.cos(a) * 88).toFixed(1)} ${(100 + Math.sin(a) * 88).toFixed(1)}" stroke-width="2"/>`; }).join('')}
<circle cx="100" cy="100" r="72" fill="url(#water)" stroke-width="${SW}"/>
<path d="M56 78 q10 -6 20 0 M120 130 q10 -6 20 0 M60 128 q8 -5 16 0" fill="none" stroke="#bfe0ea" stroke-width="2.5"/>
<circle cx="100" cy="100" r="24" fill="url(#stone)" stroke-width="${SW}"/><circle cx="100" cy="100" r="13" fill="url(#water)" stroke-width="2.5"/>
<circle cx="100" cy="100" r="34" fill="none" stroke="#e8f8fb" stroke-width="2" stroke-dasharray="4 6"/>
${shine('M34 64 A72 72 0 0 1 70 30', '#ffffff', 0.7)}`,
  },
  {
    id: 'tombeau', name: 'Tombeau', category: 'donjon', tags: ['tombeau', 'sarcophage', 'crypte', 'mort', 'tombe'], w: 1, h: 2, blocksSight: false,
    body: `<rect x="14" y="14" width="80" height="180" rx="6" fill="#141226" fill-opacity="0.4" stroke="none" filter="url(#sh)"/>
<rect x="10" y="10" width="80" height="180" rx="6" fill="url(#stoneD)" stroke-width="${SW}"/>
<rect x="18" y="18" width="64" height="164" rx="4" fill="url(#stone)" stroke-width="2.5"/>
<circle cx="50" cy="52" r="15" fill="#d9d4cb" stroke-width="2.5"/>
<path d="M50 74 V150 M34 96 H66" stroke-width="4"/>
<path d="M30 160 h40 M34 168 h32" stroke-width="2" stroke-opacity="0.7"/>
${shine('M22 22 H78', '#ffffff', 0.6)}`,
  },
  {
    id: 'banc-pierre', name: 'Banc de pierre', category: 'batiments', tags: ['banc', 'pierre', 'jardin', 'temple', 'place'], w: 2, h: 1,
    body: `<rect x="14" y="34" width="176" height="36" rx="6" fill="#141226" fill-opacity="0.35" stroke="none" filter="url(#sh)"/>
<rect x="22" y="38" width="22" height="34" rx="3" fill="url(#stoneD)" stroke-width="3"/><rect x="156" y="38" width="22" height="34" rx="3" fill="url(#stoneD)" stroke-width="3"/>
<rect x="10" y="28" width="180" height="34" rx="5" fill="url(#stone)" stroke-width="${SW}"/>
<path d="M60 30 l6 12 l-4 10 M140 60 l4 -10" fill="none" stroke-width="2"/>${shine('M16 32 H184', '#ffffff', 0.7)}`,
  },
  {
    id: 'trappe', name: 'Trappe', category: 'donjon', tags: ['trappe', 'cave', 'passage', 'secret'], w: 1, h: 1,
    body: `<rect x="10" y="10" width="80" height="80" rx="3" fill="url(#wood)"/>${planks(10, 10, 80, 80, 4, true, 561)}
<rect x="10" y="10" width="80" height="80" rx="3" fill="none" stroke-width="${SW}"/>
<path d="M14 26 H86 M14 74 H86" stroke="#55524e" stroke-width="7"/><path d="M14 26 H86 M14 74 H86" stroke="#8a8680" stroke-width="3"/>
<circle cx="74" cy="50" r="8" fill="none" stroke="#55524e" stroke-width="4"/>
${[22, 78].flatMap((x) => [26, 74].map((y) => `<circle cx="${x}" cy="${y}" r="2" fill="#2b2620" stroke="none"/>`)).join('')}`,
  },
  {
    id: 'trappe-ouverte', name: 'Trappe ouverte', category: 'donjon', tags: ['trappe', 'cave', 'passage', 'échelle', 'niveau', 'descendre'], w: 1, h: 1,
    body: `<rect x="8" y="8" width="84" height="84" rx="3" fill="#5f3b1f" stroke-width="${SW}"/>
<rect x="16" y="16" width="68" height="68" fill="#0f0d12" stroke-width="3"/>
<rect x="16" y="16" width="68" height="68" fill="url(#iron)" fill-opacity="0.25" stroke="none"/>
<path d="M30 16 V84 M70 16 V84" stroke="url(#wood)" stroke-width="7"/><path d="M30 16 V84 M70 16 V84" stroke-width="1.5"/>
${[26, 44, 62, 78].map((y, i) => `<path d="M30 ${y} H70" stroke="#a46a3a" stroke-opacity="${(1 - i * 0.25).toFixed(2)}" stroke-width="5"/>`).join('')}
<rect x="16" y="16" width="68" height="68" fill="none" stroke-width="3"/>
<path d="M8 8 H92" stroke="#8a8680" stroke-width="5"/>`,
  },
  {
    id: 'escalier-descendant', name: 'Escalier qui descend', category: 'donjon', tags: ['escalier', 'marches', 'descendre', 'cave', 'niveau'], w: 2, h: 2,
    body: `<rect x="14" y="14" width="172" height="172" fill="#141118" stroke-width="${SW + 0.5}"/>
${Array.from({ length: 8 }, (_, i) => {
      const y = 14 + i * 21.5;
      const inset = i * 5;
      const c = Math.max(24, 178 - i * 22);
      return `<rect x="${14 + inset}" y="${y}" width="${172 - inset * 2}" height="21.5" fill="rgb(${c},${c - 6},${c - 4})" stroke-width="${i < 5 ? 2.5 : 1.5}"/>`;
    }).join('')}
<path d="M14 14 L54 186 M186 14 L146 186" stroke="#2b2620" stroke-width="3" stroke-opacity="0.6"/>
<path d="M14 14 V186 M186 14 V186" stroke-width="${SW + 2}"/>
<path d="M18 17 H182" stroke="#fff" stroke-opacity="0.4" stroke-width="2"/>`,
  },
  {
    id: 'marches-rondes', name: 'Marches arrondies', category: 'batiments', tags: ['marches', 'escalier', 'perron', 'temple', 'entrée'], w: 2, h: 1,
    body: `${[0, 1, 2].map((i) => `<path d="M${10 + i * 14} 10 A${90 - i * 14} ${80 - i * 18} 0 0 0 ${190 - i * 14} 10 Z" fill="${['#a19b92', '#b7b2aa', '#cdc8bf'][i]}" stroke-width="${i === 0 ? SW : 3}"/>`).join('')}
${shine('M44 14 A56 44 0 0 0 156 14', '#ffffff', 0.6)}`,
  },
  {
    id: 'fissures', name: 'Fissures', category: 'donjon', tags: ['fissure', 'sol', 'mur', 'ruine', 'tremblement'], w: 2, h: 2,
    body: (() => {
      const r = rand(571);
      let o = '';
      const crack = (x: number, y: number, a: number, len: number, w: number, depth: number): string => {
        let s = '';
        let px = x;
        let py = y;
        let d = `M${px.toFixed(1)} ${py.toFixed(1)}`;
        const n = 5;
        for (let i = 0; i < n; i++) {
          a += (r() - 0.5) * 0.9;
          px += Math.cos(a) * (len / n);
          py += Math.sin(a) * (len / n);
          d += ` L${px.toFixed(1)} ${py.toFixed(1)}`;
          if (depth > 0 && r() < 0.35) s += crack(px, py, a + (r() < 0.5 ? 0.9 : -0.9), len * 0.45, w * 0.6, depth - 1);
        }
        return `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w.toFixed(1)}"/>` + s;
      };
      for (let i = 0; i < 4; i++) o += crack(100, 100, (i / 4) * Math.PI * 2 + r(), 80, 3.2, 2);
      return o;
    })(),
  },
  {
    id: 'cercle-rituel', name: 'Cercle rituel', category: 'donjon', tags: ['cercle', 'magie', 'rituel', 'invocation', 'culte'], w: 2, h: 2,
    body: (() => {
      const star = Array.from({ length: 5 }, (_, i) => { const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5; return `${(100 + Math.cos(a) * 62).toFixed(1)} ${(100 + Math.sin(a) * 62).toFixed(1)}`; });
      let o = `<circle cx="100" cy="100" r="86" fill="#9b2f2f" fill-opacity="0.12" stroke="#8c2a2a" stroke-width="4"/><circle cx="100" cy="100" r="74" fill="none" stroke="#8c2a2a" stroke-width="2.5"/>`;
      o += `<path d="M${star.join(' L')} Z" fill="none" stroke="#8c2a2a" stroke-width="3"/>`;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const x = 100 + Math.cos(a) * 80;
        const y = 100 + Math.sin(a) * 80;
        o += `<path d="M${(x - 3).toFixed(1)} ${(y - 3).toFixed(1)} l6 6 M${(x + 3).toFixed(1)} ${(y - 3).toFixed(1)} l-6 6" stroke="#8c2a2a" stroke-width="1.8"/>`;
      }
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
        o += candle(100 + Math.cos(a) * 62, 100 + Math.sin(a) * 62);
      }
      return o;
    })(),
  },
  // ─── Intérieur (série 2) ───
  {
    id: 'evier', name: 'Évier', category: 'mobilier', tags: ['évier', 'cuisine', 'lavabo', 'bassine'], w: 1, h: 1,
    body: `<rect x="8" y="16" width="84" height="70" rx="5" fill="url(#wood)" stroke-width="${SW}"/>
<rect x="18" y="26" width="64" height="50" rx="10" fill="url(#metal)" stroke-width="3.5"/>
<rect x="24" y="32" width="52" height="38" rx="7" fill="#8fc9d6" stroke-width="2"/>
<circle cx="50" cy="60" r="3" fill="#55524e" stroke-width="1.5"/>
<path d="M50 14 V30" stroke="#7c776f" stroke-width="5"/><circle cx="50" cy="14" r="4" fill="#c9a24a" stroke-width="2"/>`,
  },
  {
    id: 'paravent', name: 'Paravent', category: 'mobilier', tags: ['paravent', 'chambre', 'bain', 'cloison'], w: 2, h: 1,
    body: `<path d="M12 60 L60 30 L108 60 L156 30 L190 52" fill="none" stroke="${INK}" stroke-width="16" stroke-linejoin="miter"/>
<path d="M12 60 L60 30 L108 60 L156 30 L190 52" fill="none" stroke="#8c5a3a" stroke-width="10" stroke-linejoin="miter"/>
<path d="M12 60 L60 30 L108 60 L156 30 L190 52" fill="none" stroke="#e8c97a" stroke-width="3" stroke-dasharray="6 5"/>
${[12, 60, 108, 156, 190].map((x, i) => `<circle cx="${x}" cy="${[60, 30, 60, 30, 52][i]}" r="5" fill="#5e3d22" stroke-width="2"/>`).join('')}`,
  },
  {
    id: 'piano', name: 'Piano', category: 'mobilier', tags: ['piano', 'clavecin', 'musique', 'salon', 'manoir'], w: 2, h: 1,
    body: `<rect x="10" y="12" width="180" height="56" rx="5" fill="#3a2a22" stroke-width="${SW}"/>
<rect x="16" y="16" width="168" height="40" rx="3" fill="#4e382c" stroke-width="2"/>${shine('M20 20 H180', '#c9a27a', 0.4)}
<rect x="20" y="56" width="160" height="20" fill="#f6f1e4" stroke-width="3"/>
${Array.from({ length: 19 }, (_, i) => `<path d="M${28 + i * 8} 56 V76" stroke-width="1"/>`).join('')}
${Array.from({ length: 19 }, (_, i) => (i % 7 === 2 || i % 7 === 6 ? '' : `<rect x="${26 + i * 8}" y="56" width="4.5" height="12" fill="${INK}" stroke="none"/>`)).join('')}
<rect x="76" y="80" width="48" height="14" rx="4" fill="#7a3a2e" stroke-width="3"/>`,
  },
  {
    id: 'tapis-rond', name: 'Tapis rond', category: 'mobilier', tags: ['tapis', 'rond', 'salon', 'décor'], w: 2, h: 2,
    body: `<circle cx="100" cy="100" r="86" fill="#c9b99a" stroke-width="${SW}"/>
<circle cx="100" cy="100" r="74" fill="#8c3a31" stroke-width="2.5"/><circle cx="100" cy="100" r="62" fill="#d8c8a4" stroke-width="2"/>
<circle cx="100" cy="100" r="40" fill="#5e6f8c" stroke-width="2"/><circle cx="100" cy="100" r="18" fill="#d8c8a4" stroke-width="2"/>
${Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return `<circle cx="${(100 + Math.cos(a) * 51).toFixed(1)}" cy="${(100 + Math.sin(a) * 51).toFixed(1)}" r="3" fill="#8c3a31" stroke="none"/>`; }).join('')}
${Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2; return `<path d="M${(100 + Math.cos(a) * 86).toFixed(1)} ${(100 + Math.sin(a) * 86).toFixed(1)} L${(100 + Math.cos(a) * 93).toFixed(1)} ${(100 + Math.sin(a) * 93).toFixed(1)}" stroke-width="1.5" stroke="#8a7a5a"/>`; }).join('')}`,
  },
  {
    id: 'tapis-ovale', name: 'Tapis ovale', category: 'mobilier', tags: ['tapis', 'ovale', 'chambre', 'tressé'], w: 2, h: 1,
    body: `${[0, 1, 2, 3, 4].map((i) => `<ellipse cx="100" cy="50" rx="${90 - i * 14}" ry="${40 - i * 7}" fill="${['#9a7b5a', '#c4a57a', '#7a5a7a', '#d8c8a4', '#9a7b5a'][i]}" stroke-width="${i === 0 ? SW : 2}"/>`).join('')}
${Array.from({ length: 30 }, (_, i) => { const a = (i / 30) * Math.PI * 2; return `<path d="M${(100 + Math.cos(a) * 83).toFixed(1)} ${(50 + Math.sin(a) * 36).toFixed(1)} l${(Math.cos(a + 0.6) * 6).toFixed(1)} ${(Math.sin(a + 0.6) * 4).toFixed(1)}" stroke-width="1.2" stroke="#5e4426"/>`; }).join('')}`,
  },
  {
    id: 'jarres', name: 'Jarres', category: 'mobilier', tags: ['jarre', 'amphore', 'poterie', 'cellier', 'réserve'], w: 1, h: 1,
    body: [[34, 36, 20], [68, 40, 15], [46, 72, 16]].map(([x, y, s], k) => `<circle cx="${x + 4}" cy="${y + 5}" r="${s}" fill="#141226" fill-opacity="0.35" stroke="none" filter="url(#sh)"/><circle cx="${x}" cy="${y}" r="${s}" fill="${['#c47a4a', '#b0663c', '#d08a56'][k]}" stroke-width="3.5"/><circle cx="${x}" cy="${y}" r="${s * 0.45}" fill="#5e3420" stroke-width="2.5"/><path d="M${x - s * 0.7} ${y - s * 0.4} A${s * 0.8} ${s * 0.8} 0 0 1 ${x - s * 0.1} ${y - s * 0.8}" fill="none" stroke="#f3c79a" stroke-width="2.5" stroke-opacity="0.8"/>`).join(''),
  },
  {
    id: 'etabli', name: 'Établi', category: 'mobilier', tags: ['établi', 'outils', 'atelier', 'forge', 'menuisier'], w: 2, h: 1,
    body: `<rect x="8" y="18" width="184" height="66" rx="4" fill="url(#wood)"/>${planks(8, 18, 184, 66, 2, false, 581)}
<rect x="8" y="18" width="184" height="66" rx="4" fill="none" stroke-width="${SW}"/>
<path d="M30 30 L70 34" stroke="#7a5a32" stroke-width="5"/><rect x="66" y="27" width="18" height="12" rx="2" fill="url(#metal)" stroke-width="2.5" transform="rotate(6 75 33)"/>
<path d="M98 30 V66" stroke="#7a5a32" stroke-width="5"/><path d="M90 66 h16 l-4 10 h-8 z" fill="url(#metal)" stroke-width="2.5"/>
<path d="M124 56 L170 44" stroke="url(#metal)" stroke-width="6"/><path d="M124 56 L170 44" fill="none" stroke-width="1.5"/><rect x="112" y="52" width="14" height="10" rx="2" fill="#7a5a32" stroke-width="2" transform="rotate(-15 119 57)"/>
<circle cx="40" cy="64" r="4" fill="#9a958c" stroke-width="1.5"/><circle cx="52" cy="70" r="3" fill="#9a958c" stroke-width="1.5"/><path d="M146 28 h14 M150 24 v8" stroke-width="2"/>
${shine('M14 22 H186', '#ffe2b8')}`,
  },
  {
    id: 'lanterne', name: 'Lanterne', category: 'lumieres', tags: ['lanterne', 'lumière', 'lampe'], w: 1, h: 1,
    body: `<circle cx="50" cy="50" r="40" fill="#f6c45a" fill-opacity="0.22" stroke="none"/>
<rect x="34" y="34" width="32" height="32" rx="5" fill="#4a4540" stroke-width="3.5"/>
<rect x="39" y="39" width="22" height="22" rx="3" fill="url(#fire)" stroke-width="2"/>
<path d="M50 39 V61 M39 50 H61" stroke-width="2"/><circle cx="50" cy="50" r="5" fill="#4a4540" stroke-width="2"/>
<path d="M44 34 q6 -10 12 0" fill="none" stroke-width="3"/>`,
  },
  {
    id: 'vaisselle', name: 'Vaisselle', category: 'mobilier', tags: ['vaisselle', 'assiettes', 'repas', 'taverne', 'cuisine'], w: 1, h: 1,
    body: `${plate(32, 34, 14)}${plate(66, 62, 12)}${mug(68, 26)}${mug(28, 72)}
<path d="M40 30 q4 6 -2 10" fill="#d4776a" stroke-width="1.5"/><circle cx="70" cy="58" r="4" fill="#e6b04a" stroke-width="1.2"/><circle cx="62" cy="66" r="3.5" fill="#8fae4f" stroke-width="1.2"/>
<path d="M48 48 l10 -2 M48 54 l10 4" stroke="#7c776f" stroke-width="2.5"/>`,
  },
  {
    id: 'livres', name: 'Pile de livres', category: 'mobilier', tags: ['livres', 'bibliothèque', 'grimoire', 'étude'], w: 1, h: 1,
    body: [['#6e4b8a', 0, -8], ['#8c3a31', 8, 4], ['#3e5d8c', -6, 10], ['#4e6b3a', 4, -2]].map(([c, dx, rot], i) => `<g transform="rotate(${rot} 50 50) translate(${dx} ${i * -3})"><rect x="22" y="30" width="56" height="40" rx="3" fill="${c}" stroke-width="3"/><path d="M28 30 V70" stroke="#e8d9a8" stroke-width="2.5"/><rect x="72" y="33" width="4" height="34" fill="#f3ead2" stroke="none"/></g>`).join('') + `<path d="M38 46 h28 M38 52 h20" stroke="#e0b040" stroke-width="2" transform="rotate(-2 50 50) translate(4 -9)"/>`,
  },
  {
    id: 'panier-legumes', name: 'Panier de légumes', category: 'mobilier', tags: ['panier', 'légumes', 'marché', 'cuisine', 'ferme'], w: 1, h: 1,
    body: `<ellipse cx="54" cy="56" rx="38" ry="32" fill="#141226" fill-opacity="0.3" stroke="none" filter="url(#sh)"/>
<ellipse cx="50" cy="50" rx="38" ry="32" fill="url(#straw)" stroke-width="${SW}"/>
${Array.from({ length: 6 }, (_, i) => `<ellipse cx="50" cy="50" rx="${36 - i * 0.5}" ry="${30 - i * 0.5}" fill="none" stroke="#a8862f" stroke-width="1" stroke-dasharray="3 4" stroke-dashoffset="${i * 2}"/>`).join('')}
<circle cx="38" cy="44" r="9" fill="#d4453a" stroke-width="2"/><circle cx="56" cy="40" r="8" fill="#8fae4f" stroke-width="2"/><circle cx="62" cy="58" r="9" fill="#e6943a" stroke-width="2"/>
<path d="M30 60 L50 54 L46 62 Z" fill="#e6943a" stroke-width="1.8"/><path d="M30 60 l-6 -4 M30 60 l-6 2" stroke="#4f7330" stroke-width="2"/>
<circle cx="46" cy="66" r="6" fill="#7a4a8a" stroke-width="1.8"/>`,
  },
  {
    id: 'table-nuit', name: 'Table de nuit', category: 'mobilier', tags: ['table de nuit', 'chevet', 'chambre'], w: 1, h: 1,
    body: `<rect x="18" y="18" width="64" height="64" rx="5" fill="url(#wood)"/>${grain(18, 18, 64, 64, 591)}
<rect x="18" y="18" width="64" height="64" rx="5" fill="none" stroke-width="${SW}"/>
${candle(40, 42)}<rect x="52" y="52" width="20" height="16" rx="2" fill="#8c3a31" stroke-width="2" transform="rotate(12 62 60)"/>
${shine('M22 22 H78', '#ffe2b8')}`,
  },
  // ─── Région (symboles de carte de région, vus de côté) ───
  ...[1, 2, 3].map((v) => ({
    id: `r-montagne-${v}`, name: `Montagne ${v}`, category: 'region' as const, tags: ['montagne', 'relief', 'chaîne', 'région'], w: 2, h: 2,
    body: mountain(600 + v, { snow: v === 3 ? 0.28 : 0, twin: v === 2 }),
  })),
  ...[1, 2].map((v) => ({
    id: `r-pic-${v}`, name: `Pic enneigé ${v}`, category: 'region' as const, tags: ['montagne', 'pic', 'neige', 'sommet', 'région'], w: 2, h: 2,
    body: mountain(620 + v, { snow: 0.45, sharp: true, twin: v === 2 }),
  })),
  ...[1, 2].map((v) => ({
    id: `r-colline-${v}`, name: `Colline ${v}`, category: 'region' as const, tags: ['colline', 'relief', 'région'], w: 2, h: 1,
    body: hill(640 + v),
  })),
  ...[1, 2, 3].map((v) => ({
    id: `r-feuillu-${v}`, name: `Arbre (région) ${v}`, category: 'region' as const, tags: ['arbre', 'forêt', 'feuillu', 'région'], w: 1, h: 1,
    body: smallTree(660 + v),
  })),
  ...[1, 2].map((v) => ({
    id: `r-sapin-${v}`, name: `Sapin (région) ${v}`, category: 'region' as const, tags: ['sapin', 'conifère', 'forêt', 'région'], w: 1, h: 1,
    body: smallPine(680 + v),
  })),
  {
    id: 'r-roseaux', name: 'Marais', category: 'region', tags: ['marais', 'roseaux', 'marécage', 'région'], w: 1, h: 1,
    body: `<path d="M14 70 h26 M52 64 h30 M22 84 h40" stroke="#4b8ea3" stroke-width="3"/>
${[[30, 66], [62, 60], [44, 80]].map(([x, y]) => `<path d="M${x - 8} ${y} q2 -16 -4 -26 M${x} ${y} q0 -20 2 -32 M${x + 8} ${y} q-1 -14 6 -24" fill="none" stroke="#4f6b30" stroke-width="3"/><ellipse cx="${x + 2}" cy="${y - 30}" rx="3" ry="6" fill="#8a5a32" stroke-width="1.5"/>`).join('')}`,
  },
  {
    id: 'r-village', name: 'Village', category: 'region', tags: ['village', 'hameau', 'maisons', 'lieu', 'région'], w: 1, h: 1,
    body: [[30, 50, 1], [62, 42, 0.9], [50, 72, 1.05]].map(([x, y, k]) => house(x, y, k)).join(''),
  },
  {
    id: 'r-ville', name: 'Ville', category: 'region', tags: ['ville', 'cité', 'remparts', 'lieu', 'région'], w: 2, h: 2,
    body: `<ellipse cx="104" cy="112" rx="88" ry="78" fill="#141226" fill-opacity="0.3" stroke="none" filter="url(#sh)"/>
<ellipse cx="100" cy="108" rx="84" ry="72" fill="#d8c9a6" stroke-width="${SW}"/>
<ellipse cx="100" cy="108" rx="84" ry="72" fill="none" stroke="#8a847c" stroke-width="10"/>
<ellipse cx="100" cy="108" rx="84" ry="72" fill="none" stroke-width="2.5" stroke-dasharray="7 5"/>
${[[52, 92, 1.3], [86, 70, 1.4], [132, 84, 1.3], [64, 132, 1.3], [118, 130, 1.4], [150, 116, 1.1], [40, 120, 1.0]].map(([x, y, k]) => house(x, y, k)).join('')}
${tower(100, 104, 1.5)}
${[[16, 108], [184, 108], [100, 36], [100, 180]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="#b7b2aa" stroke-width="3"/>`).join('')}`,
  },
  {
    id: 'r-chateau', name: 'Château', category: 'region', tags: ['château', 'forteresse', 'seigneur', 'lieu', 'région'], w: 2, h: 2,
    body: `<ellipse cx="104" cy="170" rx="84" ry="18" fill="#141226" fill-opacity="0.35" stroke="none" filter="url(#sh)"/>
<rect x="36" y="96" width="128" height="72" fill="url(#stone)" stroke-width="${SW}"/>
${crenels(36, 96, 128)}
<path d="M92 168 v-28 a8 8 0 0 1 16 0 v28 z" fill="#3a2a22" stroke-width="3"/>
<rect x="74" y="50" width="52" height="60" fill="url(#stone)" stroke-width="${SW}"/>${crenels(74, 50, 52)}
<rect x="94" y="70" width="12" height="18" rx="6" fill="#3a2a22" stroke-width="2.5"/>
${tower(36, 96, 1.25)}${tower(164, 96, 1.25)}
<path d="M100 50 V18" stroke-width="3"/><path d="M100 18 l26 8 l-26 8 z" fill="#c4453a" stroke-width="2.5"/>
<path d="M44 120 h112 M44 146 h112" stroke-width="1.6" stroke-opacity="0.5"/>`,
  },
  {
    id: 'r-tour', name: 'Tour', category: 'region', tags: ['tour', 'mage', 'guet', 'lieu', 'région'], w: 1, h: 1,
    body: `<ellipse cx="54" cy="88" rx="22" ry="7" fill="#141226" fill-opacity="0.35" stroke="none" filter="url(#sh)"/>${tower(50, 90, 1.55)}`,
  },
  {
    id: 'r-ruines', name: 'Ruines', category: 'region', tags: ['ruines', 'vestiges', 'ancien', 'lieu', 'région'], w: 1, h: 1,
    body: `<ellipse cx="52" cy="82" rx="40" ry="9" fill="#141226" fill-opacity="0.3" stroke="none" filter="url(#sh)"/>
<path d="M14 84 V52 l8 -6 l6 8 V84 z" fill="url(#stone)" stroke-width="3.5"/>
<path d="M36 84 V34 l7 -6 l5 10 l6 -4 V84 z" fill="url(#stone)" stroke-width="3.5"/>
<path d="M62 84 V58 l10 4 l6 -6 l8 8 V84 z" fill="url(#stone)" stroke-width="3.5"/>
<path d="M42 84 v-14 a6 6 0 0 1 12 0 v14" fill="#3a3530" stroke-width="2.5"/>
<path d="M20 66 h6 M66 72 h12 M40 50 h10" stroke-width="1.6"/>
<path d="M30 84 l6 -4 l5 4 z M80 84 l4 -6 l6 6 z" fill="#b7b2aa" stroke-width="2"/>`,
  },
  {
    id: 'r-grotte', name: 'Grotte', category: 'region', tags: ['grotte', 'caverne', 'antre', 'donjon', 'lieu', 'région'], w: 1, h: 1,
    body: `<ellipse cx="54" cy="84" rx="42" ry="9" fill="#141226" fill-opacity="0.35" stroke="none" filter="url(#sh)"/>
<path d="M8 84 L22 44 L46 24 L70 34 L92 84 Z" fill="#b4ab9e" stroke-width="${SW}"/>
<path d="M46 24 L52 52 L92 84 Z" fill="#8a8178" stroke="none"/>
<path d="M8 84 L22 44 L46 24 L70 34 L92 84 Z" fill="none" stroke-width="${SW}"/>
<path d="M32 84 C32 62 40 54 50 54 C60 54 68 62 68 84 Z" fill="#1f1a1e" stroke-width="3.5"/>
<path d="M60 40 l10 8 M74 56 l8 10 M64 50 l6 10" stroke-width="1.8"/>`,
  },
  {
    id: 'r-port', name: 'Port', category: 'region', tags: ['port', 'quai', 'mer', 'bateau', 'lieu', 'région'], w: 2, h: 2,
    body: `<path d="M0 140 C50 128 150 132 200 120 V200 H0 Z" fill="#8fcac6" stroke="none"/>
<path d="M0 140 C50 128 150 132 200 120" fill="none" stroke-width="3.5"/>
<path d="M30 168 q10 -5 20 0 M120 176 q10 -5 20 0 M150 152 q8 -4 16 0" fill="none" stroke="#eefaf8" stroke-width="2.5"/>
<rect x="86" y="128" width="16" height="56" fill="url(#wood)" stroke-width="3"/><rect x="102" y="166" width="40" height="12" fill="url(#wood)" stroke-width="3"/>
${[[40, 96, 1.2], [76, 84, 1.3], [118, 92, 1.25], [156, 82, 1.1], [58, 118, 1.1]].map(([x, y, k]) => house(x, y, k)).join('')}
${ship(160, 168, 0.75)}`,
  },
  {
    id: 'r-camp', name: 'Campement', category: 'region', tags: ['camp', 'tentes', 'bivouac', 'armée', 'lieu', 'région'], w: 1, h: 1,
    body: `<ellipse cx="52" cy="80" rx="40" ry="10" fill="#141226" fill-opacity="0.3" stroke="none" filter="url(#sh)"/>
${[[30, 62, '#c9b27a'], [68, 56, '#b5523f'], [52, 80, '#c9b27a']].map(([x, y, c]) => `<path d="M${(x as number) - 16} ${y} L${x} ${(y as number) - 24} L${(x as number) + 16} ${y} Z" fill="${c}" stroke-width="3"/><path d="M${x} ${(y as number) - 24} V${y} M${x} ${(y as number) - 24} l-4 -6" stroke-width="2"/>`).join('')}
<circle cx="80" cy="82" r="6" fill="url(#fire)" stroke-width="2"/>`,
  },
  {
    id: 'r-temple', name: 'Temple', category: 'region', tags: ['temple', 'sanctuaire', 'ancien', 'lieu', 'région'], w: 1, h: 1,
    body: `<ellipse cx="54" cy="84" rx="40" ry="8" fill="#141226" fill-opacity="0.3" stroke="none" filter="url(#sh)"/>
<path d="M14 40 L50 16 L86 40 Z" fill="#d9d4cb" stroke-width="3.5"/>
<rect x="16" y="40" width="68" height="8" fill="#c6c1b8" stroke-width="3"/>
${[24, 40, 56, 72].map((x) => `<rect x="${x}" y="48" width="8" height="30" fill="url(#stone)" stroke-width="2.5"/>`).join('')}
<rect x="10" y="78" width="80" height="8" fill="#b7b2aa" stroke-width="3"/>`,
  },
  {
    id: 'r-volcan', name: 'Volcan', category: 'region', tags: ['volcan', 'lave', 'montagne', 'feu', 'région'], w: 3, h: 3,
    body: `<ellipse cx="156" cy="268" rx="132" ry="22" fill="#141226" fill-opacity="0.35" stroke="none" filter="url(#sh)"/>
<path d="M20 264 L118 96 L182 96 L280 264 Z" fill="#9a8478" stroke-width="${SW}"/>
<path d="M150 104 L176 264 L280 264 L182 96 Z" fill="#6e5a58"/>
${Array.from({ length: 10 }, (_, i) => { const y = 118 + i * 14; const x = 182 + ((y - 96) * 98) / 168 - 26 - i; return `<path d="M${x.toFixed(1)} ${y} l${(10 + i).toFixed(1)} ${(6 + i * 0.6).toFixed(1)}" stroke-width="1.8" stroke-opacity="0.7"/>`; }).join('')}
<path d="M20 264 L118 96 L182 96 L280 264 Z" fill="none" stroke-width="${SW}"/>
<ellipse cx="150" cy="96" rx="32" ry="8" fill="#e0532a" stroke-width="3.5"/>
<path d="M134 98 C130 130 142 150 128 190 C124 204 132 214 126 230" fill="none" stroke="#e0532a" stroke-width="7"/><path d="M134 98 C130 130 142 150 128 190" fill="none" stroke="#f8c23d" stroke-width="2.5"/>
<path d="M164 100 C170 128 160 150 172 176" fill="none" stroke="#e0532a" stroke-width="6"/>
<path d="M140 84 C120 60 150 50 136 28 C160 36 170 20 160 6 C186 20 178 44 196 50 C180 62 170 70 160 84 Z" fill="#7a7480" fill-opacity="0.8" stroke-width="3"/>`,
  },
  {
    id: 'r-navire', name: 'Navire', category: 'region', tags: ['navire', 'bateau', 'mer', 'voilier', 'région'], w: 1, h: 1,
    body: ship(50, 70, 1.1),
  },
  {
    id: 'r-rose-vents', name: 'Rose des vents', category: 'region', tags: ['rose des vents', 'boussole', 'nord', 'décor', 'région'], w: 3, h: 3,
    body: (() => {
      const pt = (a: number, r: number) => `${(150 + Math.sin(a) * r).toFixed(1)} ${(150 - Math.cos(a) * r).toFixed(1)}`;
      let o = `<circle cx="150" cy="150" r="104" fill="#f4ead2" fill-opacity="0.5" stroke-width="3"/><circle cx="150" cy="150" r="96" fill="none" stroke-width="1.5"/>`;
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        o += `<path d="M${pt(a, 96)} L${pt(a, i % 4 === 0 ? 86 : 91)}" stroke-width="1.5"/>`;
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        o += `<path d="M150 150 L${pt(a - 0.12, 30)} L${pt(a, 64)} Z" fill="#b8a27a" stroke-width="2"/><path d="M150 150 L${pt(a + 0.12, 30)} L${pt(a, 64)} Z" fill="#f4ead2" stroke-width="2"/>`;
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        o += `<path d="M150 150 L${pt(a - 0.2, 26)} L${pt(a, 92)} Z" fill="${i === 0 ? '#9b2f2f' : '#4a3a2a'}" stroke-width="2.5"/><path d="M150 150 L${pt(a + 0.2, 26)} L${pt(a, 92)} Z" fill="#f4ead2" stroke-width="2.5"/>`;
      }
      o += `<circle cx="150" cy="150" r="8" fill="#c9a24a" stroke-width="2.5"/>`;
      o += `<text x="150" y="38" text-anchor="middle" font-family="Georgia, serif" font-size="28" font-weight="bold" fill="#4a2a1c" stroke="none">N</text>`;
      return o;
    })(),
  },
  // ─── Région : mer et côtes ───
  {
    id: 'r-vagues', name: 'Vagues', category: 'region', tags: ['vagues', 'mer', 'océan', 'houle', 'région'], w: 1, h: 1,
    body: [[18, 40], [52, 62], [30, 82]].map(([x, y]) => `<path d="M${x} ${y} q8 -14 18 -8 q8 5 2 10 q-4 2 -6 -2 M${x + 20} ${y - 2} q8 -8 16 -2" fill="none" stroke="#24485e" stroke-width="3"/><path d="M${x - 4} ${y + 4} q20 6 44 -2" fill="none" stroke="#24485e" stroke-width="2" stroke-opacity="0.6"/>`).join(''),
  },
  {
    id: 'r-recifs', name: 'Récifs', category: 'region', tags: ['récifs', 'écueils', 'rochers', 'mer', 'région'], w: 1, h: 1,
    body: `${[[28, 44, 12], [58, 58, 15], [40, 74, 9], [74, 34, 8]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y + r * 0.3}" rx="${r * 1.6}" ry="${r * 0.6}" fill="none" stroke="#f2fbf8" stroke-width="3" stroke-opacity="0.9"/><path d="M${x - r} ${y + r * 0.3} L${x - r * 0.4} ${y - r * 0.8} L${x + r * 0.3} ${y - r * 0.5} L${x + r} ${y + r * 0.3} Z" fill="#8a8178" stroke-width="2.5"/><path d="M${x - r * 0.4} ${y - r * 0.8} L${x} ${y + r * 0.3}" stroke-width="1.5" stroke-opacity="0.7"/>`).join('')}`,
  },
  {
    id: 'r-phare', name: 'Phare', category: 'region', tags: ['phare', 'côte', 'mer', 'lumière', 'lieu', 'région'], w: 1, h: 1,
    body: `<ellipse cx="54" cy="90" rx="30" ry="6" fill="#141226" fill-opacity="0.35" stroke="none" filter="url(#sh)"/>
<path d="M22 90 L30 80 L72 80 L80 90 Z" fill="#8a8178" stroke-width="3"/>
<path d="M38 80 L42 30 L58 30 L62 80 Z" fill="#f1ebe0" stroke-width="3.5"/>
<path d="M40 62 L60 62 L61 70 L39 70 Z M41 44 L59 44 L60 52 L40 52 Z" fill="#b5523f" stroke="none"/>
<path d="M38 80 L42 30 L58 30 L62 80 Z" fill="none" stroke-width="3.5"/>
<rect x="40" y="18" width="20" height="12" fill="#f8d36a" stroke-width="3"/><path d="M37 18 L50 8 L63 18 Z" fill="#4e5a7a" stroke-width="3"/>
<path d="M62 22 L92 12 M62 26 L94 28 M38 22 L8 12 M38 26 L6 28" stroke="#e0a830" stroke-width="2" stroke-opacity="0.8"/>`,
  },
  {
    id: 'r-baleine', name: 'Baleine', category: 'region', tags: ['baleine', 'mer', 'monstre', 'décor', 'région'], w: 2, h: 1,
    body: `<path d="M20 70 C30 40 90 30 140 44 C160 50 170 60 176 58 L190 40 L186 62 L196 76 L176 70 C150 80 60 86 20 70 Z" fill="#6f8aa0" stroke-width="${SW}"/>
<path d="M30 72 C70 84 140 80 172 70" fill="none" stroke="#e9e2cf" stroke-width="7" stroke-opacity="0.8"/>
<circle cx="44" cy="58" r="3" fill="${INK}" stroke="none"/><path d="M28 66 q10 4 22 2" fill="none" stroke-width="2"/>
<path d="M64 38 q-6 -16 -16 -22 M64 38 q2 -18 10 -26 M64 38 q6 -14 18 -16" fill="none" stroke="#5e8ea6" stroke-width="2.5"/>
<path d="M70 48 q14 -4 26 0 M100 46 q14 -2 24 2" fill="none" stroke-width="1.6" stroke-opacity="0.6"/>
<path d="M8 84 q12 -6 24 0 q12 6 24 0 M140 88 q12 -6 24 0" fill="none" stroke="#24485e" stroke-width="2.5"/>`,
  },
  {
    id: 'r-serpent-mer', name: 'Serpent de mer', category: 'region', tags: ['serpent de mer', 'monstre', 'mer', 'décor', 'région'], w: 3, h: 2,
    body: (() => {
      const hump = (x: number, r: number) => `<path d="M${x - r} 140 C${x - r} ${140 - r * 1.6} ${x + r} ${140 - r * 1.6} ${x + r} 140" fill="#4f8a6a" stroke-width="${SW}"/><path d="M${x - r * 0.5} ${140 - r * 0.9} l6 -8 l4 8 M${x + r * 0.1} ${140 - r * 1.15} l6 -8 l4 8" fill="#c9b27a" stroke-width="2"/><path d="M${x - r - 6} 142 q${r + 6} 8 ${r * 2 + 12} 0" fill="none" stroke="#24485e" stroke-width="2.5"/>`;
      return `${hump(150, 26)}${hump(220, 20)}<path d="M246 140 q14 -18 30 -8" fill="none" stroke="#4f8a6a" stroke-width="9"/><path d="M246 140 q14 -18 30 -8" fill="none" stroke-width="2"/>
<path d="M60 140 C60 90 70 50 96 40 C120 30 138 46 128 60 C120 70 104 62 100 74 C96 90 100 120 104 140 Z" fill="#4f8a6a" stroke-width="${SW}"/>
<path d="M96 40 C84 30 70 34 62 44 L80 52 Z" fill="#4f8a6a" stroke-width="3.5"/>
<path d="M62 44 L48 46 L60 52 L46 58 L66 56" fill="#c4453a" stroke-width="2.5"/>
<circle cx="88" cy="42" r="4" fill="#f8d36a" stroke-width="2"/>
<path d="M100 36 l6 -14 l6 12 M112 40 l10 -12 l2 14" fill="#c9b27a" stroke-width="2.5"/>
<path d="M74 80 q14 4 24 -2 M72 100 q14 4 26 -2 M74 120 q14 4 26 -2" fill="none" stroke="#e1d9a8" stroke-width="2.5"/>
<path d="M40 146 q20 -8 40 0 q20 8 40 0" fill="none" stroke="#24485e" stroke-width="2.5"/>`;
    })(),
  },
  {
    id: 'r-kraken', name: 'Kraken', category: 'region', tags: ['kraken', 'pieuvre', 'monstre', 'mer', 'décor', 'région'], w: 2, h: 2,
    body: (() => {
      const tent = (x: number, h: number, curl: number) => `<path d="M${x - 9} 160 C${x - 12} ${160 - h * 0.5} ${x + curl} ${160 - h * 0.8} ${x + curl * 0.6} ${160 - h} C${x + curl * 1.2} ${160 - h - 10} ${x + curl * 1.6} ${160 - h + 4} ${x + curl * 1.1} ${160 - h + 8} C${x + curl * 0.4} ${160 - h * 0.7} ${x + 10} ${160 - h * 0.4} ${x + 9} 160 Z" fill="#9a4a62" stroke-width="3.5"/>${[0.3, 0.5, 0.7].map((t) => `<circle cx="${(x + curl * t * 0.4).toFixed(1)}" cy="${(160 - h * t).toFixed(1)}" r="2.6" fill="#e8c2b8" stroke-width="1.2"/>`).join('')}`;
      return `${tent(40, 90, -18)}${tent(70, 120, 16)}${tent(130, 130, -16)}${tent(162, 84, 18)}
<path d="M86 160 C84 110 116 110 114 160 Z" fill="#9a4a62" stroke-width="${SW}"/><circle cx="94" cy="134" r="4" fill="#f8d36a" stroke-width="1.8"/><circle cx="108" cy="134" r="4" fill="#f8d36a" stroke-width="1.8"/>
<path d="M20 162 q20 -8 40 0 q20 8 40 0 q20 -8 40 0 q20 8 40 0" fill="none" stroke="#24485e" stroke-width="3"/>
<path d="M30 176 q14 -6 28 0 M120 178 q14 -6 28 0" fill="none" stroke="#24485e" stroke-width="2" stroke-opacity="0.6"/>`;
    })(),
  },
  {
    id: 'r-tete-vent', name: 'Tête de vent', category: 'region', tags: ['vent', 'tête de vent', 'souffle', 'décor', 'région'], w: 2, h: 2,
    body: `<path d="M60 70 C40 50 60 24 84 34 C92 14 124 16 130 38 C152 34 166 56 152 72 C168 86 156 112 134 108 C130 130 98 136 88 118 C66 130 42 112 54 94 C36 90 40 72 60 70 Z" fill="#f4ead2" stroke-width="${SW}"/>
<path d="M66 84 C64 64 80 52 100 54 C122 56 132 74 126 92 C120 110 96 116 82 106" fill="#f1d8bd" stroke-width="3"/>
<path d="M84 74 q6 -6 12 0 M108 72 q6 -6 12 0" fill="none" stroke-width="2.5"/><circle cx="90" cy="78" r="2.5" fill="${INK}" stroke="none"/><circle cx="114" cy="76" r="2.5" fill="${INK}" stroke="none"/>
<circle cx="80" cy="92" r="7" fill="#e8a59a" fill-opacity="0.7" stroke="none"/><circle cx="122" cy="90" r="7" fill="#e8a59a" fill-opacity="0.7" stroke="none"/>
<path d="M100 82 q4 6 0 10" fill="none" stroke-width="2"/><ellipse cx="102" cy="100" rx="5" ry="4" fill="#8c3a31" stroke-width="2"/>
<path d="M110 100 C140 104 164 110 194 104 M108 106 C140 118 160 130 190 132 M106 96 C134 90 160 80 186 82" fill="none" stroke-width="2.2" stroke-dasharray="14 6"/>`,
  },
  // ─── Région : politique ───
  ...([
    ['Chevron', '#2f5f9e', `<path d="M24 74 L50 44 L76 74 L76 60 L50 30 L24 60 Z" fill="#e0b040" stroke-width="2.5"/>`],
    ['Croix', '#b03a2e', `<path d="M44 22 H56 V48 H78 V60 H56 V92 H44 V60 H22 V48 H44 Z" fill="#f1ebe0" stroke-width="2.5"/>`],
    ['Tour', '#3f7d3a', `<path d="M38 76 V44 H34 V34 H40 V38 H46 V34 H54 V38 H60 V34 H66 V44 H62 V76 Z" fill="#e0b040" stroke-width="2.5"/><path d="M46 76 V64 a4 4 0 0 1 8 0 V76 Z" fill="#3f7d3a" stroke-width="2"/>`],
    ['Étoile', '#6d3f8f', `<path d="M50 28 L56 46 L75 46 L60 57 L66 76 L50 64 L34 76 L40 57 L25 46 L44 46 Z" fill="#f1ebe0" stroke-width="2.5"/>`],
  ] as const).map(([n, c, charge], i) => ({
    id: `r-blason-${i + 1}`, name: `Blason ${n.toLowerCase()}`, category: 'region' as const, tags: ['blason', 'armoiries', 'royaume', 'héraldique', 'décor', 'région'], w: 1, h: 1,
    body: `<path d="M16 12 H84 V50 C84 74 66 88 50 96 C34 88 16 74 16 50 Z" fill="${c}" stroke-width="${SW}"/>${charge}
<path d="M22 18 H78 V50 C78 70 64 82 50 89" fill="none" stroke="#fff" stroke-width="2" stroke-opacity="0.35"/>
<path d="M16 12 H84 V50 C84 74 66 88 50 96 C34 88 16 74 16 50 Z" fill="none" stroke-width="${SW}"/>`,
  })),
  {
    id: 'r-etendard', name: 'Étendard', category: 'region', tags: ['étendard', 'drapeau', 'bannière', 'royaume', 'région'], w: 1, h: 1,
    body: `<ellipse cx="32" cy="92" rx="12" ry="4" fill="#141226" fill-opacity="0.35" stroke="none" filter="url(#sh)"/>
<path d="M30 92 V10" stroke="#6b4a2a" stroke-width="5"/><path d="M30 92 V10" stroke-width="1.5"/><circle cx="30" cy="9" r="4" fill="#e0b040" stroke-width="2"/>
<path d="M32 14 C50 8 64 22 86 14 L78 32 L88 48 C66 56 52 42 32 48 Z" fill="#b03a2e" stroke-width="3.5"/>
<path d="M50 24 L54 32 L62 32 L56 37 L58 45 L50 40 L42 45 L44 37 L38 32 L46 32 Z" fill="#e0b040" stroke-width="1.5"/>`,
  },
  {
    id: 'r-bataille', name: 'Champ de bataille', category: 'region', tags: ['bataille', 'épées', 'guerre', 'combat', 'lieu', 'région'], w: 1, h: 1,
    body: `${[[-1, 0], [1, 0]].map(([s]) => `<g transform="rotate(${s * 40} 50 54)"><path d="M47 14 L50 8 L53 14 V66 H47 Z" fill="url(#metal)" stroke-width="2.5"/><path d="M36 66 H64" stroke-width="5"/><path d="M36 66 H64" stroke="#c9a24a" stroke-width="2.5"/><rect x="46" y="68" width="8" height="16" fill="#6b4a2a" stroke-width="2"/><circle cx="50" cy="88" r="4" fill="#c9a24a" stroke-width="2"/></g>`).join('')}
<path d="M22 92 l6 -4 l4 4 M70 94 l6 -5 l5 5" fill="none" stroke="#8c3a31" stroke-width="2"/>`,
  },
  // ─── Région : terrain ───
  {
    id: 'r-pont', name: 'Pont (région)', category: 'region', tags: ['pont', 'rivière', 'arche', 'région'], w: 1, h: 1,
    body: `<path d="M6 54 H94 V70 H82 C80 58 66 54 62 66 L60 70 H40 L38 66 C34 54 20 58 18 70 H6 Z" fill="url(#stone)" stroke-width="3.5"/>
<path d="M6 54 H94" stroke-width="4"/><path d="M6 48 H94 M14 48 V54 M30 48 V54 M46 48 V54 M62 48 V54 M78 48 V54" stroke-width="2"/>
<path d="M4 80 q12 -6 24 0 q12 6 24 0 q12 -6 24 0 q12 6 24 0" fill="none" stroke="#24485e" stroke-width="2.5"/>`,
  },
  {
    id: 'r-gue', name: 'Gué', category: 'region', tags: ['gué', 'rivière', 'passage', 'pierres', 'région'], w: 1, h: 1,
    body: `${[[22, 30], [38, 42], [52, 54], [66, 64], [80, 74]].map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="${8 - (i % 2)}" ry="6" fill="#b4ab9e" stroke-width="2.5"/><path d="M${x - 10} ${y + 7} q10 4 20 0" fill="none" stroke="#f2fbf8" stroke-width="2"/>`).join('')}`,
  },
  {
    id: 'r-cascade', name: 'Cascade', category: 'region', tags: ['cascade', 'chute', 'rivière', 'falaise', 'région'], w: 1, h: 1,
    body: `<path d="M6 36 L30 24 L70 24 L94 36 L94 60 L6 60 Z" fill="#a8988c" stroke-width="3.5"/>
<path d="M6 36 L30 24 L70 24 L94 36" fill="none" stroke-width="3.5"/>
<path d="M36 24 C36 40 34 56 32 80 L68 80 C66 56 64 40 64 24 Z" fill="#8fcac6" stroke-width="3"/>
<path d="M42 30 V70 M50 28 V76 M58 30 V72" stroke="#eefaf8" stroke-width="2.5"/>
<ellipse cx="50" cy="82" rx="26" ry="8" fill="#eefaf8" stroke="#24485e" stroke-width="2"/><path d="M16 46 l8 6 M78 44 l8 8" stroke-width="1.8"/>`,
  },
  ...[1, 2].map((v) => ({
    id: `r-dunes-${v}`, name: `Dunes ${v}`, category: 'region' as const, tags: ['dunes', 'désert', 'sable', 'région'], w: 2, h: 1,
    body: (() => {
      const r = rand(700 + v);
      let o = '';
      for (let i = 0; i < 2; i++) {
        const x = 30 + i * 80 + r() * 20;
        const y = 50 + i * 20 * (v === 1 ? 1 : -0.5) + r() * 10;
        o += `<path d="M${x - 30} ${y + 16} Q${x} ${y - 26} ${x + 40} ${y + 12} Z" fill="#e8cf8f" stroke="none"/><path d="M${x} ${y - 6} Q${x + 18} ${y} ${x + 40} ${y + 12} L${x + 6} ${y + 14} Z" fill="#c9a865" stroke="none"/>`;
        o += `<path d="M${x - 30} ${y + 16} Q${x} ${y - 26} ${x + 40} ${y + 12}" fill="none" stroke-width="3"/><path d="M${x} ${y - 6} Q${x + 6} ${y + 6} ${x + 6} ${y + 14}" fill="none" stroke-width="1.8"/>`;
        for (let k = 0; k < 4; k++) o += `<path d="M${x + 10 + k * 7} ${y + 2 + k * 2} l-4 7" stroke-width="1.4" stroke-opacity="0.6"/>`;
      }
      return o;
    })(),
  })),
  {
    id: 'r-oasis', name: 'Oasis', category: 'region', tags: ['oasis', 'désert', 'palmiers', 'eau', 'lieu', 'région'], w: 1, h: 1,
    body: `<ellipse cx="52" cy="72" rx="34" ry="13" fill="#8fcac6" stroke-width="3"/><path d="M32 74 q8 -3 16 0 M58 70 q8 -3 14 0" fill="none" stroke="#eefaf8" stroke-width="2"/>
${[[30, 66, -1], [70, 64, 1], [52, 60, 0.3]].map(([x, y, s]) => `<path d="M${x} ${y} q${4 * s} -20 ${2 * s} -38" fill="none" stroke="#8a5a32" stroke-width="4"/>${[-1, -0.4, 0.4, 1].map((a) => `<path d="M${x + 2 * s} ${y - 38} q${a * 14} -8 ${a * 22} 4 q${-a * 8} -4 ${-a * 22} -4 Z" fill="#4f7d45" stroke-width="2"/>`).join('')}`).join('')}`,
  },
  {
    id: 'r-glacier', name: 'Glacier', category: 'region', tags: ['glacier', 'glace', 'neige', 'montagne', 'froid', 'région'], w: 2, h: 1,
    body: `<path d="M8 80 L30 40 L52 52 L76 20 L104 46 L128 28 L160 54 L192 80 Z" fill="#e6f1f6" stroke-width="${SW}"/>
<path d="M76 20 L84 60 L104 46 M128 28 L132 70 L160 54" fill="#b9d6e4" stroke-width="2.5"/>
<path d="M40 70 l10 -8 M60 74 l12 -10 M100 72 l14 -10 M150 72 l12 -8" stroke="#6e9ab0" stroke-width="2.5"/>
<path d="M8 80 H192" stroke-width="3"/>`,
  },
  {
    id: 'r-falaises', name: 'Falaises côtières', category: 'region', tags: ['falaise', 'côte', 'mer', 'rochers', 'région'], w: 2, h: 1,
    body: `<path d="M4 30 C40 22 80 34 120 26 C150 20 176 28 196 24 L196 70 C170 76 140 66 110 74 C80 80 40 70 4 76 Z" fill="#b4ab9e" stroke-width="${SW}"/>
<path d="M4 30 C40 22 80 34 120 26 C150 20 176 28 196 24 L196 36 C170 40 150 32 120 38 C80 46 40 34 4 42 Z" fill="#9fb070" stroke-width="2.5"/>
${Array.from({ length: 12 }, (_, i) => `<path d="M${12 + i * 16} ${44 + (i % 3) * 3} l${-3 + (i % 2) * 5} 22" stroke-width="1.8" stroke-opacity="0.7"/>`).join('')}
<path d="M4 82 q14 -5 28 0 q14 5 28 0 q14 -5 28 0 q14 5 28 0 q14 -5 28 0 q14 5 28 0 q14 -5 24 0" fill="none" stroke="#f2fbf8" stroke-width="3"/>`,
  },
  {
    id: 'r-champs', name: 'Champs cultivés', category: 'region', tags: ['champs', 'cultures', 'ferme', 'blé', 'campagne', 'région'], w: 1, h: 1,
    body: `<path d="M8 40 L52 28 L60 54 L14 66 Z" fill="#e2cd7a" stroke-width="2.5"/><path d="M52 28 L92 20 L94 46 L60 54 Z" fill="#a9bf6e" stroke-width="2.5"/><path d="M14 66 L60 54 L66 84 L20 92 Z" fill="#b89a6a" stroke-width="2.5"/><path d="M60 54 L94 46 L92 78 L66 84 Z" fill="#d6c27a" stroke-width="2.5"/>
${[0.25, 0.5, 0.75].map((t) => `<path d="M${8 + 44 * t} ${40 - 12 * t} L${14 + 46 * t} ${66 - 12 * t} M${52 + 40 * t} ${28 - 8 * t} L${60 + 34 * t} ${54 - 8 * t} M${14 + 6 * t} ${66 + 26 * t} L${60 + 6 * t} ${54 + 30 * t}" stroke-width="1.3" stroke-opacity="0.55"/>`).join('')}`,
  },
  {
    id: 'r-vignes', name: 'Vignes', category: 'region', tags: ['vignes', 'vignoble', 'vin', 'campagne', 'région'], w: 1, h: 1,
    body: `<path d="M10 24 H90 V84 H10 Z" fill="#c9b27a" fill-opacity="0.5" stroke="none"/>${[30, 46, 62, 78].map((y) => `<path d="M14 ${y} H86" stroke="#6b4a2a" stroke-width="2"/>${[20, 34, 48, 62, 76].map((x) => `<circle cx="${x}" cy="${y - 4}" r="6" fill="#5e7d3a" stroke-width="2"/><circle cx="${x + 3}" cy="${y - 1}" r="2" fill="#6d3f8f" stroke="none"/>`).join('')}`).join('')}`,
  },
  // ─── Région : lieux ───
  {
    id: 'r-moulin', name: 'Moulin', category: 'region', tags: ['moulin', 'ferme', 'campagne', 'lieu', 'région'], w: 1, h: 1,
    body: `<ellipse cx="54" cy="90" rx="24" ry="6" fill="#141226" fill-opacity="0.35" stroke="none" filter="url(#sh)"/>
<path d="M36 90 L40 46 L60 46 L64 90 Z" fill="#efe4cc" stroke-width="3.5"/><path d="M36 46 L50 30 L64 46 Z" fill="#b5523f" stroke-width="3"/>
<rect x="45" y="74" width="10" height="16" fill="#5e3d22" stroke-width="2"/>
${[45, 135, 225, 315].map((a) => `<g transform="rotate(${a} 50 42)"><path d="M50 42 V6" stroke-width="3"/><rect x="51" y="8" width="11" height="28" fill="#f4ead2" stroke-width="2"/><path d="M51 17 h11 M51 26 h11" stroke-width="1.2"/></g>`).join('')}
<circle cx="50" cy="42" r="4" fill="#6b4a2a" stroke-width="2"/>`,
  },
  {
    id: 'r-mine', name: 'Mine', category: 'region', tags: ['mine', 'filon', 'nains', 'minerai', 'lieu', 'région'], w: 1, h: 1,
    body: `<ellipse cx="52" cy="86" rx="42" ry="8" fill="#141226" fill-opacity="0.35" stroke="none" filter="url(#sh)"/>
<path d="M4 86 C10 50 30 26 54 24 C78 26 94 52 96 86 Z" fill="#a8988c" stroke-width="${SW}"/>
<path d="M54 24 C78 26 94 52 96 86 L70 86 C70 60 66 40 54 24 Z" fill="#8a7c70" stroke="none"/>
<path d="M4 86 C10 50 30 26 54 24 C78 26 94 52 96 86" fill="none" stroke-width="${SW}"/>
<path d="M34 86 V56 H66 V86" fill="#1f1a1e" stroke-width="3"/><path d="M30 56 H70" stroke="#6b4a2a" stroke-width="7"/><path d="M30 56 H70" stroke-width="2"/><path d="M36 58 V86 M64 58 V86" stroke="#6b4a2a" stroke-width="5"/>
<path d="M70 32 l14 14 M76 30 l-10 10" stroke-width="3"/><path d="M68 30 q8 -6 18 2" fill="none" stroke="#7c776f" stroke-width="3"/>`,
  },
  {
    id: 'r-abbaye', name: 'Abbaye', category: 'region', tags: ['abbaye', 'monastère', 'église', 'chapelle', 'lieu', 'région'], w: 1, h: 1,
    body: `<ellipse cx="54" cy="90" rx="40" ry="7" fill="#141226" fill-opacity="0.35" stroke="none" filter="url(#sh)"/>
<rect x="12" y="56" width="56" height="32" fill="#e6dccb" stroke-width="3.5"/><path d="M8 56 L40 38 L72 56 Z" fill="#6e5a58" stroke-width="3"/>
<rect x="64" y="34" width="22" height="54" fill="#e6dccb" stroke-width="3.5"/><path d="M60 34 L75 8 L90 34 Z" fill="#6e5a58" stroke-width="3"/>
<path d="M75 4 V14 M71 8 H79" stroke-width="2.5"/>
<path d="M70 52 v-6 a5 5 0 0 1 10 0 v6 Z" fill="#2b2620" stroke-width="1.5"/>
${[22, 38, 54].map((x) => `<path d="M${x} 78 v-10 a4 4 0 0 1 8 0 v10 Z" fill="#4e5a7a" stroke-width="1.8"/>`).join('')}`,
  },
  {
    id: 'r-cimetiere', name: 'Cimetière', category: 'region', tags: ['cimetière', 'tombes', 'mort', 'hanté', 'lieu', 'région'], w: 1, h: 1,
    body: `<rect x="8" y="30" width="84" height="60" fill="#9fb070" fill-opacity="0.5" stroke="#6b4a2a" stroke-width="2.5" stroke-dasharray="6 4"/>
${[[24, 56], [50, 50], [76, 58], [36, 80], [64, 82]].map(([x, y], i) => (i % 2 ? `<path d="M${x - 2} ${y + 8} V${y - 14} M${x - 9} ${y - 7} H${x + 5}" stroke="#d9d4cb" stroke-width="5"/><path d="M${x - 2} ${y + 8} V${y - 14} M${x - 9} ${y - 7} H${x + 5}" stroke-width="1.5"/>` : `<path d="M${x - 8} ${y + 8} V${y - 6} a8 8 0 0 1 16 0 V${y + 8} Z" fill="url(#stone)" stroke-width="2.5"/>`)).join('')}
<path d="M70 30 q-4 -18 8 -24 q-2 10 6 14" fill="none" stroke="#4f4a44" stroke-width="2.5"/>`,
  },
  {
    id: 'r-dragon', name: 'Dragon', category: 'region', tags: ['dragon', 'monstre', 'antre', 'montagne', 'décor', 'région'], w: 2, h: 2,
    body: `<ellipse cx="104" cy="184" rx="70" ry="10" fill="#141226" fill-opacity="0.35" stroke="none" filter="url(#sh)"/>
<path d="M30 184 L70 120 L100 132 L136 104 L176 184 Z" fill="#a8988c" stroke-width="${SW}"/><path d="M136 104 L146 150 L176 184 L120 184 Z" fill="#8a7c70" stroke="none"/><path d="M30 184 L70 120 L100 132 L136 104 L176 184" fill="none" stroke-width="${SW}"/>
<path d="M92 118 C60 80 40 50 22 40 C46 44 54 30 56 18 C70 36 86 40 100 36 C96 60 104 80 112 96 Z" fill="#7a3a34" stroke-width="3.5"/>
<path d="M56 18 L64 54 M22 40 L70 66 M100 36 L84 76" stroke-width="1.8" stroke-opacity="0.8"/>
<path d="M88 122 C84 100 96 84 118 86 C134 88 140 104 132 118 C150 116 168 124 176 138 C160 132 150 136 140 140 C130 130 110 132 100 130 Z" fill="#a8463c" stroke-width="3.5"/>
<path d="M118 86 C116 70 124 56 138 52 L156 46 L148 58 C152 60 156 64 154 70 L136 68 C130 74 126 80 124 88 Z" fill="#a8463c" stroke-width="3"/>
<path d="M138 52 l2 -12 l6 10 M146 50 l8 -10 l0 12" fill="#e9dcb8" stroke-width="2"/><circle cx="144" cy="58" r="2.6" fill="#f8d36a" stroke-width="1.2"/>
<path d="M156 66 q14 -2 22 6 q-8 -2 -14 4" fill="#f8b13d" stroke="#d9531e" stroke-width="2"/>
<path d="M100 92 l6 -8 l4 8 M110 90 l6 -8 l4 8" fill="#e9dcb8" stroke-width="1.8"/>
<path d="M100 130 l-6 14 l8 -2 M120 132 l2 14 l6 -6" fill="none" stroke-width="3"/>`,
  },
  // ─── Région : cartouches pour le titre ───
  {
    id: 'r-cartouche-parchemin', name: 'Cartouche parchemin', category: 'region', tags: ['cartouche', 'titre', 'parchemin', 'rouleau', 'décor', 'région'], w: 6, h: 2,
    body: `<path d="M60 40 H540 C556 40 556 64 540 64 V150 C556 150 556 174 540 174 H60 C44 174 44 150 60 150 V64 C44 64 44 40 60 40 Z" fill="#f4ead2" stroke-width="${SW}"/>
<path d="M30 36 C16 36 16 70 30 70 H70 V36 Z" fill="#e2d3ad" stroke-width="3.5"/><path d="M30 70 C42 70 44 52 34 48" fill="none" stroke-width="2.5"/>
<path d="M570 144 C584 144 584 178 570 178 H530 V144 Z" fill="#e2d3ad" stroke-width="3.5"/><path d="M570 144 C558 144 556 162 566 166" fill="none" stroke-width="2.5"/>
<path d="M80 60 H520 M80 156 H520" stroke-width="1.5" stroke-opacity="0.6"/>`,
  },
  {
    id: 'r-cartouche-banniere', name: 'Cartouche bannière', category: 'region', tags: ['cartouche', 'titre', 'bannière', 'ruban', 'décor', 'région'], w: 6, h: 2,
    body: `<path d="M8 80 L80 80 L80 150 L8 150 L36 115 Z" fill="#8c3a31" stroke-width="${SW}"/><path d="M592 80 L520 80 L520 150 L592 150 L564 115 Z" fill="#8c3a31" stroke-width="${SW}"/>
<path d="M80 150 L110 166 L110 136 Z M520 150 L490 166 L490 136 Z" fill="#5e241e" stroke-width="3"/>
<path d="M110 56 C220 40 380 40 490 56 L490 166 C380 150 220 150 110 166 Z" fill="#b03a2e" stroke-width="${SW}"/>
<path d="M120 66 C220 52 380 52 480 66 M120 156 C220 142 380 142 480 156" fill="none" stroke="#e0b040" stroke-width="3"/>`,
  },
  {
    id: 'r-cartouche-cadre', name: 'Cartouche cadre orné', category: 'region', tags: ['cartouche', 'titre', 'cadre', 'légende', 'décor', 'région'], w: 5, h: 2,
    body: `<rect x="30" y="30" width="440" height="140" rx="12" fill="#f4ead2" stroke-width="${SW}"/>
<rect x="42" y="42" width="416" height="116" rx="6" fill="none" stroke-width="2"/>
${[[30, 30, 1, 1], [470, 30, -1, 1], [30, 170, 1, -1], [470, 170, -1, -1]].map(([x, y, sx, sy]) => `<path d="M${x} ${y + sy * 40} C${x - sx * 22} ${y + sy * 30} ${x - sx * 26} ${y} ${x} ${y} C${x} ${y - sy * 26} ${x + sx * 30} ${y - sy * 22} ${x + sx * 40} ${y}" fill="none" stroke-width="3.5"/><circle cx="${x - sx * 10}" cy="${y - sy * 10}" r="6" fill="#b03a2e" stroke-width="2"/>`).join('')}
<path d="M220 30 C230 14 270 14 280 30 M220 170 C230 186 270 186 280 170" fill="#f4ead2" stroke-width="3.5"/><circle cx="250" cy="22" r="5" fill="#e0b040" stroke-width="2"/><circle cx="250" cy="178" r="5" fill="#e0b040" stroke-width="2"/>`,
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
  // ─── Éclairage des rues et des maisons ───
  {
    id: 'lampadaire', name: 'Réverbère', category: 'lumieres', tags: ['lampadaire', 'réverbère', 'rue', 'ville', 'lumière', 'lampe'], w: 1, h: 1,
    body: `${halo(50, 50, 48)}
${oct(50, 50, 25, 'url(#fire)', 3.5)}
${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; return `<path d="M${(50 + Math.cos(a) * 15).toFixed(1)} ${(50 + Math.sin(a) * 15).toFixed(1)} L${(50 + Math.cos(a) * 25).toFixed(1)} ${(50 + Math.sin(a) * 25).toFixed(1)}" stroke-width="2.5"/>`; }).join('')}
${oct(50, 50, 16, 'url(#iron)', 3)}
${[0, 1, 2, 3].map((i) => { const a = (i / 4) * Math.PI * 2 + Math.PI / 8; return `<path d="M50 50 L${(50 + Math.cos(a) * 16).toFixed(1)} ${(50 + Math.sin(a) * 16).toFixed(1)}" stroke-width="1.5"/>`; }).join('')}
<circle cx="50" cy="50" r="5" fill="url(#brass)" stroke-width="2"/>${shine('M38 42 L46 36', '#ffffff', 0.5)}`,
  },
  {
    id: 'lampadaire-double', name: 'Réverbère double', category: 'lumieres', tags: ['lampadaire', 'réverbère', 'rue', 'place', 'ville', 'lumière'], w: 1, h: 1,
    body: `${halo(20, 50, 30)}${halo(80, 50, 30)}
<path d="M20 50 H80" stroke="url(#iron)" stroke-width="8"/><path d="M20 46 H80 M20 54 H80" stroke-width="1.6"/>
<path d="M34 50 q8 -12 16 0 q8 12 16 0" fill="none" stroke-width="2"/>
<circle cx="50" cy="50" r="9" fill="url(#iron)" stroke-width="3"/><circle cx="50" cy="50" r="3.5" fill="url(#brass)" stroke-width="1.5"/>
${lampHead(20, 50, 15)}${lampHead(80, 50, 15)}`,
  },
  {
    id: 'lampadaire-fer', name: 'Lanterne à potence', category: 'lumieres', tags: ['lampadaire', 'potence', 'fer forgé', 'rue', 'ville', 'lumière', 'lanterne'], w: 1, h: 1,
    body: `${halo(50, 50, 44)}
<circle cx="18" cy="82" r="11" fill="url(#stone)" stroke-width="3"/><circle cx="18" cy="82" r="6" fill="url(#iron)" stroke-width="2.5"/>
<path d="M18 82 C18 54 30 40 50 40" fill="none" stroke="url(#iron)" stroke-width="6"/><path d="M18 82 C18 54 30 40 50 40" fill="none" stroke-width="1.6"/>
<path d="M24 64 c8 -2 12 -10 6 -14 c-5 -3 -9 3 -5 6" fill="none" stroke-width="2.5"/>
<path d="M50 40 V44" stroke-width="3"/>
<rect x="36" y="44" width="28" height="28" rx="4" fill="url(#fire)" stroke-width="3.5" transform="rotate(45 50 58)"/>
<path d="M50 44 V72 M36 58 H64" stroke-width="2" transform="rotate(45 50 58)"/>
<circle cx="50" cy="58" r="7" fill="url(#iron)" stroke-width="2.5"/>`,
  },
  {
    id: 'applique', name: 'Applique murale', category: 'lumieres', tags: ['applique', 'mur', 'maison', 'intérieur', 'lumière', 'lampe', 'lanterne'], w: 1, h: 1,
    body: `<path d="M8 60 A44 44 0 0 1 92 60 Z" fill="url(#haloY)" stroke="none"/>${halo(50, 60, 34)}
<rect x="34" y="4" width="32" height="10" rx="3" fill="url(#iron)" stroke-width="3"/>
<path d="M50 14 V36" stroke="url(#iron)" stroke-width="5"/><path d="M50 14 V36" stroke-width="1.4"/>
<path d="M50 20 c-10 0 -12 10 -4 12" fill="none" stroke-width="2"/>
${lampHead(50, 52, 15)}`,
  },
  {
    id: 'enseigne-lumineuse', name: 'Enseigne éclairée', category: 'lumieres', tags: ['enseigne', 'auberge', 'boutique', 'rue', 'ville', 'lumière', 'lanterne'], w: 1, h: 1,
    body: `${halo(78, 72, 30)}
<path d="M6 16 H92" stroke="url(#iron)" stroke-width="6"/><path d="M6 16 H92" stroke-width="1.5"/>
<path d="M12 16 c0 10 10 12 14 6" fill="none" stroke-width="2.5"/><rect x="2" y="9" width="8" height="14" rx="2" fill="url(#iron)" stroke-width="2.5"/>
<path d="M22 16 V28 M54 16 V28" stroke-width="2"/>
<path d="M16 28 H60 L62 66 Q38 74 14 66 Z" fill="url(#wood)" stroke-width="3.5"/>${grain(18, 30, 42, 34, 913)}
<g transform="translate(38 48)"><rect x="-9" y="-10" width="16" height="20" rx="3" fill="url(#brass)" stroke-width="2.5"/><path d="M7 -5 h5 v10 h-5" fill="none" stroke-width="2.5"/><path d="M-9 -6 H7" stroke="#fff3dc" stroke-width="3"/></g>
<path d="M78 16 V60" stroke-width="2"/>
${lampHead(78, 72, 12)}`,
  },
  {
    id: 'lanterne-papier', name: 'Lanterne de papier', category: 'lumieres', tags: ['lanterne', 'papier', 'fête', 'marché', 'jardin', 'lumière'], w: 1, h: 1,
    body: `${halo(50, 50, 44, 'haloR')}
<circle cx="50" cy="50" r="27" fill="url(#paper)" stroke-width="3.5"/>
<path d="M50 23 C38 34 38 66 50 77 M50 23 C62 34 62 66 50 77 M50 23 C28 36 28 64 50 77 M50 23 C72 36 72 64 50 77" fill="none" stroke-width="1.6" stroke-opacity="0.8"/>
<circle cx="44" cy="44" r="10" fill="#ffe7a8" fill-opacity="0.55" stroke="none"/>
<circle cx="50" cy="50" r="8" fill="url(#iron)" stroke-width="2.5"/><path d="M50 58 V92" stroke="#e0b040" stroke-width="2.5"/><path d="M46 88 h8 l-2 8 h-4 z" fill="#d84a32" stroke-width="1.5"/>`,
  },
  {
    id: 'guirlande', name: 'Guirlande de lanternes', category: 'lumieres', tags: ['guirlande', 'lanterne', 'fête', 'festival', 'rue', 'place', 'lumière'], w: 3, h: 1,
    body: `${halo(50, 56, 34)}${halo(150, 52, 34)}${halo(250, 56, 34)}
<circle cx="8" cy="50" r="7" fill="url(#woodD)" stroke-width="3"/><circle cx="292" cy="50" r="7" fill="url(#woodD)" stroke-width="3"/>
<path d="M8 50 Q55 68 100 52 Q150 38 200 52 Q245 68 292 50" fill="none" stroke-width="2.2"/>
${[[30, 57, '#f2c94c'], [76, 60, '#7fb7d9'], [124, 46, '#e46b5a'], [176, 46, '#8fc27a'], [224, 60, '#f2c94c'], [270, 57, '#c493d6']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="4.5" fill="${c}" stroke-width="1.6"/><circle cx="${Number(x) - 1.5}" cy="${Number(y) - 1.5}" r="1.6" fill="#fffbe6" stroke="none"/>`).join('')}
${paperLantern(50, 62, 14, 'paper')}${paperLantern(150, 48, 15, 'paperY')}${paperLantern(250, 62, 14, 'paperB')}`,
  },
  {
    id: 'bougie', name: 'Bougie', category: 'lumieres', tags: ['bougie', 'maison', 'intérieur', 'table', 'lumière'], w: 1, h: 1,
    body: `${halo(50, 50, 36)}
<circle cx="50" cy="52" r="20" fill="url(#brass)" stroke-width="3"/><circle cx="50" cy="52" r="13" fill="none" stroke-width="1.5" stroke-opacity="0.7"/>
<path d="M70 52 h8 a5 5 0 0 1 0 10 h-6" fill="none" stroke-width="3"/>
<circle cx="50" cy="52" r="10" fill="url(#linen)" stroke-width="2.5"/><path d="M58 48 q4 6 -1 10" fill="#f3ead2" stroke-width="1.5"/>
${flame(50, 50, 9)}`,
  },
  {
    id: 'bougies', name: 'Groupe de bougies', category: 'lumieres', tags: ['bougie', 'autel', 'temple', 'rituel', 'maison', 'lumière'], w: 1, h: 1,
    body: `${halo(50, 50, 46)}
<path d="M18 56 C14 36 34 22 52 24 C74 22 88 40 82 58 C78 76 58 84 40 80 C24 78 20 68 18 56 Z" fill="#efe2c2" stroke-width="2.5"/>
${[[34, 40, 9], [60, 36, 11], [70, 60, 8], [44, 64, 10], [26, 60, 6]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#linen)" stroke-width="2.5"/><path d="M${x + r * 0.7} ${y - r * 0.3} q${r * 0.4} ${r * 0.6} -${r * 0.1} ${r}" fill="#f8f1de" stroke-width="1.2"/>${flame(x, y - 1, r * 0.75)}`).join('')}`,
  },
  {
    id: 'candelabre', name: 'Candélabre', category: 'lumieres', tags: ['candélabre', 'bougie', 'manoir', 'château', 'temple', 'lumière'], w: 1, h: 1,
    body: `${halo(50, 50, 46)}
<circle cx="50" cy="50" r="12" fill="url(#brass)" stroke-width="3"/>
${[0, 1, 2].map((i) => { const a = (i / 3) * Math.PI * 2 - Math.PI / 2; const x = 50 + Math.cos(a) * 30; const y = 50 + Math.sin(a) * 30; const cx = 50 + Math.cos(a + 0.5) * 20; const cy = 50 + Math.sin(a + 0.5) * 20; return `<path d="M50 50 Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}" fill="none" stroke="url(#brass)" stroke-width="6"/><path d="M50 50 Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}" fill="none" stroke-width="1.4"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10" fill="url(#brass)" stroke-width="2.5"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6" fill="url(#linen)" stroke-width="2"/>${flame(x, y - 1, 6)}`; }).join('')}
<circle cx="50" cy="50" r="6" fill="url(#linen)" stroke-width="2"/>${flame(50, 49, 6)}`,
  },
  {
    id: 'lampe-huile', name: 'Lampe à huile', category: 'lumieres', tags: ['lampe', 'huile', 'maison', 'table', 'intérieur', 'lumière'], w: 1, h: 1,
    body: `${halo(70, 44, 34)}
<path d="M18 54 C18 38 36 32 50 36 L70 42 C74 43 74 49 70 50 L50 58 C36 66 18 66 18 54 Z" fill="url(#brass)" stroke-width="3.5"/>
<ellipse cx="38" cy="50" rx="8" ry="6" fill="#6b4a1f" stroke-width="2"/>
<path d="M24 56 C10 60 10 44 22 44" fill="none" stroke-width="4"/>
${shine('M26 44 C32 40 40 39 46 40', '#fff3dc', 0.7)}
${flame(72, 44, 9)}`,
  },
  {
    id: 'torchere', name: 'Torchère sur pied', category: 'lumieres', tags: ['torchère', 'torche', 'feu', 'temple', 'château', 'camp', 'lumière'], w: 1, h: 1,
    body: `${halo(50, 50, 42)}
${[0, 1, 2].map((i) => { const a = (i / 3) * Math.PI * 2 + Math.PI / 6; const x = 50 + Math.cos(a) * 38; const y = 50 + Math.sin(a) * 38; return `<path d="M50 50 L${x.toFixed(1)} ${y.toFixed(1)}" stroke="url(#iron)" stroke-width="6"/><path d="M50 50 L${x.toFixed(1)} ${y.toFixed(1)}" stroke-width="1.4"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="url(#iron)" stroke-width="2"/>`; }).join('')}
<circle cx="50" cy="50" r="19" fill="url(#iron)" stroke-width="3.5"/>
<circle cx="50" cy="50" r="13" fill="url(#fire)" stroke="#a8431a" stroke-width="2.5"/>
${flame(50, 47, 13)}`,
  },
  {
    id: 'vasque-feu', name: 'Vasque de feu', category: 'lumieres', tags: ['vasque', 'feu', 'brasero', 'temple', 'place', 'château', 'lumière'], w: 1, h: 1,
    body: `${halo(50, 50, 48)}
${oct(50, 50, 42, 'url(#stone)', 4.5)}
${oct(50, 50, 33, 'url(#stoneD)', 3)}
<circle cx="50" cy="50" r="26" fill="#3a3632" stroke-width="3"/>
<circle cx="50" cy="50" r="22" fill="url(#fire)" stroke="#a8431a" stroke-width="2"/>
${[[42, 46, 6], [58, 52, 5], [48, 60, 4]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#5a2a14" stroke-width="1.5"/>`).join('')}
${flame(50, 46, 15)}`,
  },
  {
    id: 'feu-joie', name: 'Feu de joie', category: 'lumieres', tags: ['feu', 'bûcher', 'fête', 'village', 'camp', 'lumière'], w: 2, h: 2,
    body: `${halo(100, 100, 98)}
<circle cx="100" cy="100" r="66" fill="#2e2620" fill-opacity="0.65" stroke="none"/>
${Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; const r = 10 + (i % 3) * 2.5; return `<circle cx="${(100 + Math.cos(a) * 72).toFixed(1)}" cy="${(100 + Math.sin(a) * 72).toFixed(1)}" r="${r}" fill="url(#stone)" stroke-width="2.5"/>`; }).join('')}
${Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2 + 0.2; const x0 = 100 + Math.cos(a) * 60; const y0 = 100 + Math.sin(a) * 60; return `<path d="M${x0.toFixed(1)} ${y0.toFixed(1)} L100 100" stroke="url(#woodD)" stroke-width="13"/><path d="M${x0.toFixed(1)} ${y0.toFixed(1)} L100 100" stroke-width="1.6"/><circle cx="${x0.toFixed(1)}" cy="${y0.toFixed(1)}" r="6" fill="#d8a46b" stroke-width="2"/>`; }).join('')}
<path d="M100 40 C118 58 138 62 134 84 C150 96 140 124 124 132 C116 152 84 152 76 132 C60 124 50 96 66 84 C62 62 82 58 100 40 Z" fill="url(#fire)" stroke="#a8431a" stroke-width="3.5"/>
<path d="M100 70 C114 82 118 98 112 112 C104 124 96 124 88 112 C82 98 86 82 100 70 Z" fill="#fff3b0" stroke="none"/>
${[[60, 50], [146, 58], [150, 140], [52, 146], [100, 30], [170, 100]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.5" fill="#ffcf5a" stroke="none"/>`).join('')}`,
  },
  {
    id: 'lanterne-pierre', name: 'Lanterne de pierre', category: 'lumieres', tags: ['lanterne', 'pierre', 'jardin', 'temple', 'sanctuaire', 'lumière'], w: 1, h: 1,
    body: `${halo(50, 50, 46)}
<rect x="26" y="26" width="48" height="48" rx="3" fill="url(#fire)" stroke-width="3"/>
<path d="M14 14 Q32 22 50 16 Q68 22 86 14 Q78 32 84 50 Q78 68 86 86 Q68 78 50 84 Q32 78 14 86 Q22 68 16 50 Q22 32 14 14 Z" fill="url(#stone)" stroke-width="3.5" transform="rotate(0)"/>
<path d="M14 14 L50 50 L86 14 M14 86 L50 50 L86 86" fill="none" stroke-width="1.8" stroke-opacity="0.8"/>
<path d="M22 50 h-10 M78 50 h10 M50 22 v-10 M50 78 v10" stroke="#ffd36a" stroke-width="5"/>
<circle cx="50" cy="50" r="10" fill="url(#stoneD)" stroke-width="3"/><circle cx="50" cy="50" r="4" fill="url(#stone)" stroke-width="1.5"/>
${shine('M20 20 Q34 26 48 22', '#ffffff', 0.45)}`,
  },
  {
    id: 'cristal-lumineux', name: 'Cristaux lumineux', category: 'lumieres', tags: ['cristal', 'magie', 'grotte', 'donjon', 'lumière'], w: 1, h: 1,
    body: `${halo(50, 50, 46, 'haloB')}
<path d="M30 70 Q50 82 72 70 Q80 56 70 46 Q50 40 32 48 Q22 58 30 70 Z" fill="url(#stoneD)" stroke-width="3"/>
${[[50, 54, -100, 34, 9], [50, 56, -40, 30, 8], [48, 58, -150, 26, 7], [52, 58, 20, 22, 6], [46, 60, 160, 18, 5]].map(([x, y, a, l, w]) => crystal(x, y, a, l, w)).join('')}`,
  },
  {
    id: 'orbe-magique', name: 'Orbe magique', category: 'lumieres', tags: ['orbe', 'magie', 'mage', 'tour', 'temple', 'lumière'], w: 1, h: 1,
    body: `${halo(50, 50, 46, 'haloV')}
${oct(50, 50, 30, 'url(#stone)', 3.5)}
${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = (i / 8) * Math.PI * 2; return `<path d="M${(50 + Math.cos(a) * 22).toFixed(1)} ${(50 + Math.sin(a) * 22).toFixed(1)} l${(Math.cos(a + 1.2) * 4).toFixed(1)} ${(Math.sin(a + 1.2) * 4).toFixed(1)}" stroke="#7d5bb8" stroke-width="2"/>`; }).join('')}
<circle cx="50" cy="50" r="17" fill="url(#orb)" stroke="#3d2a63" stroke-width="3"/>
<circle cx="44" cy="44" r="5" fill="#ffffff" fill-opacity="0.85" stroke="none"/>
${[[18, 22], [82, 26], [80, 78], [22, 80]].map(([x, y]) => `<path d="M${x} ${y - 5} V${y + 5} M${x - 5} ${y} H${x + 5}" stroke="#e8d8ff" stroke-width="2"/>`).join('')}`,
  },
  {
    id: 'champignons-lumineux', name: 'Champignons lumineux', category: 'lumieres', tags: ['champignon', 'grotte', 'forêt', 'magie', 'lumière'], w: 1, h: 1,
    body: `${halo(50, 50, 44, 'haloG')}
${[[36, 40, 14], [62, 34, 10], [64, 62, 15], [38, 66, 9], [50, 50, 7], [22, 56, 6]].map(([x, y, r], i) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#mush)" stroke="#1f4a44" stroke-width="2.5"/><circle cx="${x - r * 0.35}" cy="${y - r * 0.35}" r="${(r * 0.25).toFixed(1)}" fill="#effff6" stroke="none"/>${i % 2 ? '' : `<circle cx="${x + r * 0.35}" cy="${y + r * 0.2}" r="${(r * 0.16).toFixed(1)}" fill="#effff6" stroke="none"/>`}`).join('')}`,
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

/** Jeux d'objets du pinceau de semis */
export interface ScatterSet {
  id: string;
  name: string;
  assets: string[];
  /** écart moyen entre deux objets, en cases (à densité 1) */
  spacing: number;
  /** rotation libre (vue de dessus) ; sinon les symboles restent droits */
  rotate: boolean;
}

export const SCATTER_SETS: ScatterSet[] = [
  { id: 'feuillus', name: 'Forêt de feuillus', assets: ['r-feuillu-1', 'r-feuillu-2', 'r-feuillu-3'], spacing: 0.62, rotate: false },
  { id: 'coniferes', name: 'Forêt de conifères', assets: ['r-sapin-1', 'r-sapin-2'], spacing: 0.55, rotate: false },
  { id: 'montagnes', name: 'Montagnes', assets: ['r-montagne-1', 'r-montagne-2', 'r-montagne-3'], spacing: 1.25, rotate: false },
  { id: 'pics', name: 'Pics enneigés', assets: ['r-pic-1', 'r-pic-2', 'r-montagne-3'], spacing: 1.25, rotate: false },
  { id: 'collines', name: 'Collines', assets: ['r-colline-1', 'r-colline-2'], spacing: 1.2, rotate: false },
  { id: 'marais', name: 'Marais', assets: ['r-roseaux'], spacing: 0.75, rotate: false },
  { id: 'dunes', name: 'Dunes', assets: ['r-dunes-1', 'r-dunes-2'], spacing: 1.4, rotate: false },
  { id: 'champs', name: 'Champs cultivés', assets: ['r-champs'], spacing: 0.9, rotate: false },
  { id: 'vignes', name: 'Vignobles', assets: ['r-vignes'], spacing: 0.85, rotate: false },
  { id: 'vagues', name: 'Vagues', assets: ['r-vagues'], spacing: 1.8, rotate: false },
  { id: 'bois', name: 'Bois (carte de combat)', assets: ['arbre', 'sapin', 'buisson', 'arbuste-fleuri'], spacing: 2.1, rotate: true },
  { id: 'rocaille', name: 'Rochers (carte de combat)', assets: ['rocher', 'cailloux', 'herbes-hautes', 'fleurs'], spacing: 1.1, rotate: true },
];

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
  { id: 'ocean', name: 'Mer profonde', color: '#3f7e9c' },
  { id: 'marsh', name: 'Marais', color: '#7f8c52' },
  { id: 'desert', name: 'Désert', color: '#e2c07f' },
  { id: 'plains', name: 'Prairie', color: '#bfc277' },
  { id: 'parchment', name: 'Parchemin', color: '#e8d8b0' },
  { id: 'cave', name: 'Roche de grotte', color: '#6b6560' },
  { id: 'void', name: 'Vide (autour d\'un étage)', color: '#1d1e23' },
];

export const CATEGORY_LABELS: Record<AssetDef['category'], string> = {
  mobilier: 'Mobilier',
  paysage: 'Paysage',
  ponts: 'Ponts',
  routes: 'Routes',
  batiments: 'Bâtiments',
  donjon: 'Donjon',
  lumieres: 'Lumières',
  region: 'Région',
  perso: 'Mes assets',
};
