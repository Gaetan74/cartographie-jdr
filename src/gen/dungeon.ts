// Donjon : salles rectangulaires reliées par des couloirs, portes, mobilier,
// torches ; ou caverne naturelle (automate cellulaire).
import { createDoc } from '../model/doc';
import type { MapDoc, Vec2 } from '../model/types';
import { DIRS4, Grid, LevelBuilder, chaikin, components, dist, gridPath, paintWhere, soft, traceContours } from './common';
import { Furnisher, type Rect, type Side, rectCenter } from './furnish';
import { dungeonName } from './names';
import { type Rng, chance, makeNoise, makeRng, pick, randInt, randRange, shuffle, weighted } from './random';
import { caveNoteText, roomNoteText } from './noteTexts';

export interface DungeonOptions {
  seed: string;
  width: number;
  height: number;
  /** 0.5 (aéré) – 1.5 (chargé) : nombre de salles et d'objets */
  density: number;
}

interface Room extends Rect {
  index: number;
  role: RoomRole;
  /** Cases de sortie (hors de la salle) et côté de la salle */
  exits: { cell: [number, number]; inner: [number, number]; side: Side }[];
}

type RoomRole = 'entree' | 'tresor' | 'garde' | 'reserve' | 'crypte' | 'temple' | 'bibliotheque' | 'piliers' | 'dortoir' | 'vide';

const ROLE_NAMES: Record<RoomRole, string> = {
  entree: 'Entrée',
  tresor: 'Salle du trésor',
  garde: 'Corps de garde',
  reserve: 'Réserve',
  crypte: 'Crypte',
  temple: 'Sanctuaire',
  bibliotheque: 'Bibliothèque',
  piliers: 'Salle des piliers',
  dortoir: 'Dortoir',
  vide: 'Salle abandonnée',
};

const sideToward = (from: Rect, to: Vec2): Side => {
  const c = rectCenter(from);
  const dx = (to.x - c.x) / from.w;
  const dy = (to.y - c.y) / from.h;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'bottom' : 'top';
};

/** Case de sortie sur un côté : la case du couloir juste dehors, et la case de la salle juste dedans */
function exitOn(r: Rect, side: Side, rng: Rng): { cell: [number, number]; inner: [number, number] } {
  const horiz = side === 'top' || side === 'bottom';
  const len = horiz ? r.w : r.h;
  const k = len <= 2 ? 0 : randInt(rng, 1, len - 2);
  if (side === 'top') return { cell: [r.x + k, r.y - 1], inner: [r.x + k, r.y] };
  if (side === 'bottom') return { cell: [r.x + k, r.y + r.h], inner: [r.x + k, r.y + r.h - 1] };
  if (side === 'left') return { cell: [r.x - 1, r.y + k], inner: [r.x, r.y + k] };
  return { cell: [r.x + r.w, r.y + k], inner: [r.x + r.w - 1, r.y + k] };
}

