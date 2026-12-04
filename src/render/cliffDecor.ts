import type { Graphics } from 'pixi.js';
import type { Cliff, Vec2 } from '../model/types';

/**
 * Falaise vue de dessus, à la plume : un bord supérieur à l'encre épaisse,
 * une paroi striée de traits verticaux, un pied plus fin et une ombre portée
 * sur le côté bas. Tout est calculé en cases puis multiplié par `C`.
 * Déterministe : même tracé = même dessin (aperçu et export identiques).
 */

const INK = 0x2b2620;

const PALETTE = {
  earth: { face: 0x8a5a56, faceDark: 0x553848, lip: 0xf0d79a },
  rock: { face: 0x7d7688, faceDark: 0x4a4458, lip: 0xe6e2d6 },
};

export function hash(i: number, k: number) {
  let h = Math.imul(i ^ 0x9e3779b1, 0x85ebca6b) ^ Math.imul(k + 0x27d4eb2f, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return ((h >>> 0) % 10000) / 10000;
}

/** Lissage de Chaikin : coins arrondis, courbe naturelle */
export function smoothPath(points: Vec2[], closed: boolean, iterations = 2): Vec2[] {
  let pts = points;
  for (let it = 0; it < iterations; it++) {
    if (pts.length < 3) return pts;
    const out: Vec2[] = [];
    const n = pts.length;
    const count = closed ? n : n - 1;
    if (!closed) out.push(pts[0]);
    for (let i = 0; i < count; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      out.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
      out.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
    }
    if (!closed) out.push(pts[n - 1]);
    pts = out;
  }
  return pts;
}

/** Points régulièrement espacés le long du tracé, avec leur normale (côté bas) */
export function resample(pts: Vec2[], closed: boolean, step: number) {
  const src = closed ? [...pts, pts[0]] : pts;
  const out: { p: Vec2; n: Vec2; s: number }[] = [];
  let s = 0;
  let carry = 0;
  for (let i = 0; i < src.length - 1; i++) {
    const a = src[i];
    const b = src[i + 1];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L < 1e-9) continue;
    const u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
    let d = carry;
    while (d <= L) {
      out.push({ p: { x: a.x + u.x * d, y: a.y + u.y * d }, n: { x: -u.y, y: u.x }, s: s + d });
      d += step;
    }
    carry = d - L;
    s += L;
  }
  if (!closed && src.length > 1) {
    const a = src[src.length - 2];
    const b = src[src.length - 1];
    const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    out.push({ p: b, n: { x: -(b.y - a.y) / L, y: (b.x - a.x) / L }, s });
  }
  // normales moyennées : pas de cassure aux angles
  const sm = out.map((o, i) => {
    const prev = out[closed ? (i - 1 + out.length) % out.length : Math.max(0, i - 1)];
    const next = out[closed ? (i + 1) % out.length : Math.min(out.length - 1, i + 1)];
    const nx = prev.n.x + o.n.x * 2 + next.n.x;
    const ny = prev.n.y + o.n.y * 2 + next.n.y;
    const l = Math.hypot(nx, ny) || 1;
    return { ...o, n: { x: nx / l, y: ny / l } };
  });
  return sm;
}

