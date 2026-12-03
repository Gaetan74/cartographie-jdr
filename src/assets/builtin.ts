import type { AssetDef, TerrainTextureDef } from '../model/types';

// Assets provisoires, dessinés en SVG dans l'esprit « encré + aquarelle » :
// contours sombres épais, couleurs douces, ombre portée violette.
// La vraie bibliothèque arrive à l'étape 3.

const INK = '#2b2620';
const U = 100; // unités SVG par case

function svg(wCells: number, hCells: number, body: string): string {
  const w = wCells * U;
  const h = hCells * U;
  const s = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs>
<filter id="f" x="-20%" y="-20%" width="140%" height="140%">
<feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="3" result="n"/>
<feDisplacementMap in="SourceGraphic" in2="n" scale="3" xChannelSelector="R" yChannelSelector="G" result="d"/>
<feDropShadow dx="5" dy="6" stdDeviation="3" flood-color="#3b2a63" flood-opacity="0.38"/>
</filter>
<filter id="wc"><feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="3" seed="8"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.22 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
</defs>
<g filter="url(#f)" stroke="${INK}" stroke-linejoin="round" stroke-linecap="round">${body}</g>
</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
}

const wood = '#b07a45';
const woodDark = '#7d5230';
const woodLight = '#cf9a62';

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

