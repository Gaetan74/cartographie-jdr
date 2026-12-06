import type { LightSpot } from '../model/lights';

/**
 * Carte de lumière d'une scène de nuit, à poser en mode « produit » sur la
 * carte : bleu nuit là où rien n'éclaire, couleur de la flamme autour des
 * lumières (rayon vif plein, puis décroissance jusqu'au rayon faible).
 * `ambient` : 0 = nuit noire, 1 = plein jour (la carte reste blanche).
 */
export function lightmapCanvas(mapW: number, mapH: number, ambient: number, lights: LightSpot[]): HTMLCanvasElement {
  // assez fin pour des halos nets, sans dépasser 2048 px de côté
  const ppc = Math.max(4, Math.min(24, Math.floor(2048 / Math.max(mapW, mapH))));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(mapW * ppc));
  c.height = Math.max(1, Math.round(mapH * ppc));
  const ctx = c.getContext('2d')!;
  const a = Math.max(0, Math.min(1, ambient));
  // nuit : bleu-violet froid, dans l'esprit des ombres de la carte
  const night = [34, 40, 78];
  const base = night.map((v) => Math.round(v + (255 - v) * a));
  ctx.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
  ctx.fillRect(0, 0, c.width, c.height);
  // « écran » : les lumières qui se chevauchent éclairent plus, sans brûler la carte
  ctx.globalCompositeOperation = 'screen';
  for (const l of lights) {
    const dim = Math.max(l.dim, l.bright, 0.3) * ppc;
    const bright = Math.min(dim, Math.max(0, l.bright) * ppc);
    const x = l.position.x * ppc;
    const y = l.position.y * ppc;
    const [r, g, b] = hexRgb(l.color);
    const k = Math.max(0, Math.min(1, l.intensity)) * (1 - a * 0.6);
    const col = (alpha: number) => `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha * k)).toFixed(3)})`;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, dim);
    grad.addColorStop(0, col(0.9));
    grad.addColorStop(Math.max(0.01, bright / dim) * 0.999, col(0.62));
    grad.addColorStop(Math.min(1, (bright / dim) * 0.5 + 0.5), col(0.22));
    grad.addColorStop(1, col(0));
    ctx.fillStyle = grad;
    ctx.fillRect(x - dim, y - dim, dim * 2, dim * 2);
  }
  ctx.globalCompositeOperation = 'source-over';
  return c;
}

function hexRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [255, 200, 120];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function colorNumber(hex: string): number {
  const [r, g, b] = hexRgb(hex);
  return (r << 16) | (g << 8) | b;
}
