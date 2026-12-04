// Grille hexagonale.
//
// Conventions (les mêmes que Foundry VTT, pour que l'export tombe juste) :
// - un hexagone mesure 1 case entre deux côtés opposés : la distance entre
//   les centres de deux hexagones voisins vaut 1 case (= `cellDistance`) ;
// - « pointe en haut » (pointy) : lignes horizontales, les lignes impaires
//   décalées d'un demi-hexagone vers la droite (Foundry : HEXODDR) ;
// - « à plat » (flat) : colonnes verticales, les colonnes impaires décalées
//   d'un demi-hexagone vers le bas (Foundry : HEXODDQ) ;
// - l'hexagone (0, 0) a le coin haut-gauche de son rectangle englobant en (0, 0).

import type { Vec2 } from './types';

export type HexOrientation = 'pointy' | 'flat';

export interface HexCell {
  col: number;
  row: number;
}

export const SQRT3 = Math.sqrt(3);
/** Rayon (centre → sommet) d'un hexagone de 1 case entre côtés opposés */
export const HEX_RADIUS = 1 / SQRT3;

const odd = (n: number) => (n & 1) === 1;

/** Largeur et hauteur du rectangle englobant d'un hexagone, en cases */
export function hexBox(o: HexOrientation): { w: number; h: number } {
  return o === 'pointy' ? { w: 1, h: 2 * HEX_RADIUS } : { w: 2 * HEX_RADIUS, h: 1 };
}

/** Pas entre deux colonnes (x) et deux lignes (y) */
export function hexStep(o: HexOrientation): { x: number; y: number } {
  return o === 'pointy' ? { x: 1, y: SQRT3 / 2 } : { x: SQRT3 / 2, y: 1 };
}

export function hexCenter(o: HexOrientation, col: number, row: number): Vec2 {
  if (o === 'pointy') return { x: col + 0.5 + (odd(row) ? 0.5 : 0), y: row * (SQRT3 / 2) + HEX_RADIUS };
  return { x: col * (SQRT3 / 2) + HEX_RADIUS, y: row + 0.5 + (odd(col) ? 0.5 : 0) };
}

/** Sommets dans le sens horaire, en commençant par le haut (pointe) ou la droite (à plat) */
export function hexCorners(o: HexOrientation, col: number, row: number): Vec2[] {
  const c = hexCenter(o, col, row);
  const start = o === 'pointy' ? -90 : 0;
  const out: Vec2[] = [];
  for (let i = 0; i < 6; i++) {
    const a = ((start + 60 * i) * Math.PI) / 180;
    out.push({ x: c.x + HEX_RADIUS * Math.cos(a), y: c.y + HEX_RADIUS * Math.sin(a) });
  }
  return out;
}

function cubeRound(q: number, r: number): { q: number; r: number } {
  const s = -q - r;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(s);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  return { q: rq, r: rr };
}

/** Hexagone qui contient le point */
export function hexAt(o: HexOrientation, p: Vec2): HexCell {
  if (o === 'pointy') {
    const px = p.x - 0.5;
    const py = p.y - HEX_RADIUS;
    const r = py / (SQRT3 / 2);
    const q = px - r / 2;
    const c = cubeRound(q, r);
    return { col: c.q + (c.r - (c.r & 1)) / 2 || 0, row: c.r || 0 };
  }
  const px = p.x - HEX_RADIUS;
  const py = p.y - 0.5;
  const q = px / (SQRT3 / 2);
  const r = py - q / 2;
  const c = cubeRound(q, r);
  return { col: c.q || 0, row: c.r + (c.q - (c.q & 1)) / 2 || 0 };
}

/** Coordonnées cubiques (pour les distances en hexagones) */
export function hexToCube(o: HexOrientation, h: HexCell): { q: number; r: number; s: number } {
  if (o === 'pointy') {
    const q = h.col - (h.row - (h.row & 1)) / 2;
    return { q, r: h.row, s: -q - h.row };
  }
  const r = h.row - (h.col - (h.col & 1)) / 2;
  return { q: h.col, r, s: -h.col - r };
}

/** Nombre d'hexagones à traverser pour aller de a à b */
export function hexDistance(o: HexOrientation, a: HexCell, b: HexCell): number {
  const A = hexToCube(o, a);
  const B = hexToCube(o, b);
  return Math.max(Math.abs(A.q - B.q), Math.abs(A.r - B.r), Math.abs(A.s - B.s));
}

/** Les six voisins */
export function hexNeighbors(o: HexOrientation, h: HexCell): HexCell[] {
  const c = hexToCube(o, h);
  const dirs = [
    [1, 0],
    [1, -1],
    [0, -1],
    [-1, 0],
    [-1, 1],
    [0, 1],
  ];
  return dirs.map(([dq, dr]) => {
    const q = c.q + dq;
    const r = c.r + dr;
    return o === 'pointy' ? { col: q + (r - (r & 1)) / 2, row: r } : { col: q, row: r + (q - (q & 1)) / 2 };
  });
}

