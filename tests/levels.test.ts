import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import { createDoc, layerOfKind, normalizeDoc } from '../src/model/doc';
import { BUILTIN_ASSETS } from '../src/assets/builtin';
import type { AssetDef, MapDoc } from '../src/model/types';
import {
  addLevel,
  defaultStairTarget,
  floorName,
  floorOf,
  forgetStairs,
  linkStairs,
  removeLevel,
  stairAt,
  stairDestination,
  stairsOf,
  STAIR_KINDS,
  unlinkStairs,
} from '../src/model/levels';
import { getWeight } from '../src/model/terrain';
import { buildLevelsManifest, foundryLevelsMacro, levelFilePrefix, levelIds, sceneUuid, stairRegions } from '../src/io/levelsExport';
import { prefabFromLevel } from '../src/model/prefab';

const byId = new Map(BUILTIN_ASSETS.map((a) => [a.id, a]));
const get = (id: string): AssetDef | undefined => byId.get(id);
const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-');

/** Maison de 8 × 6 avec une porte, une fenêtre et un escalier */
function house(): MapDoc {
  const doc = createDoc({ name: 'Maison du meunier', width: 16, height: 12 });
  const lv = doc.levels[0];
  const walls = layerOfKind(lv, 'walls');
  const objects = layerOfKind(lv, 'objects');
  lv.walls.push({
    id: 'w1', layerId: walls.id, closed: true, style: 'wood', thickness: 0.25, blocksSight: true, blocksMovement: true,
    points: [{ x: 2, y: 2 }, { x: 10, y: 2 }, { x: 10, y: 8 }, { x: 2, y: 8 }],
  });
  lv.openings.push(
    { id: 'door', wallId: 'w1', segment: 2, offset: 4, width: 1, kind: 'door', state: 'closed' },
    { id: 'win', wallId: 'w1', segment: 0, offset: 3, width: 1, kind: 'window', state: 'closed' },
  );
  lv.objects.push({ id: 'st', layerId: objects.id, assetId: 'escalier', position: { x: 8, y: 4 }, rotation: 0, scale: 1, mirror: false, blocksSight: false });
  return doc;
}

describe('niveaux', () => {
  it('noms des étages', () => {
    expect([-2, -1, 0, 1, 2].map(floorName)).toEqual(['Sous-sol 2', 'Cave', 'Rez-de-chaussée', '1er étage', '2e étage']);
  });

  it('ancienne carte : un seul niveau, le rez-de-chaussée', () => {
    const raw = JSON.parse(JSON.stringify(createDoc()));
    delete raw.levels[0].floor;
    const doc = normalizeDoc(raw);
    expect(floorOf(doc.levels[0])).toBe(0);
  });

  it('les niveaux sont rangés du plus bas au plus haut au chargement', () => {
    const doc = house();
    addLevel(doc, 1, { copyWalls: false });
    addLevel(doc, -1, { copyWalls: false });
    const raw = JSON.parse(JSON.stringify(doc));
    raw.levels.reverse();
    expect(normalizeDoc(raw).levels.map((l) => l.floor)).toEqual([-1, 0, 1]);
  });

  it('un étage reprend les murs et les fenêtres, pas les portes ; plancher dans les pièces, vide autour', () => {
    const doc = house();
    const at = addLevel(doc, 1, { copyWalls: true });
    expect(at).toBe(1);
    const up = doc.levels[1];
    expect(up.floor).toBe(1);
    expect(up.name).toBe('1er étage');
    expect(up.terrain.baseTextureId).toBe('void');
    expect(up.walls).toHaveLength(1);
    expect(up.walls[0].id).not.toBe('w1');
    expect(up.walls[0].points).toEqual(doc.levels[0].walls[0].points);
    expect(up.openings.map((o) => o.kind)).toEqual(['window']);
    expect(up.openings[0].wallId).toBe(up.walls[0].id);
    const planks = up.terrain.layers.find((l) => l.textureId === 'planks')!;
    expect(getWeight(planks, 5 * 4, 5 * 4)).toBe(255); // dans la maison
    expect(getWeight(planks, 13 * 4, 5 * 4)).toBe(0); // dehors
  });

  it('un sous-sol se glisse en dessous : murs de pierre, dalles, roche autour, plus sombre', () => {
    const doc = house();
    const at = addLevel(doc, -1, { copyWalls: true });
    expect(at).toBe(0);
    const cave = doc.levels[0];
    expect(cave.floor).toBe(-1);
    expect(cave.name).toBe('Cave');
    expect(cave.terrain.baseTextureId).toBe('cave');
    expect(cave.walls[0].style).toBe('stone');
    expect(cave.openings).toHaveLength(0);
    expect(cave.ambientLight).toBeLessThan(0.5);
    expect(doc.levels.map((l) => floorOf(l))).toEqual([-1, 0]);
  });

  it('sans reprendre les murs : niveau vide', () => {
    const doc = house();
    addLevel(doc, 1, { copyWalls: false });
    expect(doc.levels[1].walls).toHaveLength(0);
    expect(doc.levels[1].terrain.layers).toHaveLength(0);
  });
});

