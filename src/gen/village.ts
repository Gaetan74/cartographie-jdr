// Village : une route principale, une place, des maisons meublées le long des
// routes, une rivière enjambée par un pont, des arbres et des jardins.
import { createDoc } from '../model/doc';
import type { MapDoc, Vec2 } from '../model/types';
import { LevelBuilder, chaikin, dist, distanceToPolyline, paintWhere, soft } from './common';
import { Furnisher, type Rect, type Side } from './furnish';
import { placeName, villageName } from './names';
import { type Rng, chance, makeNoise, makeRng, pick, randInt, randRange, shuffle, weighted } from './random';
import { buildingNoteText } from './noteTexts';

export interface VillageOptions {
  seed: string;
  width: number;
  height: number;
  density: number;
  river: boolean;
}

type HouseKind = 'taverne' | 'maison' | 'forge' | 'grange' | 'echoppe' | 'chapelle';

interface House extends Rect {
  kind: HouseKind;
  door: Side;
  name: string;
}

const TAVERNS = ['Le Sanglier Doré', 'La Chope Fêlée', 'Le Dragon Assoupi', "L'Oie Rieuse", 'Le Chaudron Bleu', 'Le Pendu Joyeux', 'La Lanterne Rouge', 'Le Vieux Gué'];

/** Courbe qui traverse la carte en ondulant */
function wanderLine(rng: Rng, from: Vec2, to: Vec2, wobble: number, step = 5): Vec2[] {
  const n = Math.max(2, Math.round(dist(from, to) / step));
  const dx = (to.x - from.x) / n;
  const dy = (to.y - from.y) / n;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const pts: Vec2[] = [];
  let off = 0;
  for (let i = 0; i <= n; i++) {
    if (i > 0 && i < n) off = Math.max(-wobble, Math.min(wobble, off + (rng() - 0.5) * wobble * 0.9));
    else off = 0;
    pts.push({ x: from.x + dx * i + nx * off, y: from.y + dy * i + ny * off });
  }
  return chaikin(pts, false, 3);
}

/** Point le plus proche sur une polyligne, avec la direction locale */
function nearestOn(points: Vec2[], p: Vec2): { at: Vec2; dir: Vec2; d: number } {
  let best = { at: points[0], dir: { x: 1, y: 0 }, d: Infinity };
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy || 1e-9;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
    const at = { x: a.x + dx * t, y: a.y + dy * t };
    const d = dist(at, p);
    if (d < best.d) {
      const l = Math.sqrt(l2);
      best = { at, dir: { x: dx / l, y: dy / l }, d };
    }
  }
  return best;
}

/** Croisements de deux polylignes */
function crossings(a: Vec2[], b: Vec2[]): { at: Vec2; dirA: Vec2 }[] {
  const out: { at: Vec2; dirA: Vec2 }[] = [];
  for (let i = 0; i < a.length - 1; i++)
    for (let j = 0; j < b.length - 1; j++) {
      const p = a[i];
      const r = { x: a[i + 1].x - p.x, y: a[i + 1].y - p.y };
      const q = b[j];
      const s = { x: b[j + 1].x - q.x, y: b[j + 1].y - q.y };
      const den = r.x * s.y - r.y * s.x;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((q.x - p.x) * s.y - (q.y - p.y) * s.x) / den;
      const u = ((q.x - p.x) * r.y - (q.y - p.y) * r.x) / den;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
        const l = Math.hypot(r.x, r.y) || 1;
        out.push({ at: { x: p.x + r.x * t, y: p.y + r.y * t }, dirA: { x: r.x / l, y: r.y / l } });
      }
    }
  return out;
}

const rectDist = (r: Rect, p: Vec2) => Math.hypot(Math.max(r.x - p.x, 0, p.x - (r.x + r.w)), Math.max(r.y - p.y, 0, p.y - (r.y + r.h)));
const rectPoints = (r: Rect): Vec2[] => {
  const pts: Vec2[] = [];
  for (let y = r.y; y <= r.y + r.h; y += 1) for (let x = r.x; x <= r.x + r.w; x += 1) pts.push({ x, y });
  return pts;
};

