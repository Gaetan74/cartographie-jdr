import type { Graphics } from 'pixi.js';
import type { MapPath, Vec2 } from '../model/types';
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
  else if (path.kind === 'road') drawRoad(g, path, C);
  else drawTrail(g, path, C);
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
  const w = path.width;
  // source fine, puis la rivière s'élargit vers l'aval ; berges un peu irrégulières
  const e = edges(path, (t, s) => {
    const grow = 0.3 + 0.7 * Math.pow(t, 0.7);
    const wob = 1 + noise1(seed, s * 1.3) * 0.35;
    // la source s'effile en pointe
    const tip = Math.min(1, s / 0.4);
    return Math.max(0.02, (w / 2) * grow * wob * (0.35 + 0.65 * tip));
  });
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
