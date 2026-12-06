// Décors à thème : temple, forge, bibliothèque, navires et port, souterrains,
// ruines. Même style que builtin.ts (encre épaisse, aquarelle, lumière en haut
// à gauche, ombre portée violette ajoutée par le filtre commun).
// Chaque objet porte le mot-clé de son thème (voir DECOR_THEMES) pour le
// filtre « Thèmes » de la bibliothèque.

import type { AssetDef } from '../model/types';
import { INK, SW, candle, grain, halo, planks, rand, shine } from './kit';

export interface DecorSrc {
  id: string;
  name: string;
  category: AssetDef['category'];
  tags: string[];
  w: number;
  h: number;
  blocksSight?: boolean;
  flat?: boolean;
  body: string;
}

/** Thèmes proposés dans la bibliothèque : un mot-clé commun suffit */
export const DECOR_THEMES: { id: string; label: string; tag: string }[] = [
  { id: 'temple', label: 'Temple', tag: 'temple' },
  { id: 'forge', label: 'Forge', tag: 'forge' },
  { id: 'bibliotheque', label: 'Bibliothèque', tag: 'bibliothèque' },
  { id: 'port', label: 'Port et navires', tag: 'port' },
  { id: 'souterrain', label: 'Souterrains', tag: 'souterrain' },
  { id: 'ruines', label: 'Ruines', tag: 'ruine' },
];

const f1 = (v: number) => v.toFixed(1);

/** Rangée de dos de livres dans une case d'étagère */
function bookRow(x: number, y: number, w: number, h: number, seed: number): string {
  const r = rand(seed);
  const colors = ['#8c3a31', '#3e5d8c', '#4e6b3a', '#a5772c', '#6a3f6e', '#5f3b1f', '#2f4f5a', '#b5523b'];
  let out = '';
  let cx = x + 2;
  while (cx < x + w - 6) {
    const bw = 5 + r() * 6;
    if (cx + bw > x + w - 2) break;
    if (r() < 0.08) {
      cx += bw;
      continue;
    }
    const bh = h * (0.7 + r() * 0.3);
    const c = colors[Math.floor(r() * colors.length)];
    out += `<rect x="${f1(cx)}" y="${f1(y + h - bh)}" width="${f1(bw)}" height="${f1(bh)}" fill="${c}" stroke-width="1.4"/>`;
    if (r() < 0.5) out += `<path d="M${f1(cx + 1)} ${f1(y + h - bh * 0.7)} h${f1(bw - 2)}" stroke="#e9c66a" stroke-width="1.2"/>`;
    cx += bw;
  }
  return out;
}

/** Caisse en bois vue de dessus */
function crate(x: number, y: number, s: number, seed: number, rot = 0): string {
  return `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${rot})"><rect x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s}" rx="2" fill="url(#wood)" stroke-width="3.5"/>
${planks(-s / 2, -s / 2, s, s, 3, false, seed)}
<path d="M${-s / 2 + 3} ${-s / 2 + 3} L${s / 2 - 3} ${s / 2 - 3} M${s / 2 - 3} ${-s / 2 + 3} L${-s / 2 + 3} ${s / 2 - 3}" stroke="#6b4423" stroke-width="3"/>
<rect x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s}" rx="2" fill="none" stroke-width="3.5"/></g>`;
}

/** Sac de toile fermé */
const sack = (x: number, y: number, r: number, rot = 0) =>
  `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${rot})"><ellipse cx="0" cy="0" rx="${r}" ry="${f1(r * 0.8)}" fill="url(#straw)" stroke-width="3"/><path d="M${f1(r * 0.55)} ${f1(-r * 0.4)} q${f1(r * 0.3)} ${f1(-r * 0.2)} ${f1(r * 0.5)} 0" fill="none" stroke-width="2.5"/><path d="M${f1(-r * 0.5)} ${f1(r * 0.1)} q${f1(r * 0.4)} ${f1(r * 0.3)} ${f1(r * 0.8)} 0" fill="none" stroke="#8a7036" stroke-width="1.5"/></g>`;

/** Bloc de pierre taillée (mur, quai) */
function stoneBlocks(x: number, y: number, w: number, h: number, rows: number, seed: number, fill = 'url(#stone)'): string {
  const r = rand(seed);
  let out = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke-width="${SW}"/>`;
  const rh = h / rows;
  for (let i = 0; i < rows; i++) {
    const yy = y + i * rh;
    if (i > 0) out += `<path d="M${x} ${f1(yy)} H${x + w}" stroke-width="2"/>`;
    let xx = x + (i % 2 ? rh * 0.6 : 0) + 20 + r() * 20;
    while (xx < x + w - 10) {
      out += `<path d="M${f1(xx)} ${f1(yy)} v${f1(rh)}" stroke-width="2"/>`;
      xx += 36 + r() * 30;
    }
  }
  return out;
}

/** Os long */
const bone = (x: number, y: number, len: number, rot: number) =>
  `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${rot})"><path d="M${-len / 2} -2.5 H${len / 2} V2.5 H${-len / 2} Z" fill="#efe6cf" stroke-width="2"/>${[-1, 1].map((s) => `<circle cx="${(s * len) / 2}" cy="-3" r="3.6" fill="#efe6cf" stroke-width="2"/><circle cx="${(s * len) / 2}" cy="3" r="3.6" fill="#efe6cf" stroke-width="2"/>`).join('')}<path d="M${-len / 2} -2.5 H${len / 2} M${-len / 2} 2.5 H${len / 2}" stroke="#efe6cf" stroke-width="2.5"/></g>`;

/** Rouleau de parchemin */
const scroll = (x: number, y: number, len: number, rot: number, tie = '#8c3a31') =>
  `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${rot})"><rect x="${-len / 2}" y="-6" width="${len}" height="12" rx="6" fill="url(#linen)" stroke-width="2.2"/><ellipse cx="${len / 2 - 3}" cy="0" rx="3" ry="6" fill="#e6d8b8" stroke-width="1.6"/><path d="M-3 -6 V6 M1 -6 V6" stroke="${tie}" stroke-width="2.4"/></g>`;

/** Corde lovée */
function coil(cx: number, cy: number, r: number): string {
  let d = `M${cx + r} ${cy}`;
  const turns = 4;
  for (let i = 1; i <= turns * 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rr = r * (1 - (i / (turns * 24)) * 0.75);
    d += ` L${f1(cx + Math.cos(a) * rr)} ${f1(cy + Math.sin(a) * rr)}`;
  }
  return `<circle cx="${cx}" cy="${cy}" r="${r + 3}" fill="#c9a868" stroke-width="3"/><path d="${d}" fill="none" stroke="#8a6a3a" stroke-width="5"/><path d="${d}" fill="none" stroke="#e2c88e" stroke-width="2"/>`;
}

/** Fissure d'encre fine */
function crack(x: number, y: number, len: number, seed: number, ang = 0): string {
  const r = rand(seed);
  let d = `M${f1(x)} ${f1(y)}`;
  let a = ang;
  let px = x;
  let py = y;
  const n = 5;
  for (let i = 0; i < n; i++) {
    a += (r() - 0.5) * 1.2;
    px += Math.cos(a) * (len / n);
    py += Math.sin(a) * (len / n);
    d += ` L${f1(px)} ${f1(py)}`;
  }
  return `<path d="${d}" fill="none" stroke="${INK}" stroke-width="1.6" stroke-opacity="0.75"/>`;
}

/** Feuilles de lierre éparpillées */
function ivy(x: number, y: number, w: number, h: number, seed: number, n = 26): string {
  const r = rand(seed);
  let out = '';
  // tiges
  for (let i = 0; i < 3; i++) {
    const y0 = y + h * (0.2 + r() * 0.6);
    out += `<path d="M${x} ${f1(y0)} C${f1(x + w * 0.3)} ${f1(y0 - h * 0.3)} ${f1(x + w * 0.6)} ${f1(y0 + h * 0.3)} ${x + w} ${f1(y0 + (r() - 0.5) * h * 0.4)}" fill="none" stroke="#4c5a2a" stroke-width="2"/>`;
  }
  for (let i = 0; i < n; i++) {
    const lx = x + r() * w;
    const ly = y + r() * h;
    const s = 5 + r() * 5;
    const rot = r() * 360;
    out += `<path transform="translate(${f1(lx)} ${f1(ly)}) rotate(${f1(rot)})" d="M0 ${-s} C${s} ${-s * 0.6} ${s} ${s * 0.4} 0 ${s} C${-s} ${s * 0.4} ${-s} ${-s * 0.6} 0 ${-s} Z" fill="${r() < 0.5 ? '#6f9a3e' : '#4f7330'}" stroke="#2c4a1c" stroke-width="1.4"/>`;
  }
  return out;
}

