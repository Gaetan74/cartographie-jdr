import { describe, expect, it } from 'vitest';
import { createDoc, normalizeDoc } from '../src/model/doc';
import { distanceToCliff, smoothPath } from '../src/render/cliffDecor';
import type { Cliff } from '../src/model/types';

describe('falaises', () => {
  it('une ancienne carte sans falaises reçoit une liste vide', () => {
    const doc = createDoc();
    const old = JSON.parse(JSON.stringify(doc));
    delete old.levels[0].cliffs;
    expect(normalizeDoc(old).levels[0].cliffs).toEqual([]);
  });

  it('le lissage garde les extrémités d’un tracé ouvert', () => {
    const pts = [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }];
    const s = smoothPath(pts, false, 2);
    expect(s[0]).toEqual(pts[0]);
    expect(s[s.length - 1]).toEqual(pts[2]);
    expect(s.length).toBeGreaterThan(pts.length);
  });

  it('la distance au tracé sert à la sélection', () => {
    const c: Cliff = { id: 'c', layerId: 'L', points: [{ x: 0, y: 0 }, { x: 4, y: 0 }], closed: false, height: 0.6, flip: false, style: 'earth' };
    expect(distanceToCliff(c, { x: 2, y: 0.3 })).toBeCloseTo(0.3);
    expect(distanceToCliff(c, { x: 6, y: 0 })).toBeCloseTo(2);
  });
});
