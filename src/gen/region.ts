// Région : relief, côtes, climats, rivières qui descendent vers la mer,
// villes reliées par des routes, forêts et montagnes semées, noms de lieux.
import { SCATTER_SETS } from '../assets/builtin';
import { REGION_DECOR, createDoc, withGridChoice, type GridChoice } from '../model/doc';
import { gridFor, hexOrientation } from '../model/geometry';
import { hexAt, hexCenter, hexesWithCenterInMap } from '../model/hex';
import { hexScatterItems } from '../model/hexScatter';
import { BUILTIN_ASSETS } from '../assets/builtin';
import type { MapDoc, Vec2 } from '../model/types';
import { Grid, LevelBuilder, chaikin, components, decimate, dist, distanceToPolyline, gridPath, paintWhere } from './common';
import { ofName, placeName, realmName, uniqueNames } from './names';
import { chance, makeNoise, makeRng, pick, randRange, shuffle, weighted } from './random';

export type RegionShape = 'continent' | 'island' | 'coast' | 'inland';

export const REGION_SHAPES: { id: RegionShape; name: string }[] = [
  { id: 'continent', name: 'Continent' },
  { id: 'island', name: 'Île' },
  { id: 'coast', name: 'Côte' },
  { id: 'inland', name: 'Terres intérieures' },
];

export interface RegionOptions {
  seed: string;
  width: number;
  height: number;
  density: number;
  shape: RegionShape;
  /** Grille hexagonale : un terrain et un symbole (ou un bosquet) par hexagone */
  grid?: GridChoice;
}

type Biome = 'sea' | 'pics' | 'montagnes' | 'collines' | 'desert' | 'marais' | 'coniferes' | 'feuillus' | 'plaine';

interface Site {
  p: Vec2;
  kind: 'capitale' | 'ville' | 'port' | 'village' | 'lieu';
  asset: string;
  name: string;
}