/** Tous les hexagones qui touchent le rectangle [x0, x1] × [y0, y1] */
export function hexesInRect(o: HexOrientation, x0: number, y0: number, x1: number, y1: number): HexCell[] {
  const step = hexStep(o);
  const box = hexBox(o);
  const out: HexCell[] = [];
  if (o === 'pointy') {
    const r0 = Math.floor((y0 - box.h) / step.y);
    const r1 = Math.ceil(y1 / step.y);
    for (let row = r0; row <= r1; row++) {
      const shift = odd(row) ? 0.5 : 0;
      for (let col = Math.floor(x0 - 1 - shift); col <= Math.ceil(x1 - shift); col++) {
        const c = hexCenter(o, col, row);
        if (c.x + box.w / 2 < x0 || c.x - box.w / 2 > x1 || c.y + box.h / 2 < y0 || c.y - box.h / 2 > y1) continue;
        out.push({ col, row });
      }
    }
  } else {
    const c0 = Math.floor((x0 - box.w) / step.x);
    const c1 = Math.ceil(x1 / step.x);
    for (let col = c0; col <= c1; col++) {
      const shift = odd(col) ? 0.5 : 0;
      for (let row = Math.floor(y0 - 1 - shift); row <= Math.ceil(y1 - shift); row++) {
        const c = hexCenter(o, col, row);
        if (c.x + box.w / 2 < x0 || c.x - box.w / 2 > x1 || c.y + box.h / 2 < y0 || c.y - box.h / 2 > y1) continue;
        out.push({ col, row });
      }
    }
  }
  return out;
}

/** Hexagones dont le centre est dans le rectangle de la carte (0,0)–(w,h) */
export function hexesWithCenterInMap(o: HexOrientation, w: number, h: number): HexCell[] {
  return hexesInRect(o, 0, 0, w, h).filter((c) => {
    const p = hexCenter(o, c.col, c.row);
    return p.x >= 0 && p.y >= 0 && p.x <= w && p.y <= h;
  });
}

/**
 * Hexagones touchés par un pinceau rond : celui sous le centre, plus tous
 * ceux dont le centre est dans le cercle.
 */
export function hexesInRadius(o: HexOrientation, center: Vec2, radius: number): HexCell[] {
  const under = hexAt(o, center);
  const out = [under];
  for (const c of hexesInRect(o, center.x - radius, center.y - radius, center.x + radius, center.y + radius)) {
    if (c.col === under.col && c.row === under.row) continue;
    const p = hexCenter(o, c.col, c.row);
    if (Math.hypot(p.x - center.x, p.y - center.y) <= radius + 1e-6) out.push(c);
  }
  return out;
}

/** Le point est-il dans l'hexagone ? (test exact) */
export function inHex(o: HexOrientation, h: HexCell, p: Vec2): boolean {
  const c = hexAt(o, p);
  return c.col === h.col && c.row === h.row;
}

/** Points d'accroche d'un hexagone : centre, sommets, milieux des côtés */
export function hexSnapPoints(o: HexOrientation, h: HexCell): { center: Vec2; corners: Vec2[]; edges: Vec2[] } {
  const corners = hexCorners(o, h.col, h.row);
  const edges = corners.map((a, i) => {
    const b = corners[(i + 1) % 6];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  });
  return { center: hexCenter(o, h.col, h.row), corners, edges };
}

/** Clé de segment, indépendante du sens (pour ne pas tracer deux fois un côté commun) */
const segKey = (a: Vec2, b: Vec2) => {
  const k = (p: Vec2) => `${Math.round(p.x * 1000)},${Math.round(p.y * 1000)}`;
  const ka = k(a);
  const kb = k(b);
  return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
};

/** Découpe un segment au rectangle (Liang–Barsky) ; null s'il est dehors */
export function clipSegment(a: Vec2, b: Vec2, x0: number, y0: number, x1: number, y1: number): [Vec2, Vec2] | null {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const edges: [number, number][] = [
    [-dx, a.x - x0],
    [dx, x1 - a.x],
    [-dy, a.y - y0],
    [dy, y1 - a.y],
  ];
  for (const [p, q] of edges) {
    if (Math.abs(p) < 1e-12) {
      if (q < 0) return null;
      continue;
    }
    const t = q / p;
    if (p < 0) {
      if (t > t1) return null;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return null;
      if (t < t1) t1 = t;
    }
  }
  if (t1 - t0 < 1e-9) return null;
  return [
    { x: a.x + dx * t0, y: a.y + dy * t0 },
    { x: a.x + dx * t1, y: a.y + dy * t1 },
  ];
}

/** Côtés de la grille hexagonale sur la carte, sans doublon, découpés au bord */
export function hexGridSegments(o: HexOrientation, w: number, h: number): [Vec2, Vec2][] {
  const seen = new Set<string>();
  const out: [Vec2, Vec2][] = [];
  for (const c of hexesInRect(o, 0, 0, w, h)) {
    const pts = hexCorners(o, c.col, c.row);
    for (let i = 0; i < 6; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % 6];
      const key = segKey(a, b);
      if (seen.has(key)) continue;
      seen.add(key);
      const clipped = clipSegment(a, b, 0, 0, w, h);
      if (clipped) out.push(clipped);
    }
  }
  return out;
}
