// Briques de dessin partagées par les assets intégrés (style encré + aquarelle).
// Tout est en unités SVG : 100 unités = 1 case.
export const INK = '#2b2620';
export const U = 100; // unités SVG par case
export const SW = 4.5; // épaisseur du trait principal

/** Petit générateur déterministe, pour des détails variés mais stables */
export function rand(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Texture « grain d'aquarelle » posée sur une forme (même tracé, sans contour) */
export const wash = (shape: string) => shape.replace(/fill="[^"]*"/, 'fill="#000"').replace('/>', ' stroke="none" filter="url(#wc)"/>');

/** Veinage du bois : traits fins et ondulés dans une zone */
export function grain(x: number, y: number, w: number, h: number, seed: number, vertical = false, count = 0): string {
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
export const shine = (d: string, color = '#fff3dc', op = 0.55) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="2.5" stroke-opacity="${op}"/>`;

/** Chope vue de dessus */
export const mug = (x: number, y: number) =>
  `<circle cx="${x}" cy="${y}" r="7" fill="url(#woodD)" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="4.2" fill="#e9d9a8" stroke-width="1.5"/><path d="M${x + 7} ${y - 3} h4 v6 h-4" fill="none" stroke-width="2.5"/>`;
/** Assiette */
export const plate = (x: number, y: number, r = 9) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#linen)" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="${r * 0.6}" fill="none" stroke="#b9ad97" stroke-width="1.5"/>`;
/** Bougie allumée */
export const candle = (x: number, y: number) =>
  `<circle cx="${x}" cy="${y}" r="9" fill="#f6c45a" fill-opacity="0.35" stroke="none"/><circle cx="${x}" cy="${y}" r="4.5" fill="#f3ead2" stroke-width="2"/><circle cx="${x}" cy="${y}" r="1.8" fill="#f8a531" stroke="none"/>`;

// ─── Objets lumineux ───
/** Halo de lumière doux, peint sous l'objet */
export const halo = (x: number, y: number, r: number, id = 'haloY') => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})" stroke="none"/>`;
/** Octogone (verre de réverbère, socle…) */
export function oct(cx: number, cy: number, r: number, fill: string, sw: number): string {
  const pts = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    return `${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
  }).join(' ');
  return `<polygon points="${pts}" fill="${fill}" stroke-width="${sw}"/>`;
}
/** Tête de lanterne vue de dessus : verre allumé et toit de fer */
export const lampHead = (x: number, y: number, r: number) =>
  `${oct(x, y, r, 'url(#fire)', 3)}${oct(x, y, r * 0.62, 'url(#iron)', 2.5)}<circle cx="${x}" cy="${y}" r="${(r * 0.22).toFixed(1)}" fill="url(#brass)" stroke-width="1.5"/>`;
/** Petite flamme en goutte */
export const flame = (x: number, y: number, s: number) =>
  `<path d="M${x} ${y - s} C${x + s * 0.8} ${y - s * 0.2} ${x + s * 0.6} ${y + s * 0.7} ${x} ${y + s * 0.7} C${x - s * 0.6} ${y + s * 0.7} ${x - s * 0.8} ${y - s * 0.2} ${x} ${y - s} Z" fill="url(#fire)" stroke="#a8431a" stroke-width="1.6"/><circle cx="${x}" cy="${y + s * 0.25}" r="${(s * 0.28).toFixed(1)}" fill="#fff3b0" stroke="none"/>`;
/** Lanterne de papier ronde (guirlandes) */
export const paperLantern = (x: number, y: number, r: number, grad: string) =>
  `<path d="M${x} ${y - r - 8} V${y - r}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${grad})" stroke-width="2.8"/><path d="M${x} ${y - r} C${x - r * 0.5} ${y - r * 0.4} ${x - r * 0.5} ${y + r * 0.4} ${x} ${y + r} M${x} ${y - r} C${x + r * 0.5} ${y - r * 0.4} ${x + r * 0.5} ${y + r * 0.4} ${x} ${y + r}" fill="none" stroke-width="1.3" stroke-opacity="0.8"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.3}" r="${(r * 0.32).toFixed(1)}" fill="#fff3c4" fill-opacity="0.6" stroke="none"/>`;
/** Prisme de cristal vu de dessus, à facettes */
export function crystal(x: number, y: number, angleDeg: number, len: number, w: number): string {
  return `<g transform="translate(${x} ${y}) rotate(${angleDeg})"><path d="M0 ${-w} L${len * 0.75} ${-w * 0.8} L${len} 0 L${len * 0.75} ${w * 0.8} L0 ${w} Z" fill="url(#crystal)" stroke="#1d4a74" stroke-width="2.5"/><path d="M0 0 L${len} 0 M${len * 0.75} ${-w * 0.8} L${len * 0.6} 0 L${len * 0.75} ${w * 0.8}" fill="none" stroke="#e9fbff" stroke-width="1.3" stroke-opacity="0.85"/></g>`;
}

/** Planches d'un plateau rectangulaire */
export function planks(x: number, y: number, w: number, h: number, n: number, vertical: boolean, seed: number): string {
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
