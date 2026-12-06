import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDoc } from '../src/model/doc';
import { db, getAllMaps, getMap, loadLastMap } from '../src/io/db';
import type { MapDoc } from '../src/model/types';

/** Carte telle que l'enregistrait l'éditeur d'avant les toits */
function oldMap(): MapDoc {
  const doc = createDoc({ name: 'Ancienne' });
  const lv = doc.levels[0] as unknown as Record<string, unknown>;
  delete lv.roofs;
  lv.layers = (lv.layers as { kind: string }[]).filter((l) => l.kind !== 'roofs');
  return JSON.parse(JSON.stringify(doc));
}

describe('cartes enregistrées avant une nouveauté', () => {
  it('reviennent complétées (calque et liste des toits)', async () => {
    const doc = oldMap();
    await db.maps.put({ id: doc.id, name: doc.name, updatedAt: doc.updatedAt, doc });
    await db.meta.put({ key: 'lastMapId', value: doc.id });
    for (const back of [await loadLastMap(), await getMap(doc.id), (await getAllMaps()).find((m) => m.id === doc.id)]) {
      expect(back?.id).toBe(doc.id);
      expect(back?.levels[0].roofs).toEqual([]);
      expect(back?.levels[0].layers.some((l) => l.kind === 'roofs')).toBe(true);
    }
  });
});