export function generateVillage(opts: VillageOptions): MapDoc {
  const rng = makeRng(`village:${opts.seed}`);
  const W = opts.width;
  const H = opts.height;
  const density = Math.max(0.4, Math.min(1.6, opts.density));
  const doc = createDoc({ name: villageName(rng), width: W, height: H });
  const level = doc.levels[0];
  level.name = 'Village';
  level.terrain.baseTextureId = 'grass';
  const b = new LevelBuilder(level);
  const noise = makeNoise(rng() * 1e9);

  // ── Routes ──
  const ROAD = 1.6;
  const y0 = H * randRange(rng, 0.38, 0.62);
  const y1 = H * randRange(rng, 0.38, 0.62);
  const main = wanderLine(rng, { x: -3, y: y0 }, { x: W + 3, y: y1 }, H * 0.09, 6);
  const sq = nearestOn(main, { x: W * randRange(rng, 0.4, 0.6), y: H / 2 }).at;
  const up = chance(rng, 0.5);
  const branchEnd = { x: sq.x + randRange(rng, -W * 0.2, W * 0.2), y: up ? -3 : H + 3 };
  const branch = wanderLine(rng, sq, branchEnd, W * 0.05, 5);
  const roads: { pts: Vec2[]; half: number }[] = [
    { pts: main, half: ROAD },
    { pts: branch, half: ROAD * 0.75 },
  ];
  const SQ_R = 4.2 + rng() * 1.2;

  // ── Rivière (sol « eau », retouchable au pinceau) ──
  let river: Vec2[] | null = null;
  const RIVER = randRange(rng, 1.6, 2.3);
  if (opts.river) {
    const rx = sq.x > W / 2 ? W * randRange(rng, 0.14, 0.28) : W * randRange(rng, 0.72, 0.86);
    river = wanderLine(rng, { x: rx + randRange(rng, -4, 4), y: -3 }, { x: rx + randRange(rng, -4, 4), y: H + 3 }, W * 0.06, 5);
  }

  // ── Sol ──
  const roadAlpha = (x: number, y: number) => {
    let a = 0;
    const p = { x, y };
    for (const r of roads) {
      const wob = (noise(x, y, 2.5) - 0.5) * 1.1;
      a = Math.max(a, soft(distanceToPolyline(r.pts, p) + wob, r.half - 0.5, 0.9));
    }
    return a;
  };
  // herbe plus claire, plus sèche par endroits
  paintWhere(level, W, H, 'plains', (x, y) => Math.max(0, (noise(x + 40, y, 9) - 0.58) * 1.6));
  paintWhere(level, W, H, 'dirt', roadAlpha);
  paintWhere(level, W, H, 'cobble', (x, y) => soft(dist({ x, y }, sq) + (noise(x, y, 2) - 0.5) * 1.2, SQ_R - 0.6, 0.9));
  if (river) {
    const rv = river;
    paintWhere(level, W, H, 'dirt', (x, y) => 0.6 * soft(distanceToPolyline(rv, { x, y }) + (noise(x, y, 3) - 0.5) * 1.4, RIVER + 0.6, 0.8));
    paintWhere(level, W, H, 'water', (x, y) => soft(distanceToPolyline(rv, { x, y }) + (noise(x * 1.3, y * 1.3, 3) - 0.5) * 1.2, RIVER - 0.3, 0.5));
  }

  // ── Ponts ──
  const bridges: Vec2[] = [];
  if (river) {
    for (const r of roads)
      for (const c of crossings(r.pts, river)) {
        const ang = (Math.atan2(c.dirA.y, c.dirA.x) * 180) / Math.PI;
        const scale = (RIVER * 2 + 2.4) / 4;
        b.object('pont-bois', c.at, { rotation: Math.round((((ang - 90) % 360) + 360) % 360), scale: Math.round(scale * 100) / 100 });
        bridges.push(c.at);
      }
  }

  // ── Place ──
  const sqObj = chance(rng, 0.5) ? 'fontaine' : 'puits';
  b.object(sqObj, sq, { scale: sqObj === 'fontaine' ? 1.6 : 1.2 });
  const a0 = rng() * Math.PI * 2;
  for (let i = 0; i < 2; i++) {
    const a = a0 + i * Math.PI;
    b.object('banc-pierre', { x: sq.x + Math.cos(a) * 2.6, y: sq.y + Math.sin(a) * 2.6 }, { rotation: Math.round((a * 180) / Math.PI + 90) });
  }
  b.object('lampadaire', { x: sq.x + SQ_R - 1, y: sq.y - SQ_R + 1.5 }, { scale: 0.9 });
  const stall = { x: sq.x - SQ_R + 1.6, y: sq.y + 0.8 };
  b.object('caisse', stall, { rotation: 10 });
  b.object('tonneau', { x: stall.x + 0.2, y: stall.y + 1 });
  b.object('panier-legumes', { x: stall.x + 1, y: stall.y + 0.4 });
  b.note(sq, `Place ${pick(rng, ['du Marché', 'du Puits', 'aux Herbes', 'du Vieux Chêne'])}`, { text: '- **Ambiance** : jour de marché, crieurs et étals.\n- **Accroche** : une affiche de prime sur le puits.' });

  // ── Maisons ──
  const houses: House[] = [];
  const target = Math.round(((W * H) / 130) * density);
  const kinds: HouseKind[] = ['taverne', 'forge', 'chapelle', 'echoppe', 'grange'];
  const blocked = (r: Rect) => {
    if (r.x < 1 || r.y < 1 || r.x + r.w > W - 1 || r.y + r.h > H - 1) return true;
    const pts = rectPoints(r);
    for (const road of roads) if (pts.some((p) => distanceToPolyline(road.pts, p) < road.half + 0.6)) return true;
    if (river && pts.some((p) => distanceToPolyline(river!, p) < RIVER + 1.8)) return true;
    if (rectDist(r, sq) < SQ_R + 0.8) return true;
    if (bridges.some((p) => rectDist(r, p) < 4)) return true;
    return houses.some((o) => r.x < o.x + o.w + 2 && r.x + r.w + 2 > o.x && r.y < o.y + o.h + 2 && r.y + r.h + 2 > o.y);
  };
  // emplacements candidats le long des routes, des deux côtés
  const spots: { p: Vec2; n: Vec2; half: number }[] = [];
  for (const road of roads) {
    for (let i = 0; i < road.pts.length - 1; i += 2) {
      const a = road.pts[i];
      const c = road.pts[i + 1];
      const l = dist(a, c) || 1;
      const n = { x: -(c.y - a.y) / l, y: (c.x - a.x) / l };
      spots.push({ p: a, n, half: road.half }, { p: a, n: { x: -n.x, y: -n.y }, half: road.half });
    }
  }
  shuffle(rng, spots);
  // les maisons sont plus serrées près de la place
  spots.sort((s, t) => dist(s.p, sq) * (0.6 + rng()) - dist(t.p, sq) * (0.6 + rng()));
  const tryHouse = (s: { p: Vec2; n: Vec2; half: number }, kind: HouseKind, backRow: boolean): boolean => {
    const [w, h] =
      kind === 'taverne' ? [randInt(rng, 9, 11), randInt(rng, 7, 8)] : kind === 'grange' ? [randInt(rng, 6, 8), randInt(rng, 5, 6)] : kind === 'chapelle' ? [6, 9] : [randInt(rng, 5, 7), randInt(rng, 4, 6)];
    for (let k = 0; k < 4; k++) {
      const gap = randRange(rng, 0.8, 2.2) + (backRow ? randRange(rng, 7, 9) : 0);
      const shift = k === 0 ? 0 : randRange(rng, -2.5, 2.5);
      const vertical = Math.abs(s.n.y) >= Math.abs(s.n.x);
      let r: Rect;
      let door: Side;
      if (vertical) {
        const ww = kind === 'chapelle' ? 6 : w;
        const hh = kind === 'chapelle' ? 9 : h;
        const x = Math.round(s.p.x - ww / 2 + shift);
        const y = s.n.y < 0 ? Math.floor(s.p.y - s.half - gap - hh) : Math.ceil(s.p.y + s.half + gap);
        r = { x, y, w: ww, h: hh };
        door = s.n.y < 0 ? 'bottom' : 'top';
      } else {
        const ww = kind === 'chapelle' ? 9 : h;
        const hh = kind === 'chapelle' ? 6 : w;
        const y = Math.round(s.p.y - hh / 2 + shift);
        const x = s.n.x < 0 ? Math.floor(s.p.x - s.half - gap - ww) : Math.ceil(s.p.x + s.half + gap);
        r = { x, y, w: ww, h: hh };
        door = s.n.x < 0 ? 'right' : 'left';
      }
      if (blocked(r)) continue;
      houses.push({ ...r, kind, door, name: '' });
      return true;
    }
    return false;
  };
  for (const backRow of [false, true]) {
    for (const s of spots) {
      if (houses.length >= target) break;
      // la deuxième rangée reste près du centre
      if (backRow && dist(s.p, sq) > Math.max(W, H) * 0.4) continue;
      const kind = kinds.length ? kinds[0] : chance(rng, 0.15) ? 'grange' : 'maison';
      if (tryHouse(s, kind, backRow) && kinds.length && kinds[0] === kind) kinds.shift();
    }
  }
  const noteRng = makeRng(`village-notes:${opts.seed}`);
  let count = 0;
  for (const h of houses) {
    count++;
    h.name =
      h.kind === 'taverne'
        ? `Taverne « ${pick(rng, TAVERNS)} »`
        : h.kind === 'forge'
          ? 'Forge'
          : h.kind === 'chapelle'
            ? 'Chapelle'
            : h.kind === 'echoppe'
              ? pick(rng, ['Échoppe du marchand', "Boutique de l'herboriste", 'Atelier du tisserand'])
              : h.kind === 'grange'
                ? 'Grange'
                : `Maison ${placeName(rng).replace(/^./, (c) => c.toUpperCase())}`;
    buildHouse(b, rng, h, level, W, H, roads, density);
    b.note({ x: h.x + 0.7, y: h.y + 0.7 }, h.name, { number: count, text: buildingNoteText(noteRng, h.kind) });
  }

  // ── Végétation ──
  const occupied = (p: Vec2, margin: number) => {
    for (const r of roads) if (distanceToPolyline(r.pts, p) < r.half + margin) return true;
    if (river && distanceToPolyline(river, p) < RIVER + margin * 0.6) return true;
    if (dist(p, sq) < SQ_R + margin) return true;
    return houses.some((h) => rectDist(h, p) < margin + 0.8);
  };
  const plants: Vec2[] = [];
  const tries = Math.round(W * H * 0.9);
  for (let t = 0; t < tries; t++) {
    const p = { x: 0.6 + rng() * (W - 1.2), y: 0.6 + rng() * (H - 1.2) };
    // forêt plus dense loin du centre et selon le bruit
    const wild = noise(p.x, p.y, 12) * 0.8 + Math.min(1, dist(p, sq) / (Math.max(W, H) * 0.6)) * 0.5;
    const big = chance(rng, 0.5);
    if (rng() > (wild - 0.45) * 1.6 * density) continue;
    if (occupied(p, big ? 2.2 : 1)) continue;
    if (plants.some((q) => dist(q, p) < (big ? 2.6 : 1.3))) continue;
    plants.push(p);
    const asset = big
      ? weighted(rng, [
          ['arbre', 5],
          ['sapin', 3],
          ['arbre-noueux', 1],
          ['bosquet', 1],
        ] as const)
      : weighted(rng, [
          ['buisson', 4],
          ['arbuste-fleuri', 2],
          ['fleurs', 2],
          ['herbes-hautes', 3],
          ['rocher', 1],
          ['souche', 1],
          ['rocher-moussu', 0.5],
        ] as const);
    b.object(asset, p, { rotation: Math.round(rng() * 360), scale: Math.round((0.8 + rng() * 0.45) * 100) / 100, mirror: rng() < 0.5 });
  }
  // roseaux et cailloux au bord de l'eau
  if (river) {
    for (let i = 0; i < river.length; i += 3) {
      if (!chance(rng, 0.45 * density)) continue;
      const a = river[i];
      const c = river[Math.min(river.length - 1, i + 1)];
      const l = dist(a, c) || 1;
      const side = chance(rng, 0.5) ? 1 : -1;
      const p = { x: a.x - ((c.y - a.y) / l) * (RIVER + 0.4) * side, y: a.y + ((c.x - a.x) / l) * (RIVER + 0.4) * side };
      if (p.x < 0 || p.y < 0 || p.x > W || p.y > H) continue;
      if (bridges.some((q) => dist(q, p) < 3)) continue;
      b.object(pick(rng, ['herbes-hautes', 'herbes-hautes', 'cailloux', 'mousse']), p, { rotation: Math.round(rng() * 360), scale: 0.8 });
    }
  }
  return doc;
}

