import { describe, expect, it } from 'vitest';
import { createDoc, layerOfKind, normalizeDoc } from '../src/model/doc';
import { BUILTIN_ASSETS } from '../src/assets/builtin';
import type { AssetDef, MapDoc } from '../src/model/types';
import { newTrap, normalizeTrap, objectShown, secretsSummary, trapAt, trapsShown, TRAP_KINDS } from '../src/model/traps';
import { buildFoundryScene, collectVttData, hiddenTiles, REGION_VISIBILITY_GAMEMASTER } from '../src/io/vttExport';
import { buildFoundryNotes } from '../src/io/foundryNotes';
import { collectLights } from '../src/model/lights';
import { hitTest, itemsInRect } from '../src/tools/hit';
import { notesToHtml, notesToMarkdown } from '../src/model/notes';
import { generateDungeon } from '../src/gen/dungeon';

const byId = new Map(BUILTIN_ASSETS.map((a) => [a.id, a]));
const get = (id: string): AssetDef | undefined => byId.get(id);

function sample(): MapDoc {
  const doc = createDoc({ name: 'Crypte piégée', width: 12, height: 8 });
  const lv = doc.levels[0];
  const traps = layerOfKind(lv, 'traps');
  const objects = layerOfKind(lv, 'objects');
  lv.traps.push(newTrap('t1', traps.id, 'pit', { x: 2, y: 3, w: 2, h: 1 }));
  lv.traps.push({ ...newTrap('t2', traps.id, 'darts', { x: 8, y: 1, w: 1, h: 1 }), revealed: true, pauseOnEnter: false });
  lv.objects.push(
    { id: 'chest', layerId: objects.id, assetId: 'coffre', position: { x: 6.5, y: 6.5 }, rotation: 90, scale: 1, mirror: false, blocksSight: true, hidden: true },
    { id: 'torch', layerId: objects.id, assetId: 'torche', position: { x: 10.5, y: 6.5 }, rotation: 0, scale: 1, mirror: false, blocksSight: false, hidden: true },
    { id: 'rock', layerId: objects.id, assetId: 'rocher', position: { x: 1.5, y: 1.5 }, rotation: 0, scale: 1, mirror: false, blocksSight: true },
  );
  return doc;
}

describe('pièges', () => {
  it('nouvelle carte : calque « Pièges » caché aux joueurs, juste sous les notes', () => {
    const lv = createDoc().levels[0];
    const kinds = lv.layers.map((l) => l.kind);
    expect(kinds.indexOf('traps')).toBe(kinds.indexOf('notes') - 1);
    expect(layerOfKind(lv, 'traps').playerVisible).toBe(false);
    expect(lv.traps).toEqual([]);
  });

  it('ancienne carte : le calque et la liste sont ajoutés au chargement', () => {
    const old = JSON.parse(JSON.stringify(createDoc()));
    old.levels[0].layers = old.levels[0].layers.filter((l: { kind: string }) => l.kind !== 'traps');
    delete old.levels[0].traps;
    const doc = normalizeDoc(old);
    expect(doc.levels[0].layers.some((l) => l.kind === 'traps')).toBe(true);
    expect(doc.levels[0].traps).toEqual([]);
  });

  it('normalise un piège incomplet', () => {
    const t = normalizeTrap({ id: 'x', layerId: 'L', kind: 'inconnu' as never, w: -3, detectDC: 0 });
    expect(t.kind).toBe('plate');
    expect(t.w).toBe(0.25);
    expect(t.detectDC).toBeUndefined();
    expect(t.pauseOnEnter).toBe(true);
    expect(t.revealed).toBe(false);
  });

  it('chaque type propose un nom, des DD et un effet', () => {
    for (const k of TRAP_KINDS) {
      const t = newTrap('a', 'L', k.id, { x: 0, y: 0, w: 1, h: 1 });
      expect(t.name).toBeTruthy();
      expect(t.text).toBeTruthy();
      expect(t.detectDC).toBeGreaterThan(0);
    }
  });

  it('vue joueur : seuls les pièges découverts apparaissent', () => {
    const lv = sample().levels[0];
    expect(trapsShown(lv, 'gm').map((t) => t.id)).toEqual(['t1', 't2']);
    expect(trapsShown(lv, 'player').map((t) => t.id)).toEqual(['t2']);
  });

  it('se sélectionne au clic (sous les objets), pas en vue joueur', () => {
    const lv = sample().levels[0];
    expect(trapAt(lv.traps, { x: 3.5, y: 3.5 })?.id).toBe('t1');
    expect(hitTest(lv, { x: 3.5, y: 3.5 }, get, 'gm')).toEqual({ kind: 'trap', id: 't1' });
    expect(hitTest(lv, { x: 3.5, y: 3.5 }, get, 'player')).toBeNull();
    expect(itemsInRect(lv, { x: 0, y: 0 }, { x: 5, y: 5 }, 'gm')).toContainEqual({ kind: 'trap', id: 't1' });
  });
});