// Coque de navire (proue en haut), dans une boîte w × h
function hullPath(w: number, h: number, inset = 0): string {
  const cx = w / 2;
  const x0 = 12 + inset;
  const x1 = w - 12 - inset;
  const top = 10 + inset * 1.8;
  const bot = h - 10 - inset;
  const mid = h * 0.45;
  return `M${cx} ${top} C${f1(cx + (x1 - cx) * 0.75)} ${f1(top + h * 0.1)} ${x1} ${f1(mid - h * 0.15)} ${x1} ${f1(mid)} L${f1(x1 - (x1 - cx) * 0.06)} ${f1(bot - h * 0.06)} Q${f1(x1 - (x1 - cx) * 0.12)} ${bot} ${cx} ${bot} Q${f1(x0 + (cx - x0) * 0.12)} ${bot} ${f1(x0 + (cx - x0) * 0.06)} ${f1(bot - h * 0.06)} L${x0} ${f1(mid)} C${x0} ${f1(mid - h * 0.15)} ${f1(cx - (cx - x0) * 0.75)} ${f1(top + h * 0.1)} ${cx} ${top} Z`;
}

/** Pont de navire : coque, bastingage, planches clippées */
function deck(id: string, w: number, h: number, seed: number): string {
  const outer = hullPath(w, h);
  const inner = hullPath(w, h, 12);
  let p = '';
  const n = Math.round(w / 22);
  for (let i = 1; i < n; i++) p += `<path d="M${f1((w * i) / n)} 0 V${h}" stroke="#7a4d28" stroke-width="1.8"/>`;
  const r = rand(seed);
  for (let i = 0; i < h / 60; i++) {
    const x = Math.floor(r() * n) * (w / n);
    const y = r() * h;
    p += `<path d="M${f1(x)} ${f1(y)} h${f1(w / n)}" stroke="#7a4d28" stroke-width="1.5"/>`;
  }
  return `<clipPath id="${id}"><path d="${inner}"/></clipPath>
<path d="${outer}" fill="url(#hull)" stroke-width="${SW + 1}"/>
<path d="${inner}" fill="url(#wood)" stroke-width="3"/>
<g clip-path="url(#${id})">${p}${grain(0, 0, w, h, seed + 1, true, Math.round(w / 14))}</g>
<path d="${inner}" fill="none" stroke-width="3"/>
${shine(hullPath(w, h, 4).split(' L')[0] + ' L' + hullPath(w, h, 4).split(' L')[1].split(' ').slice(0, 2).join(' '), '#e9c18e', 0.5)}`;
}

/** Mât vu de dessus avec une vergue et sa voile ferlée */
const mast = (x: number, y: number, yard: number) =>
  `<path d="M${x - yard / 2} ${y} H${x + yard / 2}" stroke="#141226" stroke-opacity="0.35" stroke-width="22" transform="translate(5 7)"/><path d="M${x - yard / 2} ${y} H${x + yard / 2}" stroke="${INK}" stroke-width="20"/><path d="M${x - yard / 2} ${y} H${x + yard / 2}" stroke="#ece0c0" stroke-width="15"/>
${Array.from({ length: Math.floor(yard / 18) }, (_, i) => `<path d="M${f1(x - yard / 2 + 9 + i * 18)} ${y - 7} q4 7 0 14" fill="none" stroke="#a08a5a" stroke-width="1.4"/>`).join('')}
<circle cx="${x}" cy="${y}" r="10" fill="url(#woodD)" stroke-width="3"/><circle cx="${x - 3}" cy="${y - 3}" r="3" fill="#d8a46b" stroke="none"/>`;

/** Écoutille à caillebotis */
const hatch = (x: number, y: number, w: number, h: number) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#woodD)" stroke-width="3"/>${Array.from({ length: Math.floor(w / 10) - 1 }, (_, i) => `<path d="M${x + (i + 1) * 10} ${y + 3} V${y + h - 3}" stroke="#2b1c10" stroke-width="2"/>`).join('')}${Array.from({ length: Math.floor(h / 10) - 1 }, (_, i) => `<path d="M${x + 3} ${y + (i + 1) * 10} H${x + w - 3}" stroke="#2b1c10" stroke-width="2"/>`).join('')}`;

