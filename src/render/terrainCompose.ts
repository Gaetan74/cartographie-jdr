import { TERRAIN_CHUNK, TERRAIN_SUBDIV, type TerrainData } from '../model/types';
import { fbm } from './noise';
import { TILE_CELLS, TILE_PX, terrainTile } from './terrainTextures';

/** Résolution intermédiaire du masque (pixels par case) où l'on ajoute le bord irrégulier */
const MASK_PPC = 16;
const edgeNoise = fbm(256, 8, 3, 4242);
/** Grandes taches de lavis sur toute la carte, pour casser la répétition des tuiles */
const washNoise = fbm(1024, 4, 3, 777);
const WASH_PPC = 4;

/** Zone en cases : [x0, x1[ × [y0, y1[ */
export interface CellRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function fillPattern(ctx: CanvasRenderingContext2D, textureId: string, ppc: number, x: number, y: number, w: number, h: number) {
  const pattern = ctx.createPattern(terrainTile(textureId), 'repeat')!;
  const s = (ppc * TILE_CELLS) / TILE_PX;
  pattern.setTransform(new DOMMatrix([s, 0, 0, s, 0, 0]));
  ctx.fillStyle = pattern;
  ctx.fillRect(x, y, w, h);
}

const washCache = new Map<string, HTMLCanvasElement>();
function washCanvas(mapW: number, mapH: number) {
  const key = `${mapW}x${mapH}`;
  let c = washCache.get(key);
  if (c) return c;
  const w = mapW * WASH_PPC;
  const h = mapH * WASH_PPC;
  c = canvas(w, h);
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = washNoise(x * 6, y * 6);
      const v = Math.max(0, Math.min(255, 128 + (n - 0.5) * 2.4 * 110));
      const i = (y * w + x) * 4;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v + 6;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  washCache.set(key, c);
  return c;
}

/** Zone touchée entre deux états du terrain (null = rien ; 'all' = tout) */
export function terrainDiff(prev: TerrainData | undefined, next: TerrainData): CellRect | 'all' | null {
  if (!prev || prev.baseTextureId !== next.baseTextureId || prev.layers.length > next.layers.length) return 'all';
  const C = TERRAIN_CHUNK;
  // en sous-cases
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const grow = (sx: number, sy: number) => {
    if (sx < x0) x0 = sx;
    if (sy < y0) y0 = sy;
    if (sx + 1 > x1) x1 = sx + 1;
    if (sy + 1 > y1) y1 = sy + 1;
  };
  for (let i = 0; i < next.layers.length; i++) {
    const a = prev.layers[i];
    const b = next.layers[i];
    if (a === b) continue;
    if (a && a.textureId !== b.textureId) return 'all';
    const keys = new Set([...Object.keys(a?.chunks ?? {}), ...Object.keys(b.chunks)]);
    for (const k of keys) {
      const ca = a?.chunks[k];
      const cb = b.chunks[k];
      if (ca === cb) continue;
      const [cx, cy] = k.split(',').map(Number);
      // précise la zone en comparant les valeurs du bloc
      for (let j = 0; j < C * C; j++) {
        if ((ca?.[j] ?? 0) !== (cb?.[j] ?? 0)) grow(cx * C + (j % C), cy * C + Math.floor(j / C));
      }
    }
  }
  if (x1 < x0) return null;
  const S = TERRAIN_SUBDIV;
  return { x0: Math.floor(x0 / S), y0: Math.floor(y0 / S), x1: Math.ceil(x1 / S), y1: Math.ceil(y1 / S) };
}

