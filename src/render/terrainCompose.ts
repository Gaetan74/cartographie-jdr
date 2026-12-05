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

/** Flou de boîte (deux passes) sur le canal alpha d'une image RGBA */
function boxBlur(rgba: Uint8ClampedArray, w: number, h: number, r: number): Float32Array {
  let a = new Float32Array(w * h);
  for (let k = 0; k < a.length; k++) a[k] = rgba[k * 4 + 3];
  const tmp = new Float32Array(w * h);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        let n = 0;
        for (let i = -r; i <= r; i++) {
          const xx = x + i;
          if (xx < 0 || xx >= w) continue;
          sum += a[y * w + xx];
          n++;
        }
        tmp[y * w + x] = sum / n;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        let n = 0;
        for (let i = -r; i <= r; i++) {
          const yy = y + i;
          if (yy < 0 || yy >= h) continue;
          sum += tmp[yy * w + x];
          n++;
        }
        a[y * w + x] = sum / n;
      }
    }
  }
  return a;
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
export interface TerrainOptions {
  /** Lignes d'écho parallèles aux côtes, dans l'eau (cartes de région) */
  echo?: boolean;
}

/** Trait d'épaisseur régulière le long de la courbe de niveau `level` d'un champ */
function contourOf(f: Float32Array, w: number, h: number, level: number, halfPx: number, out: ImageData) {
  const d = out.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      const r = f[k];
      let v = 0;
      if (Math.abs(r - level) < 0.12) {
        const gx = (f[x < w - 1 ? k + 1 : k] - f[x > 0 ? k - 1 : k]) / 2;
        const gy = (f[y < h - 1 ? k + w : k] - f[y > 0 ? k - w : k]) / 2;
        const grad = Math.hypot(gx, gy) + 1e-5;
        v = Math.max(0, Math.min(1, 1.5 - Math.abs(r - level) / grad / halfPx));
      }
      d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = 255;
      d[k * 4 + 3] = v * 255;
    }
  }
}