export const DECOR_SOURCES: DecorSrc[] = [
  // ─────────────── Temple ───────────────
  {
    id: 'banc-eglise', name: 'Banc de prière', category: 'mobilier', tags: ['banc', 'temple', 'église', 'chapelle', 'siège'], w: 3, h: 1,
    body: `<rect x="8" y="34" width="284" height="50" rx="4" fill="url(#wood)" stroke-width="${SW}"/>
${planks(8, 34, 284, 50, 2, false, 701)}
<rect x="8" y="14" width="284" height="22" rx="3" fill="url(#woodD)" stroke-width="${SW}"/>
${shine('M14 18 H286')}
<rect x="4" y="12" width="16" height="76" rx="4" fill="url(#woodD)" stroke-width="3.5"/><rect x="280" y="12" width="16" height="76" rx="4" fill="url(#woodD)" stroke-width="3.5"/>
<path d="M60 84 v6 M150 84 v6 M240 84 v6" stroke-width="3"/>`,
  },
  {
    id: 'tapis-nef', name: 'Tapis de nef', category: 'mobilier', tags: ['tapis', 'temple', 'église', 'nef', 'décor'], w: 1, h: 4, flat: true,
    body: `<rect x="16" y="10" width="68" height="380" fill="url(#red)" stroke-width="3.5"/>
<rect x="24" y="18" width="52" height="364" fill="none" stroke="#e8c45a" stroke-width="3"/>
${[60, 140, 220, 300].map((y) => `<path d="M50 ${y - 18} L64 ${y} L50 ${y + 18} L36 ${y} Z" fill="#e8c45a" fill-opacity="0.85" stroke="#6b2420" stroke-width="1.6"/>`).join('')}
${[10, 390].map((y) => Array.from({ length: 9 }, (_, i) => `<path d="M${20 + i * 7.5} ${y} v${y < 100 ? -7 : 7}" stroke="#e8c45a" stroke-width="2"/>`).join('')).join('')}`,
  },
  {
    id: 'vitrail-sol', name: 'Lumière de vitrail', category: 'mobilier', tags: ['vitrail', 'temple', 'église', 'lumière colorée', 'décor'], w: 2, h: 3, flat: true,
    body: (() => {
      const cols = ['#e05a4f', '#4f86d9', '#f2c64f', '#5fb36a', '#a86ad9', '#f08a3c'];
      const r = rand(711);
      let o = `<clipPath id="vit"><path d="M30 290 V110 Q30 20 100 14 Q170 20 170 110 V290 Z"/></clipPath><g clip-path="url(#vit)" opacity="0.42">`;
      for (let y = 0; y < 300; y += 34) {
        for (let x = 0; x < 200; x += 34) {
          const dx = (r() - 0.5) * 12;
          o += `<path d="M${f1(x + dx)} ${y} L${f1(x + 34 + dx)} ${f1(y + (r() - 0.5) * 10)} L${x + 34} ${y + 34} L${f1(x + (r() - 0.5) * 10)} ${y + 34} Z" fill="${cols[Math.floor(r() * cols.length)]}" stroke="#3b2a63" stroke-width="2.5"/>`;
        }
      }
      o += `<circle cx="100" cy="90" r="38" fill="#fff4c2" stroke="#3b2a63" stroke-width="3"/>${Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return `<path d="M100 90 L${f1(100 + Math.cos(a) * 38)} ${f1(90 + Math.sin(a) * 38)}" stroke="#3b2a63" stroke-width="2.5"/>`; }).join('')}</g>`;
      o += `<path d="M30 290 V110 Q30 20 100 14 Q170 20 170 110 V290" fill="none" stroke="#fff6d2" stroke-opacity="0.5" stroke-width="6"/>`;
      return o;
    })(),
  },
  {
    id: 'benitier', name: 'Bénitier', category: 'mobilier', tags: ['bénitier', 'temple', 'église', 'eau', 'fonts'], w: 1, h: 1,
    body: `<path d="M50 8 L80 20 L92 50 L80 80 L50 92 L20 80 L8 50 L20 20 Z" fill="url(#marble)" stroke-width="${SW}"/>
<circle cx="50" cy="50" r="28" fill="#b9b2a6" stroke-width="3"/>
<circle cx="50" cy="50" r="23" fill="url(#water)" stroke-width="2.5"/>
<path d="M38 44 q8 -6 16 0 M46 58 q6 -4 12 0" fill="none" stroke="#bfe0f0" stroke-width="2"/>
${shine('M22 22 L48 12', '#ffffff', 0.8)}`,
  },
  {
    id: 'lutrin', name: 'Lutrin', category: 'mobilier', tags: ['lutrin', 'temple', 'église', 'livre', 'bibliothèque', 'pupitre'], w: 1, h: 1,
    body: `<circle cx="50" cy="56" r="14" fill="url(#woodD)" stroke-width="3"/>
<path d="M14 20 H86 L80 80 H20 Z" fill="url(#wood)" stroke-width="${SW}"/>
<path d="M22 28 H49 V72 H26 Z" fill="url(#linen)" stroke-width="2.5"/><path d="M51 28 H78 L74 72 H51 Z" fill="url(#linen)" stroke-width="2.5"/>
${[36, 44, 52, 60].map((y) => `<path d="M27 ${y} H44 M56 ${y} H72" stroke="#7a6a52" stroke-width="1.4"/>`).join('')}
<path d="M50 26 V76" stroke="#8c3a31" stroke-width="3"/><path d="M50 72 v12" stroke="#8c3a31" stroke-width="2.5"/>`,
  },
  {
    id: 'grande-statue', name: 'Statue divine', category: 'donjon', tags: ['statue', 'temple', 'dieu', 'ange', 'sanctuaire'], w: 2, h: 2, blocksSight: true,
    body: `<circle cx="100" cy="100" r="88" fill="url(#stoneD)" stroke-width="${SW + 0.5}"/>
<circle cx="100" cy="100" r="74" fill="url(#stone)" stroke-width="3"/>
<path d="M100 100 C70 70 40 60 18 74 C34 86 44 100 40 120 C60 116 80 112 100 100 Z" fill="url(#marble)" stroke-width="3.5"/>
<path d="M100 100 C130 70 160 60 182 74 C166 86 156 100 160 120 C140 116 120 112 100 100 Z" fill="url(#marble)" stroke-width="3.5"/>
${[0, 1, 2, 3].map((i) => `<path d="M${36 + i * 12} ${84 + i * 4} q8 6 4 18 M${164 - i * 12} ${84 + i * 4} q-8 6 -4 18" fill="none" stroke="#a49d92" stroke-width="2"/>`).join('')}
<path d="M72 96 Q100 78 128 96 Q134 140 100 150 Q66 140 72 96 Z" fill="url(#marble)" stroke-width="3.5"/>
<path d="M88 104 q2 22 -2 40 M100 102 v46 M112 104 q-2 22 2 40" fill="none" stroke="#a49d92" stroke-width="2"/>
<circle cx="100" cy="86" r="24" fill="none" stroke="#d9ad48" stroke-width="7"/><circle cx="100" cy="86" r="24" fill="none" stroke-width="1.5"/>
<circle cx="100" cy="86" r="15" fill="#f1ede5" stroke-width="3"/>
<path d="M92 80 q8 -6 16 0" fill="none" stroke="#a49d92" stroke-width="2"/>
<path d="M84 112 L100 120 L116 112" fill="none" stroke="#c9c2b6" stroke-width="7"/><path d="M84 112 L100 120 L116 112" fill="none" stroke-width="1.5"/>
${candle(30, 160)}${candle(170, 160)}`,
  },
  {
    id: 'brule-encens', name: 'Brûle-encens', category: 'lumieres', tags: ['encens', 'temple', 'rituel', 'braises', 'lumière'], w: 1, h: 1,
    body: `${halo(50, 50, 40, 'haloR')}
${[0, 1, 2].map((i) => { const a = (i / 3) * Math.PI * 2 + 0.5; return `<path d="M50 50 L${f1(50 + Math.cos(a) * 36)} ${f1(50 + Math.sin(a) * 36)}" stroke="#d9b45a" stroke-width="7"/><circle cx="${f1(50 + Math.cos(a) * 36)}" cy="${f1(50 + Math.sin(a) * 36)}" r="5" fill="url(#brass)" stroke-width="2"/>`; }).join('')}
<circle cx="50" cy="50" r="22" fill="url(#brass)" stroke-width="3.5"/>
<circle cx="50" cy="50" r="15" fill="url(#coals)" stroke-width="2.5"/>
<path d="M44 44 C30 32 52 26 40 12 M56 46 C70 36 58 24 68 10" fill="none" stroke="#e8e2f0" stroke-opacity="0.75" stroke-width="3"/>`,
  },
  {
    id: 'porte-cierges', name: 'Porte-cierges', category: 'lumieres', tags: ['cierge', 'bougie', 'temple', 'église', 'lumière'], w: 2, h: 1,
    body: `${halo(100, 50, 70, 'haloY')}
<rect x="14" y="26" width="172" height="48" rx="6" fill="url(#iron)" stroke-width="${SW}"/>
<path d="M20 50 H180" stroke="#9a948a" stroke-width="2"/>
${[0, 1, 2, 3, 4, 5, 6].flatMap((i) => [38, 62].map((y, j) => (i + j) % 3 === 2 ? `<circle cx="${30 + i * 23 + j * 10}" cy="${y}" r="5" fill="#3a3530" stroke-width="1.5"/>` : candle(30 + i * 23 + j * 10, y))).join('')}`,
  },
  {
    id: 'reliquaire', name: 'Reliquaire', category: 'donjon', tags: ['reliquaire', 'temple', 'trésor', 'or', 'relique'], w: 1, h: 1,
    body: `<rect x="16" y="24" width="68" height="52" rx="4" fill="url(#gold)" stroke-width="${SW}"/>
<path d="M16 50 H84 M50 24 V76" stroke="#8a6420" stroke-width="2.5"/>
<path d="M30 24 L50 12 L70 24" fill="url(#gold)" stroke-width="3"/>
${[[33, 37, '#c4453a'], [67, 37, '#3e7bc9'], [33, 63, '#3e7bc9'], [67, 63, '#c4453a']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="5" fill="${c}" stroke-width="1.8"/>`).join('')}
<circle cx="50" cy="50" r="8" fill="#f8f0d0" stroke-width="2"/>
${shine('M20 28 H48', '#fffbe0', 0.8)}`,
  },

  // ─────────────── Forge ───────────────
  {
    id: 'foyer-forge', name: 'Foyer de forge', category: 'lumieres', tags: ['forge', 'foyer', 'feu', 'braises', 'forgeron', 'lumière'], w: 2, h: 2,
    body: `${halo(100, 108, 96, 'haloR')}
