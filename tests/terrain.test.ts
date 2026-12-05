import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { getWeight, layerAlphaMask, paintTerrain } from '../src/model/terrain';
import { TERRAIN_SUBDIV, type TerrainData } from '../src/model/types';

const empty = (): TerrainData => ({ baseTextureId: 'grass', layers: [] });

describe('pinceau de terrain', () => {
  it('peint une texture avec un bord progressif', () => {
    const t = empty();
    expect(paintTerrain(t, 10, 10, { textureId: 'dirt', center: { x: 5, y: 5 }, radius: 2, strength: 1, softness: 1 })).toBe(true);
    const layer = t.layers[0];
    expect(layer.textureId).toBe('dirt');
    const c = 5 * TERRAIN_SUBDIV;
    const center = getWeight(layer, c, c);
    const edge = getWeight(layer, c + 7, c);
    expect(center).toBeGreaterThan(200);
    expect(edge).toBeGreaterThan(0);
    expect(edge).toBeLessThan(center);
    expect(getWeight(layer, 0, 0)).toBe(0);
  });

  it('une nouvelle texture recouvre la précédente', () => {
    const t = empty();
    const stroke = { center: { x: 5, y: 5 }, radius: 1, strength: 1, softness: 0 };
    paintTerrain(t, 10, 10, { ...stroke, textureId: 'dirt' });
    paintTerrain(t, 10, 10, { ...stroke, textureId: 'water' });
    const s = 5 * TERRAIN_SUBDIV;
    expect(getWeight(t.layers[0], s, s)).toBe(0);
    expect(getWeight(t.layers[1], s, s)).toBe(255);
  });

  it('peindre le fond ou gommer efface les couches', () => {
    const t = empty();
    const stroke = { center: { x: 5, y: 5 }, radius: 1, strength: 1, softness: 0 };
    paintTerrain(t, 10, 10, { ...stroke, textureId: 'dirt' });
    paintTerrain(t, 10, 10, { ...stroke, textureId: 'grass' });
    expect(getWeight(t.layers[0], 20, 20)).toBe(0);
    paintTerrain(t, 10, 10, { ...stroke, textureId: 'dirt' });
    paintTerrain(t, 10, 10, { ...stroke, textureId: 'x', erase: true });
    expect(getWeight(t.layers[0], 20, 20)).toBe(0);
  });

  it("ne déborde pas de la carte et ne recopie que les blocs touchés (Immer)", () => {
    const base = empty();
    const a = produce(base, (d) => {
      paintTerrain(d, 100, 100, { textureId: 'dirt', center: { x: 1, y: 1 }, radius: 3, strength: 1, softness: 0 });
    });
    const b = produce(a, (d) => {
      paintTerrain(d, 100, 100, { textureId: 'dirt', center: { x: 90, y: 90 }, radius: 1, strength: 1, softness: 0 });
    });
    expect(b.layers[0].chunks['0,0']).toBe(a.layers[0].chunks['0,0']);
    expect(Object.keys(b.layers[0].chunks).length).toBe(2);
    expect(paintTerrain(empty(), 10, 10, { textureId: 'dirt', center: { x: -50, y: -50 }, radius: 1, strength: 1, softness: 0 })).toBe(false);
  });

  it('produit un masque RGBA de la bonne taille', () => {
    const t = empty();
    paintTerrain(t, 4, 3, { textureId: 'dirt', center: { x: 2, y: 1.5 }, radius: 1, strength: 1, softness: 0 });
    const mask = layerAlphaMask(t.layers[0], 4, 3);
    expect(mask.length).toBe(4 * TERRAIN_SUBDIV * 3 * TERRAIN_SUBDIV * 4);
    expect(Math.max(...Array.from(mask.filter((_, i) => i % 4 === 3)))).toBe(255);
  });
});

import { terrainDiff } from '../src/render/terrainCompose';

describe('zone modifiée du terrain', () => {
  it('ne signale que les cases touchées, même pour une nouvelle couche', () => {
    const a: TerrainData = { baseTextureId: 'grass', layers: [] };
    const b = produce(a, (d) => {
      paintTerrain(d, 40, 40, { textureId: 'dirt', center: { x: 20, y: 20 }, radius: 1, strength: 1, softness: 0 });
    });
    expect(terrainDiff(a, b)).toEqual({ x0: 19, y0: 19, x1: 21, y1: 21 });
    expect(terrainDiff(b, b)).toBeNull();
    expect(terrainDiff(undefined, b)).toBe('all');
    expect(terrainDiff(b, { ...b, baseTextureId: 'sand' })).toBe('all');
  });
});
