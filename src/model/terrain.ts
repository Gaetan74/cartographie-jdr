import { hexAt, hexBox, hexCenter, type HexCell, type HexOrientation } from './hex';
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
  const r = stroke.radius * TERRAIN_SUBDIV;
  const cx = stroke.center.x * TERRAIN_SUBDIV;
  const cy = stroke.center.y * TERRAIN_SUBDIV;
  const hard = 1 - Math.max(0, Math.min(1, stroke.softness));
  return applyTerrain(terrain, mapW, mapH, stroke, { x0: Math.floor(cx - r), y0: Math.floor(cy - r), x1: Math.ceil(cx + r), y1: Math.ceil(cy + r) }, (sx, sy) => {
    const d = Math.hypot(sx + 0.5 - cx, sy + 0.5 - cy) / Math.max(r, 0.0001);
    if (d > 1) return 0;
    // plein jusqu'à `hard`, puis décroissance douce jusqu'au bord
    const falloff = d <= hard ? 1 : 1 - smooth((d - hard) / Math.max(1 - hard, 0.0001));
    return falloff * stroke.strength;
  });
}

/**
 * Remplit l'intérieur d'un polygone (en cases) d'une texture, bord net :
 * le sol d'une pièce. Chaque sous-case est remplie si son centre est dedans.
 */
export function paintTerrainPolygon(terrain: TerrainData, mapW: number, mapH: number, textureId: string, polygon: Vec2[]): boolean {
  if (polygon.length < 3) return false;
  const xs = polygon.map((p) => p.x * TERRAIN_SUBDIV);
  const ys = polygon.map((p) => p.y * TERRAIN_SUBDIV);
  const rect = { x0: Math.floor(Math.min(...xs)), y0: Math.floor(Math.min(...ys)), x1: Math.ceil(Math.max(...xs)), y1: Math.ceil(Math.max(...ys)) };
  return applyTerrain(terrain, mapW, mapH, { textureId }, rect, (sx, sy) => {
    const px = (sx + 0.5) / TERRAIN_SUBDIV;
    const py = (sy + 0.5) / TERRAIN_SUBDIV;
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const a = polygon[i];
      const b = polygon[j];
      if (a.y > py !== b.y > py && px < ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside ? 1 : 0;
  });
}

export interface HexStroke {
  textureId: string;
  orientation: HexOrientation;
  /** Hexagones à remplir */
  cells: HexCell[];
  strength: number;
  erase?: boolean;
}

/**
 * Remplit des hexagones entiers (grille hexagonale). Chaque sous-case reçoit
 * la part de sa surface qui tombe dans les hexagones choisis : le bord reste
 * net sans faire d'escalier.
 */
export function paintTerrainHexes(terrain: TerrainData, mapW: number, mapH: number, stroke: HexStroke): boolean {
  if (!stroke.cells.length) return false;
  const o = stroke.orientation;
  const keys = new Set(stroke.cells.map((c) => `${c.col},${c.row}`));
  const box = hexBox(o);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const c of stroke.cells) {
    const p = hexCenter(o, c.col, c.row);
    x0 = Math.min(x0, p.x - box.w / 2);
    y0 = Math.min(y0, p.y - box.h / 2);
    x1 = Math.max(x1, p.x + box.w / 2);
    y1 = Math.max(y1, p.y + box.h / 2);
  }
  const S = TERRAIN_SUBDIV;
  const OFF = [0.25, 0.75];
  return applyTerrain(terrain, mapW, mapH, stroke, { x0: Math.floor(x0 * S), y0: Math.floor(y0 * S), x1: Math.ceil(x1 * S), y1: Math.ceil(y1 * S) }, (sx, sy) => {
    let inside = 0;
    for (const ox of OFF)
      for (const oy of OFF) {
        const h = hexAt(o, { x: (sx + ox) / S, y: (sy + oy) / S });
        if (keys.has(`${h.col},${h.row}`)) inside++;
      }
    return (inside / 4) * stroke.strength;
  });
}

/**
 * Cœur des pinceaux : `alphaAt` donne la force (0–1) à appliquer sur chaque
 * sous-case du rectangle (en sous-cases, bornes incluses).
 */
function applyTerrain(
  terrain: TerrainData,
  mapW: number,
  mapH: number,
  stroke: { textureId: string; erase?: boolean },
  rect: { x0: number; y0: number; x1: number; y1: number },
  alphaAt: (sx: number, sy: number) => number,
): boolean {
  const { w, h } = terrainSize(mapW, mapH);
  let target: TerrainLayer | undefined;
  if (!stroke.erase) {
    if (stroke.textureId === terrain.baseTextureId) {
      // peindre la texture de fond revient à gommer les autres
      return applyTerrain(terrain, mapW, mapH, { ...stroke, erase: true }, rect, alphaAt);
    }
    target = terrain.layers.find((l) => l.textureId === stroke.textureId);
    if (!target) {
      target = { textureId: stroke.textureId, chunks: {} };
      terrain.layers.push(target);
      target = terrain.layers[terrain.layers.length - 1];
    }
  }
  const x0 = Math.max(0, rect.x0);
  const x1 = Math.min(w - 1, rect.x1);
  const y0 = Math.max(0, rect.y0);
  const y1 = Math.min(h - 1, rect.y1);
  let changed = false;

  for (let sy = y0; sy <= y1; sy++) {
    for (let sx = x0; sx <= x1; sx++) {
      const a = alphaAt(sx, sy);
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