export function drawCliff(g: Graphics, shadow: Graphics, cliff: Cliff, C: number) {
  if (cliff.points.length < 2) return;
  const pal = PALETTE[cliff.style] ?? PALETTE.earth;
  const smooth = smoothPath(cliff.points, cliff.closed, 3);
  const samples = resample(smooth, cliff.closed, 0.09);
  if (samples.length < 2) return;
  // boucle : par défaut la paroi tombe vers l'extérieur (un plateau) ; flip = un trou
  let area = 0;
  if (cliff.closed) {
    const q = cliff.points;
    for (let i = 0; i < q.length; i++) {
      const a = q[i];
      const b = q[(i + 1) % q.length];
      area += a.x * b.y - b.x * a.y;
    }
  }
  const outward = cliff.closed ? (area > 0 ? -1 : 1) : 1;
  const side = (cliff.flip ? -1 : 1) * outward;
  const h = cliff.height;
  const line = Math.max(1.2, C * 0.022);
  const seed = cliff.id.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);

  const total = samples[samples.length - 1].s + 0.09;
  const cycles = Math.max(3, Math.round(total * 3));
  const wrap = (k: number) => (cliff.closed ? ((k % cycles) + cycles) % cycles : k);
  // bord supérieur légèrement irrégulier, pied de paroi plus chaotique
  const top: Vec2[] = [];
  const foot: Vec2[] = [];
  const width: number[] = [];
  for (let i = 0; i < samples.length; i++) {
    const { p, n } = samples[i];
    // sur une boucle, le bruit fait un nombre entier de cycles : pas de raccord visible
    const pos = cliff.closed ? (samples[i].s / total) * cycles : samples[i].s * 3;
    const k = Math.floor(pos);
    const f0 = pos - k;
    const f = f0 * f0 * (3 - 2 * f0);
    const wob = (hash(seed, wrap(k)) * (1 - f) + hash(seed, wrap(k + 1)) * f - 0.5) * 0.07;
    const wv = h * (0.78 + (hash(seed + 1, wrap(k)) * (1 - f) + hash(seed + 1, wrap(k + 1)) * f) * 0.35);
    width.push(wv);
    top.push({ x: p.x + n.x * side * wob, y: p.y + n.y * side * wob });
    foot.push({ x: p.x + n.x * side * wv, y: p.y + n.y * side * wv });
  }
  if (!cliff.closed) {
    // les extrémités se resserrent : la falaise s'éteint dans le sol
    const taper = Math.min(samples.length / 2, Math.round(0.8 / 0.09));
    for (let i = 0; i < taper; i++) {
      const t = (i + 1) / (taper + 1);
      const e = t * t * (3 - 2 * t);
      for (const j of [i, samples.length - 1 - i]) {
        const { p, n } = samples[j];
        width[j] *= e;
        foot[j] = { x: p.x + n.x * side * width[j], y: p.y + n.y * side * width[j] };
      }
    }
  }
  const P = (v: Vec2) => [v.x * C, v.y * C];
  /** Bande entre deux tracés, en quadrilatères (une boucle ne se referme pas sur elle-même) */
  const band = (gr: Graphics, a: Vec2[], b: Vec2[], fill: { color: number; alpha?: number }) => {
    const n = a.length;
    const count = cliff.closed ? n : n - 1;
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % n;
      gr.poly([...P(a[i]), ...P(a[j]), ...P(b[j]), ...P(b[i])], true);
    }
    gr.fill(fill);
  };

  // ombre portée au pied, dans un Graphics flouté à part
  const shade = foot.map((f, i) => {
    const { n } = samples[i];
    const d = width[i] * 0.9 + 0.08;
    return { x: f.x + n.x * side * d, y: f.y + n.y * side * d };
  });
  band(shadow, foot, shade, { color: 0x24183a, alpha: 0.55 });

  // paroi
  band(g, top, foot, { color: pal.face });
  const mid = top.map((t, i) => ({ x: t.x + (foot[i].x - t.x) * 0.55, y: t.y + (foot[i].y - t.y) * 0.55 }));
  band(g, mid, foot, { color: pal.faceDark, alpha: 0.6 });

  // stries verticales de la paroi
  for (let i = 0; i < samples.length; i++) {
    if (width[i] < 0.05) continue;
    const r = hash(seed + 2, i);
    const len = r < 0.5 ? 1 : 0.45 + r * 0.4;
    const t = top[i];
    const f = foot[i];
    const start = hash(seed + 3, i) * 0.15;
    g.moveTo((t.x + (f.x - t.x) * start) * C, (t.y + (f.y - t.y) * start) * C)
      .lineTo((t.x + (f.x - t.x) * len) * C, (t.y + (f.y - t.y) * len) * C)
      .stroke({ width: line * (0.6 + hash(seed + 4, i) * 0.5), color: INK, alpha: 0.6 });
    // ressaut horizontal de temps en temps
    if (hash(seed + 5, i) < 0.12 && i + 3 < samples.length) {
      const q = 0.35 + hash(seed + 6, i) * 0.35;
      const a = { x: t.x + (f.x - t.x) * q, y: t.y + (f.y - t.y) * q };
      const t2 = top[i + 3];
      const f2 = foot[i + 3];
      const b = { x: t2.x + (f2.x - t2.x) * q, y: t2.y + (f2.y - t2.y) * q };
      g.moveTo(a.x * C, a.y * C).lineTo(b.x * C, b.y * C).stroke({ width: line * 0.8, color: INK, alpha: 0.55 });
    }
  }

  const trace = (pts: Vec2[]) => {
    g.moveTo(pts[0].x * C, pts[0].y * C);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x * C, pts[i].y * C);
    if (cliff.closed) g.closePath();
  };
  // pied de paroi
  trace(foot);
  g.stroke({ width: line * 1.1, color: INK, alpha: 0.85, join: 'round', cap: 'round' });
  // lèvre claire juste au-dessus du bord, puis le bord à l'encre épaisse
  const lip = top.map((t, i) => ({ x: t.x - samples[i].n.x * side * 0.05, y: t.y - samples[i].n.y * side * 0.05 }));
  trace(lip);
  g.stroke({ width: line * 1.6, color: pal.lip, alpha: 0.55, join: 'round', cap: 'round' });
  trace(top);
  g.stroke({ width: line * 2.2, color: INK, join: 'round', cap: 'round' });
}

/** Distance d'un point au tracé lissé d'une falaise (pour la sélection) */
export function distanceToCliff(cliff: Cliff, p: Vec2): number {
  const pts = smoothPath(cliff.points, cliff.closed, 2);
  const segs = cliff.closed ? pts.length : pts.length - 1;
  let best = Infinity;
  for (let i = 0; i < segs; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const L2 = dx * dx + dy * dy || 1e-9;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
    best = Math.min(best, Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t));
  }
  return best;
}
