import type { Graphics } from 'pixi.js';
import type { MapPath, PathKind, Vec2 } from '../model/types';
import { hash, resample, smoothPath } from './cliffDecor';

/**
 * Rivières, routes et sentiers, à la plume et à l'aquarelle.
 * Tout est calculé en cases puis multiplié par `C` ; même tracé = même dessin.
 */

const INK = 0x2b2620;
const STEP = 0.08;

/** Bruit 1D lissé, déterministe */
function noise1(seed: number, s: number) {
  const k = Math.floor(s);
  const f0 = s - k;
  const f = f0 * f0 * (3 - 2 * f0);
  return hash(seed, k) * (1 - f) + hash(seed, k + 1) * f - 0.5;
}

function seedOf(id: string) {
  return id.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 11);
}

interface Edge {
  left: Vec2[];
  right: Vec2[];
  center: Vec2[];
  half: number[];
}

/** Bords gauche/droit d'un tracé de largeur variable */
function edges(path: MapPath, halfAt: (t: number, s: number) => number): Edge | null {
  if (path.points.length < 2) return null;
  const samples = resample(smoothPath(path.points, false, 3), false, STEP);
  if (samples.length < 2) return null;
  const total = samples[samples.length - 1].s || 1;
  const left: Vec2[] = [];
  const right: Vec2[] = [];
  const center: Vec2[] = [];
  const half: number[] = [];
  for (const { p, n, s } of samples) {
    const h = halfAt(s / total, s);
    half.push(h);
    center.push(p);
    left.push({ x: p.x - n.x * h, y: p.y - n.y * h });
    right.push({ x: p.x + n.x * h, y: p.y + n.y * h });
  }
  return { left, right, center, half };
}

export function drawPath(g: Graphics, path: MapPath, C: number) {
  if (path.kind === 'river') drawRiver(g, path, C);
  else if (path.kind === 'royal') drawRoyal(g, path, C);
  else if (path.kind === 'road') drawRoad(g, path, C);
  else if (path.kind === 'searoute') drawSeaRoute(g, path, C);
  else if (path.kind === 'border') drawBorder(g, path, C);
  else drawTrail(g, path, C);
}

/** Couleurs proposées pour les frontières */
export const BORDER_COLORS: [string, string][] = [
  ['#b03a2e', 'Pourpre'],
  ['#2f5f9e', 'Azur'],
  ['#3f7d3a', 'Sinople'],
  ['#6d3f8f', 'Violet'],
  ['#c08a1e', 'Or'],
  ['#2b2620', 'Encre'],
];

/** Ordre d'empilement : les rivières passent sur les routes, les ponts sur les rivières */
export const PATH_ORDER: Record<PathKind, number> = { trail: 0, road: 1, royal: 2, river: 3, searoute: 4, border: 5 };

/** Demi-largeur de la rivière le long de son tracé (pour les ponts) */
function riverHalf(path: MapPath, seed: number) {
  const w = path.width;
  return (t: number, s: number) => {
    const grow = 0.3 + 0.7 * Math.pow(t, 0.7);
    const wob = 1 + noise1(seed, s * 1.3) * 0.35;
    const tip = Math.min(1, s / 0.4);
    return Math.max(0.02, (w / 2) * grow * wob * (0.35 + 0.65 * tip));
  };
}

const P = (v: Vec2, C: number) => [v.x * C, v.y * C];

/** Bande entre deux bords, en quadrilatères (robuste aux virages serrés) */
function band(g: Graphics, a: Vec2[], b: Vec2[], C: number, fill: { color: number; alpha?: number }) {
  for (let i = 0; i < a.length - 1; i++) g.poly([...P(a[i], C), ...P(a[i + 1], C), ...P(b[i + 1], C), ...P(b[i], C)], true);
  g.fill(fill);
}

function line(g: Graphics, pts: Vec2[], C: number) {
  g.moveTo(pts[0].x * C, pts[0].y * C);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x * C, pts[i].y * C);
}

