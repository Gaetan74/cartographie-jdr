import { hexAt, hexCenter, hexSnapPoints, type HexOrientation } from './hex';
import type { GridSettings, GridType, Opening, Vec2, Wall } from './types';

export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Géométrie de grille : carrée ou hexagonale, même interface */
export interface GridGeometry {
  type: GridType;
  /** Coin de case (sommet d'hexagone) le plus proche */
  snapCorner(p: Vec2): Vec2;
  /** Centre de case le plus proche */
  snapCenter(p: Vec2): Vec2;
  /** Coin, milieu de bord ou centre le plus proche (pas d'une demi-case) */
  snapHalf(p: Vec2): Vec2;
  /** Case contenant le point */
  cellAt(p: Vec2): { col: number; row: number };
  /** Centre d'une case */
  cellCenter(col: number, row: number): Vec2;
}

export const squareGrid: GridGeometry = {
  type: 'square',
  snapCorner: (p) => ({ x: Math.round(p.x), y: Math.round(p.y) }),
  snapCenter: (p) => ({ x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5 }),
  snapHalf: (p) => ({ x: Math.round(p.x * 2) / 2, y: Math.round(p.y * 2) / 2 }),
  cellAt: (p) => ({ col: Math.floor(p.x), row: Math.floor(p.y) }),
  cellCenter: (col, row) => ({ x: col + 0.5, y: row + 0.5 }),
};

const nearest = (p: Vec2, pts: Vec2[]) => pts.reduce((best, q) => (dist(p, q) < dist(p, best) ? q : best));
const round4 = (p: Vec2): Vec2 => ({ x: Math.round(p.x * 1e4) / 1e4, y: Math.round(p.y * 1e4) / 1e4 });

export function hexGrid(o: HexOrientation): GridGeometry {
  return {
    type: 'hex',
    snapCorner: (p) => round4(nearest(p, hexSnapPoints(o, hexAt(o, p)).corners)),
    snapCenter: (p) => {
      const h = hexAt(o, p);
      return round4(hexCenter(o, h.col, h.row));
    },
    snapHalf: (p) => {
      const s = hexSnapPoints(o, hexAt(o, p));
      return round4(nearest(p, [s.center, ...s.corners, ...s.edges]));
    },
    cellAt: (p) => hexAt(o, p),
    cellCenter: (col, row) => round4(hexCenter(o, col, row)),
  };
}

const HEX_POINTY = hexGrid('pointy');
const HEX_FLAT = hexGrid('flat');

export function hexOrientation(g: Pick<GridSettings, 'orientation'>): HexOrientation {
  return g.orientation === 'pointy' ? 'pointy' : 'flat';
}

/** Géométrie des réglages de grille d'une carte (accepte aussi le seul type, pour la grille carrée) */
export function gridFor(g: GridSettings | GridType): GridGeometry {
  const settings: Pick<GridSettings, 'type' | 'orientation'> = typeof g === 'string' ? { type: g } : g;
  if (settings.type !== 'hex') return squareGrid;
  return hexOrientation(settings) === 'pointy' ? HEX_POINTY : HEX_FLAT;
}

/**
 * Position aimantée du centre d'un objet : une dimension impaire se centre
 * dans une case, une dimension paire sur une ligne de grille. Sur une grille
 * hexagonale, l'objet se centre dans l'hexagone.
 */
export function snapObjectCenter(p: Vec2, footprint: { w: number; h: number }, grid: GridGeometry = squareGrid): Vec2 {
  if (grid.type === 'hex') return grid.snapCenter(p);
  const snapAxis = (v: number, size: number) => {
    const n = Math.max(1, Math.round(size));
    return n % 2 === 1 ? Math.floor(v) + 0.5 : Math.round(v);
  };
  return { x: snapAxis(p.x, footprint.w), y: snapAxis(p.y, footprint.h) };
}

/** Segments d'un mur, dans l'ordre (le segment de fermeture en dernier si fermé) */
export function wallSegments(wall: Wall): [Vec2, Vec2][] {
  const pts = wall.points;
  const segs: [Vec2, Vec2][] = [];
  for (let i = 0; i < pts.length - 1; i++) segs.push([pts[i], pts[i + 1]]);
  if (wall.closed && pts.length > 2) segs.push([pts[pts.length - 1], pts[0]]);
  return segs;
}

export interface SegmentHit {
  wallId: string;
  segment: number;
  /** Distance depuis le début du segment, en cases */
  offset: number;
  distance: number;
  point: Vec2;
  length: number;
}

export function projectOnSegment(p: Vec2, a: Vec2, b: Vec2): { t: number; point: Vec2; distance: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  const point = lerp(a, b, t);
  return { t, point, distance: dist(p, point) };
}

