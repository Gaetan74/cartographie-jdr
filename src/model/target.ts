// Table virtuelle visée par une carte, et limite de taille d'Eryndral.
//
// Une carte « Eryndral » fait au plus 60 × 60 cases : la carte elle-même est
// bornée (création, génération, cartes de détail), donc tous ses exports,
// tables virtuelles comprises, le sont aussi. Une carte plus grande (ancienne
// carte, fichier importé) peut être recadrée sur une zone de 60 × 60 cases.

import type { Draft } from 'immer';
import { getWeight, setWeight } from './terrain';
import { TERRAIN_SUBDIV, type Level, type MapDoc, type MapTarget, type TerrainLayer, type Vec2 } from './types';

/** Côté maximal d'une carte Eryndral, en cases */
export const ERYNDRAL_MAX_CELLS = 60;
/** Côté maximal d'une carte pour les autres tables virtuelles */
export const MAP_MAX_CELLS = 200;
export const MAP_MIN_CELLS = 4;

export const TARGET_CHOICES: { id: MapTarget; name: string; hint: string }[] = [
  { id: 'eryndral', name: 'Eryndral', hint: `${ERYNDRAL_MAX_CELLS} × ${ERYNDRAL_MAX_CELLS} cases au plus, tous les exports compris.` },
  { id: 'other', name: 'Autre (Foundry, Roll20…)', hint: `Jusqu'à ${MAP_MAX_CELLS} × ${MAP_MAX_CELLS} cases.` },
];

/** Cible d'une carte (les cartes d'avant ce réglage visent « autre ») */
export function targetOf(doc: Pick<MapDoc, 'target'>): MapTarget {
  return doc.target === 'eryndral' ? 'eryndral' : 'other';
}

export function maxCells(target: MapTarget | undefined): number {
  return target === 'eryndral' ? ERYNDRAL_MAX_CELLS : MAP_MAX_CELLS;
}

/** La carte respecte-t-elle la taille maximale de sa cible ? */
export function fitsTarget(doc: Pick<MapDoc, 'width' | 'height' | 'target'>, target: MapTarget = targetOf(doc)): boolean {
  const m = maxCells(target);
  return doc.width <= m && doc.height <= m;
}

/** Ramène une taille (en cases) dans les bornes de la cible */
export function clampSize(width: number, height: number, target: MapTarget | undefined): [number, number] {
  const m = maxCells(target);
  const c = (v: number) => Math.max(MAP_MIN_CELLS, Math.min(m, Math.round(v)));
  return [c(width), c(height)];
}

export interface CellArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Zone de recadrage par défaut : centrée, au plus 60 × 60 cases. En
 * hexagones, on garde le coin haut-gauche (un décalage casserait l'alignement
 * des hexagones).
 */
export function defaultCropArea(doc: Pick<MapDoc, 'width' | 'height' | 'grid'>, max = ERYNDRAL_MAX_CELLS): CellArea {
  const width = Math.min(doc.width, max);
  const height = Math.min(doc.height, max);
  if (doc.grid.type === 'hex') return { x: 0, y: 0, width, height };
  return { x: Math.floor((doc.width - width) / 2), y: Math.floor((doc.height - height) / 2), width, height };
}

/** Garde la zone dans la carte, en cases entières, au plus `max` de côté */
export function clampArea(doc: Pick<MapDoc, 'width' | 'height' | 'grid'>, a: CellArea, max = ERYNDRAL_MAX_CELLS): CellArea {
  const width = Math.max(1, Math.min(max, doc.width, Math.round(a.width) || 1));
  const height = Math.max(1, Math.min(max, doc.height, Math.round(a.height) || 1));
  if (doc.grid.type === 'hex') return { x: 0, y: 0, width, height };
  const x = Math.max(0, Math.min(doc.width - width, Math.round(a.x) || 0));
  const y = Math.max(0, Math.min(doc.height - height, Math.round(a.y) || 0));
  return { x, y, width, height };
}

const r3 = (v: number) => Math.round(v * 1000) / 1000 || 0;

/**
 * Recadre un niveau sur une zone (en cases) : tout est décalé pour que le
 * coin de la zone devienne (0, 0). Ce qui est entièrement hors de la zone
 * disparaît ; un mur, un chemin ou un toit qui la traverse est gardé tel quel
 * (sa partie hors carte n'apparaît pas sur l'image). À appeler dans une
 * modification du store (brouillon Immer) ou sur un objet modifiable.
 */
export function cropLevel(level: Draft<Level> | Level, mapW: number, mapH: number, a: CellArea) {
  const inside = (p: Vec2, m = 0) => p.x >= a.x - m && p.y >= a.y - m && p.x <= a.x + a.width + m && p.y <= a.y + a.height + m;
  const anyInside = (pts: Vec2[], m = 0) => pts.some((p) => inside(p, m));
  const mv = (p: Vec2): Vec2 => ({ x: r3(p.x - a.x), y: r3(p.y - a.y) });

  // sols : copie des sous-cases de la zone
  const S = TERRAIN_SUBDIV;
  const layers: TerrainLayer[] = [];
  for (const layer of level.terrain.layers) {
    const out: TerrainLayer = { textureId: layer.textureId, chunks: {} };
    let any = false;
    for (let y = 0; y < a.height * S; y++) {
      const sy = a.y * S + y;
      if (sy < 0 || sy >= mapH * S) continue;
      for (let x = 0; x < a.width * S; x++) {
        const sx = a.x * S + x;
        if (sx < 0 || sx >= mapW * S) continue;
        const v = getWeight(layer as TerrainLayer, sx, sy);
        if (v) {
          setWeight(out, x, y, v);
          any = true;
        }
      }
    }
    if (any) layers.push(out);
  }
  level.terrain.layers = layers;

  const walls = level.walls.filter((w) => anyInside(w.points, 0.5));
  const wallIds = new Set(walls.map((w) => w.id));
  level.walls = walls.map((w) => ({ ...w, points: w.points.map(mv) }));
  level.openings = level.openings.filter((o) => wallIds.has(o.wallId));
  level.cliffs = level.cliffs.filter((c) => anyInside(c.points, 0.5)).map((c) => ({ ...c, points: c.points.map(mv) }));
  level.paths = level.paths.filter((c) => anyInside(c.points, 0.5)).map((c) => ({ ...c, points: c.points.map(mv) }));
  level.roofs = level.roofs.filter((r) => anyInside(r.points)).map((r) => ({ ...r, points: r.points.map(mv) }));
  level.objects = level.objects.filter((o) => inside(o.position, 0.5)).map((o) => ({ ...o, position: mv(o.position) }));
  level.lights = level.lights.filter((o) => inside(o.position)).map((o) => ({ ...o, position: mv(o.position) }));
  level.labels = level.labels.filter((o) => inside(o.position)).map((o) => ({ ...o, position: mv(o.position) }));
  const kept = new Set([...level.objects.map((o) => `object:${o.id}`), ...level.labels.map((o) => `label:${o.id}`)]);
  level.notes = level.notes
    .filter((n) => inside(n.position))
    .map((n) => {
      const { anchor, ...rest } = n;
      return { ...rest, ...(anchor && kept.has(`${anchor.kind}:${anchor.id}`) ? { anchor } : {}), position: mv(n.position) };
    });
}

/** Recadre toute la carte (tous les niveaux) sur une zone */
export function cropDoc(doc: Draft<MapDoc> | MapDoc, area: CellArea) {
  const a = clampArea(doc, area, Math.max(doc.width, doc.height));
  for (const level of doc.levels) cropLevel(level, doc.width, doc.height, a);
  doc.width = a.width;
  doc.height = a.height;
}