${stoneBlocks(14, 14, 172, 172, 5, 721)}
<rect x="14" y="14" width="172" height="44" fill="url(#stoneD)" stroke-width="${SW}"/>
<path d="M40 14 V58 M80 14 V58 M120 14 V58 M160 14 V58" stroke-width="2"/>
<rect x="56" y="22" width="88" height="28" rx="4" fill="#1a1412" stroke-width="3"/>
<path d="M62 36 q20 -8 40 0 q20 8 36 0" fill="none" stroke="#5a4a44" stroke-width="3"/>
<rect x="40" y="76" width="120" height="92" rx="10" fill="#2a1d18" stroke-width="${SW}"/>
<rect x="50" y="86" width="100" height="72" rx="8" fill="url(#coals)" stroke-width="2.5"/>
${(() => { const r = rand(722); let o = ''; for (let i = 0; i < 22; i++) { const x = 58 + r() * 84; const y = 94 + r() * 56; o += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(3 + r() * 4)}" fill="${r() < 0.4 ? '#2a1d18' : '#ffcf5a'}" stroke="#5a1d10" stroke-width="1.2"/>`; } return o; })()}
<path d="M150 120 L196 150" stroke="#3a3530" stroke-width="7"/><path d="M150 120 L196 150" stroke="#8a8680" stroke-width="3"/>
<path d="M150 116 l-16 -6 M150 124 l-16 6" stroke="#3a3530" stroke-width="4"/>`,
  },
  {
    id: 'enclume', name: 'Enclume', category: 'mobilier', tags: ['enclume', 'forge', 'forgeron', 'métal'], w: 1, h: 1,
    body: `<circle cx="50" cy="52" r="40" fill="url(#woodD)" stroke-width="${SW}"/>
<circle cx="50" cy="52" r="30" fill="none" stroke="#5f3b1f" stroke-width="2"/><circle cx="50" cy="52" r="18" fill="none" stroke="#5f3b1f" stroke-width="2"/>
<path d="M8 44 Q22 36 32 36 H76 V30 H90 V70 H76 V64 H32 Q22 64 8 56 Z" fill="url(#iron)" stroke-width="${SW}"/>
<rect x="62" y="44" width="7" height="7" fill="#1d1b20" stroke-width="1.5"/>
${shine('M16 44 Q26 40 34 40 H74', '#c8c4cc', 0.8)}
<path d="M40 80 L70 72" stroke="#3a3530" stroke-width="7"/><rect x="64" y="64" width="18" height="12" rx="2" fill="url(#iron)" stroke-width="2.5" transform="rotate(-15 73 70)"/>`,
  },
  {
    id: 'soufflet', name: 'Soufflet de forge', category: 'mobilier', tags: ['soufflet', 'forge', 'forgeron'], w: 2, h: 1,
    body: `<path d="M24 50 C24 16 120 10 150 40 L180 46 V54 L150 60 C120 90 24 84 24 50 Z" fill="url(#leather)" stroke-width="${SW}"/>
<path d="M40 30 C70 24 110 26 138 44 M40 70 C70 76 110 74 138 56" fill="none" stroke="#4a2810" stroke-width="2.2"/>
<path d="M36 50 C60 40 110 40 146 50" fill="none" stroke="#e0a870" stroke-width="2" stroke-opacity="0.7"/>
<rect x="8" y="40" width="22" height="20" rx="4" fill="url(#woodD)" stroke-width="3"/>
<path d="M176 44 H194 V56 H176" fill="url(#brass)" stroke-width="2.5"/>`,
  },
  {
    id: 'cuve-trempe', name: 'Bac de trempe', category: 'mobilier', tags: ['trempe', 'forge', 'eau', 'tonneau', 'forgeron'], w: 1, h: 1,
    body: `<circle cx="50" cy="50" r="40" fill="url(#wood)" stroke-width="${SW}"/>
<circle cx="50" cy="50" r="40" fill="none" stroke="#3a3530" stroke-width="7"/><circle cx="50" cy="50" r="40" fill="none" stroke-width="2"/>
<circle cx="50" cy="50" r="31" fill="url(#water)" stroke-width="3"/>
<path d="M26 58 L64 30" stroke="#3a3530" stroke-width="5"/><path d="M60 26 l10 2 l-4 8" fill="none" stroke="#3a3530" stroke-width="4"/>
<path d="M40 44 C32 34 46 28 38 18 M58 56 C66 46 54 40 62 30" fill="none" stroke="#f2f6fa" stroke-opacity="0.8" stroke-width="2.5"/>`,
  },
  {
    id: 'ratelier-outils', name: 'Râtelier d’outils', category: 'mobilier', tags: ['outils', 'forge', 'marteau', 'pinces', 'armes', 'forgeron'], w: 2, h: 1,
    body: `<rect x="8" y="16" width="184" height="22" rx="3" fill="url(#woodD)" stroke-width="${SW}"/>
${grain(8, 16, 184, 22, 731)}
<path d="M28 38 V70" stroke="#5f3b1f" stroke-width="8"/><rect x="16" y="68" width="24" height="16" rx="3" fill="url(#iron)" stroke-width="3"/>
<path d="M60 38 L54 84 M66 38 L72 84" stroke="#3a3530" stroke-width="4.5"/><path d="M52 84 l-4 6 M74 84 l4 6" stroke="#3a3530" stroke-width="4"/>
<path d="M98 38 V74" stroke="#5f3b1f" stroke-width="6"/><path d="M90 72 h16 l-2 14 h-12 Z" fill="url(#iron)" stroke-width="2.5"/>
<path d="M130 38 V86" stroke="#b3ada4" stroke-width="8"/><path d="M130 38 V86" stroke-width="1.5"/><path d="M120 44 H140" stroke="#d9b45a" stroke-width="6"/>
<path d="M162 38 V80" stroke="#5f3b1f" stroke-width="6"/><path d="M150 76 Q162 92 176 76 Z" fill="url(#iron)" stroke-width="2.5"/>`,
  },
  {
    id: 'meule', name: 'Meule à aiguiser', category: 'mobilier', tags: ['meule', 'forge', 'aiguiser', 'forgeron'], w: 1, h: 1,
    body: `<rect x="16" y="26" width="68" height="48" rx="3" fill="none" stroke="#7a4d28" stroke-width="8"/><rect x="16" y="26" width="68" height="48" rx="3" fill="none" stroke-width="2"/>
<rect x="36" y="14" width="28" height="72" rx="6" fill="url(#stone)" stroke-width="${SW}"/>
${[24, 36, 48, 60, 72].map((y) => `<path d="M40 ${y} H60" stroke="#8a847c" stroke-width="1.6"/>`).join('')}
<path d="M8 50 H92" stroke="#3a3530" stroke-width="5"/><path d="M92 50 v-14 h6" fill="none" stroke="#3a3530" stroke-width="4"/>`,
  },
  {
    id: 'tas-charbon', name: 'Tas de charbon', category: 'mobilier', tags: ['charbon', 'forge', 'combustible', 'mine'], w: 1, h: 1,
    body: (() => {
      const r = rand(741);
      let o = `<ellipse cx="50" cy="54" rx="40" ry="34" fill="#2c292e" stroke-width="${SW}"/>`;
      for (let i = 0; i < 26; i++) {
        const a = r() * Math.PI * 2;
        const d = Math.sqrt(r()) * 30;
        const x = 50 + Math.cos(a) * d;
        const y = 54 + Math.sin(a) * d * 0.82;
        const s = 4 + r() * 5;
        o += `<path d="M${f1(x - s)} ${f1(y)} L${f1(x)} ${f1(y - s)} L${f1(x + s)} ${f1(y - s * 0.2)} L${f1(x + s * 0.4)} ${f1(y + s)} Z" fill="${r() < 0.5 ? '#3d3a42' : '#1d1b20'}" stroke-width="1.5"/>`;
        if (r() < 0.3) o += `<path d="M${f1(x - s * 0.6)} ${f1(y - s * 0.3)} l${f1(s * 0.5)} ${f1(-s * 0.4)}" stroke="#8b8794" stroke-width="1.4"/>`;
      }
      return o;
    })(),
  },
  {
    id: 'caisse-minerai', name: 'Caisse de minerai', category: 'mobilier', tags: ['minerai', 'forge', 'mine', 'lingots', 'souterrain'], w: 1, h: 1,
    body: `<rect x="10" y="14" width="80" height="72" rx="3" fill="url(#wood)" stroke-width="${SW}"/>
<rect x="18" y="22" width="64" height="56" fill="#4a3a30" stroke-width="2.5"/>
${(() => { const r = rand(745); let o = ''; for (let i = 0; i < 14; i++) { const x = 24 + r() * 52; const y = 28 + r() * 44; const s = 5 + r() * 4; o += `<path d="M${f1(x - s)} ${f1(y)} L${f1(x)} ${f1(y - s)} L${f1(x + s)} ${f1(y)} L${f1(x)} ${f1(y + s)} Z" fill="${r() < 0.35 ? '#c98a4a' : '#7d7480'}" stroke-width="1.6"/>`; } return o; })()}
<rect x="26" y="70" width="22" height="10" rx="1" fill="url(#gold)" stroke-width="2"/><rect x="52" y="70" width="22" height="10" rx="1" fill="url(#metal)" stroke-width="2"/>`,
  },

  // ─────────────── Bibliothèque ───────────────
  {
    id: 'bibliotheque-haute', name: 'Grande bibliothèque', category: 'mobilier', tags: ['bibliothèque', 'livres', 'étagère', 'mage', 'manoir'], w: 3, h: 1, blocksSight: true,
    body: `<rect x="6" y="10" width="288" height="80" rx="3" fill="url(#woodD)" stroke-width="${SW + 0.5}"/>
<rect x="14" y="18" width="272" height="56" fill="#3a2414" stroke-width="2.5"/>
${[0, 1, 2, 3].map((i) => bookRow(14 + i * 68, 18, 68, 56, 751 + i)).join('')}
<path d="M82 18 V74 M150 18 V74 M218 18 V74" stroke="#7a4d28" stroke-width="6"/><path d="M82 18 V74 M150 18 V74 M218 18 V74" stroke-width="1.5"/>
<rect x="6" y="74" width="288" height="16" fill="url(#wood)" stroke-width="3"/>
${shine('M12 14 H288', '#e9c18e', 0.5)}`,
  },
  {
    id: 'pupitre', name: 'Pupitre d’écriture', category: 'mobilier', tags: ['pupitre', 'bibliothèque', 'écrire', 'scribe', 'parchemin'], w: 1, h: 1,
    body: `<path d="M8 22 H92 L88 86 H12 Z" fill="url(#wood)" stroke-width="${SW}"/>
${grain(12, 24, 76, 60, 761)}
<rect x="18" y="32" width="46" height="44" fill="url(#linen)" stroke-width="2.5" transform="rotate(-6 41 54)"/>
${[42, 50, 58, 66].map((y) => `<path d="M24 ${y} h${y === 66 ? 18 : 32}" stroke="#7a6a52" stroke-width="1.4" transform="rotate(-6 41 54)"/>`).join('')}
<circle cx="76" cy="38" r="7" fill="#1d1b20" stroke-width="2"/><path d="M76 38 L66 66" stroke="#efe6cf" stroke-width="3"/><path d="M66 66 l-2 6" stroke-width="1.5"/>
<path d="M8 22 H92" stroke="#e9c18e" stroke-width="2.5" stroke-opacity="0.6"/>`,
  },
  {
    id: 'globe', name: 'Globe', category: 'mobilier', tags: ['globe', 'bibliothèque', 'carte', 'mage', 'savant'], w: 1, h: 1,
    body: `<path d="M18 82 L50 66 L82 82" fill="none" stroke="#7a4d28" stroke-width="8"/><path d="M18 82 L50 66 L82 82" fill="none" stroke-width="1.8"/>
<circle cx="50" cy="48" r="32" fill="url(#water)" stroke-width="${SW}"/>
<path d="M30 36 q10 -10 22 -4 q6 10 -4 16 q-10 2 -12 10 q-8 -6 -6 -22 Z M58 52 q12 -4 14 8 q-4 12 -14 10 q-6 -10 0 -18 Z M56 24 q8 0 10 6 q-6 4 -10 -6 Z" fill="#c8b27a" stroke-width="2"/>
<circle cx="50" cy="48" r="38" fill="none" stroke="#d9b45a" stroke-width="5"/><circle cx="50" cy="48" r="38" fill="none" stroke-width="1.5"/>
<circle cx="40" cy="36" r="7" fill="#ffffff" fill-opacity="0.35" stroke="none"/>`,
  },
  {
    id: 'table-etude', name: 'Table d’étude', category: 'mobilier', tags: ['table', 'bibliothèque', 'livres', 'étude', 'mage', 'savant'], w: 3, h: 2,
    body: `<rect x="10" y="22" width="280" height="156" rx="6" fill="url(#wood)" stroke-width="${SW + 0.5}"/>
${planks(10, 22, 280, 156, 5, false, 771)}
${shine('M16 26 H284')}
<rect x="40" y="56" width="62" height="78" fill="url(#cloth)" stroke-width="3" transform="rotate(-10 71 95)"/><rect x="46" y="60" width="52" height="70" fill="url(#linen)" stroke-width="2" transform="rotate(-10 71 95)"/>
<path d="M118 66 H178 V138 H118 Z" fill="url(#linen)" stroke-width="2.5"/><path d="M148 66 V138" stroke="#8c3a31" stroke-width="2.5"/>
${[78, 88, 98, 108, 118].map((y) => `<path d="M124 ${y} H143 M154 ${y} H172" stroke="#7a6a52" stroke-width="1.3"/>`).join('')}
${scroll(220, 60, 70, 12)}${scroll(232, 92, 60, -8, '#3e5d8c')}
<rect x="196" y="118" width="54" height="40" rx="3" fill="url(#red)" stroke-width="3" transform="rotate(8 223 138)"/><rect x="200" y="112" width="50" height="38" rx="3" fill="url(#green)" stroke-width="3" transform="rotate(-4 225 131)"/>
<circle cx="268" cy="44" r="6" fill="#1d1b20" stroke-width="2"/>
${candle(30, 156)}${candle(270, 156)}`,
  },
  {
    id: 'casier-parchemins', name: 'Casier à parchemins', category: 'mobilier', tags: ['parchemins', 'bibliothèque', 'cartes', 'archives', 'scribe'], w: 2, h: 1, blocksSight: true,
    body: `<rect x="8" y="12" width="184" height="76" rx="3" fill="url(#woodD)" stroke-width="${SW}"/>
${[0, 1, 2, 3, 4, 5].flatMap((i) => [0, 1].map((j) => { const x = 18 + i * 28.5; const y = 20 + j * 32; return `<rect x="${f1(x)}" y="${y}" width="25" height="28" fill="#3a2414" stroke-width="2"/>${(i + j) % 4 === 3 ? '' : `<circle cx="${f1(x + 8)}" cy="${y + 9}" r="6" fill="url(#linen)" stroke-width="1.6"/><circle cx="${f1(x + 17)}" cy="${y + 18}" r="6" fill="url(#linen)" stroke-width="1.6"/>${(i + j) % 2 ? `<circle cx="${f1(x + 8)}" cy="${y + 21}" r="5" fill="#e6d8b8" stroke-width="1.6"/>` : ''}`}`; })).join('')}
${shine('M14 16 H186', '#e9c18e', 0.45)}`,
  },
  {
    id: 'parchemins', name: 'Parchemins épars', category: 'mobilier', tags: ['parchemins', 'bibliothèque', 'papiers', 'sol', 'scribe'], w: 1, h: 1, flat: true,
    body: `<rect x="14" y="20" width="42" height="54" fill="url(#linen)" stroke-width="2.2" transform="rotate(-18 35 47)"/>
${[34, 42, 50, 58].map((y) => `<path d="M22 ${y} h26" stroke="#7a6a52" stroke-width="1.2" transform="rotate(-18 35 47)"/>`).join('')}
<rect x="44" y="40" width="44" height="40" fill="#efe3c6" stroke-width="2.2" transform="rotate(14 66 60)"/>
${scroll(62, 26, 44, 30)}`,
  },

  // ─────────────── Navires et port ───────────────
  {
    id: 'barque', name: 'Barque', category: 'ponts', tags: ['barque', 'bateau', 'port', 'rivière', 'lac', 'pêche'], w: 1, h: 2,
    body: `${deck('bq', 100, 200, 781)}
<path d="M18 90 H82 M18 140 H82" stroke="#7a4d28" stroke-width="10"/><path d="M18 90 H82 M18 140 H82" stroke-width="1.6"/>
<path d="M24 100 L2 150 M76 100 L98 150" stroke="${INK}" stroke-width="7"/><path d="M24 100 L2 150 M76 100 L98 150" stroke="#c9a868" stroke-width="4"/>
<ellipse cx="2" cy="156" rx="5" ry="12" fill="#c9a868" stroke-width="2" transform="rotate(24 2 156)"/><ellipse cx="98" cy="156" rx="5" ry="12" fill="#c9a868" stroke-width="2" transform="rotate(-24 98 156)"/>
${coil(50, 172, 9)}`,
  },
  {
    id: 'voilier', name: 'Cotre', category: 'ponts', tags: ['bateau', 'voilier', 'navire', 'port', 'mer', 'pêche'], w: 2, h: 5,
    body: `${deck('ct', 200, 500, 791)}
<path d="M100 30 V-6" stroke-width="5"/>
${hatch(78, 250, 44, 50)}
<path d="M100 150 L100 380" stroke="${INK}" stroke-width="16"/><path d="M100 150 L100 380" stroke="#ece0c0" stroke-width="11"/>
${[190, 240, 290, 340].map((y) => `<path d="M94 ${y} h12" stroke="#a08a5a" stroke-width="1.6"/>`).join('')}
<circle cx="100" cy="150" r="13" fill="url(#woodD)" stroke-width="3"/>
<path d="M100 150 L36 92 M100 150 L164 92 M100 150 L100 40" stroke="#5f4a2a" stroke-width="1.6"/>
${coil(60, 400, 14)}
<rect x="84" y="430" width="32" height="26" rx="3" fill="url(#woodD)" stroke-width="3"/>
<path d="M100 490 V506" stroke-width="7"/>`,
  },
  {
    id: 'navire', name: 'Navire marchand', category: 'ponts', tags: ['navire', 'bateau', 'caraque', 'port', 'mer', 'pirates'], w: 3, h: 8,
    body: `${deck('nv', 300, 800, 801)}
<path d="M150 22 V-10" stroke-width="7"/><path d="M150 0 L120 40 M150 0 L180 40" stroke="#5f4a2a" stroke-width="1.6"/>
<path d="M60 100 H240" stroke-width="3"/><path d="M42 600 H258" stroke-width="3"/>
<rect x="44" y="600" width="212" height="170" fill="url(#woodD)" fill-opacity="0.25" stroke="none"/>
${hatch(118, 250, 64, 70)}${hatch(124, 420, 52, 52)}
${mast(150, 190, 220)}${mast(150, 370, 250)}${mast(150, 540, 200)}
${[190, 370, 540].map((y) => `<path d="M150 ${y} L46 ${y + 40} M150 ${y} L254 ${y + 40}" stroke="#5f4a2a" stroke-width="1.4"/>`).join('')}
<circle cx="150" cy="660" r="16" fill="url(#woodD)" stroke-width="3"/>${[0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * Math.PI * 2; return `<path d="M150 660 l${f1(Math.cos(a) * 26)} ${f1(Math.sin(a) * 26)}" stroke="#5f3b1f" stroke-width="4"/>`; }).join('')}
<circle cx="150" cy="730" r="18" fill="none" stroke="#7a4d28" stroke-width="5"/>${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = (i / 8) * Math.PI * 2; return `<path d="M${f1(150 + Math.cos(a) * 12)} ${f1(730 + Math.sin(a) * 12)} l${f1(Math.cos(a) * 12)} ${f1(Math.sin(a) * 12)}" stroke="#5f3b1f" stroke-width="3"/>`; }).join('')}<circle cx="150" cy="730" r="5" fill="url(#brass)" stroke-width="1.5"/>
${crate(80, 470, 30, 805, 10)}${crate(222, 300, 28, 806, -8)}${coil(70, 140, 13)}${coil(232, 470, 12)}
${[230, 330, 430].flatMap((y) => [[36, -1], [264, 1]].map(([x, s]) => `<rect x="${x - (s < 0 ? 0 : 20)}" y="${y}" width="20" height="10" rx="2" fill="url(#iron)" stroke-width="2.2"/>`)).join('')}`,
  },
  {
    id: 'ponton', name: 'Ponton', category: 'ponts', tags: ['ponton', 'jetée', 'port', 'quai', 'bois', 'lac'], w: 1, h: 4,
    body: `${[30, 130, 230, 340].flatMap((y) => [8, 92].map((x) => `<circle cx="${x}" cy="${y}" r="9" fill="url(#woodD)" stroke-width="3"/><circle cx="${x}" cy="${y}" r="4" fill="none" stroke="#5f3b1f" stroke-width="1.5"/>`)).join('')}
