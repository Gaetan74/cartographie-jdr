import { describe, expect, it } from 'vitest';
import { createDoc, layerOfKind, normalizeDoc } from '../src/model/doc';
import {
  ROOF_MARGIN,
  buildingAt,
  normalizeRoof,
  offsetPolygon,
  pointInPolygon,
  roofAt,
  roofFrame,
  roofHeightAt,
  roofOutlineForWall,
  roofsShown,
  slopedEdges,
  underRoof,
} from '../src/model/roofs';
import { FOUNDRY, buildFoundryScene, buildRoofManifest, roofElevation, roofPlacements } from '../src/io/vttExport';
import { generateVillage } from '../src/gen/village';
import type { Roof, Wall } from '../src/model/types';

const square = (x: number, y: number, w: number, h: number) => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];

function wall(points = square(2, 2, 6, 4)): Wall {
  return { id: 'w1', layerId: 'L', points, closed: true, style: 'stone', thickness: 0.25, blocksSight: true, blocksMovement: true };
}

function roof(over: Partial<Roof> = {}): Roof {
  return { id: 'r1', layerId: 'L', points: square(1.8, 1.8, 6.4, 4.4), style: 'tiles', shape: 'hip', chimney: true, occlusion: 'fade', ...over };
}

describe('géométrie des toits', () => {
  it('agrandit un rectangle des deux sens de parcours', () => {
    const cw = offsetPolygon(square(0, 0, 4, 2), 0.5);
    expect(cw).toEqual(square(-0.5, -0.5, 5, 3));
    const ccw = offsetPolygon(square(0, 0, 4, 2).reverse(), 0.5);
    expect(ccw).toEqual(square(-0.5, -0.5, 5, 3).reverse());
  });

  it('agrandit un plan en L sans déformer le coin rentrant', () => {
    const L = [
      { x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 3 }, { x: 3, y: 3 }, { x: 3, y: 6 }, { x: 0, y: 6 },
    ];
    const out = offsetPolygon(L, 0.5);
    expect(out[3]).toEqual({ x: 3.5, y: 3.5 });
    expect(out[0]).toEqual({ x: -0.5, y: -0.5 });
  });

  it('couvre un bâtiment fermé, mur et débord compris', () => {
    const pts = roofOutlineForWall(wall());
    // demi-épaisseur 0.125 + débord 0.15
    expect(pts[0].x).toBeCloseTo(1.725);
    expect(pts[2].y).toBeCloseTo(6.275);
  });

  it('trouve le plus petit bâtiment sous le curseur', () => {
    const big = wall(square(0, 0, 10, 10));
    const small = { ...wall(square(2, 2, 3, 3)), id: 'w2' };
    const open = { ...wall(square(1, 1, 8, 8)), id: 'w3', closed: false };
    expect(buildingAt({ walls: [big, small, open] }, { x: 3, y: 3 })?.id).toBe('w2');
    expect(buildingAt({ walls: [big, small] }, { x: 8, y: 8 })?.id).toBe('w1');
    expect(buildingAt({ walls: [big] }, { x: 12, y: 8 })).toBeNull();
  });

  it('deux pans : les pignons ne portent pas de pan', () => {
    expect(slopedEdges(roof({ shape: 'gable' }))).toEqual([true, false, true, false]);
    expect(slopedEdges(roof({ shape: 'hip' }))).toEqual([true, true, true, true]);
    // faîte au milieu, à mi-largeur
    expect(roofHeightAt(roof({ shape: 'gable' }), { x: 2, y: 4 })).toBeCloseTo(2.2);
    expect(roofHeightAt(roof({ shape: 'hip' }), { x: 2, y: 4 })).toBeCloseTo(0.2);
  });

  it('un point sous le toit, et une lanterne accrochée dehors', () => {
    const r = roof();
    expect(roofAt([r], { x: 4, y: 4 })?.id).toBe('r1');
    expect(roofAt([r], { x: 9, y: 4 })).toBeNull();
    expect(underRoof([r], { x: 4, y: 4 })).toBe(true);
    // sous le débord, juste contre le mur : pas « dans » la maison
    expect(underRoof([r], { x: 1.9, y: 4 })).toBe(false);
    expect(pointInPolygon({ x: 1.9, y: 4 }, r.points)).toBe(true);
  });

  it('complète un toit incomplet', () => {
    const r = normalizeRoof({ id: 'x', layerId: 'L', points: square(0, 0, 2, 2), style: 'banane' as never });
    expect(r).toMatchObject({ style: 'tiles', shape: 'hip', chimney: true, occlusion: 'fade' });
  });

  it('cadre de l’image : toit + marge d’ombre', () => {
    const f = roofFrame(square(2, 3, 4, 2), 100);
    expect(f.cells).toEqual({ x: 2 - ROOF_MARGIN, y: 3 - ROOF_MARGIN, width: 4 + 2 * ROOF_MARGIN, height: 2 + 2 * ROOF_MARGIN });
    expect(f.px).toEqual({ x: 155, y: 255, width: 490, height: 290 });
  });
});