describe('objets cachés', () => {
  it('invisibles et insaisissables en vue joueur', () => {
    const lv = sample().levels[0];
    const chest = lv.objects.find((o) => o.id === 'chest')!;
    expect(objectShown(chest, 'gm')).toBe(true);
    expect(objectShown(chest, 'player')).toBe(false);
    expect(hitTest(lv, { x: 6.5, y: 6.5 }, get, 'gm')).toEqual({ kind: 'object', id: 'chest' });
    expect(hitTest(lv, { x: 6.5, y: 6.5 }, get, 'player')).toBeNull();
  });

  it("n'éclairent pas et ne bloquent pas la vue côté joueurs", () => {
    const lv = sample().levels[0];
    const all = collectLights(lv, get, () => true, 'gm');
    const player = collectLights(lv, get, () => true, 'player');
    expect(all.length).toBe(player.length + 1);
    const outlines = (mode: 'gm' | 'player') => collectVttData(lv, get, { mode }).walls.filter((w) => w.object).length;
    // le rocher (8 côtés) reste ; le coffre caché (4 côtés) ne compte que pour le MJ
    expect(outlines('player')).toBe(8);
    expect(outlines('gm')).toBe(12);
  });

  it('résumé des secrets', () => {
    expect(secretsSummary(sample().levels[0])).toEqual({ traps: 2, revealedTraps: 1, secretDoors: 0, hiddenObjects: 2 });
  });
});

describe('export Foundry', () => {
  it('pièges -> régions visibles du MJ, pause à l’entrée ; objets cachés -> tuiles cachées', () => {
    const doc = sample();
    const lv = doc.levels[0];
    const tiles = hiddenTiles(lv, get, (id) => `cartographie-jdr/objets/${id}.png`);
    expect(tiles.map((t) => t.id)).toEqual(['chest', 'torch']);
    const scene = buildFoundryScene(doc, collectVttData(lv, get, { mode: 'player' }), {
      ppc: 100,
      imagePath: 'cartographie-jdr/crypte.webp',
      ambientLight: 1,
      traps: lv.traps,
      hiddenTiles: tiles,
    });
    expect(scene.regions).toHaveLength(2);
    const pit = scene.regions[0];
    expect(pit.visibility).toBe(REGION_VISIBILITY_GAMEMASTER);
    expect(pit.shapes[0]).toEqual({ type: 'rectangle', x: 200, y: 300, width: 200, height: 100, rotation: 0, hole: false });
    expect(pit.behaviors).toHaveLength(1);
    expect(pit.behaviors[0]).toMatchObject({ type: 'pauseGame', system: { once: false }, disabled: false });
    expect(pit.name).toContain('Fosse cachée');
    expect(pit.name).toContain('DD 15');
    expect(scene.regions[1].behaviors).toEqual([]);

    const chest = scene.tiles.find((t) => t.flags['cartographie-jdr'] && 'objectId' in t.flags['cartographie-jdr'] && t.flags['cartographie-jdr'].objectId === 'chest')!;
    expect(chest.hidden).toBe(true);
    expect(chest.texture.src).toBe('cartographie-jdr/objets/coffre.png');
    // coin haut-gauche avant rotation, rotation autour du centre
    expect([chest.x, chest.y, chest.width, chest.height, chest.rotation]).toEqual([600, 600, 100, 100, 90]);
  });

  it('pièges dans le journal du MJ, avec une épingle chacun', () => {
    const doc = sample();
    const notes = buildFoundryNotes(doc, doc.levels[0], { ppc: 100 })!;
    expect(notes.journals).toHaveLength(1);
    expect(notes.journals[0].ownership.default).toBe(0);
    expect(notes.journals[0].pages.map((p) => (p as { name: string }).name)).toEqual(['Piège : Fosse cachée', 'Piège : Fléchettes empoisonnées']);
    expect(notes.notes[0]).toMatchObject({ x: 300, y: 350, texture: { src: 'icons/svg/skull.svg' } });
    expect(buildFoundryNotes(doc, doc.levels[0], { ppc: 100, withTraps: false })).toBeNull();
  });
});

describe('livret du MJ', () => {
  it('liste les pièges avec leurs DD', () => {
    const doc = sample();
    const md = notesToMarkdown([{ doc }], { includePlayerNotes: false });
    expect(md).toContain('## Pièges');
    expect(md).toContain('**Fosse cachée** (Fosse) — Repérer DD 15 · Désamorcer DD 15');
    const html = notesToHtml('Livret', [{ doc }], { includePlayerNotes: false });
    expect(html).toContain('Fléchettes empoisonnées');
    expect(html).toContain('Découvert');
  });
});

describe('générateur de donjon', () => {
  it('pose des pièges dans les couloirs et un coffre caché dans la salle du trésor', () => {
    const doc = generateDungeon({ seed: 'pieges', width: 40, height: 30, density: 1 });
    const lv = doc.levels[0];
    expect(lv.traps.length).toBeGreaterThanOrEqual(1);
    expect(lv.traps.every((t) => !t.revealed)).toBe(true);
    expect(lv.objects.filter((o) => o.hidden).every((o) => o.assetId === 'coffre')).toBe(true);
  });
});