export function generateDungeon(opts: DungeonOptions): MapDoc {
  const rng = makeRng(`donjon:${opts.seed}`);
  const W = opts.width;
  const H = opts.height;
  const density = Math.max(0.4, Math.min(1.6, opts.density));
  const doc = createDoc({ name: dungeonName(rng), width: W, height: H });
  const level = doc.levels[0];
  level.name = 'Donjon';
  level.terrain.baseTextureId = 'cave';
  level.ambientLight = 0.2;
  const b = new LevelBuilder(level);

  // ── 1. Salles ──
  const rooms: Room[] = [];
  const target = Math.round(((W * H) / 110) * density);
  const PAD = 3;
  for (let t = 0; t < target * 30 && rooms.length < target; t++) {
    const big = chance(rng, 0.12);
    const w = big ? randInt(rng, 8, 12) : randInt(rng, 4, 8);
    const h = big ? randInt(rng, 7, 10) : randInt(rng, 4, 7);
    const x = randInt(rng, 2, W - w - 2);
    const y = randInt(rng, 2, H - h - 2);
    if (x < 2 || y < 2) continue;
    if (rooms.some((r) => x < r.x + r.w + PAD && x + w + PAD > r.x && y < r.y + r.h + PAD && y + h + PAD > r.y)) continue;
    rooms.push({ x, y, w, h, index: 0, role: 'vide', exits: [] });
  }
  if (rooms.length < 2) {
    // carte minuscule : deux salles fixes
    rooms.length = 0;
    rooms.push({ x: 2, y: 2, w: 4, h: 4, index: 0, role: 'vide', exits: [] });
    rooms.push({ x: W - 6, y: H - 6, w: 4, h: 4, index: 0, role: 'vide', exits: [] });
  }

  // ── 2. Liaisons : arbre couvrant minimal + quelques boucles ──
  const centers = rooms.map(rectCenter);
  const edges: [number, number][] = [];
  const inTree = new Set([0]);
  while (inTree.size < rooms.length) {
    let best: [number, number] | null = null;
    let bd = Infinity;
    for (const i of inTree)
      for (let j = 0; j < rooms.length; j++) {
        if (inTree.has(j)) continue;
        const d = dist(centers[i], centers[j]);
        if (d < bd) {
          bd = d;
          best = [i, j];
        }
      }
    edges.push(best!);
    inTree.add(best![1]);
  }
  const loops = Math.round(rooms.length * 0.18 * density);
  for (let k = 0; k < loops; k++) {
    const i = randInt(rng, 0, rooms.length - 1);
    const near = rooms
      .map((_, j) => j)
      .filter((j) => j !== i && !edges.some(([a, c]) => (a === i && c === j) || (a === j && c === i)))
      .sort((a, c) => dist(centers[i], centers[a]) - dist(centers[i], centers[c]));
    if (near.length) edges.push([i, near[Math.min(near.length - 1, randInt(rng, 0, 1))]]);
  }

  // ── 3. Couloirs ──
  const roomAt = new Grid<number>(W, H, -1);
  rooms.forEach((r, i) => {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) roomAt.set(x, y, i);
  });
  const nearRoom = new Grid<boolean>(W, H, false);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (roomAt.get(x, y, -1) >= 0) continue;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (roomAt.get(x + dx, y + dy, -1) >= 0) nearRoom.set(x, y, true);
    }
  const corridor = new Grid<boolean>(W, H, false);
  const exitCells = new Set<string>();
  const graph: number[][] = rooms.map(() => []);
  for (const [i, j] of edges) {
    const A = rooms[i];
    const B = rooms[j];
    let done = false;
    for (let attempt = 0; attempt < 4 && !done; attempt++) {
      const sa = attempt < 2 ? sideToward(A, centers[j]) : pick(rng, ['top', 'right', 'bottom', 'left'] as Side[]);
      const sb = attempt < 2 ? sideToward(B, centers[i]) : pick(rng, ['top', 'right', 'bottom', 'left'] as Side[]);
      const ea = exitOn(A, sa, rng);
      const eb = exitOn(B, sb, rng);
      const ok = (c: [number, number]) => c[0] >= 1 && c[1] >= 1 && c[0] < W - 1 && c[1] < H - 1;
      if (!ok(ea.cell) || !ok(eb.cell)) continue;
      const allowed = new Set([`${ea.cell}`, `${eb.cell}`]);
      const path = gridPath(
        W,
        H,
        ea.cell,
        eb.cell,
        (x, y) => {
          if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) return Infinity;
          if (roomAt.get(x, y, -1) >= 0) return Infinity;
          const k = `${x},${y}`;
          if (nearRoom.get(x, y, false) && !allowed.has(k) && !exitCells.has(k)) return Infinity;
          return corridor.get(x, y, false) ? 0.6 : 1;
        },
        { turn: 1.5 },
      );
      if (!path) continue;
      for (const [x, y] of path) corridor.set(x, y, true);
      A.exits.push({ ...ea, side: sa });
      B.exits.push({ ...eb, side: sb });
      exitCells.add(`${ea.cell}`).add(`${eb.cell}`);
      graph[i].push(j);
      graph[j].push(i);
      done = true;
    }
  }

  // ne garder que les salles reliées à la première
  const reach = new Set([0]);
  const queue = [0];
  const depth = new Map([[0, 0]]);
  while (queue.length) {
    const i = queue.shift()!;
    for (const j of graph[i])
      if (!reach.has(j)) {
        reach.add(j);
        depth.set(j, depth.get(i)! + 1);
        queue.push(j);
      }
  }
  const kept = rooms.filter((_, i) => reach.has(i));
  // couloirs isolés (liaisons vers des salles perdues) : on garde seulement la composante reliée
  const floor = new Grid<boolean>(W, H, false);
  for (const r of kept) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) floor.set(x, y, true);
  for (let i = 0; i < corridor.data.length; i++) if (corridor.data[i]) floor.data[i] = true;
  const comps = components(floor);
  const main = comps.find((c) => c.cells.some(([x, y]) => x === kept[0].x && y === kept[0].y));
  const keepCells = new Set(main?.cells.map(([x, y]) => `${x},${y}`));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!keepCells.has(`${x},${y}`)) {
        floor.set(x, y, false);
        corridor.set(x, y, false);
      }
    }

  // ── 4. Rôles ──
  const byDepth = [...kept].sort((a, c) => (depth.get(rooms.indexOf(c)) ?? 0) - (depth.get(rooms.indexOf(a)) ?? 0));
  const entrance = kept[0];
  entrance.role = 'entree';
  const treasure = byDepth.find((r) => r !== entrance);
  if (treasure) treasure.role = 'tresor';
  for (const r of kept) {
    if (r.role !== 'vide') continue;
    const area = r.w * r.h;
    r.role = weighted<RoomRole>(rng, [
      ['garde', 3],
      ['reserve', 3],
      ['crypte', 2],
      ['temple', area >= 30 ? 2 : 0.5],
      ['bibliotheque', 1.5],
      ['piliers', area >= 42 ? 4 : 0],
      ['dortoir', 2],
      ['vide', 1.5],
    ]);
  }
  // numérotation dans le sens de lecture
  [...kept].sort((a, c) => a.y - c.y || a.x - c.x).forEach((r, k) => (r.index = k + 1));

  // ── 5. Sol ──
  const floorTex = new Map<Room, string>();
  for (const r of kept) floorTex.set(r, r.role === 'temple' || r.role === 'crypte' || r.role === 'tresor' ? 'flagstone' : pick(rng, ['flagstone', 'stone', 'stone']));
  const EDGE = 0.2;
  for (const tex of ['stone', 'flagstone']) {
    const rs = kept.filter((r) => floorTex.get(r) === tex);
    paintWhere(level, W, H, tex, (x, y) => {
      for (const r of rs) if (x > r.x - EDGE && x < r.x + r.w + EDGE && y > r.y - EDGE && y < r.y + r.h + EDGE) return 1;
      if (tex === 'stone') {
        const cx = Math.floor(x);
        const cy = Math.floor(y);
        // couloirs : un peu plus larges que la case pour passer sous les murs
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            if (!corridor.get(cx + dx, cy + dy, false)) continue;
            if (x > cx + dx - EDGE && x < cx + dx + 1 + EDGE && y > cy + dy - EDGE && y < cy + dy + 1 + EDGE) return 1;
          }
      }
      return 0;
    });
  }
  // terre et éboulis par endroits
  const noise = makeNoise(rng() * 1e9);
  paintWhere(level, W, H, 'dirt', (x, y) => (floor.get(Math.floor(x), Math.floor(y), false) ? Math.max(0, (noise(x, y, 5) - 0.6) * 2.2) : 0));

  // ── 6. Murs : le contour de tout le sol ──
  for (const loop of traceContours((x, y) => floor.get(x, y, false), W, H)) b.wall(loop, true, 'stone', 0.3);

  // ── 7. Portes ──
  const doorCells = new Map<Room, [number, number][]>();
  const placed = new Set<string>();
  for (const r of kept) {
    const clear: [number, number][] = [];
    for (const e of r.exits) {
      clear.push(e.inner);
      const k = `${e.cell}|${e.inner}`;
      if (placed.has(k) || !floor.get(e.cell[0], e.cell[1], false)) continue;
      placed.add(k);
      const kind = weighted(rng, [
        ['door', 6],
        ['secret', r.role === 'tresor' ? 3 : 0.6],
        ['none', 2],
      ] as const);
      if (kind === 'none') continue;
      const [ix, iy] = e.inner;
      let a: Vec2;
      let c: Vec2;
      if (e.side === 'top') [a, c] = [{ x: ix, y: iy }, { x: ix + 1, y: iy }];
      else if (e.side === 'bottom') [a, c] = [{ x: ix, y: iy + 1 }, { x: ix + 1, y: iy + 1 }];
      else if (e.side === 'left') [a, c] = [{ x: ix, y: iy }, { x: ix, y: iy + 1 }];
      else [a, c] = [{ x: ix + 1, y: iy }, { x: ix + 1, y: iy + 1 }];
      const wall = b.wall([a, c], false, 'stone', 0.3);
      const state = kind === 'door' && (r.role === 'tresor' || chance(rng, 0.12)) ? 'locked' : 'closed';
      b.opening(wall, 0, 0.5, 1, kind, state);
    }
    doorCells.set(r, clear);
  }

  // ── 8. Mobilier ──
  const noteRng = makeRng(`donjon-notes:${opts.seed}`);
  const usedTexts = new Set<string>();
  const furnishers = new Map<Room, Furnisher>();
  for (const r of kept) {
    const f = new Furnisher(b, rng, r, doorCells.get(r));
    furnishers.set(r, f);
    furnishRoom(f, r, rng, density);
    b.note({ x: r.x + 0.6, y: r.y + 0.6 }, ROLE_NAMES[r.role], { number: r.index, text: roomNoteText(noteRng, r.role, usedTexts) });
  }
  // débris dans les couloirs
  const corridorCells: [number, number][] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (corridor.get(x, y, false) && !exitCells.has(`${x},${y}`)) corridorCells.push([x, y]);
  for (const [x, y] of shuffle(rng, corridorCells).slice(0, Math.round(corridorCells.length * 0.05 * density))) {
    b.object(pick(rng, ['cailloux', 'fissures', 'champignons', 'dalle-fissuree']), { x: x + 0.5, y: y + 0.5 }, { rotation: Math.round(rng() * 360), scale: 0.6, floor: true });
  }

  // ── 9. Pièges et cachettes (tirage à part : le reste du donjon ne bouge pas) ──
  const trapRng = makeRng(`donjon-pieges:${opts.seed}`);
  const wanted = Math.min(5, Math.max(1, Math.round((corridorCells.length / 45) * density)));
  const trapCells: [number, number][] = [];
  for (const c of shuffle(trapRng, corridorCells)) {
    if (trapCells.length >= wanted) break;
    if (trapCells.some(([x, y]) => Math.abs(x - c[0]) + Math.abs(y - c[1]) < 6)) continue;
    trapCells.push(c);
  }
  for (const [x, y] of trapCells) b.trap({ x, y, w: 1, h: 1 }, pick(trapRng, ['pit', 'darts', 'blade', 'net', 'plate'] as const));
  const vault = kept.find((r) => r.role === 'tresor');
  if (vault) {
    const f = furnishers.get(vault)!;
    const free: [number, number][] = [];
    for (let y = vault.y + 1; y < vault.y + vault.h - 1; y++) for (let x = vault.x + 1; x < vault.x + vault.w - 1; x++) if (f.isFree(x, y)) free.push([x, y]);
    const cells = shuffle(trapRng, free);
    // un glyphe garde la salle du trésor…
    if (cells.length) {
      const [x, y] = cells.shift()!;
      b.trap({ x, y, w: 1, h: 1 }, 'rune');
    }
    // … et un coffre caché attend qui fouillera
    if (cells.length) {
      const [x, y] = cells.shift()!;
      f.markTaken(x, y);
      b.object('coffre', { x: x + 0.5, y: y + 0.5 }, { rotation: pick(trapRng, [0, 90, 180, 270]) }).hidden = true;
    }
  }
  return doc;
}

