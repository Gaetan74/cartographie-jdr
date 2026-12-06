// Niveaux d'un même bâtiment ou d'un même donjon (cave, rez-de-chaussée,
// étages) et escaliers qui les relient. Module pur, testé tel quel.
//
// Tous les niveaux d'une carte ont la même taille et la même grille : un
// escalier relie deux niveaux au même endroit de la carte. Les niveaux sont
// rangés du plus bas (cave) au plus haut (grenier) dans `doc.levels`.

import { createLevel, uid } from './doc';
import { paintTerrainPolygon } from './terrain';
import type { AssetDef, Level, MapDoc, Opening, PlacedObject, StairLink, Vec2, Wall } from './types';

type GetAsset = (id: string) => AssetDef | undefined;

/** Étage d'un niveau (absent = rez-de-chaussée) */
export const floorOf = (lv: Pick<Level, 'floor'>): number => (typeof lv.floor === 'number' && Number.isFinite(lv.floor) ? Math.round(lv.floor) : 0);

/** Nom proposé pour un étage */
export function floorName(floor: number): string {
  if (floor === 0) return 'Rez-de-chaussée';
  if (floor === 1) return '1er étage';
  if (floor > 1) return `${floor}e étage`;
  if (floor === -1) return 'Cave';
  return `Sous-sol ${-floor}`;
}

/** Libellé court : « RdC », « +1 », « −1 » */
export function floorBadge(floor: number): string {
  if (floor === 0) return 'RdC';
  return floor > 0 ? `+${floor}` : `−${-floor}`;
}

/** Range les niveaux du plus bas au plus haut (tri stable) */
export function sortLevels<T extends Pick<Level, 'floor'>>(levels: T[]): T[] {
  return levels
    .map((lv, i) => ({ lv, i }))
    .sort((a, b) => floorOf(a.lv) - floorOf(b.lv) || a.i - b.i)
    .map((x) => x.lv);
}

/**
 * Cartes lues dans un fichier : un étage pour chaque niveau. Les cartes
 * d'avant les étages n'avaient qu'un niveau (rez-de-chaussée) ; si plusieurs
 * niveaux n'ont pas d'étage, on les numérote dans l'ordre (0, 1, 2…).
 */
export function normalizeFloors(levels: Level[]): Level[] {
  const missing = levels.every((lv) => typeof lv.floor !== 'number');
  const out = levels.map((lv, i) => ({ ...lv, floor: missing ? i : floorOf(lv) }));
  return sortLevels(out);
}

/** Index du niveau juste au-dessus (dir 1) ou au-dessous (dir -1), ou -1 */
export function neighbourIndex(doc: Pick<MapDoc, 'levels'>, index: number, dir: 1 | -1): number {
  const j = index + dir;
  return j >= 0 && j < doc.levels.length ? j : -1;
}

export const levelIndexOf = (doc: Pick<MapDoc, 'levels'>, levelId: string) => doc.levels.findIndex((l) => l.id === levelId);

// ─── Escaliers ─────────────────────────────────────────────────────────

export interface StairKind {
  /** Sens naturel : un escalier monte, une trappe descend */
  prefer: 1 | -1;
  /** Objet posé à l'arrivée quand on monte… */
  up: string;
  /** …et quand on descend */
  down: string;
}

/**
 * Objets qui mènent à un autre niveau, et ce qu'on pose à l'arrivée :
 * l'escalier qui monte arrive en haut sur un escalier qui descend, l'échelle
 * de la cave arrive sous une trappe, etc.
 */
export const STAIR_KINDS: Record<string, StairKind> = {
  escalier: { prefer: 1, up: 'escalier-descendant', down: 'escalier' },
  'escalier-descendant': { prefer: -1, up: 'escalier-descendant', down: 'escalier' },
  'escalier-colimacon': { prefer: 1, up: 'escalier-colimacon', down: 'escalier-colimacon' },
  echelle: { prefer: 1, up: 'trappe-ouverte', down: 'echelle' },
  trappe: { prefer: -1, up: 'trappe', down: 'echelle' },
  'trappe-ouverte': { prefer: -1, up: 'trappe-ouverte', down: 'echelle' },
};

export const isStairAsset = (assetId: string) => assetId in STAIR_KINDS;

/** Niveau vers lequel un nouvel escalier mène : dans son sens naturel s'il existe, sinon l'autre */
export function defaultStairTarget(doc: Pick<MapDoc, 'levels'>, index: number, assetId: string): number {
  const k = STAIR_KINDS[assetId];
  if (!k) return -1;
  const a = neighbourIndex(doc, index, k.prefer);
  return a >= 0 ? a : neighbourIndex(doc, index, k.prefer === 1 ? -1 : 1);
}

