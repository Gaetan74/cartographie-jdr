import { describe, expect, it } from 'vitest';
import { createDoc, layerOfKind } from '../src/model/doc';
import { BUILTIN_ASSETS } from '../src/assets/builtin';
import { LIGHT_PRESETS, collectLights, lightPresetFor } from '../src/model/lights';
import { buildFoundryScene, collectVttData } from '../src/io/vttExport';
import type { AssetDef, PlacedObject } from '../src/model/types';

const byId = new Map(BUILTIN_ASSETS.map((a) => [a.id, a]));
const get = (id: string): AssetDef | undefined => byId.get(id);

const NEW_LIGHTS = [
  'lampadaire', 'lampadaire-double', 'lampadaire-fer', 'applique', 'enseigne-lumineuse', 'lanterne-papier', 'guirlande',
  'bougie', 'bougies', 'candelabre', 'lampe-huile', 'torchere', 'vasque-feu', 'feu-joie', 'lanterne-pierre',
  'cristal-lumineux', 'orbe-magique', 'champignons-lumineux',
];

function obj(assetId: string, x: number, y: number, extra: Partial<PlacedObject> = {}): PlacedObject {
  return { id: `${assetId}-${x}-${y}`, layerId: '', assetId, position: { x, y }, rotation: 0, scale: 1, mirror: false, blocksSight: false, ...extra };
}

function level(objects: PlacedObject[]) {
  const doc = createDoc({ name: 'Rue', width: 12, height: 8 });
  const lv = doc.levels[0];
  const layer = layerOfKind(lv, 'objects');
  lv.objects.push(...objects.map((o) => ({ ...o, layerId: layer.id })));
  return { doc, lv };
}

describe('objets lumineux', () => {
  it('chaque nouvel objet existe, est rangé dans Lumières et éclaire', () => {
    for (const id of NEW_LIGHTS) {
      const a = get(id);
      expect(a, id).toBeDefined();
      expect(a!.category).toBe('lumieres');
      expect(LIGHT_PRESETS[id], id).toBeDefined();
      expect(lightPresetFor(a)).toBe(LIGHT_PRESETS[id]);
      expect(a!.url.startsWith('data:image/svg+xml')).toBe(true);
    }
  });

  it('les rayons sont cohérents (faible ≥ vif > 0)', () => {
    for (const [id, p] of Object.entries(LIGHT_PRESETS)) {
      expect(p.bright, id).toBeGreaterThan(0);
      expect(p.dim, id).toBeGreaterThanOrEqual(p.bright);
      expect(p.color, id).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('une guirlande donne trois foyers, tournés avec elle', () => {
    const { lv } = level([obj('guirlande', 5, 4, { rotation: 90 })]);
    const spots = collectLights(lv, get, () => true);
    expect(spots).toHaveLength(3);
    const ys = spots.map((s) => Math.round(s.position.y * 100) / 100).sort((a, b) => a - b);
    expect(ys).toEqual([3, 4, 5]);
    for (const s of spots) expect(s.position.x).toBeCloseTo(5);
  });

  it('un objet éteint ne donne aucune lumière', () => {
    const { lv } = level([obj('lampadaire', 2, 2), obj('lampadaire', 6, 2, { lightOff: true })]);
    expect(collectLights(lv, get, () => true)).toHaveLength(1);
    expect(collectVttData(lv, get).lights).toHaveLength(1);
  });

  it('les cristaux pulsent dans Foundry, les réverbères vacillent', () => {
    const { doc, lv } = level([obj('cristal-lumineux', 2, 2), obj('lampadaire', 6, 2)]);
    const data = collectVttData(lv, get);
    const scene = buildFoundryScene(doc, data, { ppc: 100, imagePath: 'x.png', ambientLight: 0.2 }) as unknown as {
      lights: { config: { color: string; animation: { type: string | null } } }[];
    };
    const types = scene.lights.map((l) => [l.config.color, l.config.animation.type]);
    expect(types).toContainEqual(['#7fd8ff', 'pulse']);
    expect(types).toContainEqual(['#ffd27a', 'flame']);
  });
});
