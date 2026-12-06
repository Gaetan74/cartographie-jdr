// Toits : géométrie pure (sans DOM), testée telle quelle.
import { dist, projectOnSegment } from './geometry';
import type { Level, Roof, RoofOcclusion, RoofShape, RoofStyle, Vec2, Wall } from './types';

export const ROOF_STYLES: { id: RoofStyle; name: string }[] = [
  { id: 'tiles', name: 'Tuiles' },
  { id: 'thatch', name: 'Chaume' },
  { id: 'slate', name: 'Ardoise' },
  { id: 'shingles', name: 'Bardeaux' },
];

export const ROOF_SHAPES: { id: RoofShape; name: string }[] = [
  { id: 'hip', name: 'Quatre pans' },
  { id: 'gable', name: 'Deux pans' },
];

/** Marge autour du toit dans son image (ombre portée), en cases */
export const ROOF_MARGIN = 0.45;

/**
 * Cadre de l'image d'un toit (ombre comprise), en cases puis en pixels
 * pour une résolution donnée. Les exports placent l'image de chaque toit
 * exactement à cet endroit sur la carte.
 */
export function roofFrame(pts: Vec2[], ppc: number) {
  const b = roofBounds(pts);
  const x = b.x0 - ROOF_MARGIN;
  const y = b.y0 - ROOF_MARGIN;
  const w = b.x1 - b.x0 + 2 * ROOF_MARGIN;
  const h = b.y1 - b.y0 + 2 * ROOF_MARGIN;
  const px = { x: Math.round(x * ppc), y: Math.round(y * ppc), width: Math.max(1, Math.round(w * ppc)), height: Math.max(1, Math.round(h * ppc)) };
  return { cells: { x, y, width: w, height: h }, px };
}

/** Débord du toit au-delà de la face extérieure des murs, en cases */
export const ROOF_OVERHANG = 0.15;

const STYLES = new Set<RoofStyle>(['tiles', 'thatch', 'slate', 'shingles']);

export function normalizeRoof(raw: Partial<Roof> & { id: string; layerId: string }): Roof {
  return {
    id: raw.id,
    layerId: raw.layerId,
    points: Array.isArray(raw.points) ? raw.points.map((p) => ({ x: Number(p.x) || 0, y: Number(p.y) || 0 })) : [],
    style: raw.style && STYLES.has(raw.style) ? raw.style : 'tiles',
    shape: raw.shape === 'gable' ? 'gable' : 'hip',
    chimney: raw.chimney !== false,
    occlusion: raw.occlusion === 'vision' ? 'vision' : ('fade' as RoofOcclusion),
  };
}

