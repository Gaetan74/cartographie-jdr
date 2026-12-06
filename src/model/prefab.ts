// Prefabs : un groupe d'éléments (murs et portes, objets, lumières, sols,
// tracés, textes, notes) enregistré pour être reposé d'un clic, tourné ou
// retourné, sur n'importe quelle carte.
//
// Les positions d'un prefab sont en cases, relatives à son coin haut-gauche ;
// les éléments ne gardent pas leur calque mais le TYPE de calque (sol, objets,
// murs…), pour retrouver le bon calque sur la carte d'arrivée.
import { normalizeNote } from './notes';
import type { Draft } from 'immer';
import { uid } from './doc';
import { getWeight, setWeight } from './terrain';
import type { GridGeometry } from './geometry';
import {
  TERRAIN_SUBDIV,
  type AssetDef,
  type Cliff,
  type LayerKind,
  type Level,
  type Light,
  type MapLabel,
  type MapPath,
  type Note,
  type Opening,
  type PlacedObject,
  type TerrainLayer,
  type Vec2,
  type Wall,
} from './types';

export const PREFAB_VERSION = 1;
export const PREFAB_FORMAT = 'cartographie-prefabs';

export type PrefabCategory = 'batiments' | 'interieurs' | 'exterieur' | 'donjon' | 'region' | 'divers';

export const PREFAB_CATEGORY_LABELS: Record<PrefabCategory, string> = {
  batiments: 'Bâtiments',
  interieurs: 'Intérieurs',
  exterieur: 'Extérieur',
  donjon: 'Donjon',
  region: 'Région',
  divers: 'Divers',
};

/** Élément d'un prefab : le calque est remplacé par son type */
export type InPrefab<T extends { layerId: string }> = Omit<T, 'layerId'> & { layer: LayerKind };

export interface PrefabTerrain {
  textureId: string;
  /** Poids 0–255 par sous-case (width×SUBDIV colonnes), ligne par ligne, en base64 */
  weights: string;
}

export interface Prefab {
  version: number;
  id: string;
  name: string;
  category: PrefabCategory;
  tags: string[];
  /** Fourni avec l'éditeur (non supprimable) */
  builtin?: boolean;
  /** Emprise en cases (toujours entière) */
  width: number;
  height: number;
  walls: InPrefab<Wall>[];
  /** `wallId` désigne un mur du prefab */
  openings: Opening[];
  objects: InPrefab<PlacedObject>[];
  lights: InPrefab<Light>[];
  notes: InPrefab<Note>[];
  labels: InPrefab<MapLabel>[];
  cliffs: InPrefab<Cliff>[];
  paths: InPrefab<MapPath>[];
  /** Sols peints, de bas en haut */
  terrain: PrefabTerrain[];
  createdAt: number;
}

// ─── Encodage des poids de terrain ──────────────────────────────────────

export function encodeWeights(w: Uint8Array): string {
  let s = '';
  for (let i = 0; i < w.length; i += 0x8000) s += String.fromCharCode(...w.subarray(i, i + 0x8000));
  return btoa(s);
}

export function decodeWeights(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// ─── Capture ────────────────────────────────────────────────────────────

export interface CaptureSelection {
  objects?: Iterable<string>;
  walls?: Iterable<string>;
  openings?: Iterable<string>;
  lights?: Iterable<string>;
  notes?: Iterable<string>;
  labels?: Iterable<string>;
  cliffs?: Iterable<string>;
  paths?: Iterable<string>;
}

export interface CaptureOptions {
  name: string;
  category?: PrefabCategory;
  tags?: string[];
  /** Emporte aussi les sols peints sous le groupe */
  includeTerrain?: boolean;
  mapWidth: number;
  mapHeight: number;
  getAsset: (id: string) => Pick<AssetDef, 'footprint'> | undefined;
}

const r2 = (v: number) => Math.round(v * 1000) / 1000 || 0;
const deg = (v: number) => ((Math.round(v * 100) / 100) % 360 + 360) % 360;

/** Demi-diagonale englobante d'un objet tourné */
function objectExtent(o: { rotation: number; scale: number }, fp: { w: number; h: number }) {
  const a = (o.rotation * Math.PI) / 180;
  const w = fp.w * o.scale;
  const h = fp.h * o.scale;
  return {
    hx: (Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a))) / 2,
    hy: (Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a))) / 2,
  };
}

/**
 * Fabrique un prefab à partir d'éléments d'un niveau. Les ouvertures des murs
 * emportés suivent leur mur. L'emprise est arrondie à la case : reposé avec
 * l'aimant, le prefab retombe exactement sur la grille.
 */