function furnishRoom(f: Furnisher, r: Room, rng: Rng, density: number) {
  const n = (base: number) => Math.max(0, Math.round(base * density * (0.7 + rng() * 0.6)));
  const area = r.w * r.h;
  const big = area >= 30;
  if (r.role !== 'vide' && r.role !== 'reserve' && chance(rng, 0.85)) f.torch();
  if (big && chance(rng, 0.6)) f.torch();
  switch (r.role) {
    case 'entree':
      f.againstWall('escalier', 2, 2);
      if (chance(rng, 0.6)) f.corner('tonneau');
      break;
    case 'tresor':
      for (let i = 0; i < n(2) + 1; i++) f.againstWall('coffre', 1, 1);
      f.anywhere(pick(rng, ['cercle-rituel', 'autel']), 2, rng() < 0.5 ? 2 : 1, { margin: 1 });
      if (chance(rng, 0.5)) f.againstWall('statue', 1, 1, undefined, { blocksSight: true });
      for (let i = 0; i < n(2); i++) f.corner(pick(rng, ['jarres', 'sacs']));
      break;
    case 'garde':
      f.tableWithChairs(chance(rng, 0.5) ? 'table-longue' : 'table-carree', chance(rng, 0.4) ? 'tabouret' : 'chaise');
      for (let i = 0; i < n(1.5); i++) f.againstWall('lit', 1, 2, ['top', 'bottom', 'left', 'right']);
      f.againstWall('etagere', 2, 1);
      for (let i = 0; i < n(2); i++) f.corner(pick(rng, ['tonneau', 'caisse']));
      break;
    case 'reserve':
      for (let i = 0; i < n(5); i++) f.corner(pick(rng, ['tonneau', 'caisse', 'sacs', 'jarres']));
      for (let i = 0; i < n(4); i++) f.againstWall(pick(rng, ['tonneau', 'caisse', 'sacs']), 1, 1);
      if (chance(rng, 0.5)) f.againstWall('etagere', 2, 1);
      break;
    case 'crypte':
      for (let i = 0; i < n(Math.max(2, area / 10)); i++) f.anywhere('tombeau', 1, 2, { margin: 1, rotate: true, reserve: 1 });
      if (chance(rng, 0.5)) f.anywhere('brasero', 1, 1, { margin: 1 });
      if (chance(rng, 0.5)) f.anywhere('fissures', 2, 2, { freeRotation: true });
      if (chance(rng, 0.5)) f.anywhere('ossements', 1, 1, { freeRotation: true });
      if (chance(rng, 0.4)) f.cornerDecor('toile-araignee', 2);
      break;
    case 'temple':
      f.againstWall('autel', 2, 1);
      for (let i = 0; i < 2; i++) f.anywhere('brasero', 1, 1, { margin: 1 });
      if (chance(rng, 0.6)) f.againstWall('statue', 1, 1, undefined, { blocksSight: true });
      if (chance(rng, 0.4)) f.anywhere('cercle-rituel', 2, 2, { margin: 1 });
      for (let i = 0; i < n(2); i++) f.anywhere('chandelier', 1, 1, { margin: 1 });
      if (chance(rng, 0.5)) f.againstWall('porte-cierges', 2, 1);
      if (chance(rng, 0.4)) f.anywhere('brule-encens', 1, 1, { margin: 1 });
      if (chance(rng, 0.3)) f.corner('reliquaire');
      break;
    case 'bibliotheque':
      if (chance(rng, 0.7)) f.againstWall('bibliotheque-haute', 3, 1, undefined, { blocksSight: true });
      for (let i = 0; i < n(3) + 1; i++) f.againstWall('etagere', 2, 1);
      f.anywhere('bureau', 2, 1, { margin: 1 });
      for (let i = 0; i < n(2); i++) f.anywhere('livres', 1, 1);
      if (chance(rng, 0.5)) f.anywhere('chandelier', 1, 1);
      if (chance(rng, 0.5)) f.corner(chance(rng, 0.5) ? 'globe' : 'pupitre');
      if (chance(rng, 0.4)) f.anywhere('parchemins', 1, 1);
      break;
    case 'piliers': {
      // deux rangées de colonnes
      // deux rangées de colonnes, au quart de la largeur depuis chaque mur
      const cols = r.w >= r.h ? [Math.floor(r.x + r.w / 4), Math.floor(r.x + (3 * r.w) / 4 - 0.01)] : null;
      const rows = r.w >= r.h ? null : [Math.floor(r.y + r.h / 4), Math.floor(r.y + (3 * r.h) / 4 - 0.01)];
      const spots: [number, number][] = [];
      if (cols) for (const x of cols) for (let y = r.y + 1; y < r.y + r.h - 1; y += 2) spots.push([x, y]);
      if (rows) for (const y of rows) for (let x = r.x + 1; x < r.x + r.w - 1; x += 2) spots.push([x, y]);
      for (const [x, y] of spots) {
        if (!f.isFree(x, y)) continue;
        f.markTaken(x, y);
        // une colonne effondrée de temps en temps : il n'en reste que des gravats
        if (chance(rng, 0.12)) f.anywhereAt('eboulis', { x: x + 0.5, y: y + 0.5 }, { rotation: Math.round(rng() * 360) });
        else f.anywhereAt('colonne', { x: x + 0.5, y: y + 0.5 }, { blocksSight: true });
      }
      if (chance(rng, 0.5)) f.againstWall('statue', 1, 1, undefined, { blocksSight: true });
      break;
    }
    case 'dortoir':
      for (let i = 0; i < n(3) + 1; i++) f.againstWall('lit', 1, 2, ['top', 'bottom']);
      for (let i = 0; i < n(1.5); i++) f.againstWall('coffre', 1, 1);
      if (chance(rng, 0.5)) f.anywhere('table-carree', 1, 1, { margin: 1 });
      break;
    case 'vide':
      for (let i = 0; i < n(3); i++) f.anywhere(pick(rng, ['cailloux', 'eboulis', 'champignons', 'fissures', 'caisse']), 1, 1, { freeRotation: true });
      break;
  }
  // un peu de vie partout
  for (let i = 0; i < n(1.2); i++) f.anywhere(pick(rng, ['cailloux', 'dalle-fissuree', 'champignons', 'feuilles']), 1, 1, { freeRotation: true });
}

