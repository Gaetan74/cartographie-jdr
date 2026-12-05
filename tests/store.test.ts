import { beforeEach, describe, expect, it } from 'vitest';
import { createDoc } from '../src/model/doc';
import { useEditor } from '../src/state/store';

const st = () => useEditor.getState();
const addWall = () =>
  st().edit((lv) => {
    lv.walls.push({ id: `w${lv.walls.length}`, layerId: lv.layers[0].id, points: [{ x: 0, y: 0 }, { x: 1, y: 0 }], closed: false, style: 'stone', thickness: 0.25, blocksSight: true, blocksMovement: true });
  });
const walls = () => st().doc.levels[0].walls.length;

describe('historique', () => {
  beforeEach(() => st().loadDoc(createDoc()));

  it('annule et rétablit', () => {
    addWall();
    addWall();
    expect(walls()).toBe(2);
    st().undo();
    expect(walls()).toBe(1);
    st().undo();
    expect(walls()).toBe(0);
    st().undo();
    expect(walls()).toBe(0);
    st().redo();
    st().redo();
    expect(walls()).toBe(2);
  });

  it('une nouvelle action efface le futur', () => {
    addWall();
    st().undo();
    addWall();
    expect(st().future).toHaveLength(0);
  });

  it("un geste (glisser, coup de pinceau) ne fait qu'une entrée", () => {
    st().beginGesture();
    addWall();
    addWall();
    addWall();
    st().endGesture();
    expect(walls()).toBe(3);
    expect(st().past).toHaveLength(1);
    st().undo();
    expect(walls()).toBe(0);
  });

  it('un geste annulé revient à l\'état de départ', () => {
    addWall();
    st().beginGesture();
    addWall();
    st().cancelGesture();
    expect(walls()).toBe(1);
    expect(st().past).toHaveLength(1);
  });

  it('regroupe les réglages successifs du même élément', () => {
    st().editDoc((d) => void (d.name = 'A'), 'name');
    st().editDoc((d) => void (d.name = 'AB'), 'name');
    st().editDoc((d) => void (d.name = 'ABC'), 'name');
    expect(st().past).toHaveLength(1);
    st().undo();
    expect(st().doc.name).toBe('Nouvelle carte');
  });

  it("une modification sans effet ne crée pas d'entrée", () => {
    st().edit(() => {});
    expect(st().past).toHaveLength(0);
  });

  it('charger une carte vide l\'historique', () => {
    addWall();
    st().loadDoc(createDoc({ name: 'Autre' }));
    expect(st().past).toHaveLength(0);
    expect(st().doc.name).toBe('Autre');
  });
});