/** Décale un bord vers l'extérieur (d > 0) ou l'intérieur */
function offset(e: Edge, side: 'left' | 'right', d: (i: number) => number): Vec2[] {
  const src = side === 'left' ? e.left : e.right;
  return src.map((p, i) => {
    const c = e.center[i];
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    const L = Math.hypot(dx, dy) || 1;
    return { x: p.x + (dx / L) * d(i), y: p.y + (dy / L) * d(i) };
  });
}

function drawRiver(g: Graphics, path: MapPath, C: number) {
  const seed = seedOf(path.id);
  // source fine, puis la rivière s'élargit vers l'aval ; berges un peu irrégulières
  const e = edges(path, riverHalf(path, seed));
  if (!e) return;
  const line1 = Math.max(1.2, C * 0.02);
  // berge de terre claire, puis l'eau, plus profonde au milieu
  const bankL = offset(e, 'left', (i) => 0.06 + e.half[i] * 0.25);
  const bankR = offset(e, 'right', (i) => 0.06 + e.half[i] * 0.25);
  // l'embouchure se fond dans le lac ou la mer : pas de berge sur la fin
  const n = e.center.length;
  const cut = Math.max(2, n - Math.round(0.6 / STEP));
  band(g, bankL.slice(0, cut), bankR.slice(0, cut), C, { color: 0xc9b48a, alpha: 0.55 });
  /** l'eau de la rivière se fond peu à peu dans celle du lac */
  const fading = (a: Vec2[], b: Vec2[], color: number, alpha: number) => {
    band(g, a.slice(0, cut + 1), b.slice(0, cut + 1), C, { color, alpha });
    for (let i = cut; i < n - 1; i++) {
      const t = (i - cut) / Math.max(1, n - 1 - cut);
      g.poly([...P(a[i], C), ...P(a[i + 1], C), ...P(b[i + 1], C), ...P(b[i], C)], true).fill({ color, alpha: alpha * (1 - t) * 0.8 });
    }
  };
  fading(e.left, e.right, 0x8fcac6, 1);
  const midL = e.center.map((c, i) => ({ x: c.x + (e.left[i].x - c.x) * 0.45, y: c.y + (e.left[i].y - c.y) * 0.45 }));
  const midR = e.center.map((c, i) => ({ x: c.x + (e.right[i].x - c.x) * 0.45, y: c.y + (e.right[i].y - c.y) * 0.45 }));
  fading(midL, midR, 0x5f9fb1, 0.55);
  // reflets : petits traits clairs dans le sens du courant
  for (let i = 4; i < e.center.length - 3; i += 5) {
    const r = hash(seed + 3, i);
    if (r < 0.35 || e.half[i] < 0.08) continue;
    const side = (hash(seed + 4, i) - 0.5) * 1.2;
    const a = { x: e.center[i].x + (e.right[i].x - e.center[i].x) * side, y: e.center[i].y + (e.right[i].y - e.center[i].y) * side };
    const j = Math.min(e.center.length - 1, i + 2);
    const b = { x: e.center[j].x + (e.right[j].x - e.center[j].x) * side, y: e.center[j].y + (e.right[j].y - e.center[j].y) * side };
    g.moveTo(a.x * C, a.y * C).lineTo(b.x * C, b.y * C);
  }
  g.stroke({ width: line1 * 0.9, color: 0xeefaf8, alpha: 0.7, cap: 'round' });
  // berges à l'encre (plus fines à la source)
  line(g, e.left.slice(0, cut), C);
  g.stroke({ width: line1 * 1.3, color: INK, alpha: 0.85, join: 'round', cap: 'round' });
  line(g, e.right.slice(0, cut), C);
  g.stroke({ width: line1 * 1.3, color: INK, alpha: 0.85, join: 'round', cap: 'round' });
  // trait d'eau secondaire le long de chaque berge (comme sur les vieilles cartes)
  const inner = (side: 'left' | 'right') => offset(e, side, (i) => -Math.min(e.half[i] * 0.35, 0.09));
  for (const side of ['left', 'right'] as const) {
    const pts = inner(side);
    for (let i = 0; i < Math.min(cut, pts.length) - 1; i++) {
      if (e.half[i] < 0.1 || hash(seed + (side === 'left' ? 5 : 6), Math.floor(i / 4)) < 0.35) continue;
      g.moveTo(pts[i].x * C, pts[i].y * C).lineTo(pts[i + 1].x * C, pts[i + 1].y * C);
    }
    g.stroke({ width: line1 * 0.7, color: 0x2f6d86, alpha: 0.6 });
  }
}

