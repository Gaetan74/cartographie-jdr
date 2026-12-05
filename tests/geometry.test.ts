import { describe, expect, it } from 'vitest';
import {
  cutWall,
  nearestWallSegment,
  nearestWallVertex,
  openingGeometry,
  placeOpening,
  rectangleRoom,
  snapObjectCenter,
  squareGrid,
  wallSegments,
} from '../src/model/geometry';
import type { Opening, Wall } from '../src/model/types';

const wall = (points: [number, number][], closed = false): Wall => ({
  id: 'w1', layerId: 'L', points: points.map(([x, y]) => ({ x, y })), closed, style: 'stone', thickness: 0.25, blocksSight: true, blocksMovement: true,
});
const door = (o: Partial<Opening>): Opening => ({ id: 'o1', wallId: 'w1', segment: 0, offset: 1.5, width: 1, kind: 'door', state: 'closed', ...o });

describe('grille carrée', () => {
  it('aimante sur coins, centres et demi-cases', () => {
    expect(squareGrid.snapCorner({ x: 2.4, y: 3.6 })).toEqual({ x: 2, y: 4 });
    expect(squareGrid.snapCenter({ x: 2.9, y: 3.1 })).toEqual({ x: 2.5, y: 3.5 });
    expect(squareGrid.snapHalf({ x: 2.3, y: 3.8 })).toEqual({ x: 2.5, y: 4 });
    expect(squareGrid.cellAt({ x: 2.9, y: 0.1 })).toEqual({ col: 2, row: 0 });
  });

  it("centre un objet impair dans une case et un objet pair sur une ligne", () => {
    expect(snapObjectCenter({ x: 4.2, y: 4.8 }, { w: 1, h: 1 })).toEqual({ x: 4.5, y: 4.5 });
    expect(snapObjectCenter({ x: 4.2, y: 4.8 }, { w: 2, h: 3 })).toEqual({ x: 4, y: 4.5 });
  });
});

describe('murs', () => {
  it('une pièce rectangulaire a 4 coins dans le bon ordre', () => {
    expect(rectangleRoom({ x: 5, y: 4 }, { x: 1, y: 1 })).toEqual([
      { x: 1, y: 1 }, { x: 5, y: 1 }, { x: 5, y: 4 }, { x: 1, y: 4 },
    ]);
  });

  it('un mur fermé a un segment de retour', () => {
    expect(wallSegments(wall([[0, 0], [4, 0], [4, 3]], true))).toHaveLength(3);
    expect(wallSegments(wall([[0, 0], [4, 0], [4, 3]]))).toHaveLength(2);
  });

  it('une porte coupe le mur', () => {
    const w = wall([[0, 0], [4, 0]]);
    const pieces = cutWall(w, [door({ offset: 1.5, width: 1 })]);
    expect(pieces).toEqual([
      { a: { x: 0, y: 0 }, b: { x: 1, y: 0 } },
      { a: { x: 2, y: 0 }, b: { x: 4, y: 0 } },
    ]);
  });

  it('une porte secrète ne coupe pas le mur quand on le demande', () => {
    const w = wall([[0, 0], [4, 0]]);
    expect(cutWall(w, [door({ kind: 'secret' })], true)).toHaveLength(1);
    expect(cutWall(w, [door({ kind: 'secret' })], false)).toHaveLength(2);
  });

  it('ignore les ouvertures des autres murs', () => {
    const w = wall([[0, 0], [4, 0]]);
    expect(cutWall(w, [door({ wallId: 'autre' })])).toHaveLength(1);
  });

  it("trouve le segment le plus proche et y place l'ouverture alignée sur la case", () => {
    const w = wall([[0, 0], [6, 0], [6, 4]]);
    const hit = nearestWallSegment([w], { x: 6.2, y: 2.3 }, 0.5)!;
    expect(hit.segment).toBe(1);
    expect(hit.offset).toBeCloseTo(2.3);
    expect(placeOpening(hit, 1, true)).toEqual({ offset: 2.5, width: 1 });
    expect(placeOpening(hit, 2, true)).toEqual({ offset: 2, width: 2 });
    // trop près du bout : l'ouverture est ramenée dans le segment
    const end = nearestWallSegment([w], { x: 6, y: 3.9 }, 0.5)!;
    expect(placeOpening(end, 2, true)!.offset).toBe(3);
    expect(nearestWallSegment([w], { x: 3, y: 2 }, 0.5)).toBeNull();
  });

  it("calcule la position d'une ouverture", () => {
    const w = wall([[0, 0], [0, 4]]);
    const g = openingGeometry(w, door({ offset: 2, width: 2 }))!;
    expect(g.a).toEqual({ x: 0, y: 1 });
    expect(g.b).toEqual({ x: 0, y: 3 });
    expect(g.angle).toBeCloseTo(Math.PI / 2);
    expect(openingGeometry(w, door({ segment: 5 }))).toBeNull();
  });

  it('raccroche les tracés aux sommets existants', () => {
    const w = wall([[0, 0], [4, 0]]);
    expect(nearestWallVertex([w], { x: 4.1, y: 0.1 }, 0.25)).toEqual({ x: 4, y: 0 });
    expect(nearestWallVertex([w], { x: 2, y: 0 }, 0.25)).toBeNull();
  });
});
