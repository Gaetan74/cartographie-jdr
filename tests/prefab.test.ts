import { describe, expect, it } from 'vitest';
import { BUILTIN_ASSETS, TERRAIN_TEXTURES } from '../src/assets/builtin';
import { createDoc, layerOfKind } from '../src/model/doc';
import {
  buildPrefabFile,
  capturePrefab,
  decodeWeights,
  parsePrefabFile,
  placePrefab,
  prefabFromLevel,
  prefabOrigin,
  transformPrefab,
  type Prefab,
} from '../src/model/prefab';
import { getWeight, paintTerrain } from '../src/model/terrain';
import { TERRAIN_SUBDIV, type Level } from '../src/model/types';
import { builtinPrefabs } from '../src/prefabs/builtin';

const assets = new Map(BUILTIN_ASSETS.map((a) => [a.id, a]));
const getAsset = (id: string) => assets.get(id);

function sampleLevel() {
  const doc = createDoc({ width: 30, height: 20 });
  const lv = doc.levels[0];
  const walls = layerOfKind(lv, 'walls').id;
  const objects = layerOfKind(lv, 'objects').id;
  lv.walls.push({
    id: 'w1', layerId: walls, closed: true, style: 'stone', thickness: 0.25, blocksSight: true, blocksMovement: true,
    points: [{ x: 3, y: 2 }, { x: 8, y: 2 }, { x: 8, y: 6 }, { x: 3, y: 6 }],
  });
  lv.openings.push({ id: 'o1', wallId: 'w1', segment: 2, offset: 1.5, width: 1, kind: 'door', state: 'closed' });
  lv.objects.push({ id: 'b1', layerId: objects, assetId: 'lit', position: { x: 3.5, y: 3 }, rotation: 0, scale: 1, mirror: false, blocksSight: false });
  lv.objects.push({ id: 'c1', layerId: objects, assetId: 'coffre', position: { x: 7.5, y: 2.5 }, rotation: 90, scale: 1, mirror: false, blocksSight: false });
  // plancher peint dans la pièce
  for (let y = 2.5; y < 6; y += 0.5) for (let x = 3.5; x < 8; x += 0.5) paintTerrain(lv.terrain, doc.width, doc.height, { textureId: 'planks', center: { x, y }, radius: 0.5, strength: 1, softness: 0 });
  return { doc, lv };
}

const everything = (lv: Level) => ({ walls: lv.walls.map((w) => w.id), objects: lv.objects.map((o) => o.id) });