describe('escaliers', () => {
  it("un escalier monte : il se relie au niveau du dessus, où un escalier qui descend apparaît au même endroit", () => {
    const doc = house();
    addLevel(doc, 1, { copyWalls: true });
    expect(defaultStairTarget(doc, 0, 'escalier')).toBe(1);
    const twinId = linkStairs(doc, 0, 'st', 1)!;
    const twin = doc.levels[1].objects.find((o) => o.id === twinId)!;
    expect(twin.assetId).toBe('escalier-descendant');
    expect(twin.position).toEqual({ x: 8, y: 4 });
    expect(twin.layerId).toBe(layerOfKind(doc.levels[1], 'objects').id);
    expect(doc.levels[0].objects[0].stairs).toEqual({ levelId: doc.levels[1].id, objectId: twinId });
    expect(twin.stairs).toEqual({ levelId: doc.levels[0].id, objectId: 'st' });
    expect(stairDestination(doc, twin)).toEqual({ levelIndex: 0, position: { x: 8, y: 4 }, objectId: 'st' });
  });

  it("une trappe descend ; sans niveau en dessous, elle monte ; l'échelle arrive sous une trappe ouverte", () => {
    const doc = house();
    addLevel(doc, -1, { copyWalls: false });
    // doc.levels : [cave, rdc]
    expect(defaultStairTarget(doc, 1, 'trappe')).toBe(0);
    expect(defaultStairTarget(doc, 0, 'trappe')).toBe(1);
    expect(defaultStairTarget(doc, 0, 'echelle')).toBe(1);
    expect(defaultStairTarget(doc, 0, 'table')).toBe(-1);
    const cave = doc.levels[0];
    cave.objects.push({ id: 'ech', layerId: layerOfKind(cave, 'objects').id, assetId: 'echelle', position: { x: 4.5, y: 5.5 }, rotation: 0, scale: 1, mirror: false, blocksSight: false });
    const twinId = linkStairs(doc, 0, 'ech', 1)!;
    expect(doc.levels[1].objects.find((o) => o.id === twinId)!.assetId).toBe(STAIR_KINDS.echelle.up);
  });

  it("réutilise un escalier libre déjà posé à l'arrivée", () => {
    const doc = house();
    addLevel(doc, 1, { copyWalls: false });
    const up = doc.levels[1];
    up.objects.push({ id: 'deja', layerId: layerOfKind(up, 'objects').id, assetId: 'escalier-colimacon', position: { x: 8.4, y: 4.3 }, rotation: 0, scale: 1, mirror: false, blocksSight: false });
    expect(linkStairs(doc, 0, 'st', 1)).toBe('deja');
    expect(up.objects).toHaveLength(1);
  });

  it('délier, supprimer un escalier ou un niveau : rien ne pointe dans le vide', () => {
    const doc = house();
    addLevel(doc, 1, { copyWalls: false });
    const twinId = linkStairs(doc, 0, 'st', 1)!;
    unlinkStairs(doc, 1, twinId);
    expect(doc.levels[0].objects[0].stairs).toBeUndefined();
    expect(doc.levels[1].objects[0].stairs).toBeUndefined();

    linkStairs(doc, 0, 'st', 1);
    doc.levels[0].objects = doc.levels[0].objects.filter((o) => o.id !== 'st');
    forgetStairs(doc, doc.levels[0].id, new Set(['st']));
    expect(doc.levels[1].objects[0].stairs).toBeUndefined();

    const d2 = house();
    addLevel(d2, 1, { copyWalls: false });
    linkStairs(d2, 0, 'st', 1);
    expect(removeLevel(d2, 1)).toBe(true);
    expect(d2.levels[0].objects[0].stairs).toBeUndefined();
    expect(removeLevel(d2, 0)).toBe(false); // le dernier niveau reste
  });

  it('fonctionne sur un brouillon Immer (comme dans l’éditeur)', () => {
    const doc = house();
    const a = produce(doc, (d) => {
      addLevel(d, 1, { copyWalls: true });
    });
    const b = produce(a, (d) => {
      linkStairs(d, 0, 'st', 1);
    });
    expect(doc.levels).toHaveLength(1);
    expect(stairsOf(b, 0)).toHaveLength(1);
    expect(stairsOf(b, 1)).toHaveLength(1);
  });

  it('double-clic : escalier relié sous le pointeur, caché aux joueurs s’il est caché', () => {
    const doc = house();
    addLevel(doc, 1, { copyWalls: false });
    linkStairs(doc, 0, 'st', 1);
    const lv = doc.levels[0];
    expect(stairAt(lv, { x: 8.8, y: 4.8 }, get)?.id).toBe('st');
    expect(stairAt(lv, { x: 10, y: 4 }, get)).toBeNull();
    lv.objects[0].hidden = true;
    expect(stairAt(lv, { x: 8, y: 4 }, get, 'player')).toBeNull();
    expect(stairAt(lv, { x: 8, y: 4 }, get, 'gm')?.id).toBe('st');
  });

  it('un prefab n’emporte pas le lien d’un escalier', () => {
    const doc = house();
    addLevel(doc, 1, { copyWalls: false });
    linkStairs(doc, 0, 'st', 1);
    const pf = prefabFromLevel(doc.levels[0], { name: 'Maison', mapWidth: 16, mapHeight: 12, getAsset: get });
    expect(pf.objects.length).toBe(1);
    expect(JSON.stringify(pf)).not.toContain('stairs');
  });
});

