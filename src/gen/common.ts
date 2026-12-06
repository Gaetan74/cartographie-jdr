// Outils partagés par les générateurs : grilles, contours, peinture du sol,
// création d'éléments éditables (murs, portes, objets…).
import { layerOfKind, uid } from '../model/doc';
import { newTrap } from '../model/traps';
import { roofOutlineForWall } from '../model/roofs';
import { TERRAIN_SUBDIV, type Level, type OpeningKind, type OpeningState, type PlacedObject, type Roof, type RoofShape, type RoofStyle, type TerrainLayer, type TrapKind, type Vec2, type Wall, type WallStyle } from '../model/types';
import { getWeight, terrainSize } from '../model/terrain';
import { TERRAIN_CHUNK } from '../model/types';
import { chunkKey } from '../model/terrain';

/** Arrondi au centième (sans « -0 », qui ne survit pas au JSON) */
export const round2 = (v: number) => Math.round(v * 100) / 100 || 0;
/** Angle en degrés, entier, entre 0 et 359 */
export const angle = (deg: number) => ((Math.round(deg) % 360) + 360) % 360;
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** Grille booléenne / numérique simple, indexée [y * w + x] */
export class Grid<T> {
  data: T[];
  constructor(public w: number, public h: number, fill: T) {
    this.data = new Array(w * h).fill(fill);
  }
  inside(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  get(x: number, y: number, outside: T): T {
    return this.inside(x, y) ? this.data[y * this.w + x] : outside;
  }
  set(x: number, y: number, v: T) {
    if (this.inside(x, y)) this.data[y * this.w + x] = v;
  }
}

export const DIRS4: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/** Distance d'un point à une polyligne */
export function distanceToPolyline(points: Vec2[], p: Vec2): number {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy || 1e-9;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    best = Math.min(best, Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t)));
  }
  return best;
}

/** Lissage de Chaikin (coins arrondis) */
export function chaikin(points: Vec2[], closed: boolean, iterations = 2): Vec2[] {
  let pts = points;
  for (let it = 0; it < iterations; it++) {
    const out: Vec2[] = [];
    const n = pts.length;
    if (!closed) out.push(pts[0]);
    const last = closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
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

/** Retire les points alignés (ou presque) d'un contour */
export function simplifyCollinear(points: Vec2[], closed: boolean, tolerance = 1e-6): Vec2[] {
  if (points.length < 3) return points;
  const out: Vec2[] = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    if (!closed && (i === 0 || i === n - 1)) {
      out.push(points[i]);
      continue;
    }
    const a = points[(i - 1 + n) % n];
    const b = points[i];
    const c = points[(i + 1) % n];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) > tolerance) out.push(b);
  }
  return out;
}