/** Masque d'une couche sur une zone (en sous-cases), alpha = poids */
function regionMask(layer: TerrainData['layers'][number], sx0: number, sy0: number, sw: number, sh: number): ImageData {
  const img = new ImageData(sw, sh);
  const d = img.data;
  const C = TERRAIN_CHUNK;
  for (let y = 0; y < sh; y++) {
    const sy = sy0 + y;
    const cy = Math.floor(sy / C);
    for (let x = 0; x < sw; x++) {
      const sx = sx0 + x;
      const cx = Math.floor(sx / C);
      const chunk = layer.chunks[`${cx},${cy}`];
      if (!chunk) {
        // saute le reste du bloc vide
        const skip = Math.min(sw - x, (cx + 1) * C - sx) - 1;
        x += skip;
        continue;
      }
      const v = chunk[(sy - cy * C) * C + (sx - cx * C)];
      if (!v) continue;
      const i = (y * sw + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = 255;
      d[i + 3] = v;
    }
  }
  return img;
}

function layerTouches(layer: TerrainData['layers'][number], R: CellRect): boolean {
  const cpc = TERRAIN_CHUNK / TERRAIN_SUBDIV;
  return Object.keys(layer.chunks).some((k) => {
    const [cx, cy] = k.split(',').map(Number);
    return cx * cpc < R.x1 && (cx + 1) * cpc > R.x0 && cy * cpc < R.y1 && (cy + 1) * cpc > R.y0;
  });
}

/**
 * Dessine la zone `region` (en cases) du terrain dans `ctx`, son coin
 * haut-gauche en (0,0). Les poids par sous-case sont lissés puis bruités :
 * les transitions entre textures sont douces et irrégulières, comme des
 * lavis d'aquarelle. Le bruit et les motifs suivent les coordonnées de la
 * carte : des zones voisines se raccordent sans couture.
 */
export function drawTerrainRegion(ctx: CanvasRenderingContext2D, terrain: TerrainData, mapW: number, mapH: number, ppc: number, region: CellRect) {
  const R = region;
  const pxW = (R.x1 - R.x0) * ppc;
  const pxH = (R.y1 - R.y0) * ppc;
  if (pxW <= 0 || pxH <= 0) return;
  const ox = R.x0 * ppc;
  const oy = R.y0 * ppc;

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.translate(-ox, -oy);
  fillPattern(ctx, terrain.baseTextureId, ppc, ox, oy, pxW, pxH);

  // zone du masque : la région plus une case de marge, pour un lissage continu
  const M = { x0: Math.max(0, R.x0 - 1), y0: Math.max(0, R.y0 - 1), x1: Math.min(mapW, R.x1 + 1), y1: Math.min(mapH, R.y1 + 1) };
  const sw = (M.x1 - M.x0) * TERRAIN_SUBDIV;
  const sh = (M.y1 - M.y0) * TERRAIN_SUBDIV;
  const mw = (M.x1 - M.x0) * MASK_PPC;
  const mh = (M.y1 - M.y0) * MASK_PPC;
  let small: HTMLCanvasElement | null = null;
  let mid: HTMLCanvasElement | null = null;
  let layerCanvas: HTMLCanvasElement | null = null;

  for (const layer of terrain.layers) {
    if (!layerTouches(layer, M)) continue;
    small ??= canvas(sw, sh);
    mid ??= canvas(mw, mh);
    layerCanvas ??= canvas(pxW, pxH);
    small.getContext('2d')!.putImageData(regionMask(layer, M.x0 * TERRAIN_SUBDIV, M.y0 * TERRAIN_SUBDIV, sw, sh), 0, 0);
    const mctx = mid.getContext('2d', { willReadFrequently: true })!;
    mctx.clearRect(0, 0, mw, mh);
    mctx.imageSmoothingEnabled = true;
    mctx.imageSmoothingQuality = 'high';
    mctx.drawImage(small, 0, 0, mw, mh);
    const img = mctx.getImageData(0, 0, mw, mh);
    const d = img.data;
    const gx = M.x0 * MASK_PPC;
    const gy = M.y0 * MASK_PPC;
    for (let y = 0; y < mh; y++) {
      for (let x = 0; x < mw; x++) {
        const i = (y * mw + x) * 4 + 3;
        const a = d[i] / 255;
        if (a <= 0) continue;
        const n = edgeNoise(x + gx, y + gy) - 0.5;
        const v = (a - 0.5 + n * 0.55) * 2.2 + 0.5;
        d[i] = Math.max(0, Math.min(255, (v < 0 ? 0 : v > 1 ? 1 : v * v * (3 - 2 * v)) * 255));
      }
    }
    mctx.putImageData(img, 0, 0);
    const lctx = layerCanvas.getContext('2d')!;
    lctx.save();
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, pxW, pxH);
    lctx.translate(-ox, -oy);
    fillPattern(lctx, layer.textureId, ppc, ox, oy, pxW, pxH);
    lctx.globalCompositeOperation = 'destination-in';
    lctx.imageSmoothingEnabled = true;
    lctx.imageSmoothingQuality = 'high';
    lctx.drawImage(mid, 0, 0, mw, mh, M.x0 * ppc, M.y0 * ppc, (M.x1 - M.x0) * ppc, (M.y1 - M.y0) * ppc);
    lctx.restore();
    ctx.drawImage(layerCanvas, ox, oy);
  }

  // lavis : variations douces de lumière à grande échelle
  ctx.globalCompositeOperation = 'soft-light';
  ctx.globalAlpha = 0.55;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    washCanvas(mapW, mapH),
    R.x0 * WASH_PPC, R.y0 * WASH_PPC, (R.x1 - R.x0) * WASH_PPC, (R.y1 - R.y0) * WASH_PPC,
    ox, oy, pxW, pxH,
  );
  ctx.restore();
}

/** Terrain complet d'un niveau dans un nouveau canvas (export) */
export function composeTerrain(terrain: TerrainData, mapW: number, mapH: number, ppc: number): HTMLCanvasElement {
  const c = canvas(mapW * ppc, mapH * ppc);
  drawTerrainRegion(c.getContext('2d')!, terrain, mapW, mapH, ppc, { x0: 0, y0: 0, x1: mapW, y1: mapH });
  return c;
}
