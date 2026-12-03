/** Générateur pseudo-aléatoire déterministe (mulberry32) */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Bruit de valeur périodique : se répète tous les `period` unités, pour des
 * tuiles sans raccord visible.
 */
export function periodicNoise(period: number, seed: number) {
  const r = rng(seed);
  const lattice = new Float32Array(period * period);
  for (let i = 0; i < lattice.length; i++) lattice[i] = r();
  const at = (x: number, y: number) => lattice[(((y % period) + period) % period) * period + (((x % period) + period) % period)];
  const fade = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = fade(x - x0);
    const fy = fade(y - y0);
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
    return a + (b - a) * fy;
  };
}

/** Somme d'octaves de bruit périodique, résultat ~0–1 */
export function fbm(size: number, basePeriod: number, octaves: number, seed: number) {
  const layers = Array.from({ length: octaves }, (_, i) => ({
    n: periodicNoise(basePeriod * 2 ** i, seed + i * 101),
    scale: (basePeriod * 2 ** i) / size,
    amp: 0.5 ** i,
  }));
  const total = layers.reduce((s, l) => s + l.amp, 0);
  return (x: number, y: number) => {
    let v = 0;
    for (const l of layers) v += l.n(x * l.scale, y * l.scale) * l.amp;
    return v / total;
  };
}