${Array.from({ length: 19 }, (_, i) => { const y = 6 + i * 20.4; const r = rand(811 + i); const dx = (r() - 0.5) * 6; return `<rect x="${f1(14 + dx)}" y="${f1(y)}" width="72" height="18" rx="2" fill="url(#wood)" stroke-width="2.6"/>${grain(14 + dx, y, 72, 18, 820 + i, false, 1)}`; }).join('')}
<path d="M18 6 V388 M82 6 V388" stroke="#5f3b1f" stroke-width="2" stroke-opacity="0.6"/>`,
  },
  {
    id: 'bord-quai', name: 'Bord de quai', category: 'batiments', tags: ['quai', 'port', 'pierre', 'mur', 'canal'], w: 4, h: 1,
    body: `${stoneBlocks(4, 18, 392, 64, 2, 831)}
<path d="M4 82 H396" stroke="#2f6d86" stroke-width="5" stroke-opacity="0.6"/>
${shine('M8 22 H392', '#ffffff', 0.45)}
<circle cx="100" cy="40" r="11" fill="url(#iron)" stroke-width="3"/><circle cx="300" cy="40" r="11" fill="url(#iron)" stroke-width="3"/>
<path d="M200 82 v-14 a8 8 0 0 1 16 0 v14" fill="none" stroke="#3a3530" stroke-width="3.5"/>`,
  },
  {
    id: 'bitte-amarrage', name: 'Bitte d’amarrage', category: 'batiments', tags: ['amarrage', 'port', 'quai', 'corde', 'bitte'], w: 1, h: 1,
    body: `${coil(50, 50, 30)}