const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function generateRegion(opts: RegionOptions): MapDoc {
  const rng = makeRng(`region:${opts.seed}`);
  const W = opts.width;
  const H = opts.height;
  const density = Math.max(0.4, Math.min(1.6, opts.density));
  const nElev = makeNoise(rng() * 1e9);
  const nMoist = makeNoise(rng() * 1e9);
  const nTemp = makeNoise(rng() * 1e9);
  const names = uniqueNames(rng, placeName);
  const realm = realmName(rng);
  const doc = createDoc({ name: `Royaume ${ofName(realm)}`, width: W, height: H });
  doc.grid = withGridChoice({ type: 'square', cellDistance: 5, unit: 'km' }, opts.grid ?? 'square');
  const hexO = doc.grid.type === 'hex' ? hexOrientation(doc.grid) : null;
  const geo = gridFor(doc.grid);
  /** Sur une grille hexagonale, les lieux se posent au centre des hexagones */
  const onGrid = (p: Vec2): Vec2 => (hexO ? geo.snapCenter(p) : p);
  doc.decor = { ...REGION_DECOR };
  const level = doc.levels[0];
  level.name = 'Région';
  level.terrain.baseTextureId = 'plains';
  const b = new LevelBuilder(level);
  const water = opts.shape === 'inland' ? 'water' : 'ocean';

  // ── Relief ──
  const S = Math.max(W, H);
  const coastDir = rng() * Math.PI * 2;
  const falloff = (x: number, y: number) => {
    const dx = (x - W / 2) / (W / 2);
    const dy = (y - H / 2) / (H / 2);
    const d = Math.hypot(dx, dy);
    switch (opts.shape) {
      case 'island':
        return Math.pow(d, 2) * 0.75;
      case 'continent':
        return Math.pow(Math.max(0, d - 0.35), 2) * 1.3;
      case 'coast': {
        const t = dx * Math.cos(coastDir) + dy * Math.sin(coastDir);
        return Math.max(0, t + 0.15) * 0.45;
      }
      default:
        return 0;
    }
  };
  const elev = (x: number, y: number) => nElev(x, y, S / 3.2, 5) - falloff(x, y) + (nElev(x + 300, y, S / 10, 3) - 0.5) * 0.12;
  // niveau de la mer : quantile qui donne la part de terres voulue
  const samples: number[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) samples.push(elev(x + 0.5, y + 0.5));
  const sorted = [...samples].sort((a, c) => a - c);
  const landShare = opts.shape === 'island' ? 0.4 : opts.shape === 'continent' ? 0.62 : opts.shape === 'coast' ? 0.58 : 0.95;
  const sea = sorted[Math.floor(sorted.length * (1 - landShare))];
  const top = sorted[sorted.length - 1];
  const E = new Grid<number>(W, H, 0);
  samples.forEach((v, i) => (E.data[i] = v));
  const isSea = (x: number, y: number) => E.get(x, y, -1) < sea;
  /** Altitude 0 (rivage) – 1 (sommet) */
  const alt = (x: number, y: number) => Math.max(0, (E.get(x, y, sea) - sea) / (top - sea));
  const temp = (x: number, y: number) => (y / H) * 0.75 + 0.15 + (nTemp(x, y, S / 4, 3) - 0.5) * 0.4 - alt(x, y) * 0.45;
  const moist = (x: number, y: number) => nMoist(x, y, S / 5, 4);

  const biome = new Grid<Biome>(W, H, 'plaine');
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (isSea(x, y)) {
        biome.set(x, y, 'sea');
        continue;
      }
      const a = alt(x, y);
      const t = temp(x + 0.5, y + 0.5);
      const m = moist(x + 0.5, y + 0.5);
      let bm: Biome = 'plaine';
      if (a > 0.66) bm = a > 0.84 || t < 0.3 ? 'pics' : 'montagnes';
      else if (a > 0.5) bm = 'collines';
      else if (t > 0.72 && m < 0.45) bm = 'desert';
      else if (a < 0.1 && m > 0.6) bm = 'marais';
      else if (m > 0.53) bm = t < 0.38 ? 'coniferes' : 'feuillus';
      biome.set(x, y, bm);
    }

  /** Biome d'un point : celui de sa case, ou (hexagones) celui du centre de son hexagone */
  const biomeAt = (x: number, y: number): Biome => {
    if (hexO) {
      const h = hexAt(hexO, { x, y });
      const c = hexCenter(hexO, h.col, h.row);
      return biome.get(Math.max(0, Math.min(W - 1, Math.floor(c.x))), Math.max(0, Math.min(H - 1, Math.floor(c.y))), 'plaine');
    }
    return biome.get(Math.floor(x), Math.floor(y), 'sea');
  };

  // ── Sol peint ──
  const bilinear = (g: (x: number, y: number) => number, x: number, y: number) => {
    const fx = x - 0.5;
    const fy = y - 0.5;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    return g(x0, y0) * (1 - tx) * (1 - ty) + g(x0 + 1, y0) * tx * (1 - ty) + g(x0, y0 + 1) * (1 - tx) * ty + g(x0 + 1, y0 + 1) * tx * ty;
  };
  const is = (set: Biome[]) => (x: number, y: number) => (set.includes(biome.get(Math.max(0, Math.min(W - 1, x)), Math.max(0, Math.min(H - 1, y)), 'plaine')) ? 1 : 0);
  /** Hexagones : part du point (sous-case) couverte par les hexagones du biome, sans escalier */
  const Q = 1 / 16;
  const inHexes = (set: Biome[], x: number, y: number) =>
    ((set.includes(biomeAt(x - Q, y - Q)) ? 1 : 0) + (set.includes(biomeAt(x + Q, y - Q)) ? 1 : 0) + (set.includes(biomeAt(x - Q, y + Q)) ? 1 : 0) + (set.includes(biomeAt(x + Q, y + Q)) ? 1 : 0)) / 4;
  const zone = (set: Biome[], x: number, y: number) => (hexO ? inHexes(set, x, y) : bilinear(is(set), x, y));
  paintWhere(level, W, H, 'grass', (x, y) => smooth(0.45, 0.65, moist(x, y)) * 0.8 * (elev(x, y) >= sea ? 1 : 0));
  if (hexO) {
    // forêts : un sous-bois plus sombre, pour qu'on lise le terrain de chaque hexagone
    paintWhere(level, W, H, 'grass', (x, y) => zone(['feuillus', 'coniferes'], x, y) * 0.75);
  }
  paintWhere(level, W, H, 'dirt', (x, y) => zone(['montagnes', 'collines', 'pics'], x, y) * (hexO ? 0.7 : 0.55));
  paintWhere(level, W, H, 'desert', (x, y) => zone(['desert'], x, y));
  paintWhere(level, W, H, 'marsh', (x, y) => zone(['marais'], x, y) * 0.9);
  paintWhere(level, W, H, 'snow', (x, y) => zone(['pics'], x, y) * 0.7);
  paintWhere(level, W, H, 'sand', (x, y) => {
    const e = elev(x, y);
    return e >= sea && e < sea + (top - sea) * 0.03 ? 0.55 : 0;
  });
  paintWhere(level, W, H, water, (x, y) => 1 - smooth(sea - 0.006, sea + 0.002, elev(x, y)));

  // ── Rivières ──
  const rivers: Vec2[][] = [];
  const riverCells = new Grid<boolean>(W, H, false);
  const seaCells: [number, number][] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (isSea(x, y)) seaCells.push([x, y]);
  const sources: [number, number][] = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (!isSea(x, y) && alt(x, y) > 0.5 && alt(x, y) < 0.85) sources.push([x, y]);
  shuffle(rng, sources);
  const riverCount = Math.max(1, Math.round(((W * H) / 650) * density));
  for (const src of sources) {
    if (rivers.length >= riverCount) break;
    if (rivers.some((r) => r.some((p) => dist(p, { x: src[0], y: src[1] }) < 9))) continue;
    // destination : la mer la plus proche, sinon un bord de carte
    let goal: [number, number] | null = null;
    let gd = Infinity;
    for (const c of seaCells) {
      const d = Math.hypot(c[0] - src[0], c[1] - src[1]);
      if (d < gd) {
        gd = d;
        goal = c;
      }
    }
    if (!goal || gd > S * 0.7) {
      const edges: [number, number][] = [
        [0, src[1]],
        [W - 1, src[1]],
        [src[0], 0],
        [src[0], H - 1],
      ];
      goal = edges.sort((a, c) => E.get(a[0], a[1], 0) - E.get(c[0], c[1], 0))[0];
    }
    const g = goal;
    const cells = gridPath(W, H, src, g, (x, y) => 1 + alt(x, y) * 40 + (riverCells.get(x, y, false) ? -0.5 : 0), { diagonal: true });
    if (!cells || cells.length < 6) continue;
    // couper à l'embouchure ou au confluent
    const kept: [number, number][] = [];
    for (const c of cells) {
      kept.push(c);
      if (isSea(c[0], c[1])) break;
      if (kept.length > 3 && riverCells.get(c[0], c[1], false)) break;
    }
    if (kept.length < 6) continue;
    for (const [x, y] of kept) riverCells.set(x, y, true);
    const pts = kept.map(([x, y], i) => ({
      x: x + 0.5 + (i > 0 && i < kept.length - 1 ? randRange(rng, -0.35, 0.35) : 0),
      y: y + 0.5 + (i > 0 && i < kept.length - 1 ? randRange(rng, -0.35, 0.35) : 0),
    }));
    const smoothPts = chaikin(decimate(pts, 1.6), false, 2);
    rivers.push(smoothPts);
    b.path(smoothPts, 'river', Math.round(randRange(rng, 0.75, 1.1) * 100) / 100);
  }

  // ── Villes et lieux ──
  const sites: Site[] = [];
  const nearSea = (x: number, y: number, r: number) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (isSea(x + dx, y + dy)) return true;
    return false;
  };
  const candidates: { x: number; y: number; score: number }[] = [];
  for (let y = 2; y < H - 2; y++)
    for (let x = 2; x < W - 2; x++) {
      const bm = biome.get(x, y, 'sea');
      if (bm === 'sea' || bm === 'pics' || bm === 'montagnes' || bm === 'marais') continue;
      if (riverCells.get(x, y, false)) continue;
      const p = { x: x + 0.5, y: y + 0.5 };
      const dr = rivers.length ? Math.min(...rivers.map((r) => distanceToPolyline(r, p))) : 99;
      const score = (dr < 2.5 ? 1.2 : 0) + (nearSea(x, y, 1) ? 1 : 0) + (bm === 'plaine' ? 0.6 : 0) - alt(x, y) + rng() * 0.9;
      candidates.push({ x, y, score });
    }
  candidates.sort((a, c) => c.score - a.score);
  const townCount = Math.max(3, Math.round(((W * H) / 300) * density));
  const spacing = Math.max(6, Math.sqrt((W * H) / townCount) * 0.75);
  for (const c of candidates) {
    if (sites.length >= townCount) break;
    const p = onGrid({ x: c.x + 0.5, y: c.y + 0.5 });
    if (sites.some((s) => dist(s.p, p) < spacing)) continue;
    const coastal = nearSea(c.x, c.y, 1) && water === 'ocean';
    const first = sites.length === 0;
    const kind: Site['kind'] = first ? 'capitale' : coastal && chance(rng, 0.7) ? 'port' : chance(rng, 0.35) ? 'ville' : 'village';
    const asset = kind === 'capitale' ? 'r-chateau' : kind === 'port' ? 'r-port' : kind === 'ville' ? 'r-ville' : 'r-village';
    sites.push({ p, kind, asset, name: names() });
  }
  // lieux remarquables, hors des routes
  const minorCount = Math.round(randRange(rng, 3, 6) * density);
  const minorPool = shuffle(rng, candidates.slice(Math.floor(candidates.length * 0.3)));
  const mountainCells: [number, number][] = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (biome.get(x, y, 'sea') === 'montagnes' || biome.get(x, y, 'sea') === 'collines') mountainCells.push([x, y]);
  shuffle(rng, mountainCells);
  const minors: Site[] = [];
  const addMinor = (at: Vec2, asset: string, name: string) => {
    const p = onGrid(at);
    if ([...sites, ...minors].some((s) => dist(s.p, p) < 4.5)) return false;
    minors.push({ p, kind: 'lieu', asset, name });
    return true;
  };
  for (let i = 0; i < mountainCells.length && minors.length < Math.ceil(minorCount / 2); i++) {
    const [x, y] = mountainCells[i];
    const asset = weighted(rng, [
      ['r-grotte', 3],
      ['r-mine', 3],
      ['r-tour', 2],
      ['r-volcan', biome.get(x, y, 'sea') === 'montagnes' ? 0.6 : 0],
      ['r-dragon', 0.4],
    ] as const);
    const label = asset === 'r-grotte' ? `Grotte ${ofName(names())}` : asset === 'r-mine' ? `Mines ${ofName(names())}` : asset === 'r-tour' ? `Tour ${ofName(names())}` : asset === 'r-volcan' ? `Mont ${names()}` : 'Antre du dragon';
    addMinor({ x: x + 0.5, y: y + 0.5 }, asset, label);
  }
  for (const c of minorPool) {
    if (minors.length >= minorCount) break;
    const bm = biome.get(c.x, c.y, 'sea');
    const asset = bm === 'desert' ? 'r-oasis' : pick(rng, ['r-ruines', 'r-abbaye', 'r-temple', 'r-cimetiere', 'r-moulin', 'r-tour', 'r-camp']);
    const label =
      asset === 'r-oasis'
        ? `Oasis ${ofName(names())}`
        : asset === 'r-ruines'
          ? `Ruines ${ofName(names())}`
          : asset === 'r-abbaye'
            ? `Abbaye ${ofName(names())}`
            : asset === 'r-temple'
              ? `Temple ${ofName(names())}`
              : asset === 'r-cimetiere'
                ? `Cimetière ${ofName(names())}`
                : asset === 'r-moulin'
                  ? `Moulin ${ofName(names())}`
                  : asset === 'r-camp'
                    ? 'Camp des pillards'
                    : `Tour ${ofName(names())}`;
    addMinor({ x: c.x + 0.5, y: c.y + 0.5 }, asset, label);
  }
  // phare sur un cap
  if (water === 'ocean') {
    const capes = candidates.filter((c) => nearSea(c.x, c.y, 1));
    for (const c of shuffle(rng, capes.slice(0, 40))) if (addMinor({ x: c.x + 0.5, y: c.y + 0.5 }, 'r-phare', `Phare ${ofName(names())}`)) break;
  }

  // ── Routes ──
  const roadCells = new Grid<boolean>(W, H, false);
  const routeCost = (x: number, y: number) => {
    const bm = biome.get(x, y, 'sea');
    if (bm === 'sea') return Infinity;
    let c = bm === 'pics' ? 30 : bm === 'montagnes' ? 9 : bm === 'collines' ? 2.5 : bm === 'marais' ? 4 : bm === 'coniferes' || bm === 'feuillus' ? 1.6 : bm === 'desert' ? 2 : 1;
    if (riverCells.get(x, y, false)) c += 4;
    if (roadCells.get(x, y, false)) c = 0.35;
    return c;
  };
  const roads: Vec2[][] = [];
  const addRoad = (a: Site, c: Site, kind: 'royal' | 'road' | 'trail') => {
    const cells = gridPath(W, H, [Math.floor(a.p.x), Math.floor(a.p.y)], [Math.floor(c.p.x), Math.floor(c.p.y)], routeCost, { diagonal: true, turn: 0.3 });
    if (!cells || cells.length < 2) return;
    for (const [x, y] of cells) roadCells.set(x, y, true);
    const pts = cells.map(([x, y], i) => (i === 0 ? a.p : i === cells.length - 1 ? c.p : { x: x + 0.5 + randRange(rng, -0.25, 0.25), y: y + 0.5 + randRange(rng, -0.25, 0.25) }));
    const line = chaikin(decimate(pts, 1.8), false, 2);
    roads.push(line);
    b.path(line, kind, kind === 'royal' ? 0.4 : kind === 'road' ? 0.6 : 0.08);
  };
  // arbre couvrant minimal entre villes
  const linked = new Set([0]);
  const pairs: [number, number][] = [];
  while (linked.size < sites.length) {
    let best: [number, number] | null = null;
    let bd = Infinity;
    for (const i of linked)
      for (let j = 0; j < sites.length; j++) {
        if (linked.has(j)) continue;
        const d = dist(sites[i].p, sites[j].p);
        if (d < bd) {
          bd = d;
          best = [i, j];
        }
      }
    if (!best) break;
    pairs.push(best);
    linked.add(best[1]);
  }
  const big = (s: Site) => s.kind === 'capitale' || s.kind === 'ville' || s.kind === 'port';
  for (const [i, j] of pairs) addRoad(sites[i], sites[j], big(sites[i]) && big(sites[j]) ? 'royal' : 'road');
  for (const m of minors) {
    if (m.asset === 'r-dragon' || m.asset === 'r-volcan' || m.asset === 'r-phare') continue;
    const near = [...sites].sort((a, c) => dist(a.p, m.p) - dist(c.p, m.p))[0];
    if (near && dist(near.p, m.p) < 14 && chance(rng, 0.75)) addRoad(near, m, 'trail');
  }

  // ── Symboles des lieux et noms ──
  const placed: Vec2[] = [];
  for (const s of [...sites, ...minors]) {
    b.object(s.asset, s.p);
    placed.push(s.p);
    const sz = s.kind === 'capitale' ? 1.15 : s.kind === 'lieu' ? 0.62 : s.kind === 'village' ? 0.72 : 0.85;
    const dy = s.asset === 'r-chateau' || s.asset === 'r-ville' || s.asset === 'r-port' || s.asset === 'r-volcan' ? 1.55 : 1.05;
    b.label({ x: s.p.x, y: s.p.y + dy }, s.name, 'place', sz);
  }
  // champs autour des villages
  for (const s of sites) {
    if (s.kind === 'port') continue;
    for (let k = 0; k < 3; k++) {
      const a = rng() * Math.PI * 2;
      const p = onGrid({ x: s.p.x + Math.cos(a) * randRange(rng, 1.8, 2.6), y: s.p.y + Math.sin(a) * randRange(rng, 1.6, 2.4) });
      if (hexO && placed.some((q) => dist(q, p) < 0.5)) continue;
      const bm = biomeAt(p.x, p.y);
      if (bm !== 'plaine' && bm !== 'feuillus') continue;
      if ([...rivers, ...roads].some((r) => distanceToPolyline(r, p) < 0.8)) continue;
      b.object(chance(rng, 0.75) ? 'r-champs' : 'r-vignes', p, { scale: 0.9 });
      placed.push(p);
    }
  }

  // ── Semis : forêts, montagnes, collines, dunes, marais ──
  const lines = [...rivers, ...roads];
  const sets: Partial<Record<Biome, string>> = { pics: 'pics', montagnes: 'montagnes', collines: 'collines', desert: 'dunes', marais: 'marais', coniferes: 'coniferes', feuillus: 'feuillus' };
  const scattered: { assetId: string; p: Vec2; scale: number; mirror: boolean }[] = [];
  const pts: Vec2[] = [...placed];
  const fill: Record<string, number> = { pics: 1, montagnes: 1, collines: 0.55, dunes: 0.35, marais: 0.6, coniferes: 1, feuillus: 1 };
  if (hexO) {
    // un symbole, ou un bosquet, au centre de chaque hexagone du biome
    const footprint = (id: string) => BUILTIN_ASSETS.find((a) => a.id === id)?.footprint ?? { w: 1, h: 1 };
    for (const cell of hexesWithCenterInMap(hexO, W, H)) {
      const c = hexCenter(hexO, cell.col, cell.row);
      const setId = sets[biomeAt(c.x, c.y)];
      if (!setId) continue;
      const set = SCATTER_SETS.find((x) => x.id === setId)!;
      if (rng() > Math.min(1, fill[setId] * 1.6 * density)) continue;
      // les lieux et les champs gardent leur hexagone
      if (placed.some((q) => dist(q, c) < 0.55)) continue;
      const single = set.spacing > 1;
      if (single && lines.some((l) => distanceToPolyline(l, c) < 0.38)) continue;
      for (const it of hexScatterItems(hexO, cell, set, { density, scale: 1, rand: rng, footprint })) {
        if (!single && lines.some((l) => distanceToPolyline(l, it.position) < 0.3)) continue;
        scattered.push({ assetId: it.assetId, p: it.position, scale: it.scale, mirror: it.mirror });
      }
    }
  }
  const tries = hexO ? 0 : W * H * 6;
  for (let t = 0; t < tries; t++) {
    const p = { x: rng() * W, y: rng() * H };
    const bm = biome.get(Math.floor(p.x), Math.floor(p.y), 'sea');
    const setId = sets[bm];
    if (!setId) continue;
    const set = SCATTER_SETS.find((s) => s.id === setId)!;
    if (rng() > fill[setId] * Math.min(1.2, density)) continue;
    const spacing = set.spacing / Math.sqrt(Math.max(0.3, density));
    const min = spacing * (0.85 + rng() * 0.3);
    if (pts.some((q) => Math.abs(q.x - p.x) < min && Math.abs(q.y - p.y) < min && dist(q, p) < min)) continue;
    if (placed.some((q) => dist(q, p) < 1.7)) continue;
    if (lines.some((l) => distanceToPolyline(l, p) < (set.spacing > 1 ? 0.9 : 0.55))) continue;
    pts.push(p);
    scattered.push({ assetId: pick(rng, set.assets), p, scale: Math.round((0.82 + rng() * 0.36) * 100) / 100, mirror: rng() < 0.5 });
  }
  // de haut en bas : les symboles vus de côté se recouvrent correctement
  scattered.sort((a, c) => a.p.y - c.p.y);
  for (const s of scattered) b.object(s.assetId, s.p, { scale: s.scale, mirror: s.mirror });
  // les symboles des lieux passent devant les forêts
  const siteObjs = level.objects.filter((o) => [...sites, ...minors].some((s) => s.p.x === o.position.x && s.p.y === o.position.y));
  level.objects = [...level.objects.filter((o) => !siteObjs.includes(o)), ...siteObjs];

  // ── Mer : vagues, navires, monstres ──
  const deep: [number, number][] = [];
  const distLand = new Grid<number>(W, H, 0);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!isSea(x, y)) continue;
      let d = 99;
      for (let r = 1; r < 8 && d === 99; r++) {
        for (let dy = -r; dy <= r && d === 99; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && E.inside(x + dx, y + dy) && !isSea(x + dx, y + dy)) d = r;
      }
      distLand.set(x, y, d);
      if (d >= 3 && x >= 3 && y >= 3 && x < W - 3 && y < H - 3) deep.push([x, y]);
    }
  if (water === 'ocean' && deep.length > 20) {
    shuffle(rng, deep);
    const seaObjs: Vec2[] = [];
    const putSea = (asset: string, minD: number, away: number, scale = 1) => {
      for (const [x, y] of deep) {
        if (distLand.get(x, y, 0) < minD) continue;
        const p = onGrid({ x: x + 0.5, y: y + 0.5 });
        if (seaObjs.some((q) => dist(q, p) < away)) continue;
        seaObjs.push(p);
        b.object(asset, p, { scale, mirror: rng() < 0.5 });
        return p;
      }
      return null;
    };
    for (let i = 0; i < Math.round((deep.length / 60) * density); i++) putSea('r-vagues', 3, 5, 1.2);
    putSea('r-navire', 3, 6);
    if (chance(rng, 0.7)) putSea(pick(rng, ['r-baleine', 'r-serpent-mer', 'r-kraken']), 5, 8);
    // rose des vents dans la mer, loin des côtes
    putSea('r-rose-vents', 6, 10, 1.3);
    // nom de la mer, au plus large
    // loin des terres, mais pas collé au cadre (le nom doit tenir dans la carte)
    const far = [...deep]
      .filter(([x, y]) => x >= 8 && x < W - 8 && y >= 3 && y < H - 3)
      .sort((a, c) => distLand.get(c[0], c[1], 0) - distLand.get(a[0], a[1], 0) || dist({ x: a[0], y: a[1] }, { x: W / 2, y: H / 2 }) - dist({ x: c[0], y: c[1] }, { x: W / 2, y: H / 2 }))
      .find(([x, y]) => !seaObjs.some((q) => dist(q, { x: x + 0.5, y: y + 0.5 }) < 3));
    if (far) {
      const seaName = `${pick(rng, ['Mer', 'Mer', 'Golfe', 'Océan'])} ${ofName(realmName(rng))}`;
      b.label({ x: far[0] + 0.5, y: far[1] + 0.5 }, seaName, 'water', 1.3, Math.round(randRange(rng, -12, 12)), 0.25);
    }
  }

  // ── Noms du royaume, des massifs et des forêts ──
  const landCells: [number, number][] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!isSea(x, y)) landCells.push([x, y]);
  if (landCells.length) {
    // le nom du royaume : au cœur des terres, loin des villes
    let bestP = { x: W / 2, y: H / 2 };
    let bestScore = -Infinity;
    for (const [x, y] of landCells) {
      if (x < 6 || x > W - 7 || y < 3 || y > H - 4) continue;
      const p = { x: x + 0.5, y: y + 0.5 };
      const free = Math.min(...[...sites, ...minors].map((s) => dist(s.p, p)), 12);
      const central = -dist(p, { x: W / 2, y: H / 2 }) * 0.15;
      if (free + central > bestScore) {
        bestScore = free + central;
        bestP = p;
      }
    }
    b.label(bestP, `Royaume ${ofName(realm)}`.toUpperCase(), 'realm', Math.max(1.6, Math.min(2.6, W / 30)), 0, 0.12);
  }
  const nameRegions = (set: Biome[], make: (n: string) => string) => {
    const g = new Grid<boolean>(W, H, false);
    for (let i = 0; i < biome.data.length; i++) g.data[i] = set.includes(biome.data[i]);
    const comps = components(g).filter((c) => c.cells.length >= 18).sort((a, c) => c.cells.length - a.cells.length);
    for (const c of comps.slice(0, 2)) {
      const cx = c.cells.reduce((a, [x]) => a + x, 0) / c.cells.length + 0.5;
      const cy = c.cells.reduce((a, [, y]) => a + y, 0) / c.cells.length + 0.5;
      const p = { x: cx, y: cy };
      if ([...sites, ...minors].some((s) => dist(s.p, p) < 3)) continue;
      b.label(p, make(names()), 'place', 0.75, 0, 0.15);
    }
  };
  nameRegions(['montagnes', 'pics'], (n) => `Monts ${ofName(n)}`);
  nameRegions(['feuillus', 'coniferes'], (n) => `Forêt ${ofName(n)}`);
  return doc;
}
