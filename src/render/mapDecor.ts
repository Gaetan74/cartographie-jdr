import { CanvasTextMetrics, Container, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import type { AssetDef, Level, MapDecor, MapDoc } from '../model/types';
import { fbm } from './noise';

/**
 * Habillage d'une carte de région, posé par-dessus tout le reste :
 * parchemin vieilli, cadre, échelle graphique et légende des lieux.
 * Tout est calculé en cases puis multiplié par `C`.
 */

const INK = 0x2b2620;
const PAPER = 0xeee0bb;
const FONT = "'IM Fell English', Georgia, 'Times New Roman', serif";
const FONT_SC = "'IM Fell English SC', 'IM Fell English', Georgia, serif";

// ─── Parchemin vieilli ───────────────────────────────────────────────────
const PPC = 8;
const stainNoise = fbm(1024, 5, 3, 2718);
const edgeNoise = fbm(1024, 10, 3, 3141);
const speckNoise = fbm(1024, 40, 2, 1618);
const agingCache = new Map<string, HTMLCanvasElement>();

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Calque « produit » : jaunissement, bords brunis, taches (auréoles de
 * tasse), rousseurs et plis de la feuille. Le blanc ne change rien.
 */
export function agingCanvas(mapW: number, mapH: number, aging: number): HTMLCanvasElement {
  const k0 = Math.round(Math.max(0, Math.min(1, aging)) * 20) / 20;
  const key = `${mapW}x${mapH}@${k0}`;
  const hit = agingCache.get(key);
  if (hit) return hit;
  const w = Math.max(1, Math.round(mapW * PPC));
  const h = Math.max(1, Math.round(mapH * PPC));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const r = rng(mapW * 131 + mapH * 7);
  // auréoles : 2 à 5 selon la taille de la carte
  const nStains = Math.max(2, Math.min(5, Math.round((mapW * mapH) / 500)));
  const stains = Array.from({ length: nStains }, () => ({
    x: (0.1 + r() * 0.8) * w,
    y: (0.1 + r() * 0.8) * h,
    R: (1.5 + r() * 2.5) * PPC,
  }));
  // plis : la feuille a été pliée en quatre (ou en six sur une carte large)
  const foldsX = mapW > mapH * 1.4 ? [w / 3, (2 * w) / 3] : [w / 2];
  const foldsY = [h / 2];
  const edge = Math.min(3, Math.max(1, Math.min(mapW, mapH) * 0.06)) * PPC;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // 0 = rien, 1 = brun soutenu
      let k = 0.12; // jaunissement général
      // bords brunis, irréguliers
      const de = Math.min(x, y, w - 1 - x, h - 1 - y) / edge + (edgeNoise(x, y) - 0.5) * 0.9;
      if (de < 1) k += (1 - Math.max(0, de)) ** 2 * 0.75;
      // grandes variations de teinte
      k += Math.max(0, stainNoise(x * 0.6, y * 0.6) - 0.5) * 0.5;
      // auréoles de tasse : anneau plus foncé, intérieur à peine teinté
      for (const s of stains) {
        const dd = Math.hypot(x - s.x, y - s.y) / s.R + (edgeNoise(x * 2 + s.x, y * 2) - 0.5) * 0.12;
        if (dd < 1.08) k += dd > 0.95 ? (1 - Math.abs(dd - 1.0) / 0.08) * 0.35 : 0.07;
      }
      // rousseurs
      const sp = speckNoise(x, y);
      if (sp > 0.72) k += (sp - 0.72) * 2.2;
      // plis : creux sombre et léger dégradé d'un côté
      for (const fx of foldsX) {
        const dx = x - fx;
        if (Math.abs(dx) < 1.2) k += 0.3;
        else if (dx > 0 && dx < PPC * 0.8) k += 0.1 * (1 - dx / (PPC * 0.8));
      }
      for (const fy of foldsY) {
        const dy = y - fy;
        if (Math.abs(dy) < 1.2) k += 0.3;
        else if (dy > 0 && dy < PPC * 0.8) k += 0.1 * (1 - dy / (PPC * 0.8));
      }
      k = Math.min(1, k) * k0;
      const i = (y * w + x) * 4;
      // teinte sépia
      d[i] = 255 - k * 95;
      d[i + 1] = 255 - k * 140;
      d[i + 2] = 255 - k * 205;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  agingCache.set(key, c);
  return c;
}

// ─── Cadre ───────────────────────────────────────────────────────────────
/** Largeur du cadre, en cases */
export function frameWidth(doc: MapDoc, decor: MapDecor): number {
  if (decor.frame === 'none') return 0;
  return Math.min(2.2, Math.max(0.5, Math.min(doc.width, doc.height) * 0.03));
}

function drawFrame(g: Graphics, doc: MapDoc, decor: MapDecor, C: number) {
  const b = frameWidth(doc, decor);
  if (!b) return;
  const W = doc.width;
  const H = doc.height;
  const lw = Math.max(1.5, C * 0.03);
  // bande de papier tout autour
  g.rect(0, 0, W * C, H * C).fill(PAPER);
  g.rect(b * C, b * C, (W - 2 * b) * C, (H - 2 * b) * C).cut();
  // filet extérieur épais et filet intérieur fin
  const o = b * 0.12;
  g.rect(o * C, o * C, (W - 2 * o) * C, (H - 2 * o) * C).stroke({ width: lw * 1.6, color: INK });
  g.rect(b * C, b * C, (W - 2 * b) * C, (H - 2 * b) * C).stroke({ width: lw * 1.2, color: INK });
  if (decor.frame === 'simple') {
    const m = b * 0.28;
    g.rect(m * C, m * C, (W - 2 * m) * C, (H - 2 * m) * C).stroke({ width: lw * 0.6, color: INK });
    return;
  }
  // cadre orné : graduations alternées (comme les degrés des cartes marines)
  const g0 = b * 0.55;
  const g1 = b * 0.82;
  g.rect(g0 * C, g0 * C, (W - 2 * g0) * C, (H - 2 * g0) * C).stroke({ width: lw * 0.7, color: INK });
  g.rect(g1 * C, g1 * C, (W - 2 * g1) * C, (H - 2 * g1) * C).stroke({ width: lw * 0.7, color: INK });
  const seg = (a0: number, a1: number, fixed0: number, fixed1: number, horizontal: boolean) => {
    const len = a1 - a0;
    const n = Math.max(2, Math.round(len / 1));
    const step = len / n;
    for (let i = 0; i < n; i += 2) {
      const s0 = a0 + i * step;
      if (horizontal) g.rect(s0 * C, fixed0 * C, step * C, (fixed1 - fixed0) * C);
      else g.rect(fixed0 * C, s0 * C, (fixed1 - fixed0) * C, step * C);
    }
    g.fill({ color: INK, alpha: 0.85 });
  };
  seg(b, W - b, g0, g1, true);
  seg(b, W - b, H - g1, H - g0, true);
  seg(b, H - b, g0, g1, false);
  seg(b, H - b, W - g1, W - g0, false);
  // coins : carré avec une petite rose à quatre pointes
  for (const [cx, cy] of [[0, 0], [W - b, 0], [0, H - b], [W - b, H - b]]) {
    g.rect((cx + o) * C, (cy + o) * C, (b - o) * C - (cx ? o * C : 0), (b - o) * C - (cy ? o * C : 0)).fill(PAPER);
    const x = (cx + b / 2) * C;
    const y = (cy + b / 2) * C;
    const R = b * 0.36 * C;
    const r = R * 0.28;
    g.poly([x, y - R, x + r, y - r, x + R, y, x + r, y + r, x, y + R, x - r, y + r, x - R, y, x - r, y - r]).fill(0xb03a2e).stroke({ width: lw * 0.6, color: INK });
    g.circle(x, y, r * 0.6).fill(PAPER).stroke({ width: lw * 0.5, color: INK });
  }
  g.rect(o * C, o * C, (W - 2 * o) * C, (H - 2 * o) * C).stroke({ width: lw * 1.6, color: INK });
}

// ─── Échelle graphique ──────────────────────────────────────────────────
const NICE = [1, 2, 2.5, 5];
export function niceDistance(target: number): number {
  const p = Math.pow(10, Math.floor(Math.log10(Math.max(1e-6, target))));
  let best = p;
  for (const m of [...NICE, 10]) if (m * p <= target) best = m * p;
  return best;
}

const UNIT_NAMES: Record<MapDoc['grid']['unit'], string> = { m: 'mètres', ft: 'pieds', km: 'kilomètres', mi: 'milles' };

function textStyle(px: number, family = FONT, italic = false) {
  return new TextStyle({ fontFamily: family, fontSize: px, fill: INK, fontStyle: italic ? 'italic' : 'normal', padding: px * 0.2 });
}

function drawScaleBar(box: Container, doc: MapDoc, decor: MapDecor, C: number) {
  const b = frameWidth(doc, decor);
  const per = doc.grid.cellDistance || 1;
  const dist = niceDistance((doc.width * per) / 5);
  const cells = dist / per;
  if (cells < 0.5) return;
  const h = Math.max(0.14, Math.min(0.3, doc.height * 0.006));
  const px = Math.max(10, h * 1.6 * C);
  const right = doc.width - b - 0.8;
  const bottom = doc.height - b - 0.6;
  const x0 = right - cells;
  const y0 = bottom - h - px / C * 1.3;
  const g = new Graphics();
  // fond de papier, pour rester lisible sur la mer
  const padX = 0.5;
  g.roundRect((x0 - padX) * C, (y0 - px / C * 1.35) * C, (cells + padX * 2) * C, (h + (px / C) * 2.9) * C, 0.15 * C).fill({ color: PAPER, alpha: 0.82 }).stroke({ width: Math.max(1, C * 0.015), color: INK, alpha: 0.6 });
  const n = 4;
  for (let i = 0; i < n; i++) {
    g.rect((x0 + (cells * i) / n) * C, y0 * C, (cells / n) * C, h * C).fill(i % 2 ? PAPER : INK);
  }
  g.rect(x0 * C, y0 * C, cells * C, h * C).stroke({ width: Math.max(1, C * 0.02), color: INK });
  box.addChild(g);
  const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace('.', ','));
  for (const [t, v] of [[0, 0], [0.5, dist / 2], [1, dist]] as const) {
    const label = new Text({ text: fmt(v), style: textStyle(px) });
    label.anchor.set(0.5, 1);
    label.position.set((x0 + cells * t) * C, (y0 - 0.06) * C);
    box.addChild(label);
  }
  const unit = new Text({ text: UNIT_NAMES[doc.grid.unit] ?? doc.grid.unit, style: textStyle(px * 0.95, FONT, true) });
  unit.anchor.set(0.5, 0);
  unit.position.set((x0 + cells / 2) * C, (y0 + h + 0.06) * C);
  box.addChild(unit);
}