/** Ne garde qu'un point tous les `step` de distance (tracés à main levée) */
export function decimate(points: Vec2[], step: number): Vec2[] {
  if (points.length < 3) return points;
  const out = [points[0]];
  let acc = 0;
  for (let i = 1; i < points.length - 1; i++) {
    acc += dist(points[i], points[i - 1]);
    if (acc >= step) {
      out.push(points[i]);
      acc = 0;
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

/**
 * Contours d'une zone de cases (sol d'un donjon…) : boucles fermées qui
 * suivent les bords entre cases pleines et vides. Le plein est à droite du
 * sens de parcours (sens horaire autour d'une salle, écran y vers le bas).
 */
export function traceContours(solid: (x: number, y: number) => boolean, w: number, h: number): Vec2[][] {
  // arêtes orientées : clé du point de départ -> liste des arrivées
  const out = new Map<string, Vec2[]>();
  const key = (x: number, y: number) => `${x},${y}`;
  const add = (ax: number, ay: number, bx: number, by: number) => {
    const k = key(ax, ay);
    const list = out.get(k);
    if (list) list.push({ x: bx, y: by });
    else out.set(k, [{ x: bx, y: by }]);
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!solid(x, y)) continue;
      if (!solid(x, y - 1)) add(x, y, x + 1, y); // haut : vers la droite
      if (!solid(x + 1, y)) add(x + 1, y, x + 1, y + 1); // droite : vers le bas
      if (!solid(x, y + 1)) add(x + 1, y + 1, x, y + 1); // bas : vers la gauche
      if (!solid(x - 1, y)) add(x, y + 1, x, y); // gauche : vers le haut
    }
  }
  const loops: Vec2[][] = [];
  for (;;) {
    const first = out.entries().next();
    if (first.done) break;
    const [k0] = first.value;
    const [sx, sy] = k0.split(',').map(Number);
    const loop: Vec2[] = [{ x: sx, y: sy }];
    let cur = { x: sx, y: sy };
    let prevDir: Vec2 | null = null;
    for (let guard = 0; guard < w * h * 4 + 8; guard++) {
      const k = key(cur.x, cur.y);
      const list = out.get(k);
      if (!list || !list.length) break;
      // deux sorties possibles (cases en diagonale) : on tourne à droite
      let idx = 0;
      if (list.length > 1 && prevDir) {
        let best = -Infinity;
        list.forEach((n, i) => {
          const d = { x: n.x - cur.x, y: n.y - cur.y };
          const cross = prevDir!.x * d.y - prevDir!.y * d.x;
          if (cross > best) {
            best = cross;
            idx = i;
          }
        });
      }
      const next = list.splice(idx, 1)[0];
      if (!list.length) out.delete(k);
      prevDir = { x: next.x - cur.x, y: next.y - cur.y };
      cur = next;
      if (cur.x === sx && cur.y === sy) break;
      loop.push(cur);
    }
    const simple = simplifyCollinear(loop, true);
    if (simple.length >= 3) loops.push(simple);
  }
  return loops;
}

/** Composantes connexes (4-voisinage) d'une zone de cases */
export function components(solid: Grid<boolean>): { cells: [number, number][] }[] {
  const seen = new Grid<boolean>(solid.w, solid.h, false);
  const comps: { cells: [number, number][] }[] = [];
  for (let y = 0; y < solid.h; y++) {
    for (let x = 0; x < solid.w; x++) {
      if (!solid.get(x, y, false) || seen.get(x, y, true)) continue;
      const cells: [number, number][] = [];
      const stack: [number, number][] = [[x, y]];
      seen.set(x, y, true);
      while (stack.length) {
        const [cx, cy] = stack.pop()!;
        cells.push([cx, cy]);
        for (const [dx, dy] of DIRS4) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (solid.get(nx, ny, false) && !seen.get(nx, ny, true)) {
            seen.set(nx, ny, true);
            stack.push([nx, ny]);
          }
        }
      }
      comps.push({ cells });
    }
  }
  return comps;
}

// ─── Sol ────────────────────────────────────────────────────────────────

function setWeight(layer: TerrainLayer, sx: number, sy: number, v: number) {
  const cx = Math.floor(sx / TERRAIN_CHUNK);
  const cy = Math.floor(sy / TERRAIN_CHUNK);
  const k = chunkKey(cx, cy);
  let chunk = layer.chunks[k];
  if (!chunk) {
    if (v === 0) return;
    chunk = layer.chunks[k] = new Array(TERRAIN_CHUNK * TERRAIN_CHUNK).fill(0);
  }
  chunk[(sy - cy * TERRAIN_CHUNK) * TERRAIN_CHUNK + (sx - cx * TERRAIN_CHUNK)] = v;
}

/**
 * Peint une texture d'un coup sur toute la carte : `alpha(x, y)` (en cases,
 * centre de chaque sous-case) donne la couverture 0–1. Même mélange que le
 * pinceau de l'éditeur : le résultat se retouche ensuite au pinceau.
 */
