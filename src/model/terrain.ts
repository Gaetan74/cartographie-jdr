import { TERRAIN_CHUNK, TERRAIN_SUBDIV, type TerrainData, type TerrainLayer, type Vec2 } from './types';

export const chunkKey = (cx: number, cy: number) => `${cx},${cy}`;

export function terrainSize(mapW: number, mapH: number) {
  return { w: mapW * TERRAIN_SUBDIV, h: mapH * TERRAIN_SUBDIV };
}

/** Poids 0–255 d'une sous-case pour une couche */
export function getWeight(layer: TerrainLayer, sx: number, sy: number): number {
  const cx = Math.floor(sx / TERRAIN_CHUNK);
  const cy = Math.floor(sy / TERRAIN_CHUNK);
  const chunk = layer.chunks[chunkKey(cx, cy)];
  if (!chunk) return 0;
  return chunk[(sy - cy * TERRAIN_CHUNK) * TERRAIN_CHUNK + (sx - cx * TERRAIN_CHUNK)];
}

export interface BrushStroke {
  textureId: string;
  /** Centre en cases */
  center: Vec2;
  /** Rayon en cases */
  radius: number;
  /** 0–1 : force par application */
  strength: number;
  /** 0 = bord net, 1 = très doux */
  softness: number;
  /** true = gomme : retire toutes les textures peintes (le fond réapparaît) */
  erase?: boolean;
}

/**
 * Applique un coup de pinceau. Les données doivent être un brouillon Immer
 * (ou un objet mutable) : seuls les blocs touchés sont modifiés.
 * Retourne true si quelque chose a changé.
 *
 * Principe des fondus : chaque texture a un poids par sous-case ; au rendu,
 * les couches sont empilées avec ce poids comme opacité, lissé entre
 * sous-cases. Peindre une texture augmente son poids et diminue celui des
 * autres couches, pour qu'elle passe au-dessus.
 */
export function paintTerrain(terrain: TerrainData, mapW: number, mapH: number, stroke: BrushStroke): boolean {
  const { w, h } = terrainSize(mapW, mapH);
  let target: TerrainLayer | undefined;
  if (!stroke.erase) {
    if (stroke.textureId === terrain.baseTextureId) {
      // peindre la texture de fond revient à gommer les autres
      return paintTerrain(terrain, mapW, mapH, { ...stroke, erase: true });
    }
    target = terrain.layers.find((l) => l.textureId === stroke.textureId);
    if (!target) {
      target = { textureId: stroke.textureId, chunks: {} };
      terrain.layers.push(target);
      target = terrain.layers[terrain.layers.length - 1];
    }
  }
  const r = stroke.radius * TERRAIN_SUBDIV;
  const cx = stroke.center.x * TERRAIN_SUBDIV;
  const cy = stroke.center.y * TERRAIN_SUBDIV;
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(w - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(h - 1, Math.ceil(cy + r));
  const hard = 1 - Math.max(0, Math.min(1, stroke.softness));
  let changed = false;

  for (let sy = y0; sy <= y1; sy++) {
    for (let sx = x0; sx <= x1; sx++) {
      const d = Math.hypot(sx + 0.5 - cx, sy + 0.5 - cy) / Math.max(r, 0.0001);
      if (d > 1) continue;
      // plein jusqu'à `hard`, puis décroissance douce jusqu'au bord
      const falloff = d <= hard ? 1 : 1 - smooth((d - hard) / Math.max(1 - hard, 0.0001));
      const a = falloff * stroke.strength;
      if (a <= 0.002) continue;
      for (const layer of terrain.layers) {
        const isTarget = layer === target;
        const cur = getWeight(layer, sx, sy);
        const next = isTarget ? cur + (255 - cur) * a : cur * (1 - a);
        const v = Math.round(next);
        if (v !== cur) {
          setWeight(layer, sx, sy, v);
          changed = true;
        }
      }
    }
  }
  return changed;
}

function smooth(t: number) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

export function setWeight(layer: TerrainLayer, sx: number, sy: number, v: number) {
  const cx = Math.floor(sx / TERRAIN_CHUNK);
  const cy = Math.floor(sy / TERRAIN_CHUNK);
  const key = chunkKey(cx, cy);
  let chunk = layer.chunks[key];
  if (!chunk) {
    if (v === 0) return;
    layer.chunks[key] = new Array(TERRAIN_CHUNK * TERRAIN_CHUNK).fill(0);
    chunk = layer.chunks[key];
  }
  chunk[(sy - cy * TERRAIN_CHUNK) * TERRAIN_CHUNK + (sx - cx * TERRAIN_CHUNK)] = v;
}

/** Remplit un tableau RGBA (alpha = poids) pour une couche, utilisé au rendu */
export function layerAlphaMask(layer: TerrainLayer, mapW: number, mapH: number): Uint8ClampedArray {
  const { w, h } = terrainSize(mapW, mapH);
  const data = new Uint8ClampedArray(w * h * 4);
  for (const [key, chunk] of Object.entries(layer.chunks)) {
    const [cx, cy] = key.split(',').map(Number);
    for (let y = 0; y < TERRAIN_CHUNK; y++) {
      const sy = cy * TERRAIN_CHUNK + y;
      if (sy >= h) break;
      for (let x = 0; x < TERRAIN_CHUNK; x++) {
        const sx = cx * TERRAIN_CHUNK + x;
        if (sx >= w) break;
        const v = chunk[y * TERRAIN_CHUNK + x];
        if (!v) continue;
        const i = (sy * w + sx) * 4;
        data[i] = 255;
        data[i + 1] = 255;
        data[i + 2] = 255;
        data[i + 3] = v;
      }
    }
  }
  return data;
}
