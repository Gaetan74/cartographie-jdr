// Ameublement d'une pièce rectangulaire : objets contre les murs, au centre,
// dans les coins, sans boucher les portes.
import type { Vec2 } from '../model/types';
import { Grid, LevelBuilder } from './common';
import { type Rng, randInt, shuffle } from './random';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Side = 'top' | 'right' | 'bottom' | 'left';
/** Rotation qui tourne le « dos » d'un objet (haut de son dessin) vers le mur */
export const BACK_TO: Record<Side, number> = { top: 0, right: 90, bottom: 180, left: 270 };
/** Rotation d'une torche murale : son manche (bas du dessin) contre le mur */
export const TORCH_TO: Record<Side, number> = { top: 180, right: 270, bottom: 0, left: 90 };

export const rectCenter = (r: Rect): Vec2 => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

export class Furnisher {
  /** true = case prise */
  private taken: Grid<boolean>;
  constructor(
    private b: LevelBuilder,
    private rng: Rng,
    public room: Rect,
    /** Cases de la pièce à laisser libres (devant les portes) */
    keepClear: [number, number][] = [],
  ) {
    this.taken = new Grid(room.w, room.h, false);
    for (const [x, y] of keepClear) {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (Math.abs(dx) + Math.abs(dy) <= 1) this.taken.set(x - room.x + dx, y - room.y + dy, true);
    }
  }

  private free(lx: number, ly: number, w: number, h: number) {
    for (let y = ly; y < ly + h; y++) for (let x = lx; x < lx + w; x++) if (this.taken.get(x, y, true)) return false;
    return true;
  }
  private take(lx: number, ly: number, w: number, h: number) {
    for (let y = ly; y < ly + h; y++) for (let x = lx; x < lx + w; x++) this.taken.set(x, y, true);
  }
  isFree(x: number, y: number) {
    return !this.taken.get(x - this.room.x, y - this.room.y, true);
  }
  markTaken(x: number, y: number) {
    this.taken.set(x - this.room.x, y - this.room.y, true);
  }

  /** Objet contre un mur, dos au mur. `fw × fh` = empreinte de l'objet non tourné. */
  againstWall(assetId: string, fw: number, fh: number, sides: Side[] = ['top', 'right', 'bottom', 'left'], opts: { blocksSight?: boolean } = {}): boolean {
    const { room } = this;
    for (const side of shuffle(this.rng, [...sides])) {
      const horiz = side === 'top' || side === 'bottom';
      const w = horiz ? fw : fh;
      const h = horiz ? fh : fw;
      const spots: [number, number][] = [];
      if (horiz) {
        const ly = side === 'top' ? 0 : room.h - h;
        for (let lx = 0; lx <= room.w - w; lx++) spots.push([lx, ly]);
      } else {
        const lx = side === 'left' ? 0 : room.w - w;
        for (let ly = 0; ly <= room.h - h; ly++) spots.push([lx, ly]);
      }
      for (const [lx, ly] of shuffle(this.rng, spots)) {
        if (!this.free(lx, ly, w, h)) continue;
        this.take(lx, ly, w, h);
        this.b.object(assetId, { x: room.x + lx + w / 2, y: room.y + ly + h / 2 }, { rotation: BACK_TO[side], blocksSight: opts.blocksSight });
        return true;
      }
    }
    return false;
  }

  /** Objet n'importe où dans la pièce (avec `margin` cases libres autour des murs) */
  anywhere(assetId: string, fw: number, fh: number, opts: { margin?: number; rotate?: boolean; freeRotation?: boolean; blocksSight?: boolean; reserve?: number } = {}): Vec2 | null {
    const { room } = this;
    const m = opts.margin ?? 0;
    const turned = opts.rotate && this.rng() < 0.5;
    const w = turned ? fh : fw;
    const h = turned ? fw : fh;
    const r = opts.reserve ?? 0;
    for (let t = 0; t < 30; t++) {
      const lx = randInt(this.rng, m, room.w - w - m);
      const ly = randInt(this.rng, m, room.h - h - m);
      if (lx < 0 || ly < 0) return null;
      if (!this.free(lx - r, ly - r, w + 2 * r, h + 2 * r) && !this.free(lx, ly, w, h)) continue;
      if (!this.free(lx, ly, w, h)) continue;
      this.take(lx, ly, w, h);
      const p = { x: room.x + lx + w / 2, y: room.y + ly + h / 2 };
      const rotation = opts.freeRotation ? Math.round(this.rng() * 360) : turned ? 90 : 0;
      this.b.object(assetId, p, { rotation, mirror: this.rng() < 0.5, blocksSight: opts.blocksSight });
      return p;
    }
    return null;
  }

  /** Objet posé à un endroit précis (case déjà réservée) */
  anywhereAt(assetId: string, p: Vec2, opts: { rotation?: number; blocksSight?: boolean } = {}) {
    this.b.object(assetId, p, { rotation: opts.rotation ?? 0, blocksSight: opts.blocksSight });
  }