export function capturePrefab(level: Level, sel: CaptureSelection, opts: CaptureOptions): Prefab {
  const set = (it?: Iterable<string>) => new Set(it ?? []);
  const ids = {
    objects: set(sel.objects),
    walls: set(sel.walls),
    lights: set(sel.lights),
    notes: set(sel.notes),
    labels: set(sel.labels),
    cliffs: set(sel.cliffs),
    paths: set(sel.paths),
  };
  const kindOf = (layerId: string): LayerKind => level.layers.find((l) => l.id === layerId)?.kind ?? 'objects';

  const walls = level.walls.filter((w) => ids.walls.has(w.id));
  const openings = level.openings.filter((o) => ids.walls.has(o.wallId));
  const objects = level.objects.filter((o) => ids.objects.has(o.id));
  const lights = level.lights.filter((o) => ids.lights.has(o.id));
  const notes = level.notes.filter((o) => ids.notes.has(o.id));
  const labels = level.labels.filter((o) => ids.labels.has(o.id));
  const cliffs = level.cliffs.filter((o) => ids.cliffs.has(o.id));
  const paths = level.paths.filter((o) => ids.paths.has(o.id));

  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const grow = (p: Vec2, hx = 0, hy = hx) => {
    x0 = Math.min(x0, p.x - hx);
    y0 = Math.min(y0, p.y - hy);
    x1 = Math.max(x1, p.x + hx);
    y1 = Math.max(y1, p.y + hy);
  };
  for (const w of walls) for (const p of w.points) grow(p, w.thickness / 2);
  for (const o of objects) {
    const fp = opts.getAsset(o.assetId)?.footprint ?? { w: 1, h: 1 };
    const { hx, hy } = objectExtent(o, fp);
    grow(o.position, hx, hy);
  }
  for (const l of lights) grow(l.position, 0.5);
  for (const n of notes) grow(n.position, 0.5);
  for (const l of labels) grow(l.position, 0.5);
  for (const c of cliffs) for (const p of c.points) grow(p, c.height * 0.5);
  for (const c of paths) for (const p of c.points) grow(p, Math.max(0.1, c.width / 2));
  if (!isFinite(x0)) throw new Error('Rien à enregistrer : la sélection est vide.');
  // petite tolérance : un mur posé sur une ligne de grille ne déborde pas d'une case entière
  const eps = 0.13;
  const ox = Math.floor(x0 + eps);
  const oy = Math.floor(y0 + eps);
  const width = Math.max(1, Math.ceil(x1 - eps) - ox);
  const height = Math.max(1, Math.ceil(y1 - eps) - oy);
  const mv = (p: Vec2): Vec2 => ({ x: r2(p.x - ox), y: r2(p.y - oy) });

  const terrain: PrefabTerrain[] = [];
  if (opts.includeTerrain) {
    const S = TERRAIN_SUBDIV;
    const tw = width * S;
    const th = height * S;
    const mw = opts.mapWidth * S;
    const mh = opts.mapHeight * S;
    for (const layer of level.terrain.layers) {
      const w = new Uint8Array(tw * th);
      let any = false;
      for (let y = 0; y < th; y++) {
        const sy = oy * S + y;
        if (sy < 0 || sy >= mh) continue;
        for (let x = 0; x < tw; x++) {
          const sx = ox * S + x;
          if (sx < 0 || sx >= mw) continue;
          const v = getWeight(layer, sx, sy);
          if (v) {
            w[y * tw + x] = v;
            any = true;
          }
        }
      }
      if (any) terrain.push({ textureId: layer.textureId, weights: encodeWeights(w) });
    }
  }

  const strip = <T extends { layerId: string }>(o: T): InPrefab<T> => {
    const { layerId, ...rest } = o;
    const copy = JSON.parse(JSON.stringify(rest)) as Omit<T, 'layerId'> & { link?: unknown; stairs?: unknown };
    // un lien de zoom pointe vers une carte précise, un escalier vers un
    // niveau précis : ils ne voyagent pas avec le prefab
    delete copy.link;
    delete copy.stairs;
    return { ...copy, layer: kindOf(layerId) };
  };

  return {
    version: PREFAB_VERSION,
    id: uid('pf'),
    name: opts.name.trim() || 'Prefab',
    category: opts.category ?? 'divers',
    tags: opts.tags ?? [],
    width,
    height,
    walls: walls.map((w) => ({ ...strip(w), points: w.points.map(mv) })),
    openings: openings.map((o) => ({ ...o })),
    objects: objects.map((o) => ({ ...strip(o), position: mv(o.position) })),
    lights: lights.map((o) => ({ ...strip(o), position: mv(o.position) })),
    notes: notes.map((o) => ({ ...strip(o), position: mv(o.position) })),
    labels: labels.map((o) => ({ ...strip(o), position: mv(o.position) })),
    cliffs: cliffs.map((c) => ({ ...strip(c), points: c.points.map(mv) })),
    paths: paths.map((c) => ({ ...strip(c), points: c.points.map(mv) })),
    terrain,
    createdAt: Date.now(),
  };
}