/** Aire signée (positive si le contour tourne dans le sens horaire à l'écran, y vers le bas) */
export function signedArea(pts: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

export function pointInPolygon(p: Vec2, pts: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i];
    const b = pts[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Retire les points en double et les points alignés */
export function cleanPolygon(pts: Vec2[]): Vec2[] {
  let out = pts.filter((p, i) => dist(p, pts[(i + 1) % pts.length]) > 1e-6);
  let changed = true;
  while (changed && out.length > 3) {
    changed = false;
    for (let i = 0; i < out.length; i++) {
      const a = out[(i + out.length - 1) % out.length];
      const b = out[i];
      const c = out[(i + 1) % out.length];
      if (Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) < 1e-9) {
        out = out.filter((_, k) => k !== i);
        changed = true;
        break;
      }
    }
  }
  return out;
}

/**
 * Agrandit (d > 0) ou rétrécit un polygone, en gardant les angles nets
 * (onglets). Fait pour les plans de bâtiments : angles droits ou ouverts.
 */
export function offsetPolygon(pts: Vec2[], d: number): Vec2[] {
  const n = pts.length;
  const sign = signedArea(pts) > 0 ? 1 : -1;
  // normale extérieure d'une arête (a -> b)
  const normal = (a: Vec2, b: Vec2) => {
    const l = dist(a, b) || 1;
    return { x: (sign * (b.y - a.y)) / l, y: (sign * -(b.x - a.x)) / l };
  };
  return pts.map((p, i) => {
    const prev = pts[(i + n - 1) % n];
    const next = pts[(i + 1) % n];
    const n1 = normal(prev, p);
    const n2 = normal(p, next);
    // onglet : (n1 + n2) / (1 + n1·n2), limité pour les angles très aigus
    const f = 1 / Math.max(0.25, 1 + n1.x * n2.x + n1.y * n2.y);
    return { x: Math.round((p.x + (n1.x + n2.x) * d * f) * 1000) / 1000, y: Math.round((p.y + (n1.y + n2.y) * d * f) * 1000) / 1000 };
  });
}

/** Contour d'un toit qui couvre un bâtiment fermé, débord compris */
export function roofOutlineForWall(wall: Pick<Wall, 'points' | 'thickness'>, overhang = ROOF_OVERHANG): Vec2[] {
  return offsetPolygon(cleanPolygon(wall.points), wall.thickness / 2 + overhang);
}

/** Plus petit bâtiment fermé (mur en boucle) qui contient le point */
export function buildingAt(level: Pick<Level, 'walls'>, p: Vec2): Wall | null {
  let best: Wall | null = null;
  let bestArea = Infinity;
  for (const w of level.walls) {
    if (!w.closed || w.points.length < 3) continue;
    if (!pointInPolygon(p, w.points)) continue;
    const a = Math.abs(signedArea(w.points));
    if (a < bestArea) {
      best = w;
      bestArea = a;
    }
  }
  return best;
}

/** Toit le plus haut sous le point (le dernier posé) */
export function roofAt(roofs: Roof[], p: Vec2, ok: (r: Roof) => boolean = () => true): Roof | null {
  for (let i = roofs.length - 1; i >= 0; i--) if (ok(roofs[i]) && roofs[i].points.length >= 3 && pointInPolygon(p, roofs[i].points)) return roofs[i];
  return null;
}

export function roofBounds(pts: Vec2[]) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { x0, y0, x1, y1 };
}

/**
 * Arêtes qui portent un pan de toit. Toit à deux pans : les arêtes
 * perpendiculaires au faîte (le faîte suit la plus longue arête) deviennent
 * des pignons et ne portent pas de pan.
 */
export function slopedEdges(roof: Pick<Roof, 'points' | 'shape'>): boolean[] {
  const pts = roof.points;
  const n = pts.length;
  if (roof.shape !== 'gable' || n < 3) return pts.map(() => true);
  let best = 0;
  let axis = { x: 1, y: 0 };
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const l = dist(a, b);
    if (l > best + 1e-6) {
      best = l;
      axis = { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
    }
  }
  return pts.map((a, i) => {
    const b = pts[(i + 1) % n];
    const l = dist(a, b) || 1;
    // arête parallèle au faîte : elle porte un pan
    return Math.abs(((b.x - a.x) / l) * axis.x + ((b.y - a.y) / l) * axis.y) > 0.5;
  });
}

/** Distance d'un point du toit à l'arête d'égout la plus proche (≈ hauteur du toit à cet endroit) */
export function roofHeightAt(roof: Pick<Roof, 'points' | 'shape'>, p: Vec2): number {
  const sloped = slopedEdges(roof);
  let best = Infinity;
  roof.points.forEach((a, i) => {
    if (!sloped[i]) return;
    const b = roof.points[(i + 1) % roof.points.length];
    best = Math.min(best, projectOnSegment(p, a, b).distance);
  });
  return best;
}

/** Toits visibles d'un niveau (calque affiché, et visible des joueurs en vue joueur) */
export function roofsShown(level: Pick<Level, 'roofs' | 'layers'>, mode: 'gm' | 'player'): Roof[] {
  // carte d'avant les toits pas encore complétée : aucun toit
  return (level.roofs ?? []).filter((r) => {
    const l = level.layers.find((x) => x.id === r.layerId);
    return !!l && l.visible && (mode === 'gm' || l.playerVisible);
  });
}

/**
 * Le point est-il bien à l'intérieur d'un toit (et pas sous son débord) ?
 * Sert à cacher les lumières intérieures quand les toits sont affichés.
 */
export function underRoof(roofs: Roof[], p: Vec2, inset = 0.4): boolean {
  return roofs.some((r) => r.points.length >= 3 && pointInPolygon(p, r.points) && pointInPolygon(p, offsetPolygon(r.points, -inset)));
}