/** Segment de mur le plus proche d'un point (ou null au-delà de maxDistance) */
export function nearestWallSegment(walls: Wall[], p: Vec2, maxDistance: number): SegmentHit | null {
  let best: SegmentHit | null = null;
  for (const wall of walls) {
    wallSegments(wall).forEach(([a, b], i) => {
      const pr = projectOnSegment(p, a, b);
      if (pr.distance <= maxDistance && (!best || pr.distance < best.distance)) {
        const length = dist(a, b);
        best = { wallId: wall.id, segment: i, offset: pr.t * length, distance: pr.distance, point: pr.point, length };
      }
    });
  }
  return best;
}

/** Extrémité ou sommet de mur existant le plus proche (pour raccorder les tracés) */
export function nearestWallVertex(walls: Wall[], p: Vec2, maxDistance: number): Vec2 | null {
  let best: Vec2 | null = null;
  let bestD = maxDistance;
  for (const w of walls) {
    for (const v of w.points) {
      const d = dist(v, p);
      if (d <= bestD) {
        bestD = d;
        best = v;
      }
    }
  }
  return best ? { ...best } : null;
}

/**
 * Place une ouverture sur un segment : recentre pour qu'elle tienne dans le
 * segment et, si demandé, aligne son centre sur le milieu d'une case.
 */
export function placeOpening(hit: SegmentHit, width: number, snap: boolean): { offset: number; width: number } | null {
  const w = Math.min(width, hit.length);
  if (w <= 0.05) return null;
  let offset = hit.offset;
  if (snap) {
    // milieu de case si la largeur est impaire, ligne de grille sinon
    const n = Math.round(w);
    offset = n % 2 === 1 ? Math.floor(offset) + 0.5 : Math.round(offset);
  }
  offset = Math.max(w / 2, Math.min(hit.length - w / 2, offset));
  return { offset, width: w };
}

export interface WallPiece {
  a: Vec2;
  b: Vec2;
}

export interface OpeningGeom {
  opening: Opening;
  a: Vec2;
  b: Vec2;
  center: Vec2;
  /** Angle du segment, radians */
  angle: number;
}

/** Position concrète d'une ouverture (null si son segment n'existe plus) */
export function openingGeometry(wall: Wall, opening: Opening): OpeningGeom | null {
  const seg = wallSegments(wall)[opening.segment];
  if (!seg) return null;
  const [s, e] = seg;
  const len = dist(s, e);
  if (len === 0) return null;
  const t0 = Math.max(0, (opening.offset - opening.width / 2) / len);
  const t1 = Math.min(1, (opening.offset + opening.width / 2) / len);
  return {
    opening,
    a: lerp(s, e, t0),
    b: lerp(s, e, t1),
    center: lerp(s, e, (t0 + t1) / 2),
    angle: Math.atan2(e.y - s.y, e.x - s.x),
  };
}

/**
 * Découpe un mur en morceaux pleins, en retirant les ouvertures.
 * `keepSecret` : une porte secrète laisse le mur plein (vue joueur, export).
 */
export function cutWall(wall: Wall, openings: Opening[], keepSecret = false): WallPiece[] {
  const mine = openings.filter((o) => o.wallId === wall.id && !(keepSecret && o.kind === 'secret'));
  const pieces: WallPiece[] = [];
  wallSegments(wall).forEach(([s, e], i) => {
    const len = dist(s, e);
    if (len === 0) return;
    const holes = mine
      .filter((o) => o.segment === i)
      .map((o) => [Math.max(0, (o.offset - o.width / 2) / len), Math.min(1, (o.offset + o.width / 2) / len)] as const)
      .sort((p, q) => p[0] - q[0]);
    let t = 0;
    for (const [h0, h1] of holes) {
      if (h0 > t) pieces.push({ a: lerp(s, e, t), b: lerp(s, e, h0) });
      t = Math.max(t, h1);
    }
    if (t < 1) pieces.push({ a: lerp(s, e, t), b: e });
  });
  return pieces;
}

/** Les 4 coins d'une pièce rectangulaire tracée d'un coin à l'autre */
export function rectangleRoom(a: Vec2, b: Vec2): Vec2[] {
  const x0 = Math.min(a.x, b.x);
  const x1 = Math.max(a.x, b.x);
  const y0 = Math.min(a.y, b.y);
  const y1 = Math.max(a.y, b.y);
  return [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ];
}

/** Distance d'un point à un mur (pour la sélection) */
export function distanceToWall(wall: Wall, p: Vec2): number {
  let best = Infinity;
  for (const [a, b] of wallSegments(wall)) best = Math.min(best, projectOnSegment(p, a, b).distance);
  return best;
}