function drawRoad(g: Graphics, path: MapPath, C: number) {
  const seed = seedOf(path.id);
  const w = path.width;
  const e = edges(path, (_t, s) => (w / 2) * (1 + noise1(seed, s * 1.7) * 0.12));
  if (!e) return;
  const line1 = Math.max(1, C * 0.016);
  // bas-côté herbeux usé, puis la terre battue
  const vergeL = offset(e, 'left', () => 0.07);
  const vergeR = offset(e, 'right', () => 0.07);
  band(g, vergeL, vergeR, C, { color: 0xa89a68, alpha: 0.45 });
  band(g, e.left, e.right, C, { color: 0xcdb48a });
  // ornières
  for (const k of [-0.45, 0.45]) {
    const rut = e.center.map((c, i) => ({ x: c.x + (e.right[i].x - c.x) * k, y: c.y + (e.right[i].y - c.y) * k }));
    line(g, rut, C);
    g.stroke({ width: line1 * 1.6, color: 0x9c7f5c, alpha: 0.55, join: 'round' });
  }
  // cailloux
  for (let i = 0; i < e.center.length; i += 3) {
    if (hash(seed + 7, i) < 0.6) continue;
    const k = (hash(seed + 8, i) - 0.5) * 1.6;
    const c = e.center[i];
    const x = c.x + (e.right[i].x - c.x) * k;
    const y = c.y + (e.right[i].y - c.y) * k;
    g.circle(x * C, y * C, C * (0.012 + hash(seed + 9, i) * 0.014));
  }
  g.fill({ color: 0x7a6a55, alpha: 0.7 });
  // bords à l'encre, en tirets irréguliers comme à la plume
  for (const side of [e.left, e.right]) {
    for (let i = 0; i < side.length - 1; i++) {
      if (hash(seed + (side === e.left ? 10 : 11), Math.floor(i / 3)) < 0.22) continue;
      g.moveTo(side[i].x * C, side[i].y * C).lineTo(side[i + 1].x * C, side[i + 1].y * C);
    }
    g.stroke({ width: line1 * 1.2, color: INK, alpha: 0.75, cap: 'round' });
  }
}

function drawTrail(g: Graphics, path: MapPath, C: number) {
  const e = edges(path, () => path.width / 2);
  if (!e) return;
  // pointillés à l'encre brune, comme un sentier sur une carte ancienne
  const dash = Math.max(2, Math.round(0.22 / STEP));
  const gap = Math.max(1, Math.round(0.14 / STEP));
  const w = Math.max(C * 0.03, path.width * C);
  for (let i = 0; i < e.center.length - 1; i += dash + gap) {
    const j = Math.min(e.center.length - 1, i + dash);
    g.moveTo(e.center[i].x * C, e.center[i].y * C);
    for (let k = i + 1; k <= j; k++) g.lineTo(e.center[k].x * C, e.center[k].y * C);
  }
  g.stroke({ width: w, color: 0x7a4a2a, alpha: 0.85, cap: 'round', join: 'round' });
}