// ─── Caverne ────────────────────────────────────────────────────────────

export function generateCave(opts: DungeonOptions): MapDoc {
  const rng = makeRng(`caverne:${opts.seed}`);
  const W = opts.width;
  const H = opts.height;
  const density = Math.max(0.4, Math.min(1.6, opts.density));
  const doc = createDoc({ name: dungeonName(rng, true), width: W, height: H });
  const level = doc.levels[0];
  level.name = 'Caverne';
  level.terrain.baseTextureId = 'cave';
  level.ambientLight = 0.15;
  const b = new LevelBuilder(level);

  const floor = carveCave(rng, W, H, density);
  // retire les cases isolées en diagonale (murs plus propres)
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      if (!floor.get(x, y, false)) continue;
      const n4 = DIRS4.filter(([dx, dy]) => floor.get(x + dx, y + dy, false)).length;
      if (n4 <= 1) floor.set(x, y, false);
    }

  // distance au mur (pour placer les choses au large)
  const depth = new Grid<number>(W, H, 0);
  const q: [number, number][] = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (floor.get(x, y, false) && DIRS4.some(([dx, dy]) => !floor.get(x + dx, y + dy, false))) {
        depth.set(x, y, 1);
        q.push([x, y]);
      }
  while (q.length) {
    const [x, y] = q.shift()!;
    for (const [dx, dy] of DIRS4) {
      const nx = x + dx;
      const ny = y + dy;
      if (floor.get(nx, ny, false) && depth.get(nx, ny, 0) === 0) {
        depth.set(nx, ny, depth.get(x, y, 0) + 1);
        q.push([nx, ny]);
      }
    }
  }

  // sol : terre, avec des flaques
  const noise = makeNoise(rng() * 1e9);
  const smoothFloor = (x: number, y: number) => {
    // moyenne des 4 cases voisines du point : bords adoucis
    const fx = x - 0.5;
    const fy = y - 0.5;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const v = (xx: number, yy: number) => (floor.get(xx, yy, false) ? 1 : 0);
    return v(x0, y0) * (1 - tx) * (1 - ty) + v(x0 + 1, y0) * tx * (1 - ty) + v(x0, y0 + 1) * (1 - tx) * ty + v(x0 + 1, y0 + 1) * tx * ty;
  };
  paintWhere(level, W, H, 'dirt', (x, y) => Math.min(1, smoothFloor(x, y) * 1.6));
  paintWhere(level, W, H, 'stone', (x, y) => (smoothFloor(x, y) > 0.5 ? Math.max(0, (noise(x, y, 6) - 0.55) * 2.5) : 0));
  const pools: Vec2[] = [];
  const deep: [number, number][] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (depth.get(x, y, 0) >= 3) deep.push([x, y]);
  shuffle(rng, deep);
  const poolCount = Math.round(randInt(rng, 1, 3) * density);
  for (const [x, y] of deep) {
    if (pools.length >= poolCount) break;
    const p = { x: x + 0.5, y: y + 0.5 };
    if (pools.some((o) => dist(o, p) < 10)) continue;
    pools.push(p);
  }
  const poolR = pools.map(() => 1.2 + rng() * 1.4);
  paintWhere(level, W, H, 'water', (x, y) => {
    let a = 0;
    pools.forEach((p, i) => {
      const wob = (noise(x * 1.7, y * 1.7, 2) - 0.5) * 1.4;
      a = Math.max(a, soft(dist(p, { x, y }) + wob, poolR[i], 0.5));
    });
    return a * (smoothFloor(x, y) > 0.9 ? 1 : 0);
  });

  // murs : contours lissés, irréguliers
  for (const loop of traceContours((x, y) => floor.get(x, y, false), W, H)) {
    const jittered = loop.map((p) => ({ x: p.x + (rng() - 0.5) * 0.5, y: p.y + (rng() - 0.5) * 0.5 }));
    const pts = chaikin(jittered, true, 2);
    // un point sur deux suffit : le tracé reste souple et léger à éditer
    b.wall(pts.filter((_, i) => i % 2 === 0), true, 'cave', 0.35);
  }

  // repères : campement, trésor, nid…
  const spots: Vec2[] = [];
  const pickSpot = (minDepth: number, away: number) => {
    for (const [x, y] of deep.length ? deep : []) {
      if (depth.get(x, y, 0) < minDepth) continue;
      const p = { x: x + 0.5, y: y + 0.5 };
      if ([...spots, ...pools].some((s) => dist(s, p) < away)) continue;
      spots.push(p);
      return p;
    }
    return null;
  };
  const noteRng = makeRng(`caverne-notes:${opts.seed}`);
  let noteNo = 0;
  const camp = pickSpot(3, 6);
  if (camp) {
    b.object('feu-camp', camp);
    b.object('peau-ours', { x: camp.x + 1.6, y: camp.y + 0.3 }, { rotation: Math.round(rng() * 360), scale: 0.9 });
    b.object('sacs', { x: camp.x - 1.4, y: camp.y + 0.8 });
    b.object('tas-bois', { x: camp.x - 0.4, y: camp.y - 1.4 }, { rotation: Math.round(rng() * 40 - 20) });
    b.note(camp, 'Campement', { number: ++noteNo, text: caveNoteText(noteRng, 'camp') });
  }
  const loot = pickSpot(2, 8);
  if (loot) {
    b.object('coffre', loot, { rotation: Math.round(rng() * 60 - 30) });
    b.object('cailloux', { x: loot.x + 0.9, y: loot.y + 0.6 }, { scale: 0.7, floor: true });
    b.note(loot, 'Trésor caché', { number: ++noteNo, text: caveNoteText(noteRng, 'loot') });
  }
  const lair = pickSpot(3, 8);
  if (lair) {
    b.object('racines', lair, { rotation: Math.round(rng() * 360), scale: 1.3, floor: true });
    b.object('feuilles', { x: lair.x + 0.8, y: lair.y - 0.5 }, { floor: true });
    b.note(lair, 'Antre', { number: ++noteNo, text: caveNoteText(noteRng, 'lair') });
  }

  // éboulis, rochers, champignons : plus serrés près des parois
  const taken: Vec2[] = [...spots.map((s) => ({ ...s })), ...pools];
  const cells: [number, number][] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (floor.get(x, y, false)) cells.push([x, y]);
  shuffle(rng, cells);
  const total = Math.round(cells.length * 0.13 * density);
  let placed = 0;
  for (const [x, y] of cells) {
    if (placed >= total) break;
    const d = depth.get(x, y, 0);
    const p = { x: x + 0.2 + rng() * 0.6, y: y + 0.2 + rng() * 0.6 };
    if (taken.some((t) => dist(t, p) < 1.6)) continue;
    if (pools.some((t, i) => dist(t, p) < poolR[i] + 1)) continue;
    const asset =
      d <= 1
        ? weighted(rng, [
            ['eboulis', 3],
            ['rocher', 2],
            ['rocher-moussu', 1],
            ['racines', 1],
            ['gros-rocher', 1],
          ] as const)
        : weighted(rng, [
            ['cailloux', 4],
            ['champignons', 3],
            ['mousse', 2],
            ['rocher', 1],
            ['branches', 1],
          ] as const);
    const fp = asset === 'gros-rocher' ? 3 : asset === 'eboulis' || asset === 'rocher' || asset === 'rocher-moussu' || asset === 'racines' ? 2 : 1;
    if (fp > 1 && d < 1) continue;
    b.object(asset, p, {
      rotation: Math.round(rng() * 360),
      scale: Math.round((fp > 1 ? 0.7 : 0.8) * (0.8 + rng() * 0.4) * 100) / 100,
      mirror: rng() < 0.5,
      floor: asset === 'cailloux' || asset === 'mousse' || asset === 'champignons',
      blocksSight: asset === 'gros-rocher',
    });
    taken.push(p);
    placed++;
  }
  return doc;
}

