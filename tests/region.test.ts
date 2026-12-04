import { describe, expect, it } from 'vitest';
import { createDoc, normalizeDoc } from '../src/model/doc';
import { bridgeSpots, distanceToPath } from '../src/render/pathDecor';
import { niceDistance } from '../src/render/mapDecor';
import type { MapPath } from '../src/model/types';

describe('carte de région', () => {
  it('ajoute le calque Textes aux cartes plus anciennes', () => {
    const doc = createDoc();
    const old = JSON.parse(JSON.stringify(doc));
    old.levels[0].layers = old.levels[0].layers.filter((l: { kind: string }) => l.kind !== 'labels');
    delete old.levels[0].labels;
    delete old.levels[0].paths;
    const n = normalizeDoc(old);
    const kinds = n.levels[0].layers.map((l) => l.kind);
    expect(kinds).toContain('labels');
    // juste sous les notes MJ
    expect(kinds.indexOf('labels')).toBe(kinds.indexOf('notes') - 1);
    expect(n.levels[0].labels).toEqual([]);
    expect(n.levels[0].paths).toEqual([]);
  });

  it('mesure la distance à un tracé', () => {
    const p: MapPath = { id: 'p', layerId: 'L', kind: 'road', width: 0.5, points: [{ x: 0, y: 0 }, { x: 10, y: 0 }] };
    expect(distanceToPath(p, { x: 5, y: 2 })).toBeCloseTo(2, 5);
    expect(distanceToPath(p, { x: 12, y: 0 })).toBeCloseTo(2, 5);
  });

  it('pose un pont à chaque croisement route / rivière', () => {
    const river: MapPath = { id: 'r', layerId: 'L', kind: 'river', width: 1, points: [{ x: 5, y: -5 }, { x: 5, y: 5 }] };
    const road: MapPath = { id: 'a', layerId: 'L', kind: 'road', width: 0.5, points: [{ x: 0, y: 0 }, { x: 10, y: 0 }] };
    const border: MapPath = { id: 'b', layerId: 'L', kind: 'border', width: 0.5, points: [{ x: 0, y: 1 }, { x: 10, y: 1 }] };
    const spots = bridgeSpots([river, road, border]);
    expect(spots).toHaveLength(1);
    expect(spots[0].at.x).toBeCloseTo(5, 1);
    expect(spots[0].at.y).toBeCloseTo(0, 1);
    expect(spots[0].wood).toBe(false);
    expect(bridgeSpots([road, border])).toHaveLength(0);
  });

  it("choisit une longueur d'échelle ronde", () => {
    expect(niceDistance(37)).toBe(25);
    expect(niceDistance(60)).toBe(50);
    expect(niceDistance(9)).toBe(5);
    expect(niceDistance(1200)).toBe(1000);
  });
});