/** Route royale : chaussée pavée claire, bordée de deux traits d'encre continus */
function drawRoyal(g: Graphics, path: MapPath, C: number) {
  const seed = seedOf(path.id);
  const w = path.width;
  const e = edges(path, () => w / 2);
  if (!e) return;
  const line1 = Math.max(1, C * 0.016);
  const vergeL = offset(e, 'left', () => 0.06);
  const vergeR = offset(e, 'right', () => 0.06);
  band(g, vergeL, vergeR, C, { color: 0x9d8a5e, alpha: 0.4 });
  band(g, e.left, e.right, C, { color: 0xe3d3a6 });
  // pavés : petits traits en travers, décalés d'une rangée à l'autre
  const rows = Math.max(1, Math.round(w / 0.12));
  for (let i = 1; i < e.center.length - 1; i += 2) {
    for (let r = 0; r < rows; r++) {
      if (hash(seed + 21, i * 7 + r) < 0.3) continue;
      const k0 = -1 + (2 * r) / rows;
      const k1 = -1 + (2 * (r + 1)) / rows;
      const j = i + ((r % 2) as number);
      if (j >= e.center.length) continue;
      const c = e.center[j];
      const rx = e.right[j].x - c.x;
      const ry = e.right[j].y - c.y;
      g.moveTo((c.x + rx * (k0 + 0.12)) * C, (c.y + ry * (k0 + 0.12)) * C).lineTo((c.x + rx * (k1 - 0.12)) * C, (c.y + ry * (k1 - 0.12)) * C);
    }
  }
  g.stroke({ width: line1 * 0.8, color: 0xa8916a, alpha: 0.55, cap: 'round' });
  // joints longitudinaux
  for (let r = 1; r < rows; r++) {
    const k = -1 + (2 * r) / rows;
    line(g, e.center.map((c, i) => ({ x: c.x + (e.right[i].x - c.x) * k, y: c.y + (e.right[i].y - c.y) * k })), C);
    g.stroke({ width: line1 * 0.6, color: 0xa8916a, alpha: 0.45, join: 'round' });
  }
  // bordures continues à l'encre, plus épaisses que celles d'une route de terre
  for (const side of [e.left, e.right]) {
    line(g, side, C);
    g.stroke({ width: line1 * 1.6, color: INK, alpha: 0.9, join: 'round', cap: 'round' });
  }
  // bornes milliaires
  for (let i = 12; i < e.center.length - 6; i += 25) {
    const p = e.right[i];
    const c = e.center[i];
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    const L = Math.hypot(dx, dy) || 1;
    g.circle((p.x + (dx / L) * 0.1) * C, (p.y + (dy / L) * 0.1) * C, Math.max(1.5, C * 0.03));
  }
  g.fill({ color: 0xcfc6b5 }).stroke({ width: line1, color: INK, alpha: 0.85 });
}

/** Route maritime : longs tirets avec, de loin en loin, un chevron qui montre le sens */
function drawSeaRoute(g: Graphics, path: MapPath, C: number) {
  const e = edges(path, () => path.width / 2);
  if (!e) return;
  const w = Math.max(C * 0.025, path.width * C);
  const dash = Math.max(2, Math.round(0.32 / STEP));
  const gap = Math.max(1, Math.round(0.2 / STEP));
  for (let i = 0; i < e.center.length - 1; i += dash + gap) {
    const j = Math.min(e.center.length - 1, i + dash);
    g.moveTo(e.center[i].x * C, e.center[i].y * C);
    for (let k = i + 1; k <= j; k++) g.lineTo(e.center[k].x * C, e.center[k].y * C);
  }
  g.stroke({ width: w, color: 0x3b3a52, alpha: 0.75, cap: 'round', join: 'round' });
  const every = Math.round(2.4 / STEP);
  for (let i = Math.round(every / 2); i < e.center.length - 2; i += every) {
    const a = e.center[i];
    const b = e.center[i + 2];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const L = Math.hypot(dx, dy) || 1;
    const ux = dx / L;
    const uy = dy / L;
    const s = Math.max(0.12, path.width * 2.2);
    g.moveTo((a.x - ux * s - uy * s * 0.7) * C, (a.y - uy * s + ux * s * 0.7) * C)
      .lineTo(a.x * C, a.y * C)
      .lineTo((a.x - ux * s + uy * s * 0.7) * C, (a.y - uy * s - ux * s * 0.7) * C);
  }
  g.stroke({ width: w * 1.1, color: 0x3b3a52, alpha: 0.85, cap: 'round', join: 'round' });
}