export function drawTerrainRegion(ctx: CanvasRenderingContext2D, terrain: TerrainData, mapW: number, mapH: number, ppc: number, region: CellRect, opts: TerrainOptions = {}) {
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
    // poids lissés + bord irrégulier, avant seuillage
    const raw = new Float32Array(mw * mh);
    for (let y = 0; y < mh; y++) {
      for (let x = 0; x < mw; x++) {
        const k = y * mw + x;
        const a = d[k * 4 + 3] / 255;
        raw[k] = a <= 0 ? -1 : a + (edgeNoise(x + gx, y + gy) - 0.5) * 0.55;
      }
    }
    /** Masque seuillé ; `grow` > 0 l'élargit, < 0 le rétrécit */
    const shape = (grow: number, sharp = 2.2) => {
      for (let k = 0; k < raw.length; k++) {
        const r = raw[k];
        let v = r < -0.5 ? 0 : (r - 0.5 + grow) * sharp + 0.5;
        v = v < 0 ? 0 : v > 1 ? 1 : v * v * (3 - 2 * v);
        d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = 255;
        d[k * 4 + 3] = v * 255;
      }
      mctx.putImageData(img, 0, 0);
      return mid!;
    };
    /** Trait fin le long d'une courbe de niveau du masque (berge) */
    const contour = (level: number, halfPx: number) => {
      for (let y = 0; y < mh; y++) {
        for (let x = 0; x < mw; x++) {
          const k = y * mw + x;
          const r = raw[k];
          let v = 0;
          if (r > -0.5 && Math.abs(r - level) < 0.25) {
            // distance approchée à la courbe = écart / pente : un trait d'épaisseur régulière
            const xl = x > 0 ? k - 1 : k;
            const xr = x < mw - 1 ? k + 1 : k;
            const yu = y > 0 ? k - mw : k;
            const yd = y < mh - 1 ? k + mw : k;
            const gx = (Math.max(0, raw[xr]) - Math.max(0, raw[xl])) / 2;
            const gy = (Math.max(0, raw[yd]) - Math.max(0, raw[yu])) / 2;
            const grad = Math.hypot(gx, gy) + 1e-4;
            v = Math.max(0, Math.min(1, 1.5 - Math.abs(r - level) / grad / halfPx));
          }
          d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = 255;
          d[k * 4 + 3] = v * 255;
        }
      }
      mctx.putImageData(img, 0, 0);
      return mid!;
    };
    const lctx = layerCanvas.getContext('2d')!;
    const paint = (fill: (c: CanvasRenderingContext2D) => void, mask: HTMLCanvasElement, op: GlobalCompositeOperation = 'source-over', alpha = 1, at: CellRect = M) => {
      lctx.save();
      lctx.globalCompositeOperation = 'source-over';
      lctx.clearRect(0, 0, pxW, pxH);
      lctx.translate(-ox, -oy);
      fill(lctx);
      lctx.globalCompositeOperation = 'destination-in';
      lctx.imageSmoothingEnabled = true;
      lctx.imageSmoothingQuality = 'high';
      lctx.drawImage(mask, 0, 0, mask.width, mask.height, at.x0 * ppc, at.y0 * ppc, (at.x1 - at.x0) * ppc, (at.y1 - at.y0) * ppc);
      lctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = op;
      ctx.globalAlpha = alpha;
      ctx.drawImage(layerCanvas!, ox, oy);
      ctx.restore();
    };
    const solid = (color: string) => (c: CanvasRenderingContext2D) => {
      c.fillStyle = color;
      c.fillRect(ox, oy, pxW, pxH);
    };
    const isWater = layer.textureId === 'water' || layer.textureId === 'ocean';
    // l'eau a une berge : un liseré d'encre, puis de l'eau claire sur les bords
    paint((c) => fillPattern(c, layer.textureId, ppc, ox, oy, pxW, pxH), shape(0));
    if (isWater) {
      // l'eau s'assombrit en s'éloignant de la rive : masque très flou (1 px par case)
      // zone élargie de 4 cases : le flou se raccorde sans couture entre tuiles
      const E = { x0: Math.max(0, R.x0 - 4), y0: Math.max(0, R.y0 - 4), x1: Math.min(mapW, R.x1 + 4), y1: Math.min(mapH, R.y1 + 4) };
      const ew = (E.x1 - E.x0) * TERRAIN_SUBDIV;
      const eh = (E.y1 - E.y0) * TERRAIN_SUBDIV;
      const src = canvas(ew, eh);
      const srcMask = regionMask(layer, E.x0 * TERRAIN_SUBDIV, E.y0 * TERRAIN_SUBDIV, ew, eh);
      src.getContext('2d')!.putImageData(srcMask, 0, 0);
      const tw = (E.x1 - E.x0) * 2;
      const th = (E.y1 - E.y0) * 2;
      const tiny = canvas(tw, th);
      const tctx = tiny.getContext('2d', { willReadFrequently: true })!;
      tctx.imageSmoothingEnabled = true;
      tctx.imageSmoothingQuality = 'high';
      tctx.drawImage(src, 0, 0, tw, th);
      const ti = tctx.getImageData(0, 0, tw, th);
      const blurred = boxBlur(ti.data, tw, th, 3);
      for (let k = 0; k < blurred.length; k++) {
        const v = Math.max(0, (blurred[k] / 255 - 0.55) / 0.45);
        ti.data[k * 4 + 3] = v * v * 255;
      }
      tctx.putImageData(ti, 0, 0);
      paint(solid('#2f6d86'), shape(-0.14, 1.8), 'multiply', 0.35);
      paint(solid('#23557a'), tiny, 'multiply', 0.55, E);
      // écume claire juste à l'intérieur, puis le trait d'encre de la berge
      paint(solid('#f2fbf8'), contour(0.66, 1.3), 'source-over', 0.55);
      paint(solid('#2b2620'), contour(0.5, 0.9), 'source-over', 0.8);
      if (opts.echo) {
        // lignes d'écho : courbes de niveau d'un masque très lissé, de plus en plus pâles vers le large
        const blurredE = boxBlur(srcMask.data, ew, eh, 5);
        const small2 = canvas(ew, eh);
        const s2 = small2.getContext('2d')!;
        const im = s2.createImageData(ew, eh);
        for (let k = 0; k < blurredE.length; k++) {
          im.data[k * 4] = im.data[k * 4 + 1] = im.data[k * 4 + 2] = 255;
          im.data[k * 4 + 3] = blurredE[k];
        }
        s2.putImageData(im, 0, 0);
        const EP = 16;
        const fw = (E.x1 - E.x0) * EP;
        const fh = (E.y1 - E.y0) * EP;
        const big = canvas(fw, fh);
        const bctx = big.getContext('2d', { willReadFrequently: true })!;
        bctx.imageSmoothingEnabled = true;
        bctx.imageSmoothingQuality = 'high';
        bctx.drawImage(small2, 0, 0, fw, fh);
        const bi = bctx.getImageData(0, 0, fw, fh);
        const field = new Float32Array(fw * fh);
        const ex = E.x0 * EP;
        const ey = E.y0 * EP;
        for (let y = 0; y < fh; y++) {
          for (let x = 0; x < fw; x++) {
            const k = y * fw + x;
            // léger tremblé de la plume
            field[k] = bi.data[k * 4 + 3] / 255 + (edgeNoise((x + ex) * 0.5, (y + ey) * 0.5) - 0.5) * 0.035;
          }
        }
        const lines = layer.textureId === 'ocean' ? [[0.6, 0.55], [0.7, 0.4], [0.8, 0.26]] : [[0.62, 0.45], [0.74, 0.28]];
        for (const [lv, a] of lines) {
          contourOf(field, fw, fh, lv, 0.9, bi);
          bctx.putImageData(bi, 0, 0);
          paint(solid('#24485e'), big, 'source-over', a, E);
        }
      }
    }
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
export function composeTerrain(terrain: TerrainData, mapW: number, mapH: number, ppc: number, opts: TerrainOptions = {}): HTMLCanvasElement {
  const c = canvas(mapW * ppc, mapH * ppc);
  drawTerrainRegion(c.getContext('2d')!, terrain, mapW, mapH, ppc, { x0: 0, y0: 0, x1: mapW, y1: mapH }, opts);
  return c;
}
