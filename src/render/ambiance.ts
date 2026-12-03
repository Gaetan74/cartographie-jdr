import { fbm } from './noise';

/**
 * Calque d'ambiance posé sur toute la carte, en mode « produit » :
 * - grandes taches de lavis froides (ombres bleu-violet, comme un papier
 *   peint à l'aquarelle) ;
 * - vignettage doux sur les bords ;
 * - grain de papier froissé très léger.
 * Le blanc ne change rien ; plus c'est sombre et teinté, plus la carte prend
 * cette couleur. Calculé à faible résolution puis étiré (c'est flou exprès).
 */

const PPC = 8; // pixels par case
const blotch = fbm(1024, 3, 3, 4711);
const crumple = fbm(1024, 24, 3, 9001);

const cache = new Map<string, HTMLCanvasElement>();

export function ambianceCanvas(mapW: number, mapH: number): HTMLCanvasElement {
  const key = `${mapW}x${mapH}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const w = Math.max(1, Math.round(mapW * PPC));
  const h = Math.max(1, Math.round(mapH * PPC));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const d = img.data;
  // le vignettage reste proportionné : quelques cases sur les bords
  const edge = Math.min(6, Math.max(2.5, Math.min(mapW, mapH) * 0.22)) * PPC;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = Math.min(x, w - 1 - x) / edge;
      const dy = Math.min(y, h - 1 - y) / edge;
      const v = Math.min(1, Math.min(dx, 1) * Math.min(dy, 1) * 1.0 + 0.0);
      const vig = 1 - (1 - v) * (1 - v); // 0 au bord, 1 à l'intérieur
      // taches de lavis : surtout des ombres froides
      const b = blotch(x * 0.7, y * 0.7);
      const shade = Math.max(0, (0.56 - b) * 1.6); // 0 … ~0.6
      const k = Math.min(0.7, shade * 0.6 + (1 - vig) * 0.6);
      const g = (crumple(x * 2, y * 2) - 0.5) * 22;
      // teinte des ombres : bleu-violet froid
      const i = (y * w + x) * 4;
      d[i] = 255 - k * 160 + g;
      d[i + 1] = 255 - k * 120 + g;
      d[i + 2] = 255 - k * 60 + g;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  cache.set(key, c);
  return c;
}