describe('prefabs', () => {
  it('capture une pièce, ses portes, ses objets et son sol, ramenés au coin haut-gauche', () => {
    const { doc, lv } = sampleLevel();
    const p = capturePrefab(lv, everything(lv), { name: 'Chambre', includeTerrain: true, mapWidth: doc.width, mapHeight: doc.height, getAsset });
    expect([p.width, p.height]).toEqual([5, 4]);
    expect(p.walls[0].points[0]).toEqual({ x: 0, y: 0 });
    expect(p.walls[0].layer).toBe('walls');
    expect(p.openings).toHaveLength(1);
    expect(p.openings[0].wallId).toBe(p.walls[0].id);
    expect(p.objects.map((o) => [o.assetId, o.position])).toEqual([
      ['lit', { x: 0.5, y: 1 }],
      ['coffre', { x: 4.5, y: 0.5 }],
    ]);
    expect(p.terrain.map((t) => t.textureId)).toEqual(['planks']);
    const w = decodeWeights(p.terrain[0].weights);
    expect(w.length).toBe(5 * 4 * TERRAIN_SUBDIV * TERRAIN_SUBDIV);
    expect(Math.max(...w)).toBeGreaterThan(200);
  });

  it('sans sol, le prefab ne garde pas le terrain ; une sélection vide est refusée', () => {
    const { doc, lv } = sampleLevel();
    const p = capturePrefab(lv, everything(lv), { name: 'x', includeTerrain: false, mapWidth: doc.width, mapHeight: doc.height, getAsset });
    expect(p.terrain).toEqual([]);
    expect(() => capturePrefab(lv, {}, { name: 'x', mapWidth: 30, mapHeight: 20, getAsset })).toThrow(/vide/);
  });

  it('pose avec de nouveaux identifiants, portes rattachées et sol peint au bon endroit', () => {
    const { doc, lv } = sampleLevel();
    const p = capturePrefab(lv, everything(lv), { name: 'Chambre', includeTerrain: true, mapWidth: doc.width, mapHeight: doc.height, getAsset });
    const dest = createDoc({ width: 30, height: 20 });
    const dl = dest.levels[0];
    const refs = placePrefab(dl, 30, 20, p, { x: 10, y: 10 }, (k) => layerOfKind(dl, k).id);
    expect(refs.walls).toHaveLength(1);
    expect(refs.objects).toHaveLength(2);
    expect(dl.walls[0].id).not.toBe('w1');
    expect(dl.walls[0].layerId).toBe(layerOfKind(dl, 'walls').id);
    expect(dl.walls[0].points[0]).toEqual({ x: 10, y: 10 });
    expect(dl.openings[0].wallId).toBe(dl.walls[0].id);
    expect(dl.objects[0].position).toEqual({ x: 10.5, y: 11 });
    const planks = dl.terrain.layers.find((l) => l.textureId === 'planks')!;
    const S = TERRAIN_SUBDIV;
    expect(getWeight(planks, 12 * S, 12 * S)).toBeGreaterThan(200);
    expect(getWeight(planks, 5 * S, 5 * S)).toBe(0);
    // reposer encore : identifiants tous différents
    placePrefab(dl, 30, 20, p, { x: 1, y: 1 }, (k) => layerOfKind(dl, k).id);
    expect(new Set(dl.walls.map((w) => w.id)).size).toBe(2);
    expect(new Set(dl.objects.map((o) => o.id)).size).toBe(4);
  });

  it('le sol est coupé au bord de la carte', () => {
    const { doc, lv } = sampleLevel();
    const p = capturePrefab(lv, everything(lv), { name: 'Chambre', includeTerrain: true, mapWidth: doc.width, mapHeight: doc.height, getAsset });
    const dest = createDoc({ width: 8, height: 6 });
    const dl = dest.levels[0];
    expect(() => placePrefab(dl, 8, 6, p, { x: 6, y: 4 }, (k) => layerOfKind(dl, k).id)).not.toThrow();
    const planks = dl.terrain.layers.find((l) => l.textureId === 'planks')!;
    for (const chunk of Object.keys(planks.chunks)) expect(chunk).toBe('0,0');
  });

  it('rotation d\'un quart de tour : emprise échangée, objets et murs tournés', () => {
    const { doc, lv } = sampleLevel();
    const p = capturePrefab(lv, everything(lv), { name: 'Chambre', includeTerrain: true, mapWidth: doc.width, mapHeight: doc.height, getAsset });
    const r = transformPrefab(p, 90, false);
    expect([r.width, r.height]).toEqual([4, 5]);
    // coin haut-gauche (0,0) -> coin haut-droit (4,0)
    expect(r.walls[0].points[0]).toEqual({ x: 4, y: 0 });
    expect(r.objects[0].position).toEqual({ x: 3, y: 0.5 });
    expect(r.objects[0].rotation).toBe(90);
    expect(r.objects[1].rotation).toBe(180);
    // la porte garde son segment : la rotation conserve les longueurs
    expect(r.openings[0]).toMatchObject({ segment: 2, offset: 1.5 });
    // le sol tourne aussi
    const w = decodeWeights(r.terrain[0].weights);
    expect(w.length).toBe(4 * 5 * TERRAIN_SUBDIV * TERRAIN_SUBDIV);
  });

  it('quatre quarts de tour, ou deux miroirs, reviennent au point de départ', () => {
    const { doc, lv } = sampleLevel();
    const p = capturePrefab(lv, everything(lv), { name: 'Chambre', includeTerrain: true, mapWidth: doc.width, mapHeight: doc.height, getAsset });
    let r: Prefab = p;
    for (let i = 0; i < 4; i++) r = transformPrefab(r, 90, false);
    expect(r.walls[0].points).toEqual(p.walls[0].points);
    expect(r.objects.map((o) => [o.position, o.rotation])).toEqual(p.objects.map((o) => [o.position, o.rotation]));
    expect(r.terrain[0].weights).toBe(p.terrain[0].weights);
    const m = transformPrefab(transformPrefab(p, 0, true), 0, true);
    expect(m.objects).toEqual(p.objects);
    expect(m.terrain[0].weights).toBe(p.terrain[0].weights);
  });

  it('miroir : gauche et droite échangées, objets retournés, falaises inversées', () => {
    const { doc, lv } = sampleLevel();
    lv.cliffs.push({ id: 'k', layerId: layerOfKind(lv, 'floor').id, points: [{ x: 3, y: 7 }, { x: 8, y: 7 }], closed: false, height: 0.6, flip: false, style: 'earth' });
    const p = capturePrefab(lv, { ...everything(lv), cliffs: ['k'] }, { name: 'x', mapWidth: doc.width, mapHeight: doc.height, getAsset });
    const m = transformPrefab(p, 0, true);
    expect(m.objects[0].position).toEqual({ x: p.width - p.objects[0].position.x, y: 1 });
    expect(m.objects[0].mirror).toBe(true);
    expect(m.objects[1].rotation).toBe(270);
    expect(m.cliffs[0].flip).toBe(true);
  });

  it('l\'origine aimantée tombe sur une case entière, centrée sur le curseur', () => {
    expect(prefabOrigin({ width: 5, height: 4 }, { x: 10.2, y: 7.9 }, true)).toEqual({ x: 8, y: 6 });
    expect(prefabOrigin({ width: 5, height: 4 }, { x: 10.2, y: 7.9 }, false)).toEqual({ x: 7.75, y: 6 });
  });

  it('fichier de prefabs : aller-retour, et refus d\'un autre fichier', () => {
    const { doc, lv } = sampleLevel();
    const p = prefabFromLevel(lv, { name: 'Chambre', category: 'interieurs', includeTerrain: true, mapWidth: doc.width, mapHeight: doc.height, getAsset });
    const text = JSON.stringify(buildPrefabFile([p], []));
    const back = parsePrefabFile(text);
    expect(back.prefabs[0]).toEqual({ ...p, builtin: undefined });
    expect(() => parsePrefabFile('{"version":1}')).toThrow(/prefabs/);
    expect(() => parsePrefabFile('pas du json')).toThrow(/prefabs/);
  });
});