/** Frontière : liseré coloré à l'aquarelle, puis un trait d'encre en tirets-points */
function drawBorder(g: Graphics, path: MapPath, C: number) {
  if (path.points.length < 2) return;
  const color = parseInt((path.color ?? '#b03a2e').replace('#', ''), 16) || 0xb03a2e;
  const pts = resample(smoothPath(path.points, false, 3), false, STEP).map((s) => s.p);
  if (pts.length < 2) return;
  const w = Math.max(0.1, path.width) * C;
  // lavis : plusieurs passes de plus en plus étroites, plus soutenues au centre
  for (const [k, a] of [[1, 0.12], [0.55, 0.22], [0.25, 0.3]] as const) {
    line(g, pts, C);
    g.stroke({ width: w * k, color, alpha: a, join: 'round', cap: 'round' });
  }
  const lw = Math.max(1.5, C * 0.032);
  // tiret long, point, tiret long…
  const pattern = [Math.round(0.3 / STEP), Math.round(0.12 / STEP), 1, Math.round(0.12 / STEP)];
  let i = 0;
  let p = 0;
  while (i < pts.length - 1) {
    const len = Math.max(1, pattern[p % 4]);
    const j = Math.min(pts.length - 1, i + len);
    if (p % 2 === 0) {
      if (p % 4 === 2) g.circle(pts[i].x * C, pts[i].y * C, lw * 0.8).fill({ color: INK, alpha: 0.85 });
      else {
        g.moveTo(pts[i].x * C, pts[i].y * C);
        for (let k = i + 1; k <= j; k++) g.lineTo(pts[k].x * C, pts[k].y * C);
        g.stroke({ width: lw, color: INK, alpha: 0.85, cap: 'round', join: 'round' });
      }
    }
    i = p % 4 === 2 ? i + 1 : j;
    p++;
  }
}

/** Croisements entre les routes (ou sentiers) et les rivières : un pont à chacun */
export function bridgeSpots(paths: MapPath[]): { at: Vec2; angle: number; length: number; width: number; wood: boolean }[] {
  const out: { at: Vec2; angle: number; length: number; width: number; wood: boolean }[] = [];
  const rivers = paths.filter((p) => p.kind === 'river' && p.points.length > 1).map((p) => {
    const samples = resample(smoothPath(p.points, false, 3), false, STEP);
    const total = samples[samples.length - 1]?.s || 1;
    const half = riverHalf(p, seedOf(p.id));
    return { samples, total, half };
  });
  if (!rivers.length) return out;
  for (const road of paths) {
    if (road.kind !== 'road' && road.kind !== 'royal' && road.kind !== 'trail') continue;
    if (road.points.length < 2) continue;
    const rs = smoothPath(road.points, false, 3);
    for (const rv of rivers) {
      const S = rv.samples;
      for (let i = 0; i < rs.length - 1; i++) {
        const a = rs[i];
        const b = rs[i + 1];
        for (let j = 0; j < S.length - 1; j++) {
          const c = S[j].p;
          const d = S[j + 1].p;
          const den = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
          if (Math.abs(den) < 1e-9) continue;
          const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / den;
          const u = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / den;
          if (t < 0 || t > 1 || u < 0 || u > 1) continue;
          const s = S[j].s + (S[j + 1].s - S[j].s) * u;
          const half = rv.half(s / rv.total, s);
          // le pont suit la route, et franchit au moins toute la largeur de la rivière
          const ang = Math.atan2(b.y - a.y, b.x - a.x);
          const ra = Math.atan2(d.y - c.y, d.x - c.x);
          const sin = Math.max(0.35, Math.abs(Math.sin(ang - ra)));
          out.push({
            at: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t },
            angle: ang,
            length: (half * 2 + 0.06) / sin + Math.max(0.12, half * 0.5),
            width: road.kind === 'trail' ? Math.max(0.12, road.width * 2.2) : road.width * 1.15,
            wood: road.kind === 'trail',
          });
        }
      }
    }
  }
  return out;
}