<circle cx="50" cy="50" r="17" fill="url(#iron)" stroke-width="${SW}"/><circle cx="50" cy="50" r="10" fill="#3a3530" stroke-width="2"/>
${shine('M38 42 Q44 36 52 36', '#c8c4cc', 0.8)}
<path d="M50 20 C70 10 88 14 98 4" fill="none" stroke="#8a6a3a" stroke-width="6"/><path d="M50 20 C70 10 88 14 98 4" fill="none" stroke="#e2c88e" stroke-width="2.4"/>`,
  },
  {
    id: 'cordage', name: 'Cordage lové', category: 'mobilier', tags: ['corde', 'cordage', 'port', 'navire', 'quai'], w: 1, h: 1,
    body: coil(50, 50, 34),
  },
  {
    id: 'filet-peche', name: 'Filet de pêche', category: 'mobilier', tags: ['filet', 'pêche', 'port', 'quai', 'pêcheur'], w: 2, h: 1, flat: true,
    body: (() => {
      let o = `<path d="M12 30 Q60 6 110 22 Q160 10 190 34 Q178 70 130 82 Q70 92 20 70 Z" fill="#c9b48a" fill-opacity="0.35" stroke-width="3"/><clipPath id="filet"><path d="M12 30 Q60 6 110 22 Q160 10 190 34 Q178 70 130 82 Q70 92 20 70 Z"/></clipPath><g clip-path="url(#filet)">`;
      for (let i = -10; i < 30; i++) o += `<path d="M${i * 10} 0 l90 100 M${i * 10} 100 l90 -100" stroke="#6b5532" stroke-width="1.4"/>`;
      o += `</g>${[[30, 24], [80, 16], [130, 20], [176, 34]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="#e2a53f" stroke-width="2"/>`).join('')}`;
      return o;
    })(),
  },
  {
    id: 'ancre', name: 'Ancre', category: 'mobilier', tags: ['ancre', 'port', 'navire', 'quai', 'métal'], w: 1, h: 2,
    body: `<path d="M50 30 V160" stroke="${INK}" stroke-width="16"/><path d="M50 30 V160" stroke="#55505a" stroke-width="10"/>
<path d="M22 40 H78" stroke="${INK}" stroke-width="13"/><path d="M22 40 H78" stroke="#7a4d28" stroke-width="8"/>
<circle cx="50" cy="20" r="11" fill="none" stroke="${INK}" stroke-width="9"/><circle cx="50" cy="20" r="11" fill="none" stroke="#6d6873" stroke-width="4"/>
<path d="M12 130 Q14 176 50 180 Q86 176 88 130" fill="none" stroke="${INK}" stroke-width="15"/><path d="M12 130 Q14 176 50 180 Q86 176 88 130" fill="none" stroke="#6d6873" stroke-width="9"/>
<path d="M4 136 L12 118 L22 134 Z M96 136 L88 118 L78 134 Z" fill="url(#iron)" stroke-width="3"/>`,
  },
  {
    id: 'grue-port', name: 'Grue de port', category: 'batiments', tags: ['grue', 'port', 'quai', 'chargement', 'bois'], w: 2, h: 2, blocksSight: true,
    body: `<rect x="40" y="40" width="120" height="120" rx="4" fill="url(#woodD)" stroke-width="${SW}"/>
${planks(40, 40, 120, 120, 5, true, 841)}
<circle cx="100" cy="100" r="30" fill="url(#wood)" stroke-width="${SW}"/>
${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = (i / 8) * Math.PI * 2; return `<path d="M${f1(100 + Math.cos(a) * 30)} ${f1(100 + Math.sin(a) * 30)} l${f1(Math.cos(a) * 9)} ${f1(Math.sin(a) * 9)}" stroke-width="4"/>`; }).join('')}
<path d="M100 100 L186 20" stroke="${INK}" stroke-width="20"/><path d="M100 100 L186 20" stroke="#c08a55" stroke-width="13"/>
<path d="M104 96 L184 22" stroke="#5f3b1f" stroke-width="1.5"/>
<path d="M186 20 L176 62" stroke="#8a6a3a" stroke-width="2.5"/>
${crate(172, 70, 26, 842, 20)}
<circle cx="100" cy="100" r="8" fill="url(#iron)" stroke-width="2.5"/>`,
  },
  {
    id: 'pile-caisses', name: 'Marchandises', category: 'mobilier', tags: ['caisses', 'sacs', 'port', 'entrepôt', 'marché', 'quai'], w: 2, h: 2,
    body: `${crate(56, 58, 70, 851, 4)}${crate(140, 52, 60, 852, -6)}${crate(132, 138, 58, 853, 12)}
${sack(52, 140, 26, -20)}${sack(80, 166, 22, 15)}
<circle cx="178" cy="176" r="16" fill="url(#wood)" stroke-width="3"/><circle cx="178" cy="176" r="16" fill="none" stroke="#3a3530" stroke-width="5"/><circle cx="178" cy="176" r="16" fill="none" stroke-width="1.5"/>`,
  },
  {
    id: 'passerelle', name: 'Passerelle d’embarquement', category: 'ponts', tags: ['passerelle', 'port', 'navire', 'planche', 'quai'], w: 1, h: 2,
    body: `<rect x="22" y="6" width="56" height="188" rx="4" fill="url(#wood)" stroke-width="${SW}"/>
${grain(22, 6, 56, 188, 861, true, 4)}
${Array.from({ length: 9 }, (_, i) => `<path d="M24 ${20 + i * 20} H76" stroke="#5f3b1f" stroke-width="4"/>`).join('')}
<path d="M18 6 V194 M82 6 V194" stroke="#8a6a3a" stroke-width="3.5"/>`,
  },

  // ─────────────── Souterrains ───────────────
  {
    id: 'grille-egout', name: 'Grille d’égout', category: 'donjon', tags: ['grille', 'égout', 'souterrain', 'rue', 'passage'], w: 1, h: 1, flat: true,
    body: `<rect x="10" y="10" width="80" height="80" rx="4" fill="url(#stoneD)" stroke-width="${SW}"/>
<rect x="20" y="20" width="60" height="60" fill="#0f0d12" stroke-width="3"/>
${[30, 42, 54, 66].map((x) => `<path d="M${x + 2} 20 V80" stroke="#55505a" stroke-width="6"/><path d="M${x + 2} 20 V80" stroke-width="1.2"/>`).join('')}
<path d="M20 50 H80" stroke="#55505a" stroke-width="5"/><path d="M20 50 H80" stroke-width="1.2"/>
<path d="M28 64 q10 -4 18 2" fill="none" stroke="#6f7d47" stroke-width="2" stroke-opacity="0.8"/>`,
  },
  {
    id: 'canal-egout', name: 'Canal d’égout', category: 'donjon', tags: ['égout', 'canal', 'souterrain', 'eau', 'tunnel'], w: 2, h: 4, flat: true,
    body: `<rect x="0" y="0" width="200" height="400" fill="url(#stone)" stroke="none"/>
${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<path d="M0 ${i * 50} H40 M160 ${i * 50} H200 M${i % 2 ? 20 : 10} ${i * 50} v50 M${i % 2 ? 180 : 190} ${i * 50} v50" stroke-width="2"/>`).join('')}
<rect x="40" y="-4" width="120" height="408" fill="url(#sewer)" stroke-width="${SW}"/>
${(() => { const r = rand(871); let o = ''; for (let i = 0; i < 16; i++) { const y = r() * 380 + 10; const x = 52 + r() * 80; o += `<path d="M${f1(x)} ${f1(y)} q8 -5 16 0 q8 5 16 0" fill="none" stroke="#a7b878" stroke-width="2" stroke-opacity="0.75"/>`; } for (let i = 0; i < 6; i++) { o += `<circle cx="${f1(56 + r() * 88)}" cy="${f1(r() * 390)}" r="${f1(2 + r() * 3)}" fill="#c9d48f" fill-opacity="0.7" stroke="none"/>`; } return o; })()}
<path d="M40 0 V400 M160 0 V400" stroke="#2c331b" stroke-width="7" stroke-opacity="0.5"/>`,
  },
  {
    id: 'deversoir', name: 'Bouche d’égout', category: 'donjon', tags: ['égout', 'déversoir', 'souterrain', 'eau', 'tuyau'], w: 2, h: 2,
    body: `<path d="M74 80 C70 120 40 160 30 200 H170 C160 160 130 120 126 80 Z" fill="url(#sewer)" stroke-width="3"/>
