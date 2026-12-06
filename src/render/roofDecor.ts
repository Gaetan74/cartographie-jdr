// Rendu des toits, vus de dessus, à l'encre et à l'aquarelle.
//
// Chaque toit est peint dans sa propre image (avec son ombre portée) :
// l'éditeur en fait un sprite, l'export Foundry une tuile en surplomb,
// l'export « toits séparés » un PNG transparent.
//
// Les pans sont calculés pixel par pixel : chaque point du toit appartient
// au pan de l'arête d'égout la plus proche (squelette du toit). Les arêtiers
// et le faîte apparaissent là où deux pans se rejoignent. L'éclairage vient
// du haut à gauche, comme les ombres du reste de la carte.

import type { Roof, RoofStyle, Vec2 } from '../model/types';
import { ROOF_MARGIN, roofBounds, roofFrame, slopedEdges } from '../model/roofs';

export { ROOF_MARGIN };
/** Résolution maximale d'une image de toit (au-delà, elle est agrandie) */
export const ROOF_MAX_PPC = 160;

type RGB = [number, number, number];

const PALETTE: Record<RoofStyle, { base: RGB; alt: RGB; ridge: RGB }> = {
  tiles: { base: [190, 96, 62], alt: [158, 70, 50], ridge: [128, 58, 42] },
  thatch: { base: [205, 168, 98], alt: [170, 132, 72], ridge: [146, 108, 58] },
  slate: { base: [96, 110, 130], alt: [74, 86, 108], ridge: [58, 64, 80] },
  shingles: { base: [146, 100, 62], alt: [116, 78, 48], ridge: [92, 60, 38] },
};

const INK: RGB = [43, 38, 32];

export interface RoofRaster {
  canvas: HTMLCanvasElement;
  /** Coin haut-gauche de l'image, en cases */
  x: number;
  y: number;
  /** Taille de l'image, en cases */
  w: number;
  h: number;
}

function seedOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function vnoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0, seed);
  const b = hash2(x0 + 1, y0, seed);
  const c = hash2(x0, y0 + 1, seed);
  const d = hash2(x0 + 1, y0 + 1, seed);
  return a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy;
}

const smooth = (a: number, b: number, t: number) => {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};
const frac = (v: number) => v - Math.floor(v);

/** Ton (multiplicateur) et mélange vers la couleur secondaire, selon le matériau */
function material(style: RoofStyle, u: number, v: number, seed: number): { tone: number; mix: number } {
  switch (style) {
    case 'tiles': {
      // tuiles canal : files dans le sens de la pente, chaque tuile bombée
      const s = 0.2;
      const k = Math.floor(v / s);
      const fv = frac(v / s);
      const col = u / 0.16;
      const idx = Math.floor(col);
      const fu = frac(col);
      let tone = 0.74 + 0.36 * Math.sin(Math.PI * fu);
      // ombre de la tuile du dessus, qui chevauche le haut de celle-ci
      if (fv > 0.84) tone *= 1 - (fv - 0.84) * 1.8;
      if (fu < 0.05 || fu > 0.95) tone *= 0.8;
      const j = hash2(k, idx, seed);
      tone *= 0.93 + 0.14 * j;
      return { tone, mix: j > 0.82 ? 0.75 : j * 0.35 };
    }
    case 'slate': {
      const s = 0.15;
      const k = Math.floor(v / s);
      const fv = frac(v / s);
      const col = u / 0.22 + (k % 2) * 0.5;
      const idx = Math.floor(col);
      const fu = frac(col);
      let tone = 1;
      if (fv > 0.86) tone *= 0.7;
      if (fu < 0.05) tone *= 0.78;
      const j = hash2(k, idx, seed + 7);
      tone *= 0.88 + 0.22 * j;
      return { tone, mix: j * 0.6 };
    }
    case 'shingles': {
      const s = 0.17;
      const k = Math.floor(v / s);
      const fv = frac(v / s);
      const col = u / 0.15 + hash2(k, 0, seed) * 3;
      const idx = Math.floor(col);
      const fu = frac(col);
      let tone = 0.9 + 0.16 * vnoise(u * 34, v * 3, seed + 3);
      if (fv > 0.84) tone *= 0.74;
      if (fu < 0.07) tone *= 0.76;
      const j = hash2(k, idx, seed + 11);
      tone *= 0.9 + 0.18 * j;
      return { tone, mix: j * 0.55 };
    }
    case 'thatch': {
      // paille : brins dans le sens de la pente, rangées aux bords ondulés
      const strands = vnoise(u * 55, v * 1.2, seed + 5) * 0.55 + vnoise(u * 120, v * 3, seed + 9) * 0.45;
      let tone = 0.74 + 0.42 * strands;
      const rowH = 0.42;
      // bord bas des bottes, festonné
      const fv = frac((v - 0.06 * Math.abs(Math.sin((u * Math.PI) / 0.38))) / rowH);
      if (fv > 0.78) tone *= 1 - (fv - 0.78) * 1.3;
      return { tone, mix: 0.25 + 0.5 * vnoise(u * 1.6, v * 1.6, seed + 13) };
    }
  }
}

