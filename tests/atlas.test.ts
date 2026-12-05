import { describe, expect, it } from 'vitest';
import { packCarte, unpackCarte, usedAssetIds } from '../src/io/carteFile';
import { ancestry, atlasTree, collectAtlas, guessLinkedKind, linkAt, linksOf, placeName, remapAtlas, seedFromName } from '../src/model/atlas';
import { createDoc, layerOfKind, normalizeDoc } from '../src/model/doc';
import type { AssetDef, MapDoc } from '../src/model/types';

const asset = (id: string, tags: string[], w = 1, h = 1): AssetDef => ({ id, name: id, category: 'region', tags, url: '', footprint: { w, h }, builtin: true });
const assets: Record<string, AssetDef> = {
  'r-village': asset('r-village', ['village', 'lieu']),
  'r-ruines': asset('r-ruines', ['ruines', 'lieu']),
  'r-grotte': asset('r-grotte', ['grotte', 'caverne']),
  arbre: asset('arbre', ['forêt']),
};
const getAsset = (id: string) => assets[id];

/** Région avec un village relié à `town`, et un nom relié (réservé au MJ) à `lair` */
function atlas() {
  const region = createDoc({ name: 'Royaume', width: 40, height: 30 });
  const town = { ...createDoc({ name: 'Brumeval' }), parentId: region.id };
  const lair = { ...createDoc({ name: 'Antre' }), parentId: region.id };
  const cellar = { ...createDoc({ name: 'Cave de la taverne' }), parentId: town.id };
  const lv = region.levels[0];
  lv.objects.push({ id: 'v', layerId: layerOfKind(lv, 'objects').id, assetId: 'r-village', position: { x: 10, y: 10 }, rotation: 0, scale: 1, mirror: false, blocksSight: false, link: { mapId: town.id } });
  lv.labels.push({ id: 'n', layerId: layerOfKind(lv, 'labels').id, position: { x: 20, y: 5 }, text: 'Antre du dragon', style: 'place', size: 1, rotation: 0, curve: 0, link: { mapId: lair.id, gmOnly: true } });
  lv.labels.push({ id: 'b', layerId: layerOfKind(lv, 'labels').id, position: { x: 10, y: 11.2 }, text: 'Brumeval', style: 'place', size: 0.8, rotation: 0, curve: 0 });
  const tl = town.levels[0];
  tl.objects.push({ id: 't', layerId: layerOfKind(tl, 'objects').id, assetId: 'arbre', position: { x: 3, y: 3 }, rotation: 0, scale: 1, mirror: false, blocksSight: false, link: { mapId: cellar.id } });
  return { region, town, lair, cellar, all: [region, town, lair, cellar] };
}
const store = (docs: MapDoc[]) => {
  const m = new Map(docs.map((d) => [d.id, d]));
  return async (id: string) => m.get(id) ?? null;
};

