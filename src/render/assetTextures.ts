import { Texture } from 'pixi.js';
import type { AssetDef } from '../model/types';

/** Résolution de rastérisation des assets (pixels par case) */
export const ASSET_PPC = 256;
const MAX_SIDE = 4096;

const textures = new Map<string, Texture>();
const pending = new Map<string, Promise<Texture>>();

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Image illisible : ${url.slice(0, 60)}`));
    img.src = url;
  });
}

/** Texture d'un asset, rastérisée à ASSET_PPC (les SVG restent nets à l'export) */
export function assetTexture(asset: AssetDef): Promise<Texture> {
  const done = textures.get(asset.id);
  if (done) return Promise.resolve(done);
  let p = pending.get(asset.id);
  if (!p) {
    p = loadImage(asset.url).then((img) => {
      let w = asset.footprint.w * ASSET_PPC;
      let h = asset.footprint.h * ASSET_PPC;
      const k = Math.min(1, MAX_SIDE / Math.max(w, h));
      w = Math.round(w * k);
      h = Math.round(h * k);
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d')!;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, w, h);
      const tex = Texture.from(c);
      textures.set(asset.id, tex);
      pending.delete(asset.id);
      return tex;
    });
    pending.set(asset.id, p);
  }
  return p;
}

export function cachedAssetTexture(id: string): Texture | undefined {
  return textures.get(id);
}

export function forgetAssetTexture(id: string) {
  textures.get(id)?.destroy(true);
  textures.delete(id);
}