/** Prefab de tout le contenu d'un niveau (sert aux prefabs fournis) */
export function prefabFromLevel(level: Level, opts: CaptureOptions): Prefab {
  const all = <T extends { id: string }>(a: T[]) => a.map((x) => x.id);
  return capturePrefab(
    level,
    {
      objects: all(level.objects),
      walls: all(level.walls),
      lights: all(level.lights),
      notes: all(level.notes),
      labels: all(level.labels),
      cliffs: all(level.cliffs),
      paths: all(level.paths),
    },
    opts,
  );
}

// ─── Rotation et miroir ─────────────────────────────────────────────────

export type QuarterTurn = 0 | 90 | 180 | 270;

/**
 * Tourne (sens horaire, par quarts de tour) et/ou retourne (miroir gauche-droite,
 * appliqué avant la rotation) un prefab. L'emprise reste ancrée en (0,0).
 */
export function transformPrefab(p: Prefab, rotation: number, mirror: boolean): Prefab {
  const rot = ((((Math.round(rotation / 90) * 90) % 360) + 360) % 360) as QuarterTurn;
  if (!rot && !mirror) return p;
  const W = p.width;
  const H = p.height;
  const map = (q: Vec2): Vec2 => {
    const x = mirror ? W - q.x : q.x;
    const y = q.y;
    switch (rot) {
      case 90:
        return { x: r2(H - y), y: r2(x) };
      case 180:
        return { x: r2(W - x), y: r2(H - y) };
      case 270:
        return { x: r2(y), y: r2(W - x) };
      default:
        return { x: r2(x), y: r2(y) };
    }
  };
  const angle = (a: number) => deg((mirror ? -a : a) + rot);
  const labelAngle = (a: number) => {
    const v = deg((mirror ? -a : a) + rot);
    return v >= 180 ? v - 360 : v;
  };
  const [nw, nh] = rot === 90 || rot === 270 ? [H, W] : [W, H];

  const S = TERRAIN_SUBDIV;
  const terrain = p.terrain.map((t) => {
    const src = decodeWeights(t.weights);
    const sw = W * S;
    const sh = H * S;
    const dw = nw * S;
    const dst = new Uint8Array(dw * nh * S);
    for (let y = 0; y < sh; y++)
      for (let x = 0; x < sw; x++) {
        const v = src[y * sw + x];
        if (!v) continue;
        const q = map({ x: (x + 0.5) / S, y: (y + 0.5) / S });
        const dx = Math.floor(q.x * S);
        const dy = Math.floor(q.y * S);
        if (dx >= 0 && dy >= 0 && dx < dw && dy < nh * S) dst[dy * dw + dx] = v;
      }
    return { textureId: t.textureId, weights: encodeWeights(dst) };
  });

  return {
    ...p,
    width: nw,
    height: nh,
    walls: p.walls.map((w) => ({ ...w, points: w.points.map(map) })),
    openings: p.openings.map((o) => ({ ...o })),
    objects: p.objects.map((o) => ({ ...o, position: map(o.position), rotation: angle(o.rotation), mirror: mirror ? !o.mirror : o.mirror })),
    lights: p.lights.map((o) => ({ ...o, position: map(o.position) })),
    notes: p.notes.map((o) => ({ ...o, position: map(o.position) })),
    labels: p.labels.map((o) => ({ ...o, position: map(o.position), rotation: labelAngle(o.rotation) })),
    // la paroi tombe à droite du tracé : un miroir la fait passer à gauche
    cliffs: p.cliffs.map((c) => ({ ...c, points: c.points.map(map), flip: mirror ? !c.flip : c.flip })),
    paths: p.paths.map((c) => ({ ...c, points: c.points.map(map) })),
    terrain,
  };
}

// ─── Pose ───────────────────────────────────────────────────────────────

export interface PlacedRefs {
  objects: string[];
  walls: string[];
  lights: string[];
  notes: string[];
  labels: string[];
  cliffs: string[];
  paths: string[];
}

