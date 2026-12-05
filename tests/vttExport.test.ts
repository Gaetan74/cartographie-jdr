import { describe, expect, it } from 'vitest';
import { createDoc, layerOfKind } from '../src/model/doc';
import { BUILTIN_ASSETS } from '../src/assets/builtin';
import type { AssetDef } from '../src/model/types';
import {
  FOUNDRY,
  argb,
  buildDd2vtt,
  buildFoundryScene,
  chainSegments,
  collectVttData,
  foundryId,
  lightPresetFor,
  vttSummary,
} from '../src/io/vttExport';

const byId = new Map(BUILTIN_ASSETS.map((a) => [a.id, a]));
const get = (id: string): AssetDef | undefined => byId.get(id);

/** Pièce 6×4 avec une porte, une porte secrète, une fenêtre, une torche, un rocher et une lumière posée */
function sampleDoc() {
  const doc = createDoc({ name: 'Crypte', width: 10, height: 8 });
  const lv = doc.levels[0];
  const walls = layerOfKind(lv, 'walls');
  const objects = layerOfKind(lv, 'objects');
  const lights = layerOfKind(lv, 'lights');
  lv.walls.push({
    id: 'w1', layerId: walls.id, closed: true, style: 'stone', thickness: 0.25, blocksSight: true, blocksMovement: true,
    points: [{ x: 1, y: 1 }, { x: 7, y: 1 }, { x: 7, y: 5 }, { x: 1, y: 5 }],
  });
  // segment 0 : haut (1,1)->(7,1) ; 1 : droite ; 2 : bas ; 3 : gauche
  lv.openings.push(
    { id: 'd1', wallId: 'w1', segment: 0, offset: 3, width: 1, kind: 'door', state: 'closed' },
    { id: 'd2', wallId: 'w1', segment: 1, offset: 2, width: 1, kind: 'secret', state: 'locked' },
    { id: 'f1', wallId: 'w1', segment: 2, offset: 3, width: 2, kind: 'window', state: 'closed' },
  );
  lv.objects.push(
    { id: 'o1', layerId: objects.id, assetId: 'torche', position: { x: 2.5, y: 1.5 }, rotation: 0, scale: 1, mirror: false, blocksSight: false },
    { id: 'o2', layerId: objects.id, assetId: 'brasero', position: { x: 5.5, y: 3.5 }, rotation: 0, scale: 1, mirror: false, blocksSight: false },
    { id: 'o3', layerId: objects.id, assetId: 'rocher', position: { x: 8.5, y: 6.5 }, rotation: 0, scale: 1, mirror: false, blocksSight: true },
    { id: 'o4', layerId: objects.id, assetId: 'fagot', position: { x: 3.5, y: 3.5 }, rotation: 0, scale: 1, mirror: false, blocksSight: false },
  );
  // lumière posée sur le brasero : elle le remplace
  lv.lights.push({ id: 'l1', layerId: lights.id, position: { x: 5.5, y: 3.5 }, brightRadius: 1, dimRadius: 5, color: '#88aaff', intensity: 0.6 });
  return doc;
}

describe('déduction des murs, portes et lumières', () => {
  const doc = sampleDoc();
  const data = collectVttData(doc.levels[0], get);

  it('découpe les murs autour des ouvertures', () => {
    const s = vttSummary(data);
    // haut : 2 morceaux, droite : 2, bas : 2 (+ fenêtre à part), gauche : 1
    expect(s.wallSegments).toBe(7);
    expect(s.doors).toBe(1);
    expect(s.secretDoors).toBe(1);
    expect(s.windows).toBe(1);
    const door = data.doors.find((d) => d.kind === 'door')!;
    expect(door.a).toEqual({ x: 3.5, y: 1 });
    expect(door.b).toEqual({ x: 4.5, y: 1 });
    expect(door.state).toBe('closed');
  });

  it('entoure les objets qui bloquent la vue', () => {
    expect(vttSummary(data).objectSegments).toBe(8); // rocher : octogone
    for (const w of data.walls.filter((x) => x.object)) {
      expect(Math.abs(w.a.x - 8.5)).toBeLessThan(1);
      expect(Math.abs(w.a.y - 6.5)).toBeLessThan(1);
    }
  });

  it('ajoute les lumières des torches et braseros, sans doubler une lumière posée', () => {
    expect(data.lights).toHaveLength(2);
    const manual = data.lights.find((l) => !l.auto)!;
    expect(manual.color).toBe('#88aaff');
    const torch = data.lights.find((l) => l.auto)!;
    expect(torch.position).toEqual({ x: 2.5, y: 1.5 });
    expect(torch.animation).toBe('torch');
  });

  it("ne prend pas un fagot ou un phare de région pour une lumière", () => {
    expect(lightPresetFor(get('fagot'))).toBeNull();
    expect(lightPresetFor(get('r-phare'))).toBeNull();
    expect(lightPresetFor(get('cheminee'))).not.toBeNull();
  });

  it('ignore les calques cachés aux joueurs en vue joueur', () => {
    const d = sampleDoc();
    const lv = d.levels[0];
    layerOfKind(lv, 'objects').playerVisible = false;
    expect(collectVttData(lv, get, { mode: 'player' }).lights).toHaveLength(1);
    expect(collectVttData(lv, get, { mode: 'gm' }).lights).toHaveLength(2);
  });
});