/** Dessine un pont vu de dessus : tablier, parapets et culées */
export function drawBridge(g: Graphics, b: { at: Vec2; angle: number; length: number; width: number; wood: boolean }, C: number) {
  const cos = Math.cos(b.angle);
  const sin = Math.sin(b.angle);
  const T = (x: number, y: number) => [(b.at.x + x * cos - y * sin) * C, (b.at.y + x * sin + y * cos) * C];
  const L = b.length / 2;
  const W = b.width / 2;
  const lw = Math.max(1, C * 0.016);
  // ombre portée sur l'eau
  g.poly([...T(-L * 0.85, W + 0.02), ...T(L * 0.85, W + 0.02), ...T(L * 0.85, W + 0.12), ...T(-L * 0.85, W + 0.12)]).fill({ color: 0x1e2a3a, alpha: 0.3 });
  if (b.wood) {
    g.poly([...T(-L, -W), ...T(L, -W), ...T(L, W), ...T(-L, W)]).fill(0xa8784a).stroke({ width: lw, color: INK, alpha: 0.9 });
    const n = Math.max(3, Math.round(b.length / 0.07));
    for (let i = 1; i < n; i++) {
      const x = -L + (2 * L * i) / n;
      g.moveTo(...(T(x, -W) as [number, number])).lineTo(...(T(x, W) as [number, number]));
    }
    g.stroke({ width: lw * 0.6, color: 0x5e3d22, alpha: 0.8 });
    return;
  }
  // culées évasées aux deux bouts
  const flare = W * 0.6;
  for (const sgn of [-1, 1]) {
    g.poly([...T(sgn * L, -W), ...T(sgn * (L + flare), -W - flare), ...T(sgn * (L + flare), W + flare), ...T(sgn * L, W)]).fill(0xc9bfae).stroke({ width: lw * 0.8, color: INK, alpha: 0.8 });
  }
  g.poly([...T(-L, -W), ...T(L, -W), ...T(L, W), ...T(-L, W)]).fill(0xd6ccba).stroke({ width: lw * 1.2, color: INK, alpha: 0.9 });
  // parapets
  const pw = Math.min(W * 0.28, 0.05);
  for (const y of [-W + pw, W - pw]) {
    g.moveTo(...(T(-L, y) as [number, number])).lineTo(...(T(L, y) as [number, number]));
  }
  g.stroke({ width: lw * 0.8, color: 0x6e6658, alpha: 0.8 });
  // joints de pierre
  const n = Math.max(2, Math.round(b.length / 0.12));
  for (let i = 1; i < n; i++) {
    const x = -L + (2 * L * i) / n;
    g.moveTo(...(T(x, -W + pw) as [number, number])).lineTo(...(T(x, W - pw) as [number, number]));
  }
  g.stroke({ width: lw * 0.5, color: 0x8a8070, alpha: 0.6 });
}

/** Distance d'un point au tracé (pour la sélection) */
export function distanceToPath(path: MapPath, p: Vec2): number {
  const pts = smoothPath(path.points, false, 2);
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const L2 = dx * dx + dy * dy || 1e-9;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
    best = Math.min(best, Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t));
  }
  return best;
}