export function paintWhere(
  level: Level,
  mapW: number,
  mapH: number,
  textureId: string,
  alpha: (x: number, y: number) => number,
  /** Zone à parcourir, en cases (par défaut : toute la carte) */
  box?: { x0: number; y0: number; x1: number; y1: number },
) {
  const terrain = level.terrain;
  const erase = textureId === terrain.baseTextureId;
  let target: TerrainLayer | undefined;
  if (!erase) {
    target = terrain.layers.find((l) => l.textureId === textureId);
    if (!target) {
      target = { textureId, chunks: {} };
      terrain.layers.push(target);
    }
  }
  const { w, h } = terrainSize(mapW, mapH);
  const sx0 = box ? Math.max(0, Math.floor(box.x0 * TERRAIN_SUBDIV)) : 0;
  const sy0 = box ? Math.max(0, Math.floor(box.y0 * TERRAIN_SUBDIV)) : 0;
  const sx1 = box ? Math.min(w, Math.ceil(box.x1 * TERRAIN_SUBDIV)) : w;
  const sy1 = box ? Math.min(h, Math.ceil(box.y1 * TERRAIN_SUBDIV)) : h;
  for (let sy = sy0; sy < sy1; sy++) {
    for (let sx = sx0; sx < sx1; sx++) {
      const a = Math.max(0, Math.min(1, alpha((sx + 0.5) / TERRAIN_SUBDIV, (sy + 0.5) / TERRAIN_SUBDIV)));
      if (a <= 0.002) continue;
      for (const layer of terrain.layers) {
        const cur = getWeight(layer, sx, sy);
        const next = Math.round(layer === target ? cur + (255 - cur) * a : cur * (1 - a));
        if (next !== cur) setWeight(layer, sx, sy, next);
      }
    }
  }
}

/** Fondu doux : 1 à l'intérieur, 0 au-delà de `edge` */
export function soft(d: number, radius: number, edge: number) {
  if (d <= radius) return 1;
  if (d >= radius + edge) return 0;
  const t = (d - radius) / edge;
  return 1 - t * t * (3 - 2 * t);
}

// ─── Éléments éditables ─────────────────────────────────────────────────

export class LevelBuilder {
  constructor(public level: Level) {}
  private layer(kind: Parameters<typeof layerOfKind>[1]) {
    return layerOfKind(this.level, kind).id;
  }

  wall(points: Vec2[], closed: boolean, style: WallStyle, thickness = 0.25): Wall {
    const wall: Wall = {
      id: uid('w'),
      layerId: this.layer('walls'),
      points: points.map((p) => ({ x: round2(p.x), y: round2(p.y) })),
      closed,
      style,
      thickness,
      blocksSight: true,
      blocksMovement: true,
    };
    this.level.walls.push(wall);
    return wall;
  }

  /** Toit qui couvre un bâtiment fermé */
  roof(wall: Wall, style: RoofStyle, shape: RoofShape, chimney = true): Roof {
    const roof: Roof = { id: uid('rf'), layerId: this.layer('roofs'), points: roofOutlineForWall(wall), style, shape, chimney, occlusion: 'fade' };
    this.level.roofs.push(roof);
    return roof;
  }

  opening(wall: Wall, segment: number, offset: number, width: number, kind: OpeningKind, state: OpeningState = 'closed') {
    this.level.openings.push({ id: uid('o'), wallId: wall.id, segment, offset: round2(offset), width: round2(width), kind, state });
  }

  object(assetId: string, position: Vec2, opts: Partial<Pick<PlacedObject, 'rotation' | 'scale' | 'mirror' | 'blocksSight'>> & { floor?: boolean } = {}): PlacedObject {
    const o: PlacedObject = {
      id: uid('ob'),
      layerId: this.layer(opts.floor ? 'floor' : 'objects'),
      assetId,
      position: { x: round2(position.x), y: round2(position.y) },
      rotation: angle(opts.rotation ?? 0),
      scale: round2(opts.scale ?? 1),
      mirror: opts.mirror ?? false,
      blocksSight: opts.blocksSight ?? false,
    };
    this.level.objects.push(o);
    return o;
  }

  /** Piège sur une zone (en cases), caché aux joueurs */
  trap(rect: { x: number; y: number; w: number; h: number }, kind: TrapKind) {
    this.level.traps.push(newTrap(uid('tr'), this.layer('traps'), kind, { x: round2(rect.x), y: round2(rect.y), w: round2(rect.w), h: round2(rect.h) }));
  }