/** Coin haut-gauche du prefab quand son centre est sous le curseur */
export function prefabOrigin(p: Pick<Prefab, 'width' | 'height'>, cursor: Vec2, snap: boolean, grid?: GridGeometry): Vec2 {
  if (snap && grid?.type === 'hex') {
    // grille hexagonale : le centre du prefab au centre de l'hexagone
    const c = grid.snapCenter(cursor);
    return { x: c.x - p.width / 2, y: c.y - p.height / 2 };
  }
  const x = cursor.x - p.width / 2;
  const y = cursor.y - p.height / 2;
  // sans aimant : au quart de case, pour que les sols peints restent alignés
  return snap ? { x: Math.round(x), y: Math.round(y) } : { x: Math.round(x * TERRAIN_SUBDIV) / TERRAIN_SUBDIV, y: Math.round(y * TERRAIN_SUBDIV) / TERRAIN_SUBDIV };
}

/**
 * Pose un prefab (déjà tourné) sur un niveau, coin haut-gauche en `origin`.
 * À appeler dans une modification du store (brouillon Immer). Chaque élément
 * reçoit un nouvel identifiant ; retourne ces identifiants.
 */
export function placePrefab(
  level: Draft<Level> | Level,
  mapW: number,
  mapH: number,
  p: Prefab,
  origin: Vec2,
  layerFor: (kind: LayerKind) => string,
): PlacedRefs {
  const out: PlacedRefs = { objects: [], walls: [], lights: [], notes: [], labels: [], cliffs: [], paths: [] };
  const mv = (q: Vec2): Vec2 => ({ x: r2(q.x + origin.x), y: r2(q.y + origin.y) });
  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

  // sols d'abord : même mélange que le pinceau
  const S = TERRAIN_SUBDIV;
  const ox = Math.round(origin.x * S);
  const oy = Math.round(origin.y * S);
  const mw = mapW * S;
  const mh = mapH * S;
  const pw = p.width * S;
  for (const t of p.terrain) {
    const w = decodeWeights(t.weights);
    const erase = t.textureId === level.terrain.baseTextureId;
    let target: TerrainLayer | undefined;
    if (!erase) {
      target = level.terrain.layers.find((l) => l.textureId === t.textureId);
      if (!target) {
        level.terrain.layers.push({ textureId: t.textureId, chunks: {} });
        target = level.terrain.layers[level.terrain.layers.length - 1];
      }
    }
    for (let i = 0; i < w.length; i++) {
      const v = w[i];
      if (!v) continue;
      const sx = ox + (i % pw);
      const sy = oy + Math.floor(i / pw);
      if (sx < 0 || sy < 0 || sx >= mw || sy >= mh) continue;
      const a = v / 255;
      for (const layer of level.terrain.layers) {
        const cur = getWeight(layer, sx, sy);
        const next = Math.round(layer === target ? cur + (255 - cur) * a : cur * (1 - a));
        if (next !== cur) setWeight(layer, sx, sy, next);
      }
    }
  }

  const wallIds = new Map<string, string>();
  for (const w of p.walls) {
    const { layer, ...rest } = clone(w);
    const id = uid('w');
    wallIds.set(w.id, id);
    level.walls.push({ ...rest, id, layerId: layerFor(layer), points: w.points.map(mv) });
    out.walls.push(id);
  }
  for (const o of p.openings) {
    const wallId = wallIds.get(o.wallId);
    if (wallId) level.openings.push({ ...clone(o), id: uid('o'), wallId });
  }
  for (const o of p.cliffs) {
    const { layer, ...rest } = clone(o);
    const id = uid('cl');
    level.cliffs.push({ ...rest, id, layerId: layerFor(layer), points: o.points.map(mv) });
    out.cliffs.push(id);
  }
  for (const o of p.paths) {
    const { layer, ...rest } = clone(o);
    const id = uid('pa');
    level.paths.push({ ...rest, id, layerId: layerFor(layer), points: o.points.map(mv) });
    out.paths.push(id);
  }
  const anchorIds = new Map<string, string>();
  for (const o of p.objects) {
    const { layer, ...rest } = clone(o);
    const id = uid('ob');
    anchorIds.set(`object:${o.id}`, id);
    level.objects.push({ ...rest, id, layerId: layerFor(layer), position: mv(o.position) });
    out.objects.push(id);
  }
  for (const o of p.lights) {
    const { layer, ...rest } = clone(o);
    const id = uid('li');
    level.lights.push({ ...rest, id, layerId: layerFor(layer), position: mv(o.position) });
    out.lights.push(id);
  }
  for (const o of p.labels) {
    const { layer, ...rest } = clone(o);
    const id = uid('tx');
    anchorIds.set(`label:${o.id}`, id);
    level.labels.push({ ...rest, id, layerId: layerFor(layer), position: mv(o.position) });
    out.labels.push(id);
  }
  for (const o of p.notes) {
    const { layer, anchor, ...rest } = clone(o);
    const id = uid('n');
    const anchorId = anchor && anchorIds.get(`${anchor.kind}:${anchor.id}`);
    level.notes.push({ ...rest, ...(anchor && anchorId ? { anchor: { kind: anchor.kind, id: anchorId } } : {}), id, layerId: layerFor(layer), position: mv(o.position) });
    out.notes.push(id);
  }
  return out;
}