const SOURCES: Src[] = [
  {
    id: 'table-ronde', name: 'Table ronde', category: 'mobilier', tags: ['table', 'taverne'], w: 2, h: 2,
    body: `<circle cx="100" cy="100" r="62" fill="${wood}" stroke-width="7"/>
<circle cx="100" cy="100" r="62" fill="#000" filter="url(#wc)" stroke="none"/>
<path d="M60 80 Q100 70 140 82 M55 110 Q100 100 145 112 M62 135 Q100 128 138 138" fill="none" stroke="${woodDark}" stroke-width="3"/>
<circle cx="82" cy="92" r="10" fill="#d9d2c0" stroke-width="3"/><circle cx="122" cy="112" r="7" fill="#8aa6b8" stroke-width="3"/>`,
  },
  {
    id: 'table-longue', name: 'Table longue', category: 'mobilier', tags: ['table', 'taverne', 'banquet'], w: 3, h: 1,
    body: `<rect x="14" y="18" width="272" height="64" rx="6" fill="${wood}" stroke-width="7"/>
<path d="M20 40 H280 M20 60 H280" stroke="${woodDark}" stroke-width="3"/>
<circle cx="80" cy="50" r="9" fill="#d9d2c0" stroke-width="3"/><circle cx="200" cy="48" r="9" fill="#d9d2c0" stroke-width="3"/>`,
  },
  {
    id: 'chaise', name: 'Chaise', category: 'mobilier', tags: ['chaise', 'siège'], w: 1, h: 1,
    body: `<rect x="26" y="30" width="48" height="44" rx="5" fill="${woodLight}" stroke-width="6"/>
<rect x="24" y="20" width="52" height="14" rx="4" fill="${woodDark}" stroke-width="6"/>`,
  },
  {
    id: 'tabouret', name: 'Tabouret', category: 'mobilier', tags: ['tabouret', 'siège', 'taverne'], w: 1, h: 1,
    body: `<circle cx="50" cy="50" r="22" fill="${woodLight}" stroke-width="6"/><path d="M38 44 Q50 40 62 46" fill="none" stroke="${woodDark}" stroke-width="3"/>`,
  },
  {
    id: 'lit', name: 'Lit', category: 'mobilier', tags: ['lit', 'chambre'], w: 1, h: 2,
    body: `<rect x="10" y="10" width="80" height="180" rx="6" fill="${woodDark}" stroke-width="7"/>
<rect x="16" y="56" width="68" height="128" rx="4" fill="#4f6f9c" stroke-width="5"/>
<path d="M16 70 H84" stroke="#e8e2d2" stroke-width="8"/>
<rect x="22" y="18" width="56" height="30" rx="10" fill="#efe9dc" stroke-width="5"/>`,
  },
  {
    id: 'tonneau', name: 'Tonneau', category: 'mobilier', tags: ['tonneau', 'taverne', 'cave'], w: 1, h: 1,
    body: `<circle cx="50" cy="50" r="36" fill="${wood}" stroke-width="7"/><circle cx="50" cy="50" r="26" fill="none" stroke="${woodDark}" stroke-width="4"/>
<circle cx="50" cy="50" r="12" fill="${woodLight}" stroke-width="4"/>`,
  },
  {
    id: 'caisse', name: 'Caisse', category: 'mobilier', tags: ['caisse', 'entrepôt'], w: 1, h: 1,
    body: `<rect x="16" y="16" width="68" height="68" rx="3" fill="${woodLight}" stroke-width="7"/>
<path d="M16 16 L84 84 M84 16 L16 84" stroke="${woodDark}" stroke-width="5"/><rect x="16" y="16" width="68" height="68" rx="3" fill="none" stroke-width="7"/>`,
  },
  {
    id: 'coffre', name: 'Coffre', category: 'donjon', tags: ['coffre', 'trésor'], w: 1, h: 1,
    body: `<rect x="14" y="26" width="72" height="50" rx="6" fill="#8c5a2b" stroke-width="7"/>
<path d="M14 44 H86" stroke-width="5"/><rect x="42" y="38" width="16" height="16" rx="2" fill="#e0b040" stroke-width="4"/>
<path d="M30 26 V76 M70 26 V76" stroke="#5e5a54" stroke-width="5"/>`,
  },
  {
    id: 'comptoir', name: 'Comptoir', category: 'mobilier', tags: ['comptoir', 'bar', 'taverne', 'boutique'], w: 3, h: 1,
    body: `<rect x="8" y="22" width="284" height="56" rx="4" fill="${woodDark}" stroke-width="7"/>
<rect x="8" y="22" width="284" height="20" fill="${woodLight}" stroke-width="5"/>
<circle cx="60" cy="58" r="8" fill="#d9d2c0" stroke-width="3"/><circle cx="160" cy="60" r="8" fill="#c9a24a" stroke-width="3"/>`,
  },
  {
    id: 'etagere', name: 'Étagère', category: 'mobilier', tags: ['étagère', 'bibliothèque', 'livres'], w: 2, h: 1,
    body: `<rect x="8" y="28" width="184" height="44" fill="${woodDark}" stroke-width="7"/>
<rect x="18" y="36" width="14" height="28" fill="#9c3d36" stroke-width="3"/><rect x="34" y="36" width="12" height="28" fill="#3e6a8c" stroke-width="3"/>
<rect x="48" y="36" width="16" height="28" fill="#5c7a3a" stroke-width="3"/><rect x="96" y="36" width="14" height="28" fill="#c9a24a" stroke-width="3"/>
<rect x="112" y="36" width="12" height="28" fill="#9c3d36" stroke-width="3"/><rect x="150" y="36" width="16" height="28" fill="#3e6a8c" stroke-width="3"/>`,
  },
  {
    id: 'cheminee', name: 'Cheminée', category: 'mobilier', tags: ['cheminée', 'feu', 'taverne'], w: 2, h: 1,
    body: `<rect x="8" y="10" width="184" height="80" rx="4" fill="#8f8a82" stroke-width="7"/>
<path d="M8 36 H192 M50 10 V36 M100 36 V90 M150 10 V36" stroke="#5e5a54" stroke-width="4"/>
<rect x="40" y="44" width="120" height="40" rx="4" fill="#3a332c" stroke-width="5"/>
<path d="M70 80 Q80 50 92 70 Q100 46 110 70 Q122 54 130 80 Z" fill="#f08a2c" stroke="#b5461c" stroke-width="3"/>`,
  },
  {
    id: 'tapis', name: 'Tapis', category: 'mobilier', tags: ['tapis', 'décor'], w: 2, h: 3,
    body: `<rect x="20" y="20" width="160" height="260" fill="#b9564a" stroke-width="6"/>
<rect x="36" y="36" width="128" height="228" fill="none" stroke="#e8d7b0" stroke-width="5"/>
<path d="M100 70 L140 150 L100 230 L60 150 Z" fill="#e8d7b0" stroke="#7a2e26" stroke-width="4"/>`,
  },
  {
    id: 'arbre', name: 'Arbre', category: 'paysage', tags: ['arbre', 'forêt', 'végétation'], w: 3, h: 3, blocksSight: true,
    body: `<path d="M150 22 C200 20 236 52 250 86 C286 98 290 150 268 180 C284 222 250 270 200 268 C180 292 120 292 100 270 C52 276 18 236 30 192 C6 160 16 104 52 92 C60 50 104 22 150 22 Z" fill="#5b7f36" stroke-width="8"/>
<path d="M150 22 C200 20 236 52 250 86 C286 98 290 150 268 180 C284 222 250 270 200 268 C180 292 120 292 100 270 C52 276 18 236 30 192 C6 160 16 104 52 92 C60 50 104 22 150 22 Z" fill="#000" filter="url(#wc)" stroke="none"/>
<path d="M110 70 C140 56 176 64 190 90 C214 96 226 126 212 150 C220 176 196 200 170 196 C150 214 116 206 106 184 C80 180 70 150 84 132 C74 106 90 80 110 70 Z" fill="#8aa84a" stroke="none"/>
<path d="M120 96 Q150 84 170 104 M100 150 Q130 140 150 160 M170 150 Q190 140 200 160" fill="none" stroke="#3c5a24" stroke-width="4"/>`,
  },
  {
    id: 'buisson', name: 'Buisson', category: 'paysage', tags: ['buisson', 'végétation'], w: 1, h: 1,
    body: `<path d="M50 12 C70 10 86 24 86 40 C96 54 88 76 70 80 C60 92 38 92 30 80 C12 76 6 54 16 42 C14 24 32 12 50 12 Z" fill="#6c8f3c" stroke-width="6"/>
<path d="M40 36 Q52 30 62 40 M34 58 Q46 52 56 60" fill="none" stroke="#3c5a24" stroke-width="3"/>`,
  },
  {
    id: 'rocher', name: 'Rocher', category: 'paysage', tags: ['rocher', 'pierre'], w: 2, h: 2, blocksSight: true,
    body: `<path d="M40 60 L80 24 L140 30 L176 70 L170 140 L120 176 L56 166 L24 120 Z" fill="#9ba6b3" stroke-width="8"/>
<path d="M80 24 L96 80 L176 70 M96 80 L56 166 M96 80 L140 130 L170 140 M140 130 L120 176" fill="none" stroke="#5f6a78" stroke-width="4"/>
<path d="M50 70 L80 34 L130 38" fill="none" stroke="#dfe6ee" stroke-width="5"/>`,
  },
  {
    id: 'souche', name: 'Souche', category: 'paysage', tags: ['souche', 'bois', 'forêt'], w: 1, h: 1,
    body: `<path d="M50 16 C72 16 86 30 86 50 C86 72 70 86 50 86 C28 86 14 70 14 50 C14 30 28 16 50 16 Z" fill="#9a6a3c" stroke-width="6"/>
<circle cx="50" cy="50" r="24" fill="#d8b47a" stroke-width="4"/><circle cx="50" cy="50" r="12" fill="none" stroke="#9a6a3c" stroke-width="3"/>`,
  },
  {
    id: 'puits', name: 'Puits', category: 'batiments', tags: ['puits', 'village', 'eau'], w: 2, h: 2,
    body: `<circle cx="100" cy="100" r="70" fill="#a8a196" stroke-width="8"/>
<circle cx="100" cy="100" r="44" fill="#2d4f6b" stroke-width="6"/>
<path d="M100 30 V56 M100 144 V170 M30 100 H56 M144 100 H170 M52 52 L70 70 M148 52 L130 70 M52 148 L70 130 M148 148 L130 130" stroke="#6e685f" stroke-width="4"/>
<rect x="24" y="92" width="152" height="16" fill="${woodDark}" stroke-width="5"/>`,
  },
  {
    id: 'pont-bois', name: 'Pont en bois', category: 'ponts', tags: ['pont', 'bois', 'rivière'], w: 2, h: 4,
    body: `<rect x="22" y="10" width="156" height="380" fill="${wood}" stroke-width="8"/>
${Array.from({ length: 11 }, (_, i) => `<path d="M22 ${44 + i * 32} H178" stroke="${woodDark}" stroke-width="4"/>`).join('')}
<path d="M22 10 V390 M178 10 V390" stroke="${woodDark}" stroke-width="12"/>`,
  },
  {
    id: 'escalier', name: 'Escalier', category: 'donjon', tags: ['escalier', 'marches'], w: 2, h: 2,
    body: `<rect x="16" y="16" width="168" height="168" fill="#8f8a82" stroke-width="7"/>
${Array.from({ length: 6 }, (_, i) => `<rect x="16" y="${16 + i * 28}" width="168" height="28" fill="rgb(${150 - i * 14},${144 - i * 14},${136 - i * 14})" stroke-width="4"/>`).join('')}`,
  },
  {
    id: 'statue', name: 'Statue', category: 'donjon', tags: ['statue', 'temple'], w: 1, h: 1, blocksSight: true,
    body: `<rect x="14" y="14" width="72" height="72" fill="#a8a196" stroke-width="6"/>
<circle cx="50" cy="50" r="22" fill="#cfcac0" stroke-width="5"/><circle cx="50" cy="44" r="9" fill="#e4e0d8" stroke-width="4"/>`,
  },
  {
    id: 'torche', name: 'Torche murale', category: 'lumieres', tags: ['torche', 'lumière'], w: 1, h: 1,
    body: `<rect x="44" y="40" width="12" height="40" rx="3" fill="${woodDark}" stroke-width="4"/>
<path d="M50 14 C62 26 64 40 50 50 C36 40 38 26 50 14 Z" fill="#f6a33a" stroke="#b5461c" stroke-width="4"/>`,
  },
  {
    id: 'feu-camp', name: 'Feu de camp', category: 'lumieres', tags: ['feu', 'camp', 'lumière'], w: 1, h: 1,
    body: `${Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      return `<circle cx="${50 + Math.cos(a) * 34}" cy="${50 + Math.sin(a) * 34}" r="9" fill="#8f8a82" stroke-width="3"/>`;
    }).join('')}
<path d="M34 64 L66 40 M34 40 L66 64" stroke="${woodDark}" stroke-width="8"/>
<path d="M50 24 C64 38 66 52 50 62 C34 52 36 38 50 24 Z" fill="#f6a33a" stroke="#b5461c" stroke-width="4"/>`,
  },
];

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