/** Cadre (non tourné pour 0°/180°, permuté pour 90°/270°) d'un objet, en cases */
export function objectBox(o: Pick<PlacedObject, 'position' | 'rotation' | 'scale' | 'assetId'>, getAsset: GetAsset) {
  const a = getAsset(o.assetId);
  const quarter = Math.round(o.rotation / 90) % 2 !== 0;
  const w = (a?.footprint.w ?? 1) * o.scale;
  const h = (a?.footprint.h ?? 1) * o.scale;
  return { x: o.position.x, y: o.position.y, w: quarter ? h : w, h: quarter ? w : h };
}

/** Escalier relié (utilisable dans ce mode) sous le point */
export function stairAt(level: Level, p: Vec2, getAsset: GetAsset, mode: 'gm' | 'player' = 'gm'): PlacedObject | null {
  const shown = (layerId: string) => {
    const l = level.layers.find((x) => x.id === layerId);
    return !!l && l.visible && (mode === 'gm' || l.playerVisible);
  };
  for (let i = level.objects.length - 1; i >= 0; i--) {
    const o = level.objects[i];
    if (!o.stairs || !shown(o.layerId) || (mode === 'player' && o.hidden)) continue;
    const b = objectBox(o, getAsset);
    if (Math.abs(p.x - b.x) <= b.w / 2 && Math.abs(p.y - b.y) <= b.h / 2) return o;
  }
  return null;
}

/** Où mène un escalier : niveau d'arrivée et point d'arrivée (l'escalier d'en face, ou le même endroit) */
export function stairDestination(doc: Pick<MapDoc, 'levels'>, from: PlacedObject): { levelIndex: number; position: Vec2; objectId?: string } | null {
  if (!from.stairs) return null;
  const levelIndex = levelIndexOf(doc, from.stairs.levelId);
  if (levelIndex < 0) return null;
  const twin = from.stairs.objectId ? doc.levels[levelIndex].objects.find((o) => o.id === from.stairs!.objectId) : undefined;
  return { levelIndex, position: twin ? { ...twin.position } : { ...from.position }, objectId: twin?.id };
}

/**
 * Relie l'escalier `objectId` du niveau `fromIndex` au niveau `toIndex`.
 * Sur le niveau d'arrivée, réutilise un escalier libre posé au même endroit
 * (à moins d'une case), sinon en pose un (escalier qui descend, trappe…).
 * Les deux escaliers se désignent l'un l'autre. Retourne l'id de l'escalier
 * d'arrivée. Le document doit être un brouillon Immer (ou un objet mutable).
 */
export function linkStairs(doc: MapDoc, fromIndex: number, objectId: string, toIndex: number): string | null {
  const from = doc.levels[fromIndex];
  const to = doc.levels[toIndex];
  if (!from || !to || fromIndex === toIndex) return null;
  const o = from.objects.find((x) => x.id === objectId);
  if (!o) return null;
  unlinkStairs(doc, fromIndex, objectId);
  const kind = STAIR_KINDS[o.assetId];
  const free = to.objects.find(
    (x) => !x.stairs && isStairAsset(x.assetId) && Math.hypot(x.position.x - o.position.x, x.position.y - o.position.y) < 1,
  );
  let twin = free;
  if (!twin) {
    const layer = to.layers.find((l) => l.kind === 'objects') ?? to.layers.find((l) => l.kind === 'floor');
    if (!layer) return null;
    const assetId = kind ? (toIndex > fromIndex ? kind.up : kind.down) : o.assetId;
    twin = {
      id: uid('ob'),
      layerId: layer.id,
      assetId,
      position: { ...o.position },
      rotation: o.rotation,
      scale: o.scale,
      mirror: o.mirror,
      blocksSight: false,
    };
    to.objects.push(twin);
    twin = to.objects[to.objects.length - 1];
  }
  o.stairs = { levelId: to.id, objectId: twin.id };
  twin.stairs = { levelId: from.id, objectId: o.id };
  return twin.id;
}

/** Défait le lien d'un escalier (et celui de son vis-à-vis) ; les objets restent */
export function unlinkStairs(doc: MapDoc, levelIndex: number, objectId: string) {
  const lv = doc.levels[levelIndex];
  const o = lv?.objects.find((x) => x.id === objectId);
  if (!o?.stairs) return;
  const link: StairLink = o.stairs;
  delete o.stairs;
  const other = doc.levels.find((l) => l.id === link.levelId);
  const twin = other?.objects.find((x) => x.id === link.objectId);
  if (twin?.stairs && twin.stairs.objectId === objectId) delete twin.stairs;
}