// ─── Légende ────────────────────────────────────────────────────────────
/** Lieux à faire figurer dans la légende (une ligne par symbole utilisé) */
export function legendAssets(level: Level, getAsset: (id: string) => AssetDef | undefined): AssetDef[] {
  const seen = new Set<string>();
  const out: AssetDef[] = [];
  for (const o of level.objects) {
    if (seen.has(o.assetId)) continue;
    seen.add(o.assetId);
    const a = getAsset(o.assetId);
    if (a && a.tags.includes('lieu')) out.push(a);
  }
  return out.slice(0, 14);
}

function drawLegend(box: Container, doc: MapDoc, level: Level, decor: MapDecor, C: number, getAsset: (id: string) => AssetDef | undefined, texture: (a: AssetDef) => Texture | null) {
  const items = legendAssets(level, getAsset);
  if (!items.length) return;
  const b = frameWidth(doc, decor);
  const row = Math.max(0.7, Math.min(1.3, doc.height * 0.022));
  const px = row * 0.5 * C;
  const titlePx = row * 0.62 * C;
  const st = textStyle(px);
  const tst = textStyle(titlePx, FONT_SC);
  const bare = new TextStyle({ fontFamily: FONT, fontSize: px });
  const textW = Math.max(...items.map((a) => CanvasTextMetrics.measureText(a.name.replace(/\s*\d+$/, ''), bare).width)) / C;
  const pad = row * 0.4;
  const w = Math.max(row * 3.5, pad * 2 + row * 1.1 + textW);
  const hgt = pad * 2 + row * 0.95 + items.length * row;
  const x0 = b + 0.6;
  const y0 = doc.height - b - 0.6 - hgt;
  const g = new Graphics();
  g.rect((x0 + 0.08) * C, (y0 + 0.1) * C, w * C, hgt * C).fill({ color: 0x3b2a63, alpha: 0.25 });
  g.rect(x0 * C, y0 * C, w * C, hgt * C).fill({ color: PAPER, alpha: 0.95 }).stroke({ width: Math.max(1.5, C * 0.03), color: INK });
  const m = row * 0.12;
  g.rect((x0 + m) * C, (y0 + m) * C, (w - 2 * m) * C, (hgt - 2 * m) * C).stroke({ width: Math.max(1, C * 0.012), color: INK, alpha: 0.8 });
  // filet sous le titre
  g.moveTo((x0 + pad) * C, (y0 + pad + row * 0.8) * C).lineTo((x0 + w - pad) * C, (y0 + pad + row * 0.8) * C).stroke({ width: Math.max(1, C * 0.012), color: INK, alpha: 0.7 });
  box.addChild(g);
  const title = new Text({ text: 'Légende', style: tst });
  title.anchor.set(0.5, 0);
  title.position.set((x0 + w / 2) * C, (y0 + pad * 0.7) * C);
  box.addChild(title);
  items.forEach((a, i) => {
    const cy = y0 + pad + row * 0.95 + (i + 0.5) * row;
    const tex = texture(a);
    if (tex) {
      const sp = new Sprite(tex);
      sp.anchor.set(0.5);
      const k = (row * 0.9 * C) / Math.max(tex.width, tex.height);
      sp.scale.set(k);
      sp.position.set((x0 + pad + row * 0.45) * C, cy * C);
      box.addChild(sp);
    }
    const t = new Text({ text: a.name.replace(/\s*\d+$/, ''), style: st });
    t.anchor.set(0, 0.5);
    t.position.set((x0 + pad + row * 1.1) * C, cy * C);
    box.addChild(t);
  });
}