<path d="M84 110 q8 5 16 0 q8 -5 16 0 M70 146 q15 6 30 0 q15 -6 30 0 M56 180 q22 6 44 0 q22 -6 44 0" fill="none" stroke="#a7b878" stroke-width="2"/>
<path d="M74 80 C70 120 40 160 30 200 M126 80 C130 120 160 160 170 200" fill="none" stroke="#2c331b" stroke-width="5" stroke-opacity="0.5"/>
${stoneBlocks(10, 10, 180, 70, 2, 881, 'url(#stoneD)')}
<path d="M54 80 V60 A46 40 0 0 1 146 60 V80" fill="none" stroke-width="${SW}"/>
<path d="M60 80 V62 A40 34 0 0 1 140 62 V80 Z" fill="#0f0d12" stroke-width="3"/>
${[70, 85, 100, 115, 130].map((x) => `<path d="M${x} ${x === 100 ? 30 : 36} V80" stroke="#55505a" stroke-width="5"/><path d="M${x} ${x === 100 ? 30 : 36} V80" stroke-width="1.2"/>`).join('')}
<path d="M60 80 H140" stroke-width="3"/>`,
  },
  {
    id: 'etai-mine', name: 'Étais de mine', category: 'donjon', tags: ['étai', 'mine', 'souterrain', 'poutre', 'tunnel', 'galerie'], w: 2, h: 1, blocksSight: false,
    body: `<path d="M14 50 H186" stroke="${INK}" stroke-width="28"/><path d="M14 50 H186" stroke="#c08a55" stroke-width="21"/>
${grain(16, 41, 168, 18, 891, false, 2)}
<rect x="4" y="30" width="36" height="40" rx="4" fill="url(#woodD)" stroke-width="${SW}"/><rect x="160" y="30" width="36" height="40" rx="4" fill="url(#woodD)" stroke-width="${SW}"/>
<circle cx="22" cy="50" r="10" fill="none" stroke="#5f3b1f" stroke-width="2"/><circle cx="178" cy="50" r="10" fill="none" stroke="#5f3b1f" stroke-width="2"/>
<path d="M60 40 v-8 M140 60 v8" stroke="#3a3530" stroke-width="4"/>`,
  },
  {
    id: 'rails-mine', name: 'Rails de mine', category: 'donjon', tags: ['rails', 'mine', 'souterrain', 'wagonnet', 'galerie'], w: 1, h: 3, flat: true,
    body: `${Array.from({ length: 11 }, (_, i) => { const r = rand(901 + i); return `<rect x="${f1(14 + (r() - 0.5) * 6)}" y="${8 + i * 27}" width="72" height="13" rx="2" fill="url(#woodD)" stroke-width="2.4" transform="rotate(${f1((r() - 0.5) * 5)} 50 ${14 + i * 27})"/>`; }).join('')}
<path d="M30 0 V300 M70 0 V300" stroke="${INK}" stroke-width="9"/><path d="M30 0 V300 M70 0 V300" stroke="#b3ada4" stroke-width="5"/>`,
  },
  {
    id: 'wagonnet', name: 'Wagonnet', category: 'donjon', tags: ['wagonnet', 'mine', 'souterrain', 'minerai', 'chariot'], w: 1, h: 1,
    body: `<rect x="20" y="10" width="60" height="80" rx="5" fill="url(#iron)" stroke-width="${SW}"/>
<rect x="27" y="17" width="46" height="66" rx="3" fill="#4a3a30" stroke-width="2.5"/>
${(() => { const r = rand(911); let o = ''; for (let i = 0; i < 10; i++) { const x = 34 + r() * 32; const y = 24 + r() * 52; const s = 5 + r() * 4; o += `<path d="M${f1(x - s)} ${f1(y)} L${f1(x)} ${f1(y - s)} L${f1(x + s)} ${f1(y)} L${f1(x)} ${f1(y + s)} Z" fill="${r() < 0.3 ? '#c98a4a' : '#7d7480'}" stroke-width="1.6"/>`; } return o; })()}
${[20, 80].flatMap((y) => [16, 84].map((x) => `<rect x="${x - 4}" y="${y - 10}" width="8" height="20" rx="2" fill="#3a3530" stroke-width="2"/>`)).join('')}`,
  },
  {
    id: 'toile-araignee', name: 'Toile d’araignée', category: 'donjon', tags: ['toile', 'araignée', 'souterrain', 'abandonné', 'coin', 'ruine'], w: 2, h: 2, flat: true,
    body: (() => {
      let o = '';
      const rays = 8;
      for (let i = 0; i <= rays; i++) {
        const a = (i / rays) * (Math.PI / 2);
        o += `<path d="M4 4 L${f1(4 + Math.cos(a) * 190)} ${f1(4 + Math.sin(a) * 190)}" stroke="#f2f0ec" stroke-opacity="0.85" stroke-width="1.6"/>`;
      }
      for (let k = 1; k <= 6; k++) {
        const R = k * 30;
        let d = '';
        for (let i = 0; i <= rays; i++) {
          const a = (i / rays) * (Math.PI / 2);
          const x = 4 + Math.cos(a) * R;
          const y = 4 + Math.sin(a) * R;
          if (i === 0) d = `M${f1(x)} ${f1(y)}`;
          else {
            const am = a - Math.PI / 4 / rays;
            d += ` Q${f1(4 + Math.cos(am) * R * 0.86)} ${f1(4 + Math.sin(am) * R * 0.86)} ${f1(x)} ${f1(y)}`;
          }
        }
        o += `<path d="${d}" fill="none" stroke="#f2f0ec" stroke-opacity="0.8" stroke-width="1.4"/>`;
      }
      o += `<ellipse cx="96" cy="84" rx="7" ry="9" fill="#1d1b20" stroke="none"/><circle cx="96" cy="74" r="4.5" fill="#1d1b20" stroke="none"/>${[-1, 1].flatMap((s) => [0, 1, 2, 3].map((i) => `<path d="M96 ${80 + i * 3} q${s * 9} ${-6 + i * 4} ${s * 14} ${-2 + i * 6}" fill="none" stroke="#1d1b20" stroke-width="1.6"/>`)).join('')}`;
      return o;
    })(),
  },
  {
    id: 'ossements', name: 'Ossements', category: 'donjon', tags: ['os', 'squelette', 'crâne', 'souterrain', 'crypte', 'ruine'], w: 1, h: 1,
    body: `${bone(40, 66, 46, 20)}${bone(62, 40, 40, -40)}${bone(30, 34, 30, 70)}
<path d="M50 50 C40 50 36 60 38 68 C40 74 46 76 50 76 C54 76 60 74 62 68 C64 60 60 50 50 50 Z" fill="#f2ead6" stroke-width="2.6" transform="translate(14 -4)"/>
<ellipse cx="59" cy="58" rx="3.5" ry="4" fill="${INK}" stroke="none"/><ellipse cx="69" cy="58" rx="3.5" ry="4" fill="${INK}" stroke="none"/><path d="M62 66 h4" stroke-width="1.6"/>`,
  },
  {
    id: 'flaque', name: 'Flaque', category: 'paysage', tags: ['flaque', 'eau', 'souterrain', 'pluie', 'sol', 'grotte'], w: 1, h: 1, flat: true,
    body: `<path d="M20 44 C18 24 44 16 60 22 C80 26 88 42 82 58 C76 76 56 84 38 78 C22 72 22 60 20 44 Z" fill="url(#puddle)" fill-opacity="0.85" stroke="#2f4a56" stroke-width="2.5"/>