/** Après la suppression d'objets d'un niveau : les escaliers d'en face ne mènent plus nulle part */
export function forgetStairs(doc: MapDoc, levelId: string, removed: Set<string>) {
  for (const lv of doc.levels) {
    for (const o of lv.objects) {
      if (o.stairs?.levelId === levelId && o.stairs.objectId && removed.has(o.stairs.objectId)) delete o.stairs;
    }
  }
}

/** Escaliers reliés d'un niveau, avec leur destination (exports, liste du panneau) */
export function stairsOf(doc: Pick<MapDoc, 'levels'>, levelIndex: number) {
  const lv = doc.levels[levelIndex];
  const out: { object: PlacedObject; toIndex: number; twin?: PlacedObject }[] = [];
  for (const o of lv?.objects ?? []) {
    if (!o.stairs) continue;
    const toIndex = levelIndexOf(doc, o.stairs.levelId);
    if (toIndex < 0) continue;
    const twin = o.stairs.objectId ? doc.levels[toIndex].objects.find((x) => x.id === o.stairs!.objectId) : undefined;
    out.push({ object: o, toIndex, twin });
  }
  return out;
}

// ─── Ajouter, supprimer des niveaux ────────────────────────────────────

export interface NewLevelOptions {
  /** Reprendre les murs du niveau voisin (le même bâtiment, un étage plus haut ou plus bas) */
  copyWalls: boolean;
}

/** Fond proposé : vide autour d'un étage, roche autour d'une cave */
const BASE_UP = 'void';
const BASE_DOWN = 'cave';

/**
 * Ajoute un étage au-dessus du plus haut niveau (dir 1) ou un sous-sol
 * sous le plus bas (dir -1). Avec `copyWalls`, l'étage reprend les murs du
 * niveau voisin (et ses fenêtres, pour un étage), et le sol est peint à
 * l'intérieur des pièces fermées (plancher en haut, dalles en bas).
 * Retourne l'index du nouveau niveau. Le document doit être mutable.
 */
export function addLevel(doc: MapDoc, dir: 1 | -1, opts: NewLevelOptions): number {
  const levels = sortLevels(doc.levels);
  const ref = dir === 1 ? levels[levels.length - 1] : levels[0];
  const floor = floorOf(ref) + dir;
  const lv = createLevel(floorName(floor));
  lv.floor = floor;
  lv.terrain = { baseTextureId: dir === 1 ? BASE_UP : BASE_DOWN, layers: [] };
  lv.ambientLight = dir === 1 ? ref.ambientLight : Math.min(ref.ambientLight, 0.15);
  if (opts.copyWalls) copyWallsInto(doc, ref, lv, dir);
  doc.levels = dir === 1 ? [...levels, lv] : [lv, ...levels];
  return doc.levels.indexOf(lv);
}

function copyWallsInto(doc: MapDoc, from: Level, to: Level, dir: 1 | -1) {
  const wallLayer = to.layers.find((l) => l.kind === 'walls')!;
  const ids = new Map<string, string>();
  for (const w of from.walls) {
    const id = uid('w');
    ids.set(w.id, id);
    const copy: Wall = { ...JSON.parse(JSON.stringify(w)), id, layerId: wallLayer.id };
    // sous terre, des murs de pierre
    if (dir === -1 && copy.style === 'wood') copy.style = 'stone';
    to.walls.push(copy);
  }
  // un étage garde les fenêtres (pas les portes, qui donnent sur la rue)
  if (dir === 1) {
    for (const o of from.openings) {
      const wallId = ids.get(o.wallId);
      if (!wallId || o.kind !== 'window') continue;
      const copy: Opening = { ...o, id: uid('op'), wallId };
      to.openings.push(copy);
    }
  }
  // le sol des pièces fermées
  const texture = dir === 1 ? 'planks' : 'flagstone';
  for (const w of to.walls) {
    if (!w.closed || w.points.length < 3) continue;
    paintTerrainPolygon(to.terrain, doc.width, doc.height, texture, w.points);
  }
}

/** Les niveaux restants ; les escaliers qui menaient au niveau supprimé sont détachés */
export function removeLevel(doc: MapDoc, index: number): boolean {
  if (doc.levels.length <= 1 || index < 0 || index >= doc.levels.length) return false;
  const gone = doc.levels[index].id;
  doc.levels.splice(index, 1);
  for (const lv of doc.levels) for (const o of lv.objects) if (o.stairs?.levelId === gone) delete o.stairs;
  return true;
}