describe('Universal VTT (.dd2vtt)', () => {
  const doc = sampleDoc();
  const data = collectVttData(doc.levels[0], get);
  const out = buildDd2vtt(doc, data, { ppc: 100, imageBase64: 'AAAA', ambientLight: 0.3 });

  it('décrit la carte en cases', () => {
    expect(out.format).toBe(0.3);
    expect(out.resolution).toEqual({ map_origin: { x: 0, y: 0 }, map_size: { x: 10, y: 8 }, pixels_per_grid: 100 });
    expect(out.image).toBe('AAAA');
  });

  it('garde la porte secrète comme un mur, exporte la porte en portail et laisse la vue passer par la fenêtre', () => {
    expect(out.portals).toHaveLength(1);
    const windowBlocks = out.line_of_sight.flat().some((p) => p.y === 5 && p.x > 3 && p.x < 5);
    expect(windowBlocks).toBe(false);
    const door = out.portals[0];
    expect(door.position).toEqual({ x: 4, y: 1 });
    expect(door.closed).toBe(true);
    const secretWall = out.line_of_sight.flat().some((p) => p.x === 7 && p.y === 2.5);
    expect(secretWall).toBe(true);
    expect(out.objects_line_of_sight).toHaveLength(1);
  });

  it('code les couleurs en aarrggbb', () => {
    expect(argb('#FF9C3A')).toBe('ffff9c3a');
    expect(argb('#ffffff', 0)).toBe('00ffffff');
    expect(out.lights[0].color).toBe('ff88aaff');
    expect(out.lights[0].range).toBe(5);
  });

  it('enchaîne les segments contigus', () => {
    const lines = chainSegments([
      { a: { x: 0, y: 0 }, b: { x: 1, y: 0 } },
      { a: { x: 1, y: 0 }, b: { x: 1, y: 1 } },
      { a: { x: 5, y: 5 }, b: { x: 6, y: 5 } },
    ]);
    expect(lines).toEqual([
      [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }],
      [{ x: 5, y: 5 }, { x: 6, y: 5 }],
    ]);
  });
});

describe('scène Foundry v12', () => {
  const doc = sampleDoc();
  const data = collectVttData(doc.levels[0], get);
  let n = 0;
  const rand = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
  const scene = buildFoundryScene(doc, data, { ppc: 140, imagePath: 'cartographie-jdr/crypte.webp', ambientLight: 0.3, rand });

  it('pose la grille et le fond sans marge', () => {
    expect(scene.width).toBe(1400);
    expect(scene.height).toBe(1120);
    expect(scene.padding).toBe(0);
    expect(scene.grid).toMatchObject({ type: FOUNDRY.GRID_SQUARE, size: 140, distance: 1.5, units: 'm' });
    expect(scene.background.src).toBe('cartographie-jdr/crypte.webp');
    expect(scene.environment.darknessLevel).toBe(0.7);
  });

  it('convertit murs, portes et fenêtres en pixels', () => {
    const doors = scene.walls.filter((w) => w.door === FOUNDRY.DOOR_DOOR);
    expect(doors).toHaveLength(1);
    expect(doors[0].c).toEqual([490, 140, 630, 140]);
    const secret = scene.walls.find((w) => w.door === FOUNDRY.DOOR_SECRET)!;
    expect(secret.ds).toBe(FOUNDRY.DS_LOCKED);
    const win = scene.walls.filter((w) => w.door === 0 && w.sight === FOUNDRY.SENSE_NONE && w.move === FOUNDRY.MOVE_NORMAL);
    expect(win).toHaveLength(1);
    // le rocher bloque la vue
    expect(scene.walls.length).toBe(7 + 1 + 8 + 2);
  });

  it('exprime les rayons de lumière dans l\'unité de la grille', () => {
    const torch = scene.lights.find((l) => l.config.animation.type === 'torch')!;
    expect(torch.x).toBe(350);
    expect(torch.config.bright).toBe(3); // 2 cases × 1,5 m
    expect(torch.config.dim).toBe(6);
  });

  it('crée des identifiants Foundry valides', () => {
    expect(foundryId()).toMatch(/^[A-Za-z0-9]{16}$/);
    const ids = new Set([...scene.walls, ...scene.lights].map((x) => x._id));
    expect(ids.size).toBe(scene.walls.length + scene.lights.length);
  });
});
