import { describe, expect, it } from 'vitest';
import { generateMap } from '../src/gen';
import { buildFoundryScene, FOUNDRY, foundryGridType } from '../src/io/vttExport';
import { createDoc, gridChoiceOf, gridLabel, normalizeDoc, withGridChoice } from '../src/model/doc';
import { dist, gridFor, snapObjectCenter } from '../src/model/geometry';
import {
  HEX_RADIUS,
  SQRT3,
  clipSegment,
  hexAt,
  hexCenter,
  hexCorners,
  hexDistance,
  hexGridSegments,
  hexNeighbors,
  hexesInRadius,
  hexesWithCenterInMap,
  type HexOrientation,
} from '../src/model/hex';
import { hexScatterCount, hexScatterItems } from '../src/model/hexScatter';
import { prefabOrigin } from '../src/model/prefab';
import { getWeight, paintTerrainHexes } from '../src/model/terrain';
import { TERRAIN_SUBDIV } from '../src/model/types';

const ORIENTATIONS: HexOrientation[] = ['pointy', 'flat'];

describe('grille hexagonale : géométrie', () => {
  it('place l\'hexagone (0,0) dans le coin haut-gauche, comme Foundry', () => {
    expect(hexCenter('pointy', 0, 0)).toEqual({ x: 0.5, y: HEX_RADIUS });
    expect(hexCenter('flat', 0, 0)).toEqual({ x: HEX_RADIUS, y: 0.5 });
    // lignes impaires décalées à droite (pointe), colonnes impaires décalées en bas (à plat)
    expect(hexCenter('pointy', 0, 1).x).toBeCloseTo(1);
    expect(hexCenter('flat', 1, 0).y).toBeCloseTo(1);
  });

  it.each(ORIENTATIONS)('%s : deux voisins sont à 1 case l\'un de l\'autre', (o) => {
    const c = { col: 4, row: 3 };
    const center = hexCenter(o, c.col, c.row);
    const ns = hexNeighbors(o, c);
    expect(ns).toHaveLength(6);
    for (const n of ns) {
      expect(dist(center, hexCenter(o, n.col, n.row))).toBeCloseTo(1, 6);
      expect(hexDistance(o, c, n)).toBe(1);
    }
    expect(hexDistance(o, c, { col: 4, row: 3 })).toBe(0);
  });

  it.each(ORIENTATIONS)('%s : chaque point retombe dans son hexagone', (o) => {
    for (let row = -1; row < 6; row++)
      for (let col = -1; col < 6; col++) {
        const c = hexCenter(o, col, row);
        expect(hexAt(o, c)).toEqual({ col, row });
        // un point juste à l'intérieur de chaque sommet appartient encore à l'hexagone
        for (const v of hexCorners(o, col, row)) {
          const inside = { x: c.x + (v.x - c.x) * 0.9, y: c.y + (v.y - c.y) * 0.9 };
          expect(hexAt(o, inside)).toEqual({ col, row });
        }
      }
  });

  it.each(ORIENTATIONS)('%s : la grille couvre la carte sans tracer deux fois un côté', (o) => {
    const segs = hexGridSegments(o, 8, 6);
    expect(segs.length).toBeGreaterThan(50);
    for (const [a, b] of segs) {
      for (const p of [a, b]) {
        expect(p.x).toBeGreaterThanOrEqual(-1e-9);
        expect(p.y).toBeGreaterThanOrEqual(-1e-9);
        expect(p.x).toBeLessThanOrEqual(8 + 1e-9);
        expect(p.y).toBeLessThanOrEqual(6 + 1e-9);
      }
    }
    const keys = segs.map(([a, b]) => [a, b].map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).sort().join('|'));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('découpe un segment au bord de la carte', () => {
    expect(clipSegment({ x: -1, y: 1 }, { x: 3, y: 1 }, 0, 0, 2, 2)).toEqual([{ x: 0, y: 1 }, { x: 2, y: 1 }]);
    expect(clipSegment({ x: -1, y: -1 }, { x: -0.5, y: 3 }, 0, 0, 2, 2)).toBeNull();
  });

  it('trouve les hexagones sous un pinceau', () => {
    const one = hexesInRadius('flat', hexCenter('flat', 3, 3), 0);
    expect(one).toEqual([{ col: 3, row: 3 }]);
    expect(hexesInRadius('flat', hexCenter('flat', 3, 3), 1)).toHaveLength(7);
  });

  it('compte les hexagones dont le centre est sur la carte', () => {
    const cells = hexesWithCenterInMap('pointy', 10, 10 * (SQRT3 / 2));
    expect(cells.length).toBeGreaterThanOrEqual(100);
    for (const c of cells) {
      const p = hexCenter('pointy', c.col, c.row);
      expect(p.x).toBeLessThanOrEqual(10);
    }
  });
});

describe('grille hexagonale : aimant', () => {
  const g = gridFor({ type: 'hex', orientation: 'flat', cellDistance: 5, unit: 'km' });

  it('aimante au centre, aux sommets et aux milieux des côtés', () => {
    const c = hexCenter('flat', 2, 2);
    expect(dist(g.snapCenter({ x: c.x + 0.2, y: c.y - 0.2 }), c)).toBeLessThan(1e-3);
    const corner = hexCorners('flat', 2, 2)[0];
    expect(dist(g.snapCorner({ x: corner.x - 0.05, y: corner.y + 0.02 }), corner)).toBeLessThan(1e-3);
    const half = g.snapHalf({ x: c.x + 0.02, y: c.y + 0.03 });
    expect(dist(half, c)).toBeLessThan(1e-3);
    expect(g.cellAt(c)).toEqual({ col: 2, row: 2 });
  });

  it('centre les objets et les prefabs dans l\'hexagone', () => {
    const c = hexCenter('flat', 5, 1);
    const p = snapObjectCenter({ x: c.x + 0.3, y: c.y }, { w: 2, h: 2 }, g);
    expect(dist(p, c)).toBeLessThan(1e-3);
    const o = prefabOrigin({ width: 4, height: 3 }, { x: c.x - 0.2, y: c.y + 0.1 }, true, g);
    expect(o.x + 2).toBeCloseTo(c.x, 3);
    expect(o.y + 1.5).toBeCloseTo(c.y, 3);
    // sans aimant ou en grille carrée : comportement inchangé
    expect(prefabOrigin({ width: 5, height: 4 }, { x: 10.2, y: 7.9 }, true)).toEqual({ x: 8, y: 6 });
    expect(snapObjectCenter({ x: 4.2, y: 4.8 }, { w: 1, h: 1 })).toEqual({ x: 4.5, y: 4.5 });
  });

  it('retombe sur la grille carrée quand la carte est carrée', () => {
    expect(gridFor({ type: 'square', cellDistance: 1.5, unit: 'm' }).type).toBe('square');
    expect(gridFor('square').snapCorner({ x: 2.4, y: 3.6 })).toEqual({ x: 2, y: 4 });
  });
});

describe('grille hexagonale : réglages de la carte', () => {
  it('passe d\'une grille à l\'autre en gardant la distance', () => {
    const doc = createDoc();
    doc.grid = withGridChoice({ type: 'square', cellDistance: 5, unit: 'km' }, 'hex-pointy');
    expect(doc.grid).toEqual({ type: 'hex', orientation: 'pointy', cellDistance: 5, unit: 'km' });
    expect(gridChoiceOf(doc.grid)).toBe('hex-pointy');
    expect(gridLabel(doc.grid)).toBe('Hexagones pointe en haut · 1 hexagone = 5 km');
    expect(withGridChoice(doc.grid, 'square')).toEqual({ type: 'square', cellDistance: 5, unit: 'km' });
    expect(gridLabel({ type: 'square', cellDistance: 1.5, unit: 'm' })).toBe('Grille carrée · 1 case = 1,5 m');
  });

  it('garde la grille hexagonale à l\'ouverture d\'un fichier', () => {
    const doc = createDoc();
    doc.grid = { type: 'hex', orientation: 'flat', cellDistance: 10, unit: 'mi' };
    expect(normalizeDoc(JSON.parse(JSON.stringify(doc))).grid).toEqual(doc.grid);
  });
});

describe('grille hexagonale : terrain et semis', () => {
  it('remplit un hexagone entier, net au centre, rien au-delà', () => {
    const doc = createDoc({ width: 8, height: 8 });
    const t = doc.levels[0].terrain;
    const cell = { col: 3, row: 3 };
    const changed = paintTerrainHexes(t, 8, 8, { textureId: 'desert', orientation: 'flat', cells: [cell], strength: 1 });
    expect(changed).toBe(true);
    const layer = t.layers.find((l) => l.textureId === 'desert')!;
    const c = hexCenter('flat', 3, 3);
    const S = TERRAIN_SUBDIV;
    expect(getWeight(layer, Math.floor(c.x * S), Math.floor(c.y * S))).toBe(255);
    // deux hexagones plus loin : intact
    const far = hexCenter('flat', 5, 3);
    expect(getWeight(layer, Math.floor(far.x * S), Math.floor(far.y * S))).toBe(0);
    // la gomme retire tout
    paintTerrainHexes(t, 8, 8, { textureId: 'desert', orientation: 'flat', cells: [cell], strength: 1, erase: true });
    expect(getWeight(layer, Math.floor(c.x * S), Math.floor(c.y * S))).toBe(0);
  });

  it('sème un symbole par hexagone pour les montagnes, un bosquet pour les forêts', () => {
    expect(hexScatterCount(1.25, 1)).toBe(1);
    expect(hexScatterCount(0.62, 1)).toBe(3);
    let i = 0;
    const rand = () => ((i = (i * 9301 + 49297) % 233280) / 233280);
    const fp = () => ({ w: 2, h: 2 });
    const mountains = hexScatterItems('pointy', { col: 2, row: 2 }, { assets: ['r-montagne-1'], spacing: 1.25 }, { density: 1, scale: 1, rand, footprint: fp });
    expect(mountains).toHaveLength(1);
    expect(dist(mountains[0].position, hexCenter('pointy', 2, 2))).toBeLessThan(0.1);
    expect(mountains[0].scale).toBeLessThan(0.7);
    const trees = hexScatterItems('pointy', { col: 2, row: 2 }, { assets: ['r-feuillu-1'], spacing: 0.62 }, { density: 1, scale: 1, rand, footprint: () => ({ w: 1, h: 1 }) });
    expect(trees).toHaveLength(3);
    for (const t of trees) expect(hexAt('pointy', t.position)).toEqual({ col: 2, row: 2 });
  });
});

describe('grille hexagonale : génération de région', () => {
  it.each(['hex-flat', 'hex-pointy'] as const)('%s : lieux et symboles au centre des hexagones', (grid) => {
    const doc = generateMap({ kind: 'region', seed: 'hexland', size: 'small', density: 1, shape: 'continent', grid });
    const o: HexOrientation = grid === 'hex-pointy' ? 'pointy' : 'flat';
    expect(doc.grid.type).toBe('hex');
    expect(doc.grid.orientation).toBe(o);
    const lv = doc.levels[0];
    const sites = lv.objects.filter((ob) => ['r-chateau', 'r-ville', 'r-village', 'r-port'].includes(ob.assetId));
    expect(sites.length).toBeGreaterThanOrEqual(3);
    for (const s of sites) {
      const h = hexAt(o, s.position);
      expect(dist(s.position, hexCenter(o, h.col, h.row))).toBeLessThan(0.02);
    }
    const mountains = lv.objects.filter((ob) => ob.assetId.startsWith('r-montagne') || ob.assetId.startsWith('r-pic'));
    expect(mountains.length).toBeGreaterThan(3);
    // jamais deux montagnes dans le même hexagone
    const cells = mountains.map((m) => hexAt(o, m.position)).map((h) => `${h.col},${h.row}`);
    expect(new Set(cells).size).toBe(cells.length);
  });

  it('reste identique pour une même graine, et inchangé sans hexagones', () => {
    const a = generateMap({ kind: 'region', seed: 'hexland', size: 'small', density: 1, shape: 'island', grid: 'hex-flat' });
    const b = generateMap({ kind: 'region', seed: 'hexland', size: 'small', density: 1, shape: 'island', grid: 'hex-flat' });
    expect(a.levels[0].objects.map((o) => [o.assetId, o.position])).toEqual(b.levels[0].objects.map((o) => [o.assetId, o.position]));
    const sq = generateMap({ kind: 'region', seed: 'hexland', size: 'small', density: 1, shape: 'island' });
    expect(sq.grid.type).toBe('square');
  });
});

describe('grille hexagonale : export Foundry v12', () => {
  it('règle la scène en hexagones de la taille d\'une case', () => {
    const doc = createDoc({ width: 10, height: 8 });
    expect(foundryGridType(doc)).toBe(FOUNDRY.GRID_SQUARE);
    doc.grid = { type: 'hex', orientation: 'pointy', cellDistance: 5, unit: 'km' };
    expect(foundryGridType(doc)).toBe(FOUNDRY.GRID_HEXODDR);
    const scene = buildFoundryScene(doc, { walls: [], doors: [], lights: [] }, { ppc: 140, imagePath: 'x.webp', ambientLight: 1 });
    expect(scene.grid).toMatchObject({ type: 2, size: 140, distance: 5, units: 'km' });
    expect(scene.padding).toBe(0);
    expect(scene.shiftX).toBe(0);
    doc.grid.orientation = 'flat';
    expect(buildFoundryScene(doc, { walls: [], doors: [], lights: [] }, { ppc: 140, imagePath: 'x.webp', ambientLight: 1 }).grid.type).toBe(4);
  });
});
