import { describe, expect, it } from 'vitest';
import { createDoc, layerOfKind } from '../src/model/doc';
import type { AssetDef } from '../src/model/types';
import { hitTest, itemsInRect, pointInObject } from '../src/tools/hit';

const asset: AssetDef = { id: 'lit', name: 'Lit', category: 'mobilier', tags: [], url: '', footprint: { w: 1, h: 2 }, builtin: true };
const get = () => asset;

describe('sélection', () => {
  const doc = createDoc();
  const lv = doc.levels[0];
  const objects = layerOfKind(lv, 'objects');
  const walls = layerOfKind(lv, 'walls');
  lv.objects.push({ id: 'o1', layerId: objects.id, assetId: 'lit', position: { x: 5.5, y: 5 }, rotation: 90, scale: 1, mirror: false, blocksSight: false });
  lv.walls.push({ id: 'w1', layerId: walls.id, points: [{ x: 0, y: 10 }, { x: 10, y: 10 }], closed: false, style: 'stone', thickness: 0.25, blocksSight: true, blocksMovement: true });

  it("tient compte de la rotation de l'objet", () => {
    const o = lv.objects[0];
    expect(pointInObject(o, asset, { x: 6.4, y: 5 })).toBe(true); // tourné : 2 cases de large
    expect(pointInObject(o, asset, { x: 5.5, y: 5.8 })).toBe(false);
  });

  it('trouve objet, mur ou rien', () => {
    expect(hitTest(lv, { x: 5.5, y: 5 }, get, 'gm')).toEqual({ kind: 'object', id: 'o1' });
    expect(hitTest(lv, { x: 3, y: 10.05 }, get, 'gm')).toEqual({ kind: 'wall', id: 'w1' });
    expect(hitTest(lv, { x: 3, y: 3 }, get, 'gm')).toBeNull();
  });

  it('ignore les calques verrouillés', () => {
    const locked = structuredClone(lv);
    locked.layers.find((l) => l.kind === 'objects')!.locked = true;
    expect(hitTest(locked, { x: 5.5, y: 5 }, get, 'gm')).toBeNull();
  });

  it('sélectionne au lasso', () => {
    expect(itemsInRect(lv, { x: 0, y: 0 }, { x: 11, y: 11 }, 'gm')).toEqual([
      { kind: 'object', id: 'o1' },
      { kind: 'wall', id: 'w1' },
    ]);
  });
});