describe('atlas : cartes reliées en zoom', () => {
  it('trouve les lieux reliés et celui sous le curseur', () => {
    const { region, town, lair } = atlas();
    expect(linksOf(region).map((l) => [l.kind, l.id, l.link.mapId])).toEqual([
      ['object', 'v', town.id],
      ['label', 'n', lair.id],
    ]);
    const lv = region.levels[0];
    expect(linkAt(lv, { x: 10.2, y: 9.8 }, getAsset, 'gm')?.link.mapId).toBe(town.id);
    expect(linkAt(lv, { x: 20, y: 5 }, getAsset, 'gm')?.link.mapId).toBe(lair.id);
    // vue joueur : le lien réservé au MJ ne mène nulle part
    expect(linkAt(lv, { x: 20, y: 5 }, getAsset, 'player')).toBeNull();
    expect(linkAt(lv, { x: 10, y: 10 }, getAsset, 'player')?.link.mapId).toBe(town.id);
    expect(linkAt(lv, { x: 30, y: 25 }, getAsset, 'gm')).toBeNull();
    // calque des objets réservé au MJ : plus de lien en vue joueur ; verrouillé : toujours cliquable
    const objects = layerOfKind(lv, 'objects');
    objects.playerVisible = false;
    objects.locked = true;
    expect(linkAt(lv, { x: 10, y: 10 }, getAsset, 'player')).toBeNull();
    expect(linkAt(lv, { x: 10, y: 10 }, getAsset, 'gm')).not.toBeNull();
  });

  it('propose un nom et un type de carte d\'après le lieu', () => {
    const { region } = atlas();
    const lv = region.levels[0];
    expect(placeName(lv, 'object', 'v', getAsset)).toBe('Brumeval'); // nom posé juste à côté
    expect(placeName(lv, 'label', 'n', getAsset)).toBe('Antre du dragon');
    expect(guessLinkedKind(assets['r-village'])).toBe('village');
    expect(guessLinkedKind(assets['r-ruines'])).toBe('dungeon');
    expect(guessLinkedKind(assets['r-grotte'])).toBe('cave');
    expect(guessLinkedKind(assets.arbre)).toBe('blank');
    expect(seedFromName("Antre du Dragon d'Émeraude")).toBe('antre-du-dragon-d-emeraude');
  });

  it('remonte le fil d\'Ariane et rassemble tout l\'atlas', async () => {
    const { region, town, cellar, all } = atlas();
    const get = store(all);
    expect((await ancestry(cellar, get)).map((c) => c.name)).toEqual(['Royaume', 'Brumeval', 'Cave de la taverne']);
    // depuis n'importe quelle carte, on retrouve les 4
    const fromCellar = await collectAtlas(cellar, get, all);
    expect(fromCellar.map((d) => d.name).sort()).toEqual(['Antre', 'Brumeval', 'Cave de la taverne', 'Royaume']);
    // la carte ouverte est prise telle quelle (plus récente que la base)
    const edited = { ...town, name: 'Brumeval (modifiée)' };
    expect((await collectAtlas(edited, get, all)).find((d) => d.id === town.id)?.name).toBe('Brumeval (modifiée)');
    // une boucle de parents ne bloque pas
    const loopA = { ...createDoc({ name: 'A' }), id: 'A', parentId: 'B' };
    const loopB = { ...createDoc({ name: 'B' }), id: 'B', parentId: 'A' };
    expect((await ancestry(loopA, store([loopA, loopB]))).map((c) => c.id)).toEqual(['B', 'A']);
    expect(region.parentId).toBeUndefined();
  });

  it('range les cartes en arbre', () => {
    const { all } = atlas();
    const tree = atlasTree(all.map((d) => ({ id: d.id, name: d.name, parentId: d.parentId })));
    expect(tree.map((t) => `${'-'.repeat(t.depth)}${t.map.name}`)).toEqual(['Royaume', '-Brumeval', '--Cave de la taverne', '-Antre']);
  });

  it('réimport : nouveaux ids, liens et parents réécrits', () => {
    const { all } = atlas();
    const copy = remapAtlas(all);
    const oldIds = new Set(all.map((d) => d.id));
    expect(copy.every((d) => !oldIds.has(d.id))).toBe(true);
    const ids = new Set(copy.map((d) => d.id));
    for (const d of copy) {
      if (d.parentId) expect(ids.has(d.parentId)).toBe(true);
      for (const l of linksOf(d)) expect(ids.has(l.link.mapId)).toBe(true);
    }
    expect(linksOf(copy[0])[1].link.gmOnly).toBe(true);
  });

  it('le fichier .carte emporte tout l\'atlas', async () => {
    const { region, town, all } = atlas();
    town.levels[0].objects.push({ id: 'img', layerId: layerOfKind(town.levels[0], 'objects').id, assetId: 'img1', position: { x: 1, y: 1 }, rotation: 0, scale: 1, mirror: false, blocksSight: false });
    expect([...usedAssetIds(all)]).toContain('img1');
    const blob = await packCarte(region, [], all);
    const back = await unpackCarte(new Uint8Array(await blob.arrayBuffer()));
    expect(back.doc).toEqual(region);
    expect(back.atlas.map((d) => d.name).sort()).toEqual(['Antre', 'Brumeval', 'Cave de la taverne']);
    expect(back.atlas.find((d) => d.id === town.id)?.parentId).toBe(region.id);
    // une carte seule reste un fichier .carte ordinaire
    const single = await unpackCarte(new Uint8Array(await (await packCarte(town, [])).arrayBuffer()));
    expect(single.atlas).toEqual([]);
  });

  it('garde le parent et l\'habillage à la relecture', () => {
    const { town } = atlas();
    const decorated = { ...town, decor: { frame: 'ornate' as const, aging: 0.4, scaleBar: true, legend: false, coastEcho: true } };
    const back = normalizeDoc(JSON.parse(JSON.stringify(decorated)));
    expect(back.parentId).toBe(town.parentId);
    expect(back.decor?.frame).toBe('ornate');
    expect(back.levels[0].objects[0].link?.mapId).toBe(town.levels[0].objects[0].link?.mapId);
  });
});
