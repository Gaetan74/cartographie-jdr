import { describe, expect, it } from 'vitest';
import { createDoc, layerOfKind, normalizeDoc } from '../src/model/doc';
import { clampArea, clampSize, cropDoc, defaultCropArea, fitsTarget, targetOf } from '../src/model/target';
import { getWeight, paintTerrain } from '../src/model/terrain';
import { TERRAIN_SUBDIV } from '../src/model/types';
import { genSize, generateMap } from '../src/gen';

describe('cible Eryndral : 60 × 60 cases au plus', () => {
  it('une carte sans cible vise « autre » ; la cible survit au rechargement', () => {
    const old = createDoc({ width: 120, height: 80 });
    expect(targetOf(old)).toBe('other');
    expect(fitsTarget(old)).toBe(true);
    expect(fitsTarget(old, 'eryndral')).toBe(false);
    const e = normalizeDoc(JSON.parse(JSON.stringify(createDoc({ width: 40, height: 60, target: 'eryndral' }))));
    expect(e.target).toBe('eryndral');
    expect(normalizeDoc({ ...old, target: 'bidon' }).target).toBeUndefined();
  });

  it('borne la taille des cartes et des cartes générées', () => {
    expect(clampSize(200, 30, 'eryndral')).toEqual([60, 30]);
    expect(clampSize(200, 300, 'other')).toEqual([200, 200]);
    expect(genSize('village', 'large', 'eryndral')).toEqual([60, 52]);
    expect(genSize('region', 'large', 'eryndral')).toEqual([60, 58]);
    expect(genSize('village', 'large', 'other')).toEqual([72, 52]);
    const doc = generateMap({ kind: 'village', seed: 'gué', size: 'large', density: 1, target: 'eryndral' });
    expect([doc.width, doc.height]).toEqual([60, 52]);
    expect(doc.target).toBe('eryndral');
  });

  it('zone de recadrage centrée, gardée dans la carte ; coin haut-gauche en hexagones', () => {
    const doc = createDoc({ width: 100, height: 50 });
    expect(defaultCropArea(doc)).toEqual({ x: 20, y: 0, width: 60, height: 50 });
    expect(clampArea(doc, { x: 90, y: -4, width: 80, height: 10 })).toEqual({ x: 40, y: 0, width: 60, height: 10 });
    doc.grid = { type: 'hex', orientation: 'flat', cellDistance: 1.5, unit: 'm' };
    expect(clampArea(doc, { x: 12, y: 3, width: 60, height: 40 })).toEqual({ x: 0, y: 0, width: 60, height: 40 });
  });

  it('recadre la carte : tout est décalé, ce qui est dehors disparaît', () => {
    const doc = createDoc({ width: 100, height: 80 });
    const lv = doc.levels[0];
    const walls = layerOfKind(lv, 'walls').id;
    const objects = layerOfKind(lv, 'objects').id;
    const notes = layerOfKind(lv, 'notes').id;
    lv.walls.push({ id: 'in', layerId: walls, closed: false, style: 'stone', thickness: 0.25, blocksSight: true, blocksMovement: true, points: [{ x: 25, y: 12 }, { x: 30, y: 12 }] });
    lv.walls.push({ id: 'out', layerId: walls, closed: false, style: 'stone', thickness: 0.25, blocksSight: true, blocksMovement: true, points: [{ x: 2, y: 2 }, { x: 5, y: 2 }] });
    lv.openings.push({ id: 'o1', wallId: 'in', segment: 0, offset: 1, width: 1, kind: 'door', state: 'closed' });
    lv.openings.push({ id: 'o2', wallId: 'out', segment: 0, offset: 1, width: 1, kind: 'door', state: 'closed' });
    lv.objects.push({ id: 'b1', layerId: objects, assetId: 'lit', position: { x: 26.5, y: 13 }, rotation: 0, scale: 1, mirror: false, blocksSight: false });
    lv.objects.push({ id: 'b2', layerId: objects, assetId: 'lit', position: { x: 95, y: 70 }, rotation: 0, scale: 1, mirror: false, blocksSight: false });
    lv.notes.push({ id: 'n1', layerId: notes, position: { x: 27, y: 14 }, title: 'Chambre', text: '', anchor: { kind: 'object', id: 'b1' }, playerVisible: false });
    lv.notes.push({ id: 'n2', layerId: notes, position: { x: 28, y: 14 }, title: 'Coffre', text: '', anchor: { kind: 'object', id: 'b2' }, playerVisible: false });
    paintTerrain(lv.terrain, doc.width, doc.height, { textureId: 'planks', center: { x: 27, y: 13 }, radius: 1, strength: 1, softness: 0 });
    paintTerrain(lv.terrain, doc.width, doc.height, { textureId: 'water', center: { x: 90, y: 70 }, radius: 2, strength: 1, softness: 0 });

    cropDoc(doc, { x: 20, y: 10, width: 60, height: 60 });

    expect([doc.width, doc.height]).toEqual([60, 60]);
    expect(lv.walls.map((w) => w.id)).toEqual(['in']);
    expect(lv.walls[0].points[0]).toEqual({ x: 5, y: 2 });
    expect(lv.openings.map((o) => o.id)).toEqual(['o1']);
    expect(lv.objects.map((o) => [o.id, o.position])).toEqual([['b1', { x: 6.5, y: 3 }]]);
    // la note gardée perd son ancrage si l'objet est parti
    expect(lv.notes.map((n) => [n.id, n.anchor?.id])).toEqual([['n1', 'b1'], ['n2', undefined]]);
    // le plancher suit, l'eau hors zone disparaît
    expect(lv.terrain.layers.map((l) => l.textureId)).toEqual(['planks']);
    const S = TERRAIN_SUBDIV;
    expect(getWeight(lv.terrain.layers[0], 7 * S, 3 * S)).toBeGreaterThan(200);
  });
});