/**
 * Plan d'une caverne : des chambres aux bords irréguliers, reliées par des
 * boyaux sinueux (arbre couvrant + une boucle), puis adoucies par un
 * automate cellulaire. Retourne les cases praticables.
 */
export function carveCave(rng: Rng, W: number, H: number, density: number): Grid<boolean> {
  const open = new Grid<boolean>(W, H, false);
  const noise = makeNoise(rng() * 1e9);
  const M = 3;
  // chambres
  const count = Math.max(3, Math.round(((W * H) / 95) * Math.sqrt(density)));
  const chambers: { c: Vec2; r: number }[] = [];
  for (let t = 0; t < count * 40 && chambers.length < count; t++) {
    const r = randRange(rng, 2.2, 4.6);
    const c = { x: randRange(rng, M + r, W - M - r), y: randRange(rng, M + r, H - M - r) };
    if (chambers.some((o) => dist(o.c, c) < o.r + r + 2.5)) continue;
    chambers.push({ c, r });
  }
  for (const { c, r } of chambers) {
    for (let y = Math.floor(c.y - r - 2); y <= c.y + r + 2; y++)
      for (let x = Math.floor(c.x - r - 2); x <= c.x + r + 2; x++) {
        const d = dist({ x: x + 0.5, y: y + 0.5 }, c) + (noise(x, y, 2.5) - 0.5) * 3;
        if (d < r && x >= M - 1 && y >= M - 1 && x < W - M + 1 && y < H - M + 1) open.set(x, y, true);
      }
  }
  // boyaux : marche au hasard attirée par la chambre visée
  const tunnel = (a: Vec2, b: Vec2) => {
    let p = { ...a };
    let ang = Math.atan2(b.y - a.y, b.x - a.x);
    const wide = rng() < 0.4;
    for (let step = 0; step < 400 && dist(p, b) > 1; step++) {
      const want = Math.atan2(b.y - p.y, b.x - p.x);
      let da = want - ang;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      ang += da * 0.25 + (rng() - 0.5) * 1.1;
      p = { x: p.x + Math.cos(ang) * 0.7, y: p.y + Math.sin(ang) * 0.7 };
      p.x = Math.max(M, Math.min(W - M - 1, p.x));
      p.y = Math.max(M, Math.min(H - M - 1, p.y));
      const cx = Math.floor(p.x);
      const cy = Math.floor(p.y);
      // pinceau de 2 × 2 cases (3 × 3 pour les galeries larges) : jamais de passage en diagonale
      const r = wide ? 1 : 0;
      for (let dy = -r; dy <= 1; dy++) for (let dx = -r; dx <= 1; dx++) open.set(cx + dx, cy + dy, true);
    }
  };
  const linked = new Set([0]);
  while (linked.size < chambers.length) {
    let best: [number, number] | null = null;
    let bd = Infinity;
    for (const i of linked)
      for (let j = 0; j < chambers.length; j++) {
        if (linked.has(j)) continue;
        const d = dist(chambers[i].c, chambers[j].c);
        if (d < bd) {
          bd = d;
          best = [i, j];
        }
      }
    if (!best) break;
    tunnel(chambers[best[0]].c, chambers[best[1]].c);
    linked.add(best[1]);
  }
  for (let k = 0; k < Math.round(chambers.length / 4); k++) {
    const i = randInt(rng, 0, chambers.length - 1);
    const j = randInt(rng, 0, chambers.length - 1);
    if (i !== j) tunnel(chambers[i].c, chambers[j].c);
  }
  // quelques culs-de-sac
  for (let k = 0; k < Math.round(chambers.length / 3); k++) {
    const c = pick(rng, chambers).c;
    const a = rng() * Math.PI * 2;
    const L = randRange(rng, 5, 10);
    tunnel(c, { x: Math.max(M, Math.min(W - M - 1, c.x + Math.cos(a) * L)), y: Math.max(M, Math.min(H - M - 1, c.y + Math.sin(a) * L)) });
  }
  // adoucissement : les coins rentrants se comblent, les pointes s'arrondissent
  let g = open;
  for (let it = 0; it < 2; it++) {
    const next = new Grid<boolean>(W, H, false);
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && g.get(x + dx, y + dy, false)) n++;
        next.set(x, y, g.get(x, y, false) ? n >= 2 : n >= 5);
      }
    g = next;
  }
  // une seule grotte d'un seul tenant
  const comps = components(g).sort((a, c) => c.cells.length - a.cells.length);
  const keep = new Grid<boolean>(W, H, false);
  for (const [x, y] of comps[0]?.cells ?? []) keep.set(x, y, true);
  return keep;
}
