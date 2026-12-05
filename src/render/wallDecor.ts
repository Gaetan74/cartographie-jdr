import type { Graphics } from 'pixi.js';
import type { Vec2, Wall } from '../model/types';

/**
 * Habillage des murs : pierres appareillées, planches et poteaux, roche de
 * grotte. Tout est déterministe (même mur = même dessin), calculé à partir
 * des coordonnées, pour que l'aperçu et l'export soient identiques.
 */

const INK = 0x2b2620;

export interface DecorRun {
  points: Vec2[];
  closed: boolean;
}

/** Hachage pseudo-aléatoire stable d'une position */
function hash(x: number, y: number, k = 0): number {
  let h = Math.imul(Math.round(x * 997) ^ 0x9e3779b1, 0x85ebca6b) ^ Math.imul(Math.round(y * 1013) + k * 7919, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return ((h >>> 0) % 10000) / 10000;
}

const STONE = [0x6c6672, 0x625d69, 0x77717e, 0x5a5560, 0x6f6a63];
const WOOD = [0x8a5c34, 0x7d5230, 0x946338, 0x845a33];
const CAVE = [0x5a524b, 0x4f4842, 0x625a52, 0x564e47];

interface Seg {
  a: Vec2;
  b: Vec2;
  /** le début est un angle ou une extrémité bouchée */
  startCorner: boolean;
  endCorner: boolean;
}

function segments(run: DecorRun, isCap: (p: Vec2) => boolean): Seg[] {
  const pts = run.points;
  const n = pts.length;
  const segs: Seg[] = [];
  const count = run.closed ? n : n - 1;
  for (let i = 0; i < count; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const startCorner = run.closed || i > 0 || isCap(a);
    const endCorner = run.closed || i < count - 1 || isCap(b);
    segs.push({ a, b, startCorner, endCorner });
  }
  return segs;
}

/** Sommets à habiller d'une pierre d'angle ou d'un poteau */
function corners(run: DecorRun, isCap: (p: Vec2) => boolean): Vec2[] {
  const pts = run.points;
  if (run.closed) return pts;
  return pts.filter((p, i) => (i > 0 && i < pts.length - 1) || isCap(p));
}

function quad(g: Graphics, a: Vec2, u: Vec2, n: Vec2, s: number, e: number, half: number, C: number) {
  const p = (d: number, o: number) => [(a.x + u.x * d + n.x * o) * C, (a.y + u.y * d + n.y * o) * C];
  g.poly([...p(s, -half), ...p(e, -half), ...p(e, half), ...p(s, half)], true);
}

/**
 * Dessine le détail d'un mur par-dessus son remplissage.
 * `C` = unités du monde par case. Les longueurs sont en cases.
 */
export function drawWallDecor(g: Graphics, wall: Wall, runs: DecorRun[], isCap: (p: Vec2) => boolean, C: number) {
  const t = wall.thickness;
  const half = t / 2;
  const line = Math.max(1.2, C * 0.015);

  for (const run of runs) {
    for (const seg of segments(run, isCap)) {
      const dx = seg.b.x - seg.a.x;
      const dy = seg.b.y - seg.a.y;
      const L = Math.hypot(dx, dy);
      if (L < 1e-6) continue;
      const u = { x: dx / L, y: dy / L };
      const n = { x: -u.y, y: u.x };
      // côté éclairé : la lumière vient du haut à gauche
      const lit = n.x + n.y < 0 ? -1 : 1;
      const s0 = seg.startCorner ? half : 0;
      const e0 = seg.endCorner ? L - half : L;

      if (wall.style === 'stone') {
        // deux rangs de pierres décalés si le mur est épais, sinon un seul
        const rows = t >= 0.3 ? 2 : 1;
        for (let r = 0; r < rows; r++) {
          const o0 = -half + (t / rows) * r;
          const o1 = o0 + t / rows;
          let d = s0 - (r % 2) * 0.17;
          let k = 0;
          while (d < e0 - 0.02) {
            const len = 0.3 + hash(seg.a.x + d, seg.a.y + r, k) * 0.22;
            const s = Math.max(s0, d);
            const e = Math.min(e0, d + len);
            if (e - s > 0.03) {
              const color = STONE[Math.floor(hash(seg.a.x + s, seg.a.y + s, r) * STONE.length)];
              const inset = 0.018;
              const p = (dd: number, o: number) => [(seg.a.x + u.x * dd + n.x * o) * C, (seg.a.y + u.y * dd + n.y * o) * C];
              g.poly([...p(s + inset, o0 + inset), ...p(e - inset, o0 + inset), ...p(e - inset, o1 - inset), ...p(s + inset, o1 - inset)], true)
                .fill(color)
                .stroke({ width: line, color: INK, alpha: 0.75, join: 'round' });
              // arête claire sur le côté éclairé de chaque pierre
              const eo = lit < 0 ? o0 + inset * 2.5 : o1 - inset * 2.5;
              g.moveTo(...(p(s + inset * 2, eo) as [number, number])).lineTo(...(p(e - inset * 2, eo) as [number, number]))
                .stroke({ width: line * 1.2, color: 0xa39dab, alpha: 0.55 });
            }
            d += len;
            k++;
          }
        }
      } else if (wall.style === 'wood') {
        // planches dans la longueur
        quad(g, seg.a, u, n, s0, e0, half * 0.92, C);
        g.fill(WOOD[Math.floor(hash(seg.a.x, seg.a.y) * WOOD.length)]);
        const boards = t >= 0.3 ? 3 : 2;
        for (let i = 1; i < boards; i++) {
          const o = -half + (t / boards) * i;
          g.moveTo((seg.a.x + u.x * s0 + n.x * o) * C, (seg.a.y + u.y * s0 + n.y * o) * C)
            .lineTo((seg.a.x + u.x * e0 + n.x * o) * C, (seg.a.y + u.y * e0 + n.y * o) * C)
            .stroke({ width: line, color: INK, alpha: 0.7 });
        }
        // veinage et joints de planches
        for (let d = s0 + 0.2; d < e0 - 0.1; d += 0.35 + hash(seg.a.x + d, seg.a.y) * 0.4) {
          const o = -half + t * (0.15 + hash(seg.a.y + d, seg.a.x) * 0.7);
          const len = 0.12 + hash(d, o) * 0.18;
          g.moveTo((seg.a.x + u.x * d + n.x * o) * C, (seg.a.y + u.y * d + n.y * o) * C)
            .lineTo((seg.a.x + u.x * Math.min(e0, d + len) + n.x * o) * C, (seg.a.y + u.y * Math.min(e0, d + len) + n.y * o) * C)
            .stroke({ width: line * 0.8, color: 0x4a2f18, alpha: 0.5 });
        }
        const eo = lit * (half * 0.75);
        g.moveTo((seg.a.x + u.x * s0 - n.x * eo) * C, (seg.a.y + u.y * s0 - n.y * eo) * C)
          .lineTo((seg.a.x + u.x * e0 - n.x * eo) * C, (seg.a.y + u.y * e0 - n.y * eo) * C)
          .stroke({ width: line * 1.3, color: 0xc08a55, alpha: 0.6 });
        // poteaux intermédiaires tous les ~2 cases
        const span = e0 - s0;
        const posts = Math.floor(span / 2.2);
        for (let i = 1; i <= posts; i++) {
          const d = s0 + (span * i) / (posts + 1);
          post(g, { x: seg.a.x + u.x * d, y: seg.a.y + u.y * d }, t * 1.05, Math.atan2(u.y, u.x), C, line);
        }
      } else {
        // grotte : blocs de roche irréguliers
        let d = s0;
        let k = 0;
        while (d < e0 - 0.02) {
          const len = 0.2 + hash(seg.a.x + d, seg.a.y, k) * 0.3;
          const e = Math.min(e0, d + len);
          const color = CAVE[Math.floor(hash(seg.a.y + d, seg.a.x, k) * CAVE.length)];
          const j = (v: number) => (hash(v, d, k) - 0.5) * t * 0.25;
          const p = (dd: number, o: number) => [(seg.a.x + u.x * dd + n.x * o) * C, (seg.a.y + u.y * dd + n.y * o) * C];
          g.poly([...p(d + 0.02, -half * 0.8 + j(1)), ...p(e - 0.02, -half * 0.85 + j(2)), ...p(e - 0.03, half * 0.8 + j(3)), ...p(d + 0.03, half * 0.85 + j(4))], true)
            .fill(color)
            .stroke({ width: line, color: INK, alpha: 0.6, join: 'round' });
          d = e;
          k++;
        }
      }
    }

    // angles
    for (const c of corners(run, isCap)) {
      if (wall.style === 'stone') {
        const s = t * 1.08;
        g.rect((c.x - s / 2) * C, (c.y - s / 2) * C, s * C, s * C)
          .fill(0x7a7480)
          .stroke({ width: line * 1.4, color: INK });
        g.moveTo((c.x - s / 2 + 0.04) * C, (c.y - s / 2 + 0.05) * C).lineTo((c.x + s / 2 - 0.05) * C, (c.y - s / 2 + 0.05) * C)
          .stroke({ width: line * 1.3, color: 0xb2acb9, alpha: 0.7 });
      } else if (wall.style === 'wood') {
        post(g, c, t * 1.3, 0, C, line);
      } else {
        const r = t * 0.62;
        g.circle(c.x * C, c.y * C, r * C).fill(CAVE[2]).stroke({ width: line, color: INK, alpha: 0.7 });
      }
    }
  }
}

/** Poteau de bois vu de dessus : carré sombre, cerne du bois */
function post(g: Graphics, c: Vec2, size: number, angle: number, C: number, line: number) {
  const h = (size / 2) * C;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const pt = (x: number, y: number) => [c.x * C + x * cos - y * sin, c.y * C + x * sin + y * cos];
  g.poly([...pt(-h, -h), ...pt(h, -h), ...pt(h, h), ...pt(-h, h)], true)
    .fill(0x5e3d22)
    .stroke({ width: line * 1.6, color: INK, join: 'round' });
  g.circle(c.x * C, c.y * C, h * 0.55).stroke({ width: line * 0.9, color: 0x8a5c34, alpha: 0.9 });
  g.circle(c.x * C, c.y * C, h * 0.22).fill({ color: 0x8a5c34, alpha: 0.9 });
}