  /** Objet en coin (tonneaux, caisses…) */
  corner(assetId: string): boolean {
    const { room } = this;
    const corners: [number, number][] = shuffle(this.rng, [
      [0, 0],
      [room.w - 1, 0],
      [0, room.h - 1],
      [room.w - 1, room.h - 1],
    ]);
    for (const [lx, ly] of corners) {
      if (!this.free(lx, ly, 1, 1)) continue;
      this.take(lx, ly, 1, 1);
      this.b.object(assetId, { x: room.x + lx + 0.5, y: room.y + ly + 0.5 }, { rotation: Math.round(this.rng() * 4) * 90 });
      return true;
    }
    return false;
  }

  /**
   * Décor plat logé dans un coin (toile d'araignée…) : le coin haut-gauche du
   * dessin est tourné vers le coin de la pièce. Ne réserve aucune case.
   */
  cornerDecor(assetId: string, size: number) {
    const { room } = this;
    const k = Math.floor(this.rng() * 4);
    const h = size / 2;
    const spots: [number, number][] = [
      [room.x + h, room.y + h],
      [room.x + room.w - h, room.y + h],
      [room.x + room.w - h, room.y + room.h - h],
      [room.x + h, room.y + room.h - h],
    ];
    const [x, y] = spots[k];
    this.b.object(assetId, { x, y }, { rotation: k * 90 });
  }

  /** Torche fixée au mur (case libre contre un mur) */
  torch(): boolean {
    const { room } = this;
    const sides = shuffle(this.rng, ['top', 'right', 'bottom', 'left'] as Side[]);
    for (const side of sides) {
      const horiz = side === 'top' || side === 'bottom';
      const len = horiz ? room.w : room.h;
      if (len < 3) continue;
      const k = Math.floor(len / 2) + (this.rng() < 0.5 ? 0 : -1);
      const lx = horiz ? k : side === 'left' ? 0 : room.w - 1;
      const ly = horiz ? (side === 'top' ? 0 : room.h - 1) : k;
      if (!this.free(lx, ly, 1, 1)) continue;
      this.take(lx, ly, 1, 1);
      const off = 0.22;
      const px = room.x + lx + 0.5 + (side === 'left' ? -off : side === 'right' ? off : 0);
      const py = room.y + ly + 0.5 + (side === 'top' ? -off : side === 'bottom' ? off : 0);
      this.b.object('torche', { x: px, y: py }, { rotation: TORCH_TO[side], scale: 0.8 });
      return true;
    }
    return false;
  }

  /** Table entourée de chaises */
  tableWithChairs(table: 'table-carree' | 'table-ronde' | 'table-longue', seat: 'chaise' | 'tabouret' | 'banc' = 'chaise'): boolean {
    const size = table === 'table-ronde' ? [2, 2] : table === 'table-longue' ? [3, 1] : [1, 1];
    const [tw, th] = size;
    const { room } = this;
    for (let t = 0; t < 30; t++) {
      const lx = randInt(this.rng, 1, room.w - tw - 1);
      const ly = randInt(this.rng, 1, room.h - th - 1);
      if (lx < 1 || ly < 1) return false;
      if (!this.free(lx - 1, ly - 1, tw + 2, th + 2)) continue;
      this.take(lx - 1, ly - 1, tw + 2, th + 2);
      const c = { x: room.x + lx + tw / 2, y: room.y + ly + th / 2 };
      this.b.object(table, c);
      const seats: { p: Vec2; rot: number }[] = [];
      if (seat === 'banc' && table === 'table-longue') {
        this.b.object('banc', { x: c.x, y: c.y - 1 }, { scale: 1 });
        this.b.object('banc', { x: c.x, y: c.y + 1 }, { rotation: 180 });
        return true;
      }
      if (table === 'table-longue') {
        for (const dx of [-1, 0, 1]) {
          if (this.rng() < 0.75) seats.push({ p: { x: c.x + dx, y: c.y - 1 }, rot: 0 });
          if (this.rng() < 0.75) seats.push({ p: { x: c.x + dx, y: c.y + 1 }, rot: 180 });
        }
      } else {
        const r = tw / 2 + 0.5;
        seats.push({ p: { x: c.x, y: c.y - r }, rot: 0 }, { p: { x: c.x + r, y: c.y }, rot: 90 }, { p: { x: c.x, y: c.y + r }, rot: 180 }, { p: { x: c.x - r, y: c.y }, rot: 270 });
      }
      for (const s of seats) {
        if (this.rng() < 0.15) continue;
        const jitter = seat === 'chaise' ? (this.rng() - 0.5) * 24 : 0;
        this.b.object(seat, s.p, { rotation: Math.round(s.rot + jitter), scale: seat === 'tabouret' ? 0.8 : 0.9 });
      }
      return true;
    }
    return false;
  }
}