describe('prefabs fournis', () => {
  const list = builtinPrefabs();
  const textures = new Set(TERRAIN_TEXTURES.map((t) => t.id));

  it('au moins huit, avec des noms et identifiants uniques', () => {
    expect(list.length).toBeGreaterThanOrEqual(8);
    expect(new Set(list.map((p) => p.id)).size).toBe(list.length);
    expect(list.map((p) => p.name)).toEqual(expect.arrayContaining(['Taverne meublée', 'Ferme et grange', 'Tour de guet', 'Petit sanctuaire']));
  });

  it.each(list.map((p) => [p.name, p] as const))('%s : assets connus, portes rattachées, tout dans l\'emprise', (_name, p) => {
    expect(p.builtin).toBe(true);
    expect(p.objects.length).toBeGreaterThan(3);
    for (const o of p.objects) {
      expect(assets.has(o.assetId), o.assetId).toBe(true);
      expect(o.position.x).toBeGreaterThanOrEqual(0);
      expect(o.position.y).toBeGreaterThanOrEqual(0);
      expect(o.position.x).toBeLessThanOrEqual(p.width);
      expect(o.position.y).toBeLessThanOrEqual(p.height);
    }
    const wallIds = new Set(p.walls.map((w) => w.id));
    for (const o of p.openings) expect(wallIds.has(o.wallId)).toBe(true);
    for (const t of p.terrain) {
      expect(textures.has(t.textureId)).toBe(true);
      expect(decodeWeights(t.weights).length).toBe(p.width * p.height * TERRAIN_SUBDIV * TERRAIN_SUBDIV);
    }
    expect(p.terrain.length).toBeGreaterThan(0);
    expect(p.width).toBeLessThanOrEqual(24);
    expect(p.height).toBeLessThanOrEqual(20);
  });

  it('la taverne a une salle, une cuisine, des portes et des fenêtres', () => {
    const t = list.find((p) => p.id === 'builtin:taverne')!;
    expect(t.walls).toHaveLength(2);
    expect(t.openings.filter((o) => o.kind === 'door')).toHaveLength(3);
    expect(t.openings.filter((o) => o.kind === 'window')).toHaveLength(4);
    expect(t.objects.some((o) => o.assetId === 'comptoir')).toBe(true);
  });
});