describe('exports des niveaux', () => {
  function linked() {
    const doc = house();
    addLevel(doc, 1, { copyWalls: true });
    addLevel(doc, -1, { copyWalls: true });
    // [cave, rdc, étage] : escalier rdc -> étage, échelle cave -> trappe du rdc
    linkStairs(doc, 1, 'st', 2);
    const cave = doc.levels[0];
    cave.objects.push({ id: 'ech', layerId: layerOfKind(cave, 'objects').id, assetId: 'echelle', position: { x: 3.5, y: 5.5 }, rotation: 0, scale: 1, mirror: false, blocksSight: false });
    linkStairs(doc, 0, 'ech', 1);
    return doc;
  }

  it('Foundry : une région par escalier, qui téléporte vers la région de l’escalier d’arrivée', () => {
    const doc = linked();
    let n = 0;
    const rand = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
    const ids = levelIds(doc, rand);
    expect(new Set(ids.scenes).size).toBe(3);
    const rdc = stairRegions(doc, 1, 100, get, ids, rand);
    expect(rdc).toHaveLength(2);
    const up = rdc.find((r) => (r.flags['cartographie-jdr'] as { stairId: string }).stairId === 'st')!;
    const twin = doc.levels[2].objects.find((o) => o.stairs?.objectId === 'st')!;
    expect(up.name).toBe('Monter : 1er étage');
    expect(up.shapes[0]).toMatchObject({ type: 'rectangle', x: 700, y: 300, width: 200, height: 200 });
    expect(up.visibility).toBe(0);
    expect(up.behaviors[0]).toMatchObject({ type: 'teleportToken', system: { destination: sceneUuid(ids.scenes[2], ids.regions.get(twin.id)!), choice: true } });
    // l'aller et le retour se désignent l'un l'autre
    const back = stairRegions(doc, 2, 100, get, ids, rand)[0];
    expect(back._id).toBe(ids.regions.get(twin.id));
    expect(back.behaviors[0].system.destination).toBe(sceneUuid(ids.scenes[1], up._id));
    expect(back.name).toBe('Descendre : Rez-de-chaussée');
  });

  it('macro : crée les scènes en gardant leurs identifiants, puis les notes', () => {
    const doc = linked();
    const js = foundryLevelsMacro(doc, [{ _id: 'AAAAAAAAAAAAAAAA', name: 'x' }], { journals: [], pins: [] });
    expect(js).toContain('Scene.create(s, { keepId: true })');
    expect(js).toContain('"AAAAAAAAAAAAAAAA"');
    expect(() => new Function(js)).not.toThrow();
  });

  it('niveaux.json : images, étages et escaliers en pixels', () => {
    const doc = linked();
    const files = doc.levels.map((lv, i) => ({ image: `${levelFilePrefix(lv, i, slug)}.png` }));
    expect(files.map((f) => f.image)).toEqual(['01-cave.png', '02-rez-de-chaussee.png', '03-1er-etage.png']);
    const m = buildLevelsManifest(doc, files, 50, get);
    expect(m.format).toBe('cartographie-jdr/niveaux');
    expect(m.levels.map((l) => l.floor)).toEqual([-1, 0, 1]);
    const st = m.levels[1].stairs.find((s) => s.id === 'st')!;
    expect(st).toMatchObject({ x: 350, y: 150, width: 100, height: 100, toLevel: doc.levels[2].id, direction: 'up' });
    expect(m.levels[0].stairs[0]).toMatchObject({ id: 'ech', direction: 'up', toLevel: doc.levels[1].id });
    // escalier caché : absent de la version joueur
    doc.levels[0].objects[0].hidden = true;
    expect(buildLevelsManifest(doc, files, 50, get).levels[0].stairs).toHaveLength(0);
  });
});