/** Construit tout l'habillage ; `texture` renvoie l'image d'un symbole si elle est prête */
export function buildDecor(
  doc: MapDoc,
  level: Level,
  decor: MapDecor,
  C: number,
  getAsset: (id: string) => AssetDef | undefined,
  texture: (a: AssetDef) => Texture | null,
): Container {
  const box = new Container({ label: 'habillage' });
  if (decor.aging > 0.01) {
    const sp = new Sprite(Texture.from(agingCanvas(doc.width, doc.height, decor.aging)));
    sp.blendMode = 'multiply';
    sp.width = doc.width * C;
    sp.height = doc.height * C;
    box.addChild(sp);
  }
  if (decor.frame !== 'none') {
    const g = new Graphics();
    drawFrame(g, doc, decor, C);
    box.addChild(g);
    // le cadre vieillit aussi
    if (decor.aging > 0.01) {
      const sp = new Sprite(Texture.from(agingCanvas(doc.width, doc.height, decor.aging)));
      sp.blendMode = 'multiply';
      sp.width = doc.width * C;
      sp.height = doc.height * C;
      const mask = new Graphics();
      mask.rect(0, 0, doc.width * C, doc.height * C).fill(0xffffff);
      const b = frameWidth(doc, decor);
      mask.rect(b * C, b * C, (doc.width - 2 * b) * C, (doc.height - 2 * b) * C).cut();
      sp.mask = mask;
      box.addChild(mask, sp);
    }
  }
  if (decor.scaleBar) drawScaleBar(box, doc, decor, C);
  if (decor.legend) drawLegend(box, doc, level, decor, C, getAsset, texture);
  return box;
}
