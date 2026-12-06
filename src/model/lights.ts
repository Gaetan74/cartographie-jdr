// Lumière des objets : torches, lampadaires, bougies, cristaux…
// Utilisé par l'éditeur (halo, aperçu de nuit) et par les exports VTT
// (lumières automatiques). Module pur, sans DOM.

import { DECOR_LIGHTS } from '../assets/decors';
import { dist } from './geometry';
import type { AssetDef, Layer, Level, PlacedObject, Vec2 } from './types';

/** Animations reconnues par Foundry v12 (`null` = lumière fixe) */
export type LightAnimation = 'torch' | 'flame' | 'pulse' | 'none';

export interface LightPreset {
  /** Rayons en cases */
  bright: number;
  dim: number;
  color: string;
  animation: LightAnimation;
  /** Intensité par défaut (0–1) */
  intensity?: number;
  /**
   * Plusieurs foyers (guirlande, lampadaire double…) : décalages en cases
   * depuis le centre de l'objet, avant rotation. Défaut : un foyer au centre.
   */
  spots?: Vec2[];
}

/** Lumières des objets intégrés (rayons en cases) */
export const LIGHT_PRESETS: Record<string, LightPreset> = {
  torche: { bright: 2, dim: 4, color: '#ff9c3a', animation: 'torch' },
  brasero: { bright: 3, dim: 6, color: '#ff8a2a', animation: 'torch' },
  'feu-camp': { bright: 4, dim: 8, color: '#ff8f33', animation: 'torch' },
  cheminee: { bright: 3, dim: 6, color: '#ff9440', animation: 'torch' },
  poele: { bright: 1, dim: 2, color: '#ff8a2a', animation: 'flame' },
  chandelier: { bright: 1.5, dim: 3, color: '#ffd27a', animation: 'flame' },
  lanterne: { bright: 2, dim: 4, color: '#ffcf6e', animation: 'flame' },
  // ─── éclairage des rues et des maisons ───
  lampadaire: { bright: 3, dim: 6, color: '#ffd27a', animation: 'flame' },
  'lampadaire-double': {
    bright: 2.5, dim: 5.5, color: '#ffd27a', animation: 'flame',
    spots: [{ x: -0.3, y: 0 }, { x: 0.3, y: 0 }],
  },
  'lampadaire-fer': { bright: 3, dim: 6, color: '#ffc861', animation: 'flame' },
  applique: { bright: 1.5, dim: 3.5, color: '#ffc861', animation: 'flame', spots: [{ x: 0, y: 0.1 }] },
  'enseigne-lumineuse': { bright: 1.5, dim: 3.5, color: '#ffc861', animation: 'flame', spots: [{ x: 0.28, y: 0.22 }] },
  'lanterne-papier': { bright: 1.5, dim: 3, color: '#ff8a5c', animation: 'flame' },
  guirlande: {
    bright: 1.5, dim: 3, color: '#ffc47a', animation: 'flame',
    spots: [{ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }],
  },
  bougie: { bright: 0.5, dim: 1.5, color: '#ffd68a', animation: 'flame', intensity: 0.7 },
  bougies: { bright: 1, dim: 2.5, color: '#ffd27a', animation: 'flame' },
  candelabre: { bright: 1.5, dim: 3.5, color: '#ffd27a', animation: 'flame' },
  'lampe-huile': { bright: 1, dim: 2.5, color: '#ffc861', animation: 'flame' },
  torchere: { bright: 2.5, dim: 5, color: '#ff9c3a', animation: 'torch' },
  'vasque-feu': { bright: 3, dim: 6, color: '#ff8a2a', animation: 'torch' },
  'feu-joie': { bright: 6, dim: 12, color: '#ff8f33', animation: 'torch' },
  'lanterne-pierre': { bright: 1.5, dim: 3.5, color: '#ffcf6e', animation: 'flame' },
  'cristal-lumineux': { bright: 2, dim: 4.5, color: '#7fd8ff', animation: 'pulse' },
  'orbe-magique': { bright: 2, dim: 5, color: '#c69bff', animation: 'pulse' },
  'champignons-lumineux': { bright: 1, dim: 3, color: '#7dffc8', animation: 'pulse', intensity: 0.6 },
  // ─── décors à thème (forge, temple, bibliothèque) ───
  ...DECOR_LIGHTS,
};

export const DEFAULT_LIGHT_PRESET: LightPreset = { bright: 2, dim: 4, color: '#ffb547', animation: 'flame' };
const LIGHT_TAGS = ['lumière', 'torche', 'lanterne', 'bougie', 'lampe'];

/** Préréglage de lumière d'un asset, ou null s'il n'éclaire pas */
export function lightPresetFor(asset: AssetDef | undefined): LightPreset | null {
  if (!asset || asset.category === 'region') return null;
  if (LIGHT_PRESETS[asset.id]) return LIGHT_PRESETS[asset.id];
  if (asset.category === 'lumieres' || asset.tags.some((t) => LIGHT_TAGS.includes(t))) return DEFAULT_LIGHT_PRESET;
  return null;
}

/** Foyer de lumière, déduit d'un objet ou posé à la main */
export interface LightSpot {
  position: Vec2;
  bright: number;
  dim: number;
  color: string;
  intensity: number;
  animation: LightAnimation;
  /** Déduite d'un objet (torche, feu…) plutôt que posée à la main */
  auto: boolean;
  layerId: string;
}

/** Position d'un foyer d'objet : décalage tourné, mis à l'échelle, en miroir */
function spotPosition(obj: PlacedObject, off: Vec2): Vec2 {
  const x = (obj.mirror ? -off.x : off.x) * obj.scale;
  const y = off.y * obj.scale;
  const a = (obj.rotation * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: obj.position.x + x * c - y * s, y: obj.position.y + x * s + y * c };
}

export function layerShown(layers: Layer[], layerId: string, mode: 'gm' | 'player'): boolean {
  const l = layers.find((x) => x.id === layerId);
  return !!l && l.visible && (mode === 'gm' || l.playerVisible);
}

/**
 * Toutes les lumières d'un niveau : celles posées à la main, puis celles des
 * objets lumineux allumés. Une lumière posée sur un objet le remplace.
 */
export function collectLights(
  level: Level,
  getAsset: (id: string) => AssetDef | undefined,
  usable: (layerId: string) => boolean,
  /** Vue joueur : les objets cachés n'éclairent pas (ils trahiraient leur place) */
  mode: 'gm' | 'player' = 'gm',
): LightSpot[] {
  const out: LightSpot[] = [];
  const manual = level.lights.filter((l) => usable(l.layerId));
  for (const l of manual) {
    out.push({
      position: l.position,
      bright: l.brightRadius,
      dim: Math.max(l.dimRadius, l.brightRadius),
      color: l.color,
      intensity: l.intensity,
      animation: 'none',
      auto: false,
      layerId: l.layerId,
    });
  }
  for (const obj of level.objects) {
    if (obj.lightOff || !usable(obj.layerId) || (mode === 'player' && obj.hidden)) continue;
    const preset = lightPresetFor(getAsset(obj.assetId));
    if (!preset) continue;
    if (manual.some((l) => dist(l.position, obj.position) < 0.75)) continue;
    for (const off of preset.spots ?? [{ x: 0, y: 0 }]) {
      out.push({
        position: spotPosition(obj, off),
        bright: preset.bright,
        dim: preset.dim,
        color: preset.color,
        intensity: preset.intensity ?? 0.8,
        animation: preset.animation,
        auto: true,
        layerId: obj.layerId,
      });
    }
  }
  return out;
}