describe('cartes et calques', () => {
  it('une nouvelle carte a un calque Toits sous les textes', () => {
    const kinds = createDoc().levels[0].layers.map((l) => l.kind);
    expect(kinds.indexOf('roofs')).toBe(kinds.indexOf('walls') + 1);
    expect(kinds.indexOf('roofs')).toBeLessThan(kinds.indexOf('labels'));
  });

  it("une carte d'avant les toits reçoit le calque et une liste vide", () => {
    const doc = createDoc();
    const lv = doc.levels[0] as unknown as Record<string, unknown>;
    delete lv.roofs;
    lv.layers = (lv.layers as { kind: string }[]).filter((l) => l.kind !== 'roofs');
    const back = normalizeDoc(JSON.parse(JSON.stringify(doc)));
    expect(back.levels[0].roofs).toEqual([]);
    const kinds = back.levels[0].layers.map((l) => l.kind);
    expect(kinds.indexOf('roofs')).toBe(kinds.indexOf('labels') - 1);
  });

  it('un toit sur un calque caché aux joueurs ne compte pas en vue joueur', () => {
    const doc = createDoc();
    const lv = doc.levels[0];
    const layer = layerOfKind(lv, 'roofs');
    lv.roofs.push(roof({ layerId: layer.id }));
    expect(roofsShown(lv, 'player')).toHaveLength(1);
    layer.playerVisible = false;
    expect(roofsShown(lv, 'player')).toHaveLength(0);
    expect(roofsShown(lv, 'gm')).toHaveLength(1);
  });

  it('le village généré a un toit par maison', () => {
    const doc = generateVillage({ seed: 'toits', width: 40, height: 30, density: 1, river: false });
    const lv = doc.levels[0];
    const houses = lv.walls.filter((w) => w.closed);
    expect(houses.length).toBeGreaterThan(2);
    expect(lv.roofs).toHaveLength(houses.length);
    for (const w of houses) {
      const c = w.points.reduce((a, p) => ({ x: a.x + p.x / w.points.length, y: a.y + p.y / w.points.length }), { x: 0, y: 0 });
      expect(roofAt(lv.roofs, c)).not.toBeNull();
    }
  });
});

describe('export des toits', () => {
  const doc = createDoc({ name: 'Hameau', width: 12, height: 10 });
  const placements = roofPlacements([roof(), roof({ id: 'r2', occlusion: 'vision', points: square(9, 1, 2, 2) })], 100, (i) => `cartographie-jdr/hameau-toits/toit-${i + 1}.png`);

  it('Foundry v12 : une tuile en surplomb par toit, qui s’efface', () => {
    const scene = buildFoundryScene(doc, { walls: [], doors: [], lights: [] }, { ppc: 100, imagePath: 'x.webp', ambientLight: 1, roofs: placements, rand: () => 0.5 });
    expect(scene.tiles).toHaveLength(2);
    const [t, t2] = scene.tiles;
    expect(t).toMatchObject({
      x: 135,
      y: 135,
      width: 730,
      height: 530,
      elevation: roofElevation(doc),
      hidden: false,
      occlusion: { mode: FOUNDRY.OCCLUSION_FADE, alpha: 0 },
    });
    expect(t.texture.src).toBe('cartographie-jdr/hameau-toits/toit-1.png');
    expect(t2.occlusion.mode).toBe(FOUNDRY.OCCLUSION_VISION);
    // en surplomb : élévation au moins égale à celle du premier plan
    expect(t.elevation).toBeGreaterThanOrEqual(scene.foregroundElevation);
    expect(scene.foregroundElevation).toBeGreaterThan(0);
  });

  it('sans toits, aucune tuile', () => {
    const scene = buildFoundryScene(doc, { walls: [], doors: [], lights: [] }, { ppc: 100, imagePath: 'x.webp', ambientLight: 1 });
    expect(scene.tiles).toEqual([]);
  });

  it('toits.json : carte, cadre et contour exact de chaque toit', () => {
    const m = buildRoofManifest(doc, placements, { ppc: 100, mapImage: 'carte.png', overlayImage: 'toits.png' });
    expect(m.format).toBe('cartographie-jdr/toits');
    expect(m.version).toBe(1);
    expect(m.map).toMatchObject({ image: 'carte.png', width: 1200, height: 1000, pixelsPerCell: 100, grid: 'square' });
    expect(m.roofs[0].outline[0]).toEqual([180, 180]);
    expect(m.roofs[0].outlineCells[2]).toEqual([8.2, 6.2]);
    expect(m.roofs[0]).toMatchObject({ x: 135, y: 135, width: 730, height: 530, material: 'tiles', shape: 'hip', hide: 'fade' });
    expect(m.roofs[1].hide).toBe('vision');
  });
});
