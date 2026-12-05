import { describe, expect, it } from 'vitest';
import { packCarte, unpackCarte, usedAssetIds } from '../src/io/carteFile';
import { createDoc, normalizeDoc } from '../src/model/doc';

describe('fichier .carte', () => {
  it('aller-retour carte + images', async () => {
    const doc = createDoc({ name: 'Taverne', width: 12, height: 9 });
    doc.levels[0].objects.push({ id: 'o', layerId: doc.levels[0].layers[2].id, assetId: 'img1', position: { x: 1.5, y: 1.5 }, rotation: 90, scale: 1, mirror: false, blocksSight: false });
    const png = new Blob([new Uint8Array([137, 80, 78, 71, 1, 2, 3])], { type: 'image/png' });
    const blob = await packCarte(doc, [{ id: 'img1', name: 'Mon tonneau', tags: ['tonneau'], footprint: { w: 1, h: 1 }, blob: png }]);
    const back = await unpackCarte(new Uint8Array(await blob.arrayBuffer()));
    expect(back.doc).toEqual(doc);
    expect(back.assets).toHaveLength(1);
    expect(back.assets[0].name).toBe('Mon tonneau');
    expect(back.assets[0].blob.type).toBe('image/png');
    expect(new Uint8Array(await back.assets[0].blob.arrayBuffer())).toEqual(new Uint8Array([137, 80, 78, 71, 1, 2, 3]));
    expect([...usedAssetIds(doc)]).toEqual(['img1']);
  });

  it('refuse un fichier qui n\'est pas une carte', async () => {
    await expect(unpackCarte(new Uint8Array([1, 2, 3]))).rejects.toThrow(/\.carte/);
  });

  it('complète un document ancien ou partiel', () => {
    const doc = normalizeDoc({ width: 10, height: 8, levels: [{ name: 'Cave' }] });
    expect(doc.levels[0].layers.length).toBeGreaterThan(0);
    expect(doc.levels[0].walls).toEqual([]);
    expect(doc.grid.type).toBe('square');
    expect(() => normalizeDoc({ foo: 1 })).toThrow();
    expect(() => normalizeDoc({ width: 1, height: 1, levels: [], version: 99 })).toThrow(/récente/);
  });
});