function buildHouse(b: LevelBuilder, rng: Rng, h: House, level: MapDoc['levels'][number], W: number, H: number, roads: { pts: Vec2[]; half: number }[], density: number) {
  const style = h.kind === 'taverne' || h.kind === 'chapelle' || (h.kind === 'maison' && chance(rng, 0.3)) ? 'stone' : 'wood';
  const wall = b.wall(
    [
      { x: h.x, y: h.y },
      { x: h.x + h.w, y: h.y },
      { x: h.x + h.w, y: h.y + h.h },
      { x: h.x, y: h.y + h.h },
    ],
    true,
    style,
    0.25,
  );
  const SEG: Record<Side, number> = { top: 0, right: 1, bottom: 2, left: 3 };
  const lenOf = (s: Side) => (s === 'top' || s === 'bottom' ? h.w : h.h);
  // porte côté route, un peu décentrée
  const dl = lenOf(h.door);
  const doorW = h.kind === 'grange' ? 2 : 1;
  const doorOff = Math.max(1.5, Math.min(dl - 1.5, Math.round(dl / 2 + randRange(rng, -1.2, 1.2)) + (doorW === 1 ? 0.5 : 0)));
  b.opening(wall, SEG[h.door], doorOff, doorW, 'door', 'closed');
  // toit : choisi d'après la maison, sans puiser dans le tirage du village
  // (une graine donnée garde le même plan qu'avant les toits)
  const pickRoof = (Math.abs(Math.round(h.x * 7 + h.y * 13 + h.w * 3)) % 6);
  const roofStyle = h.kind === 'chapelle' || h.kind === 'forge' ? 'slate' : h.kind === 'grange' ? 'thatch' : h.kind === 'taverne' ? 'tiles' : h.kind === 'echoppe' ? 'shingles' : (['tiles', 'thatch', 'shingles', 'tiles', 'thatch', 'slate'] as const)[pickRoof];
  b.roof(wall, roofStyle, h.kind === 'chapelle' || pickRoof === 5 ? 'hip' : 'gable', h.kind !== 'grange');
  // segment 2 (bas) et 3 (gauche) sont parcourus à l'envers : l'offset part du coin opposé
  const doorCell = ((): [number, number] => {
    const k = Math.floor(doorOff);
    if (h.door === 'top') return [h.x + k, h.y];
    if (h.door === 'right') return [h.x + h.w - 1, h.y + k];
    if (h.door === 'bottom') return [h.x + h.w - 1 - k, h.y + h.h - 1];
    return [h.x, h.y + h.h - 1 - k];
  })();
  // fenêtres sur les autres côtés
  const windows: Side[] = [];
  for (const s of ['top', 'right', 'bottom', 'left'] as Side[]) {
    if (s === h.door || h.kind === 'grange') continue;
    const L = lenOf(s);
    if (L < 4 || !chance(rng, 0.8)) continue;
    const offs = L >= 8 ? [L / 3, (2 * L) / 3] : [L / 2];
    for (const o of offs) b.opening(wall, SEG[s], Math.round(o) + 0.5 > L - 1 ? Math.round(o) - 0.5 : Math.round(o) + 0.5, 1, 'window', 'closed');
    windows.push(s);
  }
  // sol
  const tex = h.kind === 'grange' ? 'dirt' : h.kind === 'forge' || h.kind === 'chapelle' ? 'flagstone' : 'planks';
  paintWhere(level, W, H, tex, (x, y) => (x > h.x - 0.1 && x < h.x + h.w + 0.1 && y > h.y - 0.1 && y < h.y + h.h + 0.1 ? 1 : 0), { x0: h.x - 1, y0: h.y - 1, x1: h.x + h.w + 1, y1: h.y + h.h + 1 });
  // chemin de terre de la porte à la route
  const doorOut = ((): Vec2 => {
    const [cx, cy] = doorCell;
    if (h.door === 'top') return { x: cx + 0.5, y: h.y - 0.5 };
    if (h.door === 'bottom') return { x: cx + 0.5, y: h.y + h.h + 0.5 };
    if (h.door === 'left') return { x: h.x - 0.5, y: cy + 0.5 };
    return { x: h.x + h.w + 0.5, y: cy + 0.5 };
  })();
  let near = { d: Infinity, at: doorOut };
  for (const r of roads)
    for (let i = 0; i < r.pts.length; i++) {
      const d = dist(r.pts[i], doorOut);
      if (d < near.d) near = { d, at: r.pts[i] };
    }
  if (near.d < 14) {
    const seg = [doorOut, near.at];
    paintWhere(level, W, H, 'dirt', (x, y) => {
      const p = { x, y };
      if (x > h.x && x < h.x + h.w && y > h.y && y < h.y + h.h) return 0;
      return 0.85 * soft(distanceToPolyline(seg, p), 0.35, 0.5);
    }, { x0: Math.min(doorOut.x, near.at.x) - 2, y0: Math.min(doorOut.y, near.at.y) - 2, x1: Math.max(doorOut.x, near.at.x) + 2, y1: Math.max(doorOut.y, near.at.y) + 2 });
  }

  const f = new Furnisher(b, rng, h, [doorCell]);
  const n = (base: number) => Math.max(0, Math.round(base * density * (0.75 + rng() * 0.5)));
  switch (h.kind) {
    case 'taverne':
      f.againstWall('comptoir', 3, 1);
      f.againstWall('cheminee', 2, 1);
      for (let i = 0; i < 3; i++) f.corner('tonneau');
      for (let i = 0; i < n(2) + 1; i++) f.tableWithChairs('table-ronde', 'tabouret');
      f.tableWithChairs('table-longue', 'banc');
      f.anywhere('chandelier', 1, 1, { margin: 1 });
      break;
    case 'forge':
      f.againstWall('foyer-forge', 2, 2);
      f.anywhere('enclume', 1, 1, { margin: 1 });
      f.againstWall('ratelier-outils', 2, 1);
      f.corner('cuve-trempe');
      f.againstWall('etabli', 2, 1);
      if (chance(rng, 0.6)) f.againstWall('soufflet', 2, 1);
      if (chance(rng, 0.6)) f.corner('tas-charbon');
      f.corner('caisse');
      if (chance(rng, 0.5)) f.anywhere('corde', 1, 1);
      break;
    case 'grange':
      for (let i = 0; i < n(3) + 1; i++) f.againstWall('foin', 2, 1);
      f.corner('sacs');
      f.corner('caisse');
      f.againstWall('echelle', 1, 3, ['left', 'right']);
      if (chance(rng, 0.6)) f.anywhere('tas-bois', 2, 1);
      break;
    case 'echoppe':
      f.againstWall('comptoir', 3, 1);
      f.againstWall('etagere', 2, 1);
      f.againstWall('etagere', 2, 1);
      f.corner('jarres');
      f.corner('caisse');
      f.anywhere('panier-legumes', 1, 1);
      break;
    case 'chapelle':
      f.againstWall('autel', 2, 1, h.w < h.h ? (h.door === 'bottom' ? ['top'] : ['bottom']) : h.door === 'left' ? ['right'] : ['left']);
      for (let i = 0; i < 3; i++) f.anywhere('banc', 2, 1, { margin: 1, reserve: 0 });
      f.anywhere('chandelier', 1, 1);
      f.anywhere(chance(rng, 0.5) ? 'porte-cierges' : 'chandelier', chance(rng, 0.5) ? 2 : 1, 1);
      if (chance(rng, 0.5)) f.corner('benitier');
      break;
    default:
      f.againstWall(chance(rng, 0.4) ? 'lit-double' : 'lit', chance(rng, 0.4) ? 2 : 1, 2);
      f.againstWall(chance(rng, 0.6) ? 'cheminee' : 'poele', chance(rng, 0.6) ? 2 : 1, 1);
      f.tableWithChairs('table-carree', 'chaise');
      if (chance(rng, 0.7)) f.againstWall('coffre', 1, 1);
      if (chance(rng, 0.5)) f.againstWall(chance(rng, 0.5) ? 'armoire' : 'etagere', 2, 1);
      if (chance(rng, 0.6)) f.corner(pick(rng, ['tonneau', 'panier-legumes', 'jarres']));
      if (chance(rng, 0.3)) f.anywhere('tapis-ovale', 2, 1);
  }
  // abords : bois, tonneaux, lanterne (ou enseigne) à la porte
  const outside = (s: Side, k: number): Vec2 => {
    if (s === 'top') return { x: h.x + k, y: h.y - 0.7 };
    if (s === 'bottom') return { x: h.x + k, y: h.y + h.h + 0.7 };
    if (s === 'left') return { x: h.x - 0.7, y: h.y + k };
    return { x: h.x + h.w + 0.7, y: h.y + k };
  };
  if (chance(rng, 0.5)) {
    const s = pick(rng, (['top', 'right', 'bottom', 'left'] as Side[]).filter((x) => x !== h.door));
    const L = s === 'top' || s === 'bottom' ? h.w : h.h;
    b.object(pick(rng, ['tas-bois', 'tonneau', 'fagot', 'caisse']), outside(s, randRange(rng, 1, L - 1)), { rotation: s === 'left' || s === 'right' ? 90 : 0 });
  }
  if (h.kind === 'taverne' || chance(rng, 0.3)) {
    const [cx, cy] = doorCell;
    const along = h.door === 'top' || h.door === 'bottom' ? cx - h.x + 0.5 + 1.2 : cy - h.y + 0.5 + 1.2;
    // l'auberge a son enseigne éclairée, les maisons une simple lanterne
    if (h.kind === 'taverne') b.object('enseigne-lumineuse', outside(h.door, along), { scale: 0.9 });
    else b.object('lanterne', outside(h.door, along), { scale: 0.7 });
  }
  void windows;
}
