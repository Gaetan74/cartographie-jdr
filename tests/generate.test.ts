import { describe, expect, it } from 'vitest';
import { generateMap, type GenOptions } from '../src/gen';
import { traceContours } from '../src/gen/common';
import { wallSegments } from '../src/model/geometry';
import { getAsset } from '../src/state/assets';
import type { MapDoc } from '../src/model/types';

/** Retire les identifiants (aléatoires) pour comparer deux cartes */
function shape(doc: MapDoc) {
  const lv = doc.levels[0];
  return {
    name: doc.name,
    w: doc.width,
    walls: lv.walls.map((w) => [w.points, w.closed, w.style]),
    openings: lv.openings.map((o) => [lv.walls.findIndex((w) => w.id === o.wallId), o.segment, o.offset, o.kind]),
    objects: lv.objects.map((o) => [o.assetId, o.position, o.rotation]),
    paths: lv.paths.map((p) => [p.kind, p.points]),
    labels: lv.labels.map((l) => [l.text, l.position]),
    terrain: lv.terrain,
  };
}

const KINDS: GenOptions['kind'][] = ['dungeon', 'cave', 'village', 'region'];

describe('génération procédurale', () => {
  it('trace le contour d\'une zone de cases', () => {
    // un L : 3 cases en haut, 1 en dessous à gauche
    const cells = new Set(['0,0', '1,0', '2,0', '0,1']);
    const loops = traceContours((x, y) => cells.has(`${x},${y}`), 3, 2);
    expect(loops).toHaveLength(1);
    expect(loops[0]).toHaveLength(6);
  });

  for (const kind of KINDS) {
    it(`${kind} : même graine = même carte, autre graine = autre carte`, () => {
      const a = generateMap({ kind, seed: 'brume-42', size: 'small', density: 1 });
      const b = generateMap({ kind, seed: 'brume-42', size: 'small', density: 1 });
      const c = generateMap({ kind, seed: 'givre-7', size: 'small', density: 1 });
      expect(shape(a)).toEqual(shape(b));
      expect(shape(a)).not.toEqual(shape(c));
    });

    it(`${kind} : n'utilise que des éléments éditables valides`, () => {
      for (const seed of ['a', 'b', 'c', 'd']) {
        const doc = generateMap({ kind, seed, size: 'medium', density: 1.2 });
        const lv = doc.levels[0];
        const layerIds = new Set(lv.layers.map((l) => l.id));
        for (const o of lv.objects) {
          expect(getAsset(o.assetId), o.assetId).toBeTruthy();
          expect(layerIds.has(o.layerId)).toBe(true);
          expect(o.position.x).toBeGreaterThanOrEqual(-0.5);
          expect(o.position.y).toBeGreaterThanOrEqual(-0.5);
          expect(o.position.x).toBeLessThanOrEqual(doc.width + 0.5);
          expect(o.position.y).toBeLessThanOrEqual(doc.height + 0.5);
        }
        for (const op of lv.openings) {
          const wall = lv.walls.find((w) => w.id === op.wallId);
          expect(wall).toBeTruthy();
          const [a, b] = wallSegments(wall!)[op.segment];
          const len = Math.hypot(b.x - a.x, b.y - a.y);
          expect(op.offset - op.width / 2).toBeGreaterThanOrEqual(-1e-6);
          expect(op.offset + op.width / 2).toBeLessThanOrEqual(len + 1e-6);
        }
        for (const l of [...lv.walls, ...lv.paths, ...lv.labels, ...lv.notes]) expect(layerIds.has(l.layerId)).toBe(true);
        // le JSON fait l'aller-retour (sauvegarde)
        expect(JSON.parse(JSON.stringify(doc))).toEqual(doc);
      }
    });
  }

  it('donjon : salles fermées par des murs, portes, torches, notes MJ', () => {
    const doc = generateMap({ kind: 'dungeon', seed: 'crypte', size: 'medium', density: 1 });
    const lv = doc.levels[0];
    expect(lv.walls.filter((w) => w.closed).length).toBeGreaterThanOrEqual(1);
    expect(lv.openings.filter((o) => o.kind === 'door' || o.kind === 'secret').length).toBeGreaterThanOrEqual(3);
    expect(lv.objects.some((o) => o.assetId === 'torche')).toBe(true);
    expect(lv.objects.some((o) => o.assetId === 'escalier')).toBe(true);
    expect(lv.notes.length).toBeGreaterThanOrEqual(4);
    expect(lv.terrain.baseTextureId).toBe('cave');
  });

  it('densité : plus de salles et d\'objets quand on monte le curseur', () => {
    const low = generateMap({ kind: 'dungeon', seed: 'x', size: 'large', density: 0.5 });
    const high = generateMap({ kind: 'dungeon', seed: 'x', size: 'large', density: 1.5 });
    expect(high.levels[0].notes.length).toBeGreaterThan(low.levels[0].notes.length);
    const vlow = generateMap({ kind: 'village', seed: 'x', size: 'large', density: 0.5 });
    const vhigh = generateMap({ kind: 'village', seed: 'x', size: 'large', density: 1.5 });
    expect(vhigh.levels[0].objects.length).toBeGreaterThan(vlow.levels[0].objects.length);
  });

  it('village : maisons fermées, porte côté route, taverne', () => {
    const doc = generateMap({ kind: 'village', seed: 'saule', size: 'medium', density: 1, river: true });
    const lv = doc.levels[0];
    const houses = lv.walls.filter((w) => w.closed);
    expect(houses.length).toBeGreaterThanOrEqual(5);
    for (const h of houses) expect(lv.openings.filter((o) => o.wallId === h.id && o.kind === 'door')).toHaveLength(1);
    expect(lv.notes.some((n) => n.title.includes('Taverne') && n.number !== undefined && n.text.length > 0)).toBe(true);
    expect(lv.objects.some((o) => o.assetId === 'pont-bois')).toBe(true);
    expect(lv.terrain.layers.some((l) => l.textureId === 'water')).toBe(true);
    // pas deux maisons qui se chevauchent
    const boxes = houses.map((w) => ({ x0: w.points[0].x, y0: w.points[0].y, x1: w.points[2].x, y1: w.points[2].y }));
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        expect(a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0).toBe(false);
      }
  });

  it('région : mer, rivières, routes, villes nommées, habillage', () => {
    const doc = generateMap({ kind: 'region', seed: 'eldoria', size: 'medium', density: 1, shape: 'continent' });
    const lv = doc.levels[0];
    expect(doc.grid.unit).toBe('km');
    expect(doc.decor?.frame).toBe('ornate');
    expect(lv.terrain.layers.some((l) => l.textureId === 'ocean')).toBe(true);
    expect(lv.paths.some((p) => p.kind === 'river')).toBe(true);
    expect(lv.paths.some((p) => p.kind === 'royal' || p.kind === 'road')).toBe(true);
    expect(lv.objects.some((o) => o.assetId === 'r-chateau')).toBe(true);
    expect(lv.labels.some((l) => l.style === 'realm')).toBe(true);
    expect(lv.labels.filter((l) => l.style === 'place').length).toBeGreaterThanOrEqual(4);
    // semis trié du haut vers le bas
    const trees = lv.objects.filter((o) => o.assetId.startsWith('r-feuillu') || o.assetId.startsWith('r-sapin'));
    expect(trees.map((o) => o.position.y)).toEqual([...trees.map((o) => o.position.y)].sort((a, b) => a - b));
  });

  it('région intérieure : pas de mer, des lacs possibles', () => {
    const doc = generateMap({ kind: 'region', seed: 'plaine', size: 'small', density: 1, shape: 'inland' });
    expect(doc.levels[0].terrain.layers.some((l) => l.textureId === 'ocean')).toBe(false);
  });
});
