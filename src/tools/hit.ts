import { dist, distanceToWall, openingGeometry } from '../model/geometry';
import type { AssetDef, Layer, Level, PlacedObject, Vec2 } from '../model/types';
import type { SelectionRef } from '../state/store';
import { distanceToCliff } from '../render/cliffDecor';
import { distanceToPath } from '../render/pathDecor';
import { pointInLabel } from '../render/labelDecor';
import { roofAt } from '../model/roofs';
import { trapAt } from '../model/traps';

/** Le point est-il dans l'empreinte (tournée) de l'objet ? */
export function pointInObject(o: PlacedObject, asset: AssetDef | undefined, p: Vec2): boolean {
  const w = (asset?.footprint.w ?? 1) * o.scale;
  const h = (asset?.footprint.h ?? 1) * o.scale;
  const a = (-o.rotation * Math.PI) / 180;
  const dx = p.x - o.position.x;
  const dy = p.y - o.position.y;
  const lx = dx * Math.cos(a) - dy * Math.sin(a);
  const ly = dx * Math.sin(a) + dy * Math.cos(a);
  return Math.abs(lx) <= w / 2 && Math.abs(ly) <= h / 2;
}

const usable = (layers: Layer[], id: string, mode: 'gm' | 'player') => {
  const l = layers.find((x) => x.id === id);
  return !!l && l.visible && !l.locked && (mode === 'gm' || l.playerVisible);
};

/**
 * Élément sous le curseur, du plus haut au plus bas.
 * Les calques cachés ou verrouillés sont ignorés.
 */
export function hitTest(
  level: Level,
  p: Vec2,
  getAsset: (id: string) => AssetDef | undefined,
  mode: 'gm' | 'player',
  tolerance = 0.3,
  /** Toits affichés : ils couvrent ce qui est dessous */
  roofs = false,
): SelectionRef | null {
  const ok = (layerId: string) => usable(level.layers, layerId, mode);
  for (let i = level.notes.length - 1; i >= 0; i--) {
    const n = level.notes[i];
    if (ok(n.layerId) && dist(n.position, p) <= Math.max(0.32, tolerance)) return { kind: 'note', id: n.id };
  }
  for (let i = level.labels.length - 1; i >= 0; i--) {
    const l = level.labels[i];
    if (ok(l.layerId) && pointInLabel(l, p)) return { kind: 'label', id: l.id };
  }
  for (let i = level.lights.length - 1; i >= 0; i--) {
    const l = level.lights[i];
    if (ok(l.layerId) && dist(l.position, p) <= Math.max(0.3, tolerance)) return { kind: 'light', id: l.id };
  }
  if (roofs) {
    const r = roofAt(level.roofs, p, (x) => ok(x.layerId));
    if (r) return { kind: 'roof', id: r.id };
  }
  for (const o of level.openings) {
    const wall = level.walls.find((w) => w.id === o.wallId);
    if (!wall || !ok(wall.layerId)) continue;
    if (mode === 'player' && o.kind === 'secret') continue;
    const g = openingGeometry(wall, o);
    if (g && dist(g.center, p) <= Math.max(o.width / 2, tolerance)) return { kind: 'opening', id: o.id };
  }
  // objets : calques du haut d'abord, puis ordre d'empilement
  const layerOrder = level.layers.map((l) => l.id);
  const objects = level.objects
    .map((o, i) => ({ o, i, li: layerOrder.indexOf(o.layerId) }))
    .sort((a, b) => b.li - a.li || b.i - a.i);
  const wallHit = level.walls.find((w) => ok(w.layerId) && distanceToWall(w, p) <= Math.max(w.thickness / 2 + 0.05, tolerance * 0.6));
  const wallLayerIdx = wallHit ? layerOrder.indexOf(wallHit.layerId) : -1;
  for (const { o, li } of objects) {
    if (!ok(o.layerId) || (mode === 'player' && o.hidden)) continue;
    if (wallHit && wallLayerIdx > li) break;
    if (pointInObject(o, getAsset(o.assetId), p)) return { kind: 'object', id: o.id };
  }
  if (wallHit) return { kind: 'wall', id: wallHit.id };
  for (let i = level.cliffs.length - 1; i >= 0; i--) {
    const c = level.cliffs[i];
    if (ok(c.layerId) && distanceToCliff(c, p) <= Math.max(c.height * 0.6, tolerance)) return { kind: 'cliff', id: c.id };
  }
  for (let i = level.paths.length - 1; i >= 0; i--) {
    const c = level.paths[i];
    if (ok(c.layerId) && distanceToPath(c, p) <= Math.max(c.width * 0.6, tolerance)) return { kind: 'path', id: c.id };
  }
  // pièges : zones au sol, sous tout le reste
  const trap = trapAt((level.traps ?? []).filter((t) => ok(t.layerId)), p);
  if (trap) return { kind: 'trap', id: trap.id };
  return null;
}

/** Éléments entièrement dans un rectangle (sélection au lasso) */
export function itemsInRect(level: Level, a: Vec2, b: Vec2, mode: 'gm' | 'player', roofs = false): SelectionRef[] {
  const x0 = Math.min(a.x, b.x);
  const x1 = Math.max(a.x, b.x);
  const y0 = Math.min(a.y, b.y);
  const y1 = Math.max(a.y, b.y);
  const inside = (p: Vec2) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;
  const ok = (layerId: string) => usable(level.layers, layerId, mode);
  const out: SelectionRef[] = [];
  for (const o of level.objects) if (ok(o.layerId) && !(mode === 'player' && o.hidden) && inside(o.position)) out.push({ kind: 'object', id: o.id });
  for (const w of level.walls) if (ok(w.layerId) && w.points.every(inside)) out.push({ kind: 'wall', id: w.id });
  for (const c of level.cliffs) if (ok(c.layerId) && c.points.every(inside)) out.push({ kind: 'cliff', id: c.id });
  for (const c of level.paths) if (ok(c.layerId) && c.points.every(inside)) out.push({ kind: 'path', id: c.id });
  for (const l of level.labels) if (ok(l.layerId) && inside(l.position)) out.push({ kind: 'label', id: l.id });
  for (const l of level.lights) if (ok(l.layerId) && inside(l.position)) out.push({ kind: 'light', id: l.id });
  for (const n of level.notes) if (ok(n.layerId) && inside(n.position)) out.push({ kind: 'note', id: n.id });
  for (const t of level.traps ?? []) if (ok(t.layerId) && inside({ x: t.x, y: t.y }) && inside({ x: t.x + t.w, y: t.y + t.h })) out.push({ kind: 'trap', id: t.id });
  if (roofs) for (const r of level.roofs) if (ok(r.layerId) && r.points.length && r.points.every(inside)) out.push({ kind: 'roof', id: r.id });
  return out;
}