  /** Note MJ : titre court, texte (Markdown léger), numéro de repère */
  note(position: Vec2, title: string, opts: { text?: string; number?: number } = {}) {
    this.level.notes.push({
      id: uid('n'),
      layerId: this.layer('notes'),
      position: { x: round2(position.x), y: round2(position.y) },
      title,
      text: opts.text ?? '',
      ...(opts.number !== undefined ? { number: opts.number } : {}),
      playerVisible: false,
    });
  }

  label(position: Vec2, text: string, style: 'realm' | 'place' | 'water', size: number, rotation = 0, curve = 0) {
    this.level.labels.push({ id: uid('t'), layerId: this.layer('labels'), position: { x: round2(position.x), y: round2(position.y) }, text, style, size: round2(size), rotation: Math.round(rotation) || 0, curve });
  }

  path(points: Vec2[], kind: 'river' | 'royal' | 'road' | 'trail', width: number) {
    this.level.paths.push({ id: uid('p'), layerId: this.layer('terrain'), points: points.map((p) => ({ x: round2(p.x), y: round2(p.y) })), kind, width });
  }
}

// ─── Plus court chemin sur la grille (A*) ───────────────────────────────

class Heap {
  private items: { k: number; v: number }[] = [];
  get size() {
    return this.items.length;
  }
  push(v: number, k: number) {
    const a = this.items;
    a.push({ k, v });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].k <= a[i].k) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop(): number {
    const a = this.items;
    const top = a[0].v;
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].k < a[m].k) m = l;
        if (r < a.length && a[r].k < a[m].k) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

/**
 * Chemin le moins coûteux entre deux cases (4 ou 8 directions).
 * `cost(x, y)` = prix pour entrer dans la case (Infinity = interdit) ;
 * `turn` = pénalité pour chaque changement de direction (couloirs droits).
 */
export function gridPath(
  w: number,
  h: number,
  start: [number, number],
  goal: [number, number],
  cost: (x: number, y: number) => number,
  opts: { turn?: number; diagonal?: boolean } = {},
): [number, number][] | null {
  const turn = opts.turn ?? 0;
  const dirs: [number, number][] = opts.diagonal ? [...DIRS4, [1, 1], [1, -1], [-1, 1], [-1, -1]] : DIRS4;
  const N = w * h;
  const g = new Float64Array(N).fill(Infinity);
  const from = new Int32Array(N).fill(-1);
  const dirOf = new Int8Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const s = start[1] * w + start[0];
  const t = goal[1] * w + goal[0];
  const hScale = opts.diagonal ? 1 : 1;
  const heur = (i: number) => {
    const x = i % w;
    const y = (i / w) | 0;
    const dx = Math.abs(x - goal[0]);
    const dy = Math.abs(y - goal[1]);
    return (opts.diagonal ? Math.max(dx, dy) + 0.414 * Math.min(dx, dy) : dx + dy) * hScale;
  };
  g[s] = 0;
  const heap = new Heap();
  heap.push(s, heur(s));
  while (heap.size) {
    const i = heap.pop();
    if (closed[i]) continue;
    closed[i] = 1;
    if (i === t) break;
    const x = i % w;
    const y = (i / w) | 0;
    dirs.forEach(([dx, dy], d) => {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) return;
      const j = ny * w + nx;
      if (closed[j]) return;
      const c = cost(nx, ny);
      if (!isFinite(c)) return;
      const step = (dx && dy ? Math.SQRT2 : 1) * c + (dirOf[i] >= 0 && dirOf[i] !== d ? turn : 0);
      const ng = g[i] + step;
      if (ng < g[j]) {
        g[j] = ng;
        from[j] = i;
        dirOf[j] = d;
        heap.push(j, ng + heur(j));
      }
    });
  }
  if (!isFinite(g[t])) return null;
  const path: [number, number][] = [];
  for (let i = t; i >= 0; i = from[i]) {
    path.push([i % w, (i / w) | 0]);
    if (i === s) break;
  }
  return path.reverse();
}