/** Nombre d'éléments d'un prefab (affiché dans la bibliothèque) */
export function prefabCount(p: Prefab): number {
  return p.walls.length + p.objects.length + p.lights.length + p.notes.length + p.labels.length + p.cliffs.length + p.paths.length;
}

// ─── Fichier d'échange ──────────────────────────────────────────────────

/** Image importée utilisée par un prefab, embarquée dans le fichier */
export interface PrefabFileAsset {
  id: string;
  name: string;
  tags: string[];
  footprint: { w: number; h: number };
  /** data: URL */
  data: string;
}

export interface PrefabFile {
  format: typeof PREFAB_FORMAT;
  version: number;
  prefabs: Prefab[];
  assets: PrefabFileAsset[];
}

const CATS = Object.keys(PREFAB_CATEGORY_LABELS) as PrefabCategory[];

/** Vérifie et complète un prefab lu dans un fichier */
export function normalizePrefab(raw: unknown): Prefab {
  if (!raw || typeof raw !== 'object') throw new Error('Prefab illisible.');
  const p = raw as Partial<Prefab>;
  if (typeof p.width !== 'number' || typeof p.height !== 'number' || p.width < 1 || p.height < 1) throw new Error('Prefab illisible : emprise manquante.');
  if ((p.version ?? 0) > PREFAB_VERSION) throw new Error("Ce prefab vient d'une version plus récente de l'éditeur.");
  const arr = <T>(v: T[] | undefined) => (Array.isArray(v) ? v : []);
  return {
    version: PREFAB_VERSION,
    id: typeof p.id === 'string' ? p.id : uid('pf'),
    name: typeof p.name === 'string' && p.name.trim() ? p.name : 'Prefab',
    category: CATS.includes(p.category as PrefabCategory) ? (p.category as PrefabCategory) : 'divers',
    tags: arr(p.tags).filter((t): t is string => typeof t === 'string'),
    width: Math.round(p.width),
    height: Math.round(p.height),
    walls: arr(p.walls),
    openings: arr(p.openings),
    objects: arr(p.objects),
    lights: arr(p.lights),
    notes: arr(p.notes).map((n) => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { layerId: _unused, ...rest } = normalizeNote({ ...n, layerId: '' });
      return { ...rest, layer: n.layer };
    }),
    labels: arr(p.labels),
    cliffs: arr(p.cliffs),
    paths: arr(p.paths),
    terrain: arr(p.terrain).filter((t) => t && typeof t.textureId === 'string' && typeof t.weights === 'string'),
    createdAt: typeof p.createdAt === 'number' ? p.createdAt : Date.now(),
  };
}

export function parsePrefabFile(text: string): { prefabs: Prefab[]; assets: PrefabFileAsset[] } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("Ce fichier n'est pas un fichier de prefabs.");
  }
  const f = raw as Partial<PrefabFile>;
  if (!f || f.format !== PREFAB_FORMAT || !Array.isArray(f.prefabs)) throw new Error("Ce fichier n'est pas un fichier de prefabs.");
  return { prefabs: f.prefabs.map(normalizePrefab), assets: Array.isArray(f.assets) ? f.assets : [] };
}

export function buildPrefabFile(prefabs: Prefab[], assets: PrefabFileAsset[]): PrefabFile {
  return { format: PREFAB_FORMAT, version: PREFAB_VERSION, prefabs: prefabs.map((p) => ({ ...p, builtin: undefined })), assets };
}

/** Assets utilisés par des prefabs */
export function prefabAssetIds(prefabs: Prefab[]): Set<string> {
  const ids = new Set<string>();
  for (const p of prefabs) for (const o of p.objects) ids.add(o.assetId);
  return ids;
}