<path d="M34 34 q12 -6 24 -2" fill="none" stroke="#e6f4fa" stroke-opacity="0.8" stroke-width="2.4"/>
<circle cx="64" cy="60" r="6" fill="none" stroke="#cfe6ef" stroke-opacity="0.7" stroke-width="1.5"/><circle cx="64" cy="60" r="11" fill="none" stroke="#cfe6ef" stroke-opacity="0.4" stroke-width="1.2"/>`,
  },

  // ─────────────── Ruines ───────────────
  {
    id: 'mur-effondre', name: 'Mur effondré', category: 'batiments', tags: ['mur', 'ruine', 'effondré', 'pierre', 'vestiges'], w: 3, h: 1, blocksSight: true,
    body: (() => {
      const r = rand(921);
      let o = `<path d="M8 30 H150 L162 22 L176 36 L170 48 L184 56 L176 70 H8 Z" fill="url(#stone)" stroke-width="${SW}"/>`;
      o += `<path d="M8 50 H168 M40 30 V50 M86 30 V50 M128 30 V50 M24 50 V70 M64 50 V70 M108 50 V70 M150 50 V70" stroke-width="2"/>`;
      o += shine('M12 34 H146', '#ffffff', 0.45);
      for (let i = 0; i < 9; i++) {
        const x = 190 + r() * 96;
        const y = 22 + r() * 60;
        const s = 8 + r() * 10;
        o += `<rect x="${f1(x - s)}" y="${f1(y - s * 0.6)}" width="${f1(s * 2)}" height="${f1(s * 1.2)}" rx="2" fill="url(#stone)" stroke-width="2.6" transform="rotate(${f1(r() * 80 - 40)} ${f1(x)} ${f1(y)})"/>`;
      }
      for (let i = 0; i < 12; i++) o += `<circle cx="${f1(176 + r() * 110)}" cy="${f1(20 + r() * 64)}" r="${f1(2 + r() * 3)}" fill="#a39e96" stroke-width="1.4"/>`;
      o += crack(60, 30, 30, 922, 1.3);
      return o;
    })(),
  },
  {
    id: 'colonne-tronquee', name: 'Colonne tronquée', category: 'donjon', tags: ['colonne', 'ruine', 'temple', 'pilier', 'vestiges'], w: 1, h: 1, blocksSight: true,
    body: `<rect x="10" y="10" width="80" height="80" rx="3" fill="url(#stoneD)" stroke-width="${SW}"/>
<circle cx="50" cy="50" r="32" fill="url(#marble)" stroke-width="${SW}"/>
${Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return `<path d="M${f1(50 + Math.cos(a) * 26)} ${f1(50 + Math.sin(a) * 26)} L${f1(50 + Math.cos(a) * 32)} ${f1(50 + Math.sin(a) * 32)}" stroke="#a49d92" stroke-width="2"/>`; }).join('')}
<path d="M30 40 L44 48 L40 58 L56 62 L66 74" fill="none" stroke-width="2.2"/>
<path d="M50 50 m-18 0 a18 18 0 0 1 18 -18" fill="none" stroke="#ffffff" stroke-opacity="0.6" stroke-width="2.5"/>
${ivy(10, 60, 40, 30, 923, 8)}`,
  },
  {
    id: 'arche-ruinee', name: 'Arche en ruine', category: 'batiments', tags: ['arche', 'ruine', 'portail', 'pierre', 'vestiges', 'temple'], w: 3, h: 1, blocksSight: true,
    body: `<rect x="8" y="18" width="62" height="64" rx="3" fill="url(#stone)" stroke-width="${SW}"/><rect x="230" y="18" width="62" height="64" rx="3" fill="url(#stone)" stroke-width="${SW}"/>
<path d="M8 50 H70 M39 18 V50 M230 50 H292 M261 50 V82" stroke-width="2"/>
<path d="M70 30 H118 L126 42 L112 56 L120 70 H70 Z" fill="url(#stoneD)" stroke-width="3.5"/>
${[[150, 52, 26], [178, 34, -14], [196, 66, 40]].map(([x, y, a]) => `<rect x="${x - 16}" y="${y - 10}" width="32" height="20" rx="2" fill="url(#stone)" stroke-width="2.6" transform="rotate(${a} ${x} ${y})"/>`).join('')}
${shine('M12 22 H66 M234 22 H288', '#ffffff', 0.5)}
${ivy(232, 56, 60, 28, 931, 10)}${crack(20, 70, 26, 932, -0.8)}`,
  },
  {
    id: 'statue-renversee', name: 'Statue renversée', category: 'donjon', tags: ['statue', 'ruine', 'temple', 'renversée', 'vestiges'], w: 2, h: 1, blocksSight: true,
    body: `<path d="M30 30 Q60 22 128 28 L136 70 Q70 80 30 72 Z" fill="url(#marble)" stroke-width="${SW}"/>
<path d="M44 34 q30 6 80 0 M44 50 q30 6 84 0 M44 64 q30 4 82 0" fill="none" stroke="#a49d92" stroke-width="2"/>
<path d="M30 30 L14 48 L30 72" fill="url(#marble)" stroke-width="3.5"/>
<path d="M128 28 L148 20 L156 34 L136 42 Z" fill="url(#marble)" stroke-width="3"/>
<circle cx="174" cy="58" r="17" fill="url(#marble)" stroke-width="3.5"/><path d="M164 54 q10 -6 20 0" fill="none" stroke="#a49d92" stroke-width="2"/>
<path d="M136 48 L140 70" stroke-width="2"/>${crack(70, 40, 30, 941, 0.4)}
${[[150, 80], [160, 84], [190, 30]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5" fill="#c9c2b6" stroke-width="1.4"/>`).join('')}`,
  },
  {
    id: 'dalles-brisees', name: 'Dalles brisées', category: 'paysage', tags: ['dalles', 'ruine', 'sol', 'pierre', 'vestiges', 'cour'], w: 2, h: 2, flat: true,
    body: (() => {
      const r = rand(951);
      let o = '';
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          if (r() < 0.22) continue;
          const px = 6 + x * 47 + (r() - 0.5) * 6;
          const py = 6 + y * 47 + (r() - 0.5) * 6;
          const s = 40 + (r() - 0.5) * 6;
          o += `<rect x="${f1(px)}" y="${f1(py)}" width="${f1(s)}" height="${f1(s)}" rx="3" fill="url(#stone)" stroke-width="2.6" transform="rotate(${f1((r() - 0.5) * 10)} ${f1(px + s / 2)} ${f1(py + s / 2)})"/>`;
          if (r() < 0.5) o += crack(px + 6, py + 6 + r() * 20, 30, 960 + x * 4 + y, r() * 1.5);
        }
      }
      for (let i = 0; i < 18; i++) {
        const gx = 10 + r() * 180;
        const gy = 10 + r() * 180;
        o += `<path d="M${f1(gx)} ${f1(gy)} l-3 -7 M${f1(gx + 2)} ${f1(gy)} l1 -8 M${f1(gx + 4)} ${f1(gy)} l4 -6" stroke="#4f7330" stroke-width="1.6"/>`;
      }
      return o;
    })(),
  },
  {
    id: 'lierre', name: 'Lierre', category: 'paysage', tags: ['lierre', 'ruine', 'végétation', 'mur', 'abandonné'], w: 2, h: 1, flat: true,
    body: ivy(4, 10, 192, 80, 971, 60),
  },
  {
    id: 'tas-gravats', name: 'Tas de gravats', category: 'paysage', tags: ['gravats', 'ruine', 'débris', 'pierres', 'poutres', 'éboulis'], w: 2, h: 1,
    body: (() => {
      const r = rand(981);
      let o = `<ellipse cx="100" cy="54" rx="88" ry="36" fill="#9a948a" fill-opacity="0.6" stroke="none"/>`;
      o += `<path d="M30 30 L150 70" stroke="${INK}" stroke-width="16"/><path d="M30 30 L150 70" stroke="#7a4d28" stroke-width="10"/>`;
      for (let i = 0; i < 16; i++) {
        const x = 24 + r() * 152;
        const y = 26 + r() * 52;
        const s = 6 + r() * 9;
        o += `<path d="M${f1(x - s)} ${f1(y)} L${f1(x - s * 0.3)} ${f1(y - s)} L${f1(x + s)} ${f1(y - s * 0.4)} L${f1(x + s * 0.6)} ${f1(y + s * 0.8)} L${f1(x - s * 0.5)} ${f1(y + s * 0.7)} Z" fill="${r() < 0.3 ? 'url(#red)' : 'url(#stone)'}" stroke-width="2.2"/>`;
      }
      return o;
    })(),
  },
];

/** Préréglages de lumière des décors lumineux (rayons en cases) */
export const DECOR_LIGHTS = {
  'foyer-forge': { bright: 3, dim: 7, color: '#ff7a2a', animation: 'torch' as const },
  'brule-encens': { bright: 1, dim: 2.5, color: '#ff9a5a', animation: 'flame' as const, intensity: 0.7 },
  'porte-cierges': { bright: 2, dim: 4, color: '#ffd27a', animation: 'flame' as const },
  'table-etude': { bright: 1, dim: 2.5, color: '#ffd68a', animation: 'flame' as const, intensity: 0.7, spots: [{ x: -1.2, y: 0.56 }, { x: 1.2, y: 0.56 }] },
  'grande-statue': { bright: 0.5, dim: 1.5, color: '#ffd68a', animation: 'flame' as const, intensity: 0.6, spots: [{ x: -0.7, y: 0.6 }, { x: 0.7, y: 0.6 }] },
};