interface Edge {
  a: Vec2;
  dx: number;
  dy: number;
  len: number;
  shade: number;
}

/** Lumière venant du haut à gauche */
const LIGHT = { x: -0.6, y: -0.8 };

/**
 * Peint un toit. `ppc` = pixels par case voulus (plafonné à ROOF_MAX_PPC :
 * l'image est alors simplement agrandie à l'affichage).
 */
export function renderRoof(roof: Roof, ppcWanted: number): RoofRaster {
  const ppc = Math.max(8, Math.min(ROOF_MAX_PPC, ppcWanted));
  const pts = roof.points;
  const b = roofBounds(pts);
  const M = ROOF_MARGIN;
  const x = b.x0 - M;
  const y = b.y0 - M;
  const w = b.x1 - b.x0 + 2 * M;
  const h = b.y1 - b.y0 + 2 * M;
  const W = Math.max(1, Math.ceil(w * ppc));
  const H = Math.max(1, Math.ceil(h * ppc));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const out: RoofRaster = { canvas, x, y, w: W / ppc, h: H / ppc };
  if (pts.length < 3) return out;
  const ctx = canvas.getContext('2d')!;
  const seed = seedOf(roof.id);
  const tracePath = (c: CanvasRenderingContext2D, ox = 0, oy = 0) => {
    c.beginPath();
    pts.forEach((p, i) => {
      const X = (p.x - x + ox) * ppc;
      const Y = (p.y - y + oy) * ppc;
      if (i) c.lineTo(X, Y);
      else c.moveTo(X, Y);
    });
    c.closePath();
  };

  // 1. ombre portée violette, douce
  ctx.save();
  ctx.filter = `blur(${Math.max(1, 0.07 * ppc)}px)`;
  ctx.fillStyle = 'rgba(46, 32, 88, 0.5)';
  tracePath(ctx, 0.13, 0.19);
  ctx.fill();
  ctx.restore();

  // 2. masque anticrénelé du toit
  const mask = document.createElement('canvas');
  mask.width = W;
  mask.height = H;
  const mctx = mask.getContext('2d')!;
  mctx.fillStyle = '#fff';
  tracePath(mctx);
  mctx.fill();
  const img = mctx.getImageData(0, 0, W, H);
  const data = img.data;

  // 3. pans
  const sloped = slopedEdges(roof);
  const sign = (() => {
    let a = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % pts.length];
      a += p.x * q.y - q.x * p.y;
    }
    return a > 0 ? 1 : -1;
  })();
  const edges: Edge[] = [];
  pts.forEach((a, i) => {
    if (!sloped[i]) return;
    const q = pts[(i + 1) % pts.length];
    const len = Math.hypot(q.x - a.x, q.y - a.y);
    if (len < 1e-6) return;
    const dx = (q.x - a.x) / len;
    const dy = (q.y - a.y) / len;
    // normale extérieure : le pan descend vers elle
    const nx = sign * dy;
    const ny = -sign * dx;
    edges.push({ a, dx, dy, len, shade: nx * LIGHT.x + ny * LIGHT.y });
  });
  const pal = PALETTE[roof.style];
  const capW = roof.style === 'thatch' ? 0.2 : 0.11;
  const height = new Float32Array(W * H);
  let vmax = 0;

  for (let j = 0; j < H; j++) {
    const qy = y + (j + 0.5) / ppc;
    for (let i = 0; i < W; i++) {
      const o = (j * W + i) * 4;
      const alpha = data[o + 3];
      if (!alpha) continue;
      const qx = x + (i + 0.5) / ppc;
      let d1 = Infinity;
      let d2 = Infinity;
      let e1: Edge | null = null;
      let u = 0;
      for (const e of edges) {
        const px = qx - e.a.x;
        const py = qy - e.a.y;
        const t = Math.max(0, Math.min(e.len, px * e.dx + py * e.dy));
        const d = Math.hypot(px - e.dx * t, py - e.dy * t);
        if (d < d1) {
          d2 = d1;
          d1 = d;
          e1 = e;
          u = t;
        } else if (d < d2) d2 = d;
      }
      const v = e1 ? d1 : 0.5;
      const ridgeDist = e1 ? d2 - d1 : 1;
      height[j * W + i] = e1 ? v : 0;
      if (e1 && v > vmax) vmax = v;
      const shade = e1 ? e1.shade : 0;

      let r: number;
      let g: number;
      let bl: number;
      let tone: number;
      if (ridgeDist < capW) {
        // faîtage et arêtiers : rang de tuiles (ou de paille) à cheval sur les deux pans
        const along = roof.style === 'thatch' ? vnoise(qx * 12, qy * 12, seed + 21) : frac((qx + qy) / 0.16);
        tone = roof.style === 'thatch' ? 0.85 + 0.25 * along : 0.86 + 0.2 * Math.sin(Math.PI * along);
        [r, g, bl] = pal.ridge;
        tone *= 1.05 + 0.06 * shade;
      } else {
        const m = material(roof.style, u, v, seed);
        tone = m.tone * (1 + 0.24 * shade);
        r = pal.base[0] + (pal.alt[0] - pal.base[0]) * m.mix;
        g = pal.base[1] + (pal.alt[1] - pal.base[1]) * m.mix;
        bl = pal.base[2] + (pal.alt[2] - pal.base[2]) * m.mix;
        // hachures à l'encre sur les pans à l'ombre
        if (shade < -0.15 && frac((qx - qy) / 0.085) < 0.22) tone *= 1 - 0.2 * Math.min(1, -shade);
      }
      // aquarelle : lavis irrégulier et pigment qui s'accumule au bord des pans
      tone *= 0.9 + 0.2 * vnoise(qx * 1.4, qy * 1.4, seed + 31);
      tone *= 0.97 + 0.06 * hash2(i, j, seed);
      tone *= 0.8 + 0.2 * smooth(0, 0.1, v);
      const ink = e1 ? 1 - smooth(0.012, 0.03, Math.abs(ridgeDist - capW)) : 0;
      const ink2 = e1 ? 1 - smooth(0.008, 0.022, ridgeDist) : 0;
      const k = Math.max(ink * 0.8, ink2 * 0.9);
      data[o] = Math.min(255, r * tone) * (1 - k) + INK[0] * k;
      data[o + 1] = Math.min(255, g * tone) * (1 - k) + INK[1] * k;
      data[o + 2] = Math.min(255, bl * tone) * (1 - k) + INK[2] * k;
    }
  }
  mctx.putImageData(img, 0, 0);
  ctx.drawImage(mask, 0, 0);

  // 4. contour à l'encre, doublé d'un trait léger décalé (main levée)
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(43, 38, 32, 0.95)';
  ctx.lineWidth = Math.max(1.5, 0.045 * ppc);
  tracePath(ctx);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(43, 38, 32, 0.3)';
  ctx.lineWidth = Math.max(1, 0.02 * ppc);
  tracePath(ctx, 0.012, -0.01);
  ctx.stroke();

  // 5. cheminée, sur le faîte, entre le milieu et un bout
  if (roof.chimney && roof.style !== 'thatch' && vmax > 0.45) {
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        if (height[j * W + i] < vmax - 0.04) continue;
        x0 = Math.min(x0, i);
        x1 = Math.max(x1, i);
        y0 = Math.min(y0, j);
        y1 = Math.max(y1, j);
      }
    const side = seed % 2 ? 1 : -1;
    const horizontal = x1 - x0 >= y1 - y0;
    let cx = (x0 + x1) / 2 + (horizontal ? side * (x1 - x0) * 0.28 : 0);
    let cy = (y0 + y1) / 2 + (horizontal ? 0 : side * (y1 - y0) * 0.28);
    const sz = 0.42 * ppc;
    // posée à cheval sur le faîte, un peu décalée sous le pan éclairé
    cx -= horizontal ? 0 : sz * 0.15;
    cy -= horizontal ? sz * 0.15 : 0;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = 'rgba(46, 32, 88, 0.45)';
    ctx.fillRect(-sz / 2 + 0.08 * ppc, -sz / 2 + 0.12 * ppc, sz, sz);
    ctx.fillStyle = '#8b8178';
    ctx.strokeStyle = 'rgb(43, 38, 32)';
    ctx.lineWidth = Math.max(1.2, 0.035 * ppc);
    ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(-sz / 2, -sz / 2, sz, sz * 0.35);
    ctx.strokeRect(-sz / 2, -sz / 2, sz, sz);
    ctx.fillStyle = '#2b2620';
    ctx.fillRect(-sz * 0.24, -sz * 0.24, sz * 0.48, sz * 0.48);
    ctx.restore();
  }
  return out;
}

const cache = new WeakMap<Roof, Map<number, RoofRaster>>();

/** Image d'un toit, gardée tant que le toit ne change pas */
export function roofRaster(roof: Roof, ppc: number): RoofRaster {
  let m = cache.get(roof);
  if (!m) cache.set(roof, (m = new Map()));
  const key = Math.max(8, Math.min(ROOF_MAX_PPC, Math.round(ppc)));
  let r = m.get(key);
  if (!r) m.set(key, (r = renderRoof(roof, key)));
  return r;
}

/**
 * Image d'un toit à la résolution exacte d'un export, cadrée comme
 * `roofFrame` (ombre comprise) : prête à poser sur la carte.
 */
export function roofImageAt(roof: Roof, ppc: number): HTMLCanvasElement {
  const f = roofFrame(roof.points, ppc);
  const r = roofRaster(roof, ppc);
  const rp = r.canvas.width / r.w;
  const c = document.createElement('canvas');
  c.width = f.px.width;
  c.height = f.px.height;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(r.canvas, 0, 0, f.cells.width * rp, f.cells.height * rp, 0, 0, c.width, c.height);
  return c;
}
