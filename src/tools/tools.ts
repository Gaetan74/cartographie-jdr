import type { Graphics } from 'pixi.js';
import type { Draft } from 'immer';
import { SCATTER_SETS } from '../assets/builtin';
import { labelExtent } from '../render/labelDecor';
import { uid, layerOfKind } from '../model/doc';
import {
  dist,
  gridFor,
  hexOrientation,
  nearestWallSegment,
  nearestWallVertex,
  openingGeometry,
  placeOpening,
  rectangleRoom,
  snapObjectCenter,
  wallSegments,
} from '../model/geometry';
import { paintTerrain, paintTerrainHexes } from '../model/terrain';
import { hexAt, hexCenter, hexCorners, hexesInRadius, type HexCell } from '../model/hex';
import { hexScatterItems } from '../model/hexScatter';
import { placePrefab, prefabOrigin, transformPrefab, type Prefab } from '../model/prefab';
import { getPrefab } from '../io/prefabs';
import { anchorName, nextNoteNumber } from '../model/notes';
import type { Layer, LayerKind, Level, MapDoc, Vec2 } from '../model/types';
import { getAsset } from '../state/assets';
import { currentLevel, useEditor, type SelectionRef, type ToolId } from '../state/store';
import { CELL } from '../render/scene';
import { hitTest, itemsInRect } from './hit';
import { smoothPath } from '../render/cliffDecor';
import { buildingAt, pointInPolygon, roofAt, roofOutlineForWall } from '../model/roofs';
import { newTrap, trapAt } from '../model/traps';
import { defaultStairTarget, forgetStairs, isStairAsset, linkStairs } from '../model/levels';

export interface PointerInfo {
  /** Position en cases */
  p: Vec2;
  shift: boolean;
  alt: boolean;
  ctrl: boolean;
  button: number;
  /** Taille d'un pixel écran, en cases (pour les tolérances) */
  pixel: number;
  detail: number;
}

export interface Tool {
  id: ToolId;
  cursor: string;
  down(e: PointerInfo): void;
  move(e: PointerInfo, pressed: boolean): void;
  up(e: PointerInfo): void;
  /** Touche clavier ; retourne true si gérée */
  key?(e: KeyboardEvent): boolean;
  /** Dessine l'aperçu (en unités du monde) */
  overlay(g: Graphics): void;
  /** Abandonne l'action en cours */
  reset(): void;
}

const ACCENT = 0xe0a458;
const st = () => useEditor.getState();
const level = () => currentLevel(st());
const grid = () => gridFor(st().doc.grid);
const hexMode = () => (st().doc.grid.type === 'hex' ? hexOrientation(st().doc.grid) : null);

function status(msg: string) {
  st().set({ status: msg });
}

/** Calque qui recevra un nouvel élément : le calque actif s'il convient, sinon le premier du bon type */
function targetLayer(lv: Level, kinds: LayerKind[]): Layer | null {
  const active = lv.layers.find((l) => l.id === st().activeLayerId);
  const layer = active && kinds.includes(active.kind) ? active : lv.layers.find((l) => l.kind === kinds[0]) ?? layerOfKind(lv, kinds[0]);
  if (layer.locked) {
    status(`Le calque « ${layer.name} » est verrouillé.`);
    return null;
  }
  if (!layer.visible) {
    status(`Le calque « ${layer.name} » est masqué.`);
    return null;
  }
  return layer;
}

const W = (v: number) => v * CELL;

/** Contour des hexagones visés par un pinceau */
function hexOutlines(g: Graphics, o: 'pointy' | 'flat', cells: HexCell[], pixel: number, color: number) {
  for (const c of cells) g.poly(hexCorners(o, c.col, c.row).flatMap((q) => [W(q.x), W(q.y)]), true);
  g.fill({ color, alpha: 0.12 }).stroke({ width: 2 * pixel * CELL, color, alpha: 0.9 });
}

function crosshair(g: Graphics, p: Vec2, pixel: number) {
  const r = 6 * pixel * CELL;
  g.circle(W(p.x), W(p.y), r).stroke({ width: 2 * pixel * CELL, color: ACCENT });
}

// ─── Murs ────────────────────────────────────────────────────────────────
function createWallTool(): Tool {
  let hover: Vec2 | null = null;
  let dragStart: Vec2 | null = null;
  let poly: Vec2[] = [];
  let pixel = 0.01;

  const snapPoint = (e: PointerInfo): Vec2 => {
    if (e.shift || !st().snap) return { ...e.p };
    const v = nearestWallVertex(level().walls, e.p, 0.25);
    return v ?? grid().snapCorner(e.p);
  };

  const commit = (points: Vec2[], closed: boolean) => {
    const cleaned = points.filter((p, i) => i === 0 || dist(p, points[i - 1]) > 1e-6);
    if (cleaned.length < 2) return;
    const layer = targetLayer(level(), ['walls']);
    if (!layer) return;
    const { wallStyle, wallThickness } = st();
    st().edit((lv) => {
      lv.walls.push({
        id: uid('w'),
        layerId: layer.id,
        points: cleaned,
        closed: closed && cleaned.length > 2,
        style: wallStyle,
        thickness: wallThickness,
        blocksSight: true,
        blocksMovement: true,
      });
    });
  };

  const finishPoly = () => {
    if (poly.length >= 2) commit(poly, false);
    poly = [];
  };

  return {
    id: 'wall',
    cursor: 'crosshair',
    down(e) {
      pixel = e.pixel;
      if (e.button === 2) {
        finishPoly();
        return;
      }
      const p = snapPoint(e);
      if (poly.length) {
        if (poly.length >= 3 && dist(p, poly[0]) < 1e-6) {
          commit(poly, true);
          poly = [];
        } else if (dist(p, poly[poly.length - 1]) < 1e-6 || e.detail >= 2) {
          if (dist(p, poly[poly.length - 1]) > 1e-6) poly.push(p);
          finishPoly();
        } else poly.push(p);
        return;
      }
      dragStart = p;
    },
    move(e) {
      pixel = e.pixel;
      hover = snapPoint(e);
    },
    up(e) {
      if (!dragStart) return;
      const end = snapPoint(e);
      const dx = Math.abs(end.x - dragStart.x);
      const dy = Math.abs(end.y - dragStart.y);
      if (dx >= 0.5 && dy >= 0.5) commit(rectangleRoom(dragStart, end), true);
      else if (dx >= 0.5 || dy >= 0.5) commit([dragStart, end], false);
      else poly = [dragStart];
      dragStart = null;
    },
    key(e) {
      if (e.key === 'Enter') {
        finishPoly();
        return true;
      }
      if (e.key === 'Escape' && (poly.length || dragStart)) {
        poly = [];
        dragStart = null;
        return true;
      }
      return false;
    },
    overlay(g) {
      const lw = 3 * pixel * CELL;
      if (dragStart && hover) {
        const dx = Math.abs(hover.x - dragStart.x);
        const dy = Math.abs(hover.y - dragStart.y);
        if (dx >= 0.5 && dy >= 0.5) {
          const pts = rectangleRoom(dragStart, hover);
          g.poly(pts.flatMap((p) => [W(p.x), W(p.y)]), true).fill({ color: ACCENT, alpha: 0.08 }).stroke({ width: lw, color: ACCENT });
        } else {
          g.moveTo(W(dragStart.x), W(dragStart.y)).lineTo(W(hover.x), W(hover.y)).stroke({ width: lw, color: ACCENT });
        }
      }
      if (poly.length) {
        g.moveTo(W(poly[0].x), W(poly[0].y));
        for (const p of poly.slice(1)) g.lineTo(W(p.x), W(p.y));
        if (hover) g.lineTo(W(hover.x), W(hover.y));
        g.stroke({ width: lw, color: ACCENT });
        if (poly.length >= 3) g.circle(W(poly[0].x), W(poly[0].y), 9 * pixel * CELL).stroke({ width: lw, color: 0x9fd3ae });
      }
      if (hover) crosshair(g, hover, pixel);
    },
    reset() {
      finishPoly();
      dragStart = null;
      hover = null;
    },
  };
}

// ─── Falaises ────────────────────────────────────────────────────────────
/** Simplifie un tracé à main levée (Douglas-Peucker) */
function simplify(pts: Vec2[], tol: number): Vec2[] {
  if (pts.length < 3) return pts;
  const a = pts[0];
  const b = pts[pts.length - 1];
  let best = -1;
  let idx = 0;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const L = Math.hypot(dx, dy) || 1e-9;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((pts[i].x - a.x) * dy - (pts[i].y - a.y) * dx) / L;
    if (d > best) {
      best = d;
      idx = i;
    }
  }
  if (best <= tol) return [a, b];
  return [...simplify(pts.slice(0, idx + 1), tol).slice(0, -1), ...simplify(pts.slice(idx), tol)];
}

function createCliffTool(): Tool {
  let stroke: Vec2[] | null = null;
  let hover: Vec2 | null = null;
  let pixel = 0.01;

  const commit = () => {
    const pts = stroke;
    stroke = null;
    if (!pts || pts.length < 2) return;
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += dist(pts[i], pts[i - 1]);
    if (total < 0.75) return;
    const closed = pts.length > 4 && dist(pts[0], pts[pts.length - 1]) < 0.7 && total > 3;
    let simple: Vec2[];
    if (closed) {
      // boucle : coupe au point le plus éloigné du départ, puis simplifie chaque moitié
      let far = 1;
      for (let i = 1; i < pts.length; i++) if (dist(pts[i], pts[0]) > dist(pts[far], pts[0])) far = i;
      simple = [...simplify(pts.slice(0, far + 1), 0.06).slice(0, -1), ...simplify(pts.slice(far), 0.06).slice(0, -1)];
    } else simple = simplify(pts, 0.06);
    const layer = targetLayer(level(), ['floor', 'terrain']);
    if (!layer) return;
    const { cliffHeight, cliffStyle } = st();
    st().edit((lv) => {
      lv.cliffs.push({
        id: uid('cl'),
        layerId: layer.id,
        points: simple.map((p) => ({ x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 })),
        closed,
        height: cliffHeight,
        flip: false,
        style: cliffStyle,
      });
    });
  };

  return {
    id: 'cliff',
    cursor: 'crosshair',
    down(e) {
      pixel = e.pixel;
      if (e.button !== 0) return;
      stroke = [{ ...e.p }];
    },
    move(e, pressed) {
      pixel = e.pixel;
      hover = { ...e.p };
      if (!stroke || !pressed) return;
      if (dist(e.p, stroke[stroke.length - 1]) >= 0.2) stroke.push({ ...e.p });
    },
    up(e) {
      if (!stroke) return;
      if (dist(e.p, stroke[stroke.length - 1]) > 0.05) stroke.push({ ...e.p });
      commit();
    },
    key(e) {
      if (e.key === 'Escape' && stroke) {
        stroke = null;
        return true;
      }
      return false;
    },
    overlay(g) {
      if (stroke && stroke.length > 1) {
        g.moveTo(W(stroke[0].x), W(stroke[0].y));
        for (const p of stroke.slice(1)) g.lineTo(W(p.x), W(p.y));
        g.stroke({ width: 3 * pixel * CELL, color: ACCENT });
        if (stroke.length > 4) g.circle(W(stroke[0].x), W(stroke[0].y), 0.7 * CELL).stroke({ width: 2 * pixel * CELL, color: 0x9fd3ae, alpha: 0.6 });
      }
      if (hover) crosshair(g, hover, pixel);
    },
    reset() {
      stroke = null;
      hover = null;
    },
  };
}

// ─── Tracés : rivières, routes, sentiers ─────────────────────────────────
function createPathTool(): Tool {
  let stroke: Vec2[] | null = null;
  let hover: Vec2 | null = null;
  let pixel = 0.01;

  const commit = () => {
    const pts = stroke;
    stroke = null;
    if (!pts || pts.length < 2) return;
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += dist(pts[i], pts[i - 1]);
    if (total < 0.5) return;
    const simple = simplify(pts, 0.05);
    // rivière et route sous les objets ; un sentier aussi
    const layer = targetLayer(level(), ['terrain', 'floor']);
    if (!layer) return;
    const { pathKind, pathWidth, borderColor } = st();
    const id = uid('pa');
    st().edit((lv) => {
      lv.paths.push({
        id,
        layerId: layer.id,
        points: simple.map((p) => ({ x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 })),
        kind: pathKind,
        width: pathWidth[pathKind],
        ...(pathKind === 'border' ? { color: borderColor } : {}),
      });
    });
  };

  return {
    id: 'path',
    cursor: 'crosshair',
    down(e) {
      pixel = e.pixel;
      if (e.button !== 0) return;
      stroke = [{ ...e.p }];
    },
    move(e, pressed) {
      pixel = e.pixel;
      hover = { ...e.p };
      if (!stroke || !pressed) return;
      if (dist(e.p, stroke[stroke.length - 1]) >= 0.2) stroke.push({ ...e.p });
    },
    up(e) {
      if (!stroke) return;
      if (dist(e.p, stroke[stroke.length - 1]) > 0.05) stroke.push({ ...e.p });
      commit();
    },
    key(e) {
      if (e.key === 'Escape' && stroke) {
        stroke = null;
        return true;
      }
      return false;
    },
    overlay(g) {
      if (stroke && stroke.length > 1) {
        g.moveTo(W(stroke[0].x), W(stroke[0].y));
        for (const p of stroke.slice(1)) g.lineTo(W(p.x), W(p.y));
        const w = st().pathWidth[st().pathKind];
        g.stroke({ width: Math.max(3 * pixel * CELL, W(w)), color: ACCENT, alpha: 0.45, cap: 'round', join: 'round' });
      }
      if (hover) crosshair(g, hover, pixel);
    },
    reset() {
      stroke = null;
      hover = null;
    },
  };
}

// ─── Semis : forêts, montagnes… au pinceau ───────────────────────────────
const scatterRand = (() => {
  let a = 0x2545f491;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();

const SCATTER_ASSETS = new Set(SCATTER_SETS.flatMap((s) => s.assets));

/** Les symboles vus de côté se recouvrent du haut vers le bas : on les range par y */
function sortScattered(lv: Draft<Level>) {
  const slots: number[] = [];
  lv.objects.forEach((o, i) => {
    if (SCATTER_ASSETS.has(o.assetId) && getAsset(o.assetId)?.category === 'region') slots.push(i);
  });
  const items = slots.map((i) => lv.objects[i]).sort((a, b) => a.position.y - b.position.y);
  slots.forEach((slot, k) => (lv.objects[slot] = items[k]));
}

function createScatterTool(): Tool {
  let hover: Vec2 | null = null;
  let last: Vec2 | null = null;
  let pixel = 0.01;

  const dab = (p: Vec2) => {
    const { scatter, doc } = st();
    const set = SCATTER_SETS.find((s) => s.id === scatter.setId) ?? SCATTER_SETS[0];
    const R = scatter.radius;
    const o = hexMode();
    if (o && scatter.perHex !== false) {
      // grille hexagonale : un symbole ou un bosquet au centre de chaque hexagone
      const cells = hexesInRadius(o, p, Math.max(0, R - 0.5)).filter((c) => {
        const q = hexCenter(o, c.col, c.row);
        return q.x >= 0 && q.y >= 0 && q.x <= doc.width && q.y <= doc.height;
      });
      const key = (c: HexCell) => `${c.col},${c.row}`;
      const keys = new Set(cells.map(key));
      const inCells = (q: Vec2) => keys.has(key(hexAt(o, q)));
      if (scatter.erase) {
        st().edit((lv) => {
          lv.objects = lv.objects.filter((ob) => !(SCATTER_ASSETS.has(ob.assetId) && inCells(ob.position)));
        });
        return;
      }
      const layer = targetLayer(level(), ['objects', 'floor']);
      if (!layer) return;
      const filled = new Set(level().objects.filter((ob) => SCATTER_ASSETS.has(ob.assetId)).map((ob) => key(hexAt(o, ob.position))));
      const added = cells
        .filter((c) => !filled.has(key(c)))
        .flatMap((c) =>
          hexScatterItems(o, c, set, {
            density: scatter.density,
            scale: scatter.scale,
            rand: scatterRand,
            footprint: (id) => getAsset(id)?.footprint ?? { w: 1, h: 1 },
          }),
        );
      if (!added.length) return;
      st().edit((lv) => {
        for (const it of added) lv.objects.push({ id: uid('ob'), layerId: layer.id, blocksSight: false, rotation: 0, ...it });
        sortScattered(lv);
      });
      return;
    }
    if (scatter.erase) {
      st().edit((lv) => {
        lv.objects = lv.objects.filter((o) => !(SCATTER_ASSETS.has(o.assetId) && dist(o.position, p) <= R));
      });
      return;
    }
    const layer = targetLayer(level(), ['objects', 'floor']);
    if (!layer) return;
    const spacing = (set.spacing * scatter.scale) / Math.sqrt(Math.max(0.1, scatter.density));
    const lv0 = level();
    const near = lv0.objects.filter((o) => dist(o.position, p) <= R + spacing * 2).map((o) => o.position);
    const added: { assetId: string; position: Vec2; scale: number; rotation: number; mirror: boolean }[] = [];
    // échantillonnage « à distance minimale » : pas de paquets, pas de trous réguliers
    const tries = Math.ceil(((Math.PI * R * R) / (spacing * spacing)) * 2.5) + 4;
    for (let t = 0; t < tries; t++) {
      const a = scatterRand() * Math.PI * 2;
      const d = Math.sqrt(scatterRand()) * R;
      const q = { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d };
      if (q.x < 0 || q.y < 0 || q.x > doc.width || q.y > doc.height) continue;
      const min = spacing * (0.8 + scatterRand() * 0.4);
      if (near.some((n) => dist(n, q) < min)) continue;
      near.push(q);
      const assetId = set.assets[Math.floor(scatterRand() * set.assets.length)];
      added.push({
        assetId,
        position: { x: Math.round(q.x * 100) / 100, y: Math.round(q.y * 100) / 100 },
        scale: Math.round(scatter.scale * (0.82 + scatterRand() * 0.36) * 100) / 100,
        rotation: set.rotate ? Math.round(scatterRand() * 360) : 0,
        mirror: scatterRand() < 0.5,
      });
    }
    if (!added.length) return;
    st().edit((lv) => {
      for (const o of added) {
        lv.objects.push({ id: uid('ob'), layerId: layer.id, blocksSight: false, ...o });
      }
      sortScattered(lv);
    });
  };

  return {
    id: 'scatter',
    cursor: 'none',
    down(e) {
      pixel = e.pixel;
      if (e.button !== 0) return;
      st().beginGesture();
      last = e.p;
      dab(e.p);
    },
    move(e, pressed) {
      pixel = e.pixel;
      hover = e.p;
      if (!pressed || !last) return;
      const step = Math.max(0.3, st().scatter.radius * 0.5);
      if (dist(last, e.p) < step) return;
      last = e.p;
      dab(e.p);
    },
    up() {
      if (!last) return;
      last = null;
      st().endGesture();
    },
    overlay(g) {
      if (!hover) return;
      const { radius, erase, perHex } = st().scatter;
      const o = hexMode();
      if (o && perHex !== false) {
        hexOutlines(g, o, hexesInRadius(o, hover, Math.max(0, radius - 0.5)), pixel, erase ? 0xff8a7a : 0xffffff);
        return;
      }
      g.circle(W(hover.x), W(hover.y), W(radius)).stroke({ width: 2 * pixel * CELL, color: erase ? 0xff8a7a : 0xffffff, alpha: 0.9 });
    },
    reset() {
      hover = null;
      if (last) st().endGesture();
      last = null;
    },
  };
}

// ─── Textes ──────────────────────────────────────────────────────────────
function createLabelTool(): Tool {
  let hover: Vec2 | null = null;
  let pixel = 0.01;
  return {
    id: 'label',
    cursor: 'text',
    down(e) {
      const lv = level();
      const hit = hitTest(lv, e.p, getAsset, st().viewMode);
      if (hit?.kind === 'label') {
        st().select([hit]);
        return;
      }
      const layer = targetLayer(lv, ['labels']);
      if (!layer) return;
      const id = uid('tx');
      const { labelStyle, labelSize } = st();
      const text = labelStyle === 'realm' ? 'Royaume' : labelStyle === 'water' ? 'Mer des Brumes' : 'Nouveau lieu';
      st().edit((l) => {
        l.labels.push({ id, layerId: layer.id, position: { ...e.p }, text, style: labelStyle, size: labelSize, rotation: 0, curve: 0 });
      });
      st().select([{ kind: 'label', id }]);
      // le champ de texte du panneau de droite prend le focus
      requestAnimationFrame(() => {
        const input = document.querySelector<HTMLInputElement>('[data-label-input]');
        input?.focus();
        input?.select();
      });
    },
    move(e) {
      pixel = e.pixel;
      hover = e.p;
    },
    up() {},
    overlay(g) {
      if (hover) crosshair(g, hover, pixel);
    },
    reset() {
      hover = null;
    },
  };
}

// ─── Portes et fenêtres ─────────────────────────────────────────────────
function createDoorTool(): Tool {
  let preview: { a: Vec2; b: Vec2 } | null = null;
  let pixel = 0.01;

  const compute = (e: PointerInfo) => {
    const lv = level();
    const walls = lv.walls.filter((w) => {
      const l = lv.layers.find((x) => x.id === w.layerId);
      return l && l.visible && !l.locked;
    });
    const hit = nearestWallSegment(walls, e.p, 0.6);
    if (!hit) return null;
    const placed = placeOpening(hit, st().openingWidth, st().snap && !e.shift);
    if (!placed) return null;
    return { hit, ...placed };
  };

  return {
    id: 'door',
    cursor: 'copy',
    down(e) {
      pixel = e.pixel;
      const lv = level();
      const existing = hitTest(lv, e.p, getAsset, st().viewMode, 0.3);
      if (existing?.kind === 'opening') {
        st().select([existing]);
        return;
      }
      const c = compute(e);
      if (!c) {
        status('Clique sur un mur pour y poser une ouverture.');
        return;
      }
      const overlaps = lv.openings.some(
        (o) => o.wallId === c.hit.wallId && o.segment === c.hit.segment && Math.abs(o.offset - c.offset) < (o.width + c.width) / 2 - 1e-6,
      );
      if (overlaps) {
        status('Il y a déjà une ouverture à cet endroit.');
        return;
      }
      const id = uid('o');
      const kind = st().openingKind;
      st().edit((lvl) => {
        lvl.openings.push({ id, wallId: c.hit.wallId, segment: c.hit.segment, offset: c.offset, width: c.width, kind, state: 'closed' });
      });
      st().select([{ kind: 'opening', id }]);
    },
    move(e) {
      pixel = e.pixel;
      const c = compute(e);
      if (!c) {
        preview = null;
        return;
      }
      const wall = level().walls.find((w) => w.id === c.hit.wallId)!;
      const geom = openingGeometry(wall, {
        id: '', wallId: wall.id, segment: c.hit.segment, offset: c.offset, width: c.width, kind: 'door', state: 'closed',
      });
      preview = geom ? { a: geom.a, b: geom.b } : null;
    },
    up() {},
    overlay(g) {
      if (!preview) return;
      g.moveTo(W(preview.a.x), W(preview.a.y)).lineTo(W(preview.b.x), W(preview.b.y)).stroke({ width: 10 * pixel * CELL, color: ACCENT, alpha: 0.8 });
    },
    reset() {
      preview = null;
    },
  };
}

// ─── Pinceau de terrain ─────────────────────────────────────────────────
function createTerrainTool(): Tool {
  let hover: Vec2 | null = null;
  let last: Vec2 | null = null;
  let pixel = 0.01;
  /** Hexagones déjà peints pendant ce geste : chacun ne reçoit la couleur qu'une fois */
  const painted = new Set<string>();

  const dab = (p: Vec2) => {
    const { brush, doc } = st();
    const o = hexMode();
    if (o && brush.perHex !== false) {
      const cells = hexesInRadius(o, p, Math.max(0, brush.radius - 0.5)).filter((c) => !painted.has(`${c.col},${c.row}`));
      if (!cells.length) return;
      for (const c of cells) painted.add(`${c.col},${c.row}`);
      st().edit((lv) => {
        paintTerrainHexes(lv.terrain, doc.width, doc.height, { textureId: brush.textureId, orientation: o, cells, strength: brush.strength, erase: brush.erase });
      });
      return;
    }
    st().edit((lv) => {
      paintTerrain(lv.terrain, doc.width, doc.height, {
        textureId: brush.textureId,
        center: p,
        radius: brush.radius,
        strength: brush.strength,
        softness: brush.softness,
        erase: brush.erase,
      });
    });
  };

  return {
    id: 'terrain',
    cursor: 'none',
    down(e) {
      const layer = targetLayer(level(), ['terrain']);
      if (!layer) return;
      st().beginGesture();
      painted.clear();
      last = e.p;
      dab(e.p);
    },
    move(e, pressed) {
      pixel = e.pixel;
      hover = e.p;
      if (!pressed || !last) return;
      const step = Math.max(0.15, st().brush.radius * 0.3);
      const d = dist(last, e.p);
      if (d < step) return;
      const n = Math.floor(d / step);
      for (let i = 1; i <= n; i++) {
        const t = (i * step) / d;
        dab({ x: last.x + (e.p.x - last.x) * t, y: last.y + (e.p.y - last.y) * t });
      }
      last = { x: last.x + ((e.p.x - last.x) * n * step) / d, y: last.y + ((e.p.y - last.y) * n * step) / d };
    },
    up() {
      last = null;
      st().endGesture();
    },
    overlay(g) {
      if (!hover) return;
      const r = st().brush.radius;
      const o = hexMode();
      if (o && st().brush.perHex !== false) {
        hexOutlines(g, o, hexesInRadius(o, hover, Math.max(0, r - 0.5)), pixel, st().brush.erase ? 0xff8a7a : 0xffffff);
        return;
      }
      g.circle(W(hover.x), W(hover.y), W(r)).stroke({ width: 2 * pixel * CELL, color: 0xffffff, alpha: 0.9 });
      g.circle(W(hover.x), W(hover.y), W(r * (1 - st().brush.softness * 0.7))).stroke({ width: 1.5 * pixel * CELL, color: 0xffffff, alpha: 0.4 });
    },
    reset() {
      hover = null;
      if (last) st().endGesture();
      last = null;
    },
  };
}

// ─── Placement d'objets ─────────────────────────────────────────────────
export const placing = { rotation: 0, mirror: false };

export function placeObjectAt(assetId: string, p: Vec2, free: boolean): string | null {
  const asset = getAsset(assetId);
  if (!asset) return null;
  const layer = targetLayer(level(), ['objects', 'floor']);
  if (!layer) return null;
  const quarter = Math.round(placing.rotation / 90) % 2 !== 0;
  const fp = quarter ? { w: asset.footprint.h, h: asset.footprint.w } : asset.footprint;
  const position = free || !st().snap ? { ...p } : snapObjectCenter(p, fp, grid());
  const id = uid('ob');
  const s = st();
  // un escalier posé quand la carte a plusieurs niveaux est relié tout de suite
  // au niveau voisin, où son vis-à-vis apparaît au même endroit
  const to = isStairAsset(assetId) ? defaultStairTarget(s.doc, s.levelIndex, assetId) : -1;
  s.edit((lv, doc) => {
    lv.objects.push({
      id, layerId: layer.id, assetId, position, rotation: placing.rotation, scale: 1, mirror: placing.mirror, blocksSight: !!asset.blocksSight,
    });
    if (to >= 0) linkStairs(doc as MapDoc, s.levelIndex, id, to);
  });
  if (to >= 0) status(`${asset.name} relié à « ${st().doc.levels[to].name} » : double-clic dessus pour y aller.`);
  return id;
}

function createObjectTool(): Tool {
  let hover: Vec2 | null = null;
  let pixel = 0.01;
  return {
    id: 'object',
    cursor: 'copy',
    down(e) {
      const id = st().placingAssetId;
      if (!id) {
        status('Choisis un objet dans la bibliothèque.');
        return;
      }
      placeObjectAt(id, e.p, e.shift);
    },
    move(e) {
      hover = e.p;
      pixel = e.pixel;
    },
    up() {},
    key(e) {
      if (e.key === 'r' || e.key === 'R') {
        placing.rotation = (placing.rotation + (e.shiftKey ? 270 : 90)) % 360;
        return true;
      }
      if (e.key === 'f' || e.key === 'F') {
        placing.mirror = !placing.mirror;
        return true;
      }
      return false;
    },
    overlay(g) {
      const asset = st().placingAssetId ? getAsset(st().placingAssetId!) : undefined;
      if (!hover || !asset) return;
      const quarter = Math.round(placing.rotation / 90) % 2 !== 0;
      const fp = quarter ? { w: asset.footprint.h, h: asset.footprint.w } : asset.footprint;
      const c = st().snap ? snapObjectCenter(hover, fp, grid()) : hover;
      g.rect(W(c.x - fp.w / 2), W(c.y - fp.h / 2), W(fp.w), W(fp.h))
        .fill({ color: ACCENT, alpha: 0.15 })
        .stroke({ width: 2 * pixel * CELL, color: ACCENT });
    },
    reset() {
      hover = null;
    },
  };
}

// ─── Pose de prefabs ────────────────────────────────────────────────────
let transformed: { key: string; p: Prefab } | null = null;

/** Prefab choisi, tourné et retourné comme demandé */
export function placingPrefab(): Prefab | undefined {
  const s = st();
  const base = getPrefab(s.placingPrefabId);
  if (!base) return undefined;
  const key = `${base.id}|${base.name}|${s.prefabRotation}|${s.prefabMirror}`;
  if (transformed?.key !== key) transformed = { key, p: transformPrefab(base, s.prefabRotation, s.prefabMirror) };
  return transformed.p;
}

export function rotatePlacingPrefab(deg = 90) {
  st().set({ prefabRotation: (((st().prefabRotation + deg) % 360) + 360) % 360 });
}

export function mirrorPlacingPrefab() {
  st().set({ prefabMirror: !st().prefabMirror });
}

/** Pose le prefab choisi, centré sur `p` ; sélectionne ce qui a été posé */
export function placePrefabAt(p: Vec2, free: boolean): SelectionRef[] | null {
  const prefab = placingPrefab();
  if (!prefab) {
    status('Choisis un prefab dans la bibliothèque.');
    return null;
  }
  const lv = level();
  const kinds = new Set<LayerKind>([
    ...prefab.walls.map((x) => x.layer),
    ...prefab.objects.map((x) => x.layer),
    ...prefab.lights.map((x) => x.layer),
    ...prefab.notes.map((x) => x.layer),
    ...prefab.labels.map((x) => x.layer),
    ...prefab.cliffs.map((x) => x.layer),
    ...prefab.paths.map((x) => x.layer),
  ]);
  for (const k of kinds) {
    const layer = lv.layers.find((l) => l.kind === k);
    if (layer?.locked) {
      status(`Le calque « ${layer.name} » est verrouillé : déverrouille-le pour poser ce prefab.`);
      return null;
    }
  }
  const origin = prefabOrigin(prefab, p, st().snap && !free, grid());
  const { doc } = st();
  let refs: ReturnType<typeof placePrefab> | null = null;
  st().edit((l) => {
    refs = placePrefab(l, doc.width, doc.height, prefab, origin, (k) => (l.layers.find((x) => x.kind === k) ?? layerOfKind(l as Level, 'objects')).id);
  });
  if (!refs) return null;
  const r = refs as ReturnType<typeof placePrefab>;
  const sel: SelectionRef[] = [
    ...r.walls.map((id) => ({ kind: 'wall' as const, id })),
    ...r.objects.map((id) => ({ kind: 'object' as const, id })),
    ...r.cliffs.map((id) => ({ kind: 'cliff' as const, id })),
    ...r.paths.map((id) => ({ kind: 'path' as const, id })),
    ...r.labels.map((id) => ({ kind: 'label' as const, id })),
    ...r.lights.map((id) => ({ kind: 'light' as const, id })),
    ...r.notes.map((id) => ({ kind: 'note' as const, id })),
  ];
  st().select(sel);
  status(`« ${prefab.name} » posé : ${sel.length} éléments, tous modifiables. Échap pour désélectionner.`);
  return sel;
}

function createPrefabTool(): Tool {
  let hover: Vec2 | null = null;
  let pixel = 0.01;
  let free = false;
  return {
    id: 'prefab',
    cursor: 'copy',
    down(e) {
      if (e.button !== 0) return;
      placePrefabAt(e.p, e.shift);
    },
    move(e) {
      hover = e.p;
      pixel = e.pixel;
      free = e.shift;
    },
    up() {},
    key(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return false;
      if (e.key === 'r' || e.key === 'R') {
        rotatePlacingPrefab(e.shiftKey ? -90 : 90);
        return true;
      }
      if (e.key === 'f' || e.key === 'F') {
        mirrorPlacingPrefab();
        return true;
      }
      if (e.key === 'Escape' && st().selection.length) {
        st().select([]);
        return true;
      }
      return false;
    },
    overlay(g) {
      const prefab = hover && placingPrefab();
      if (!hover || !prefab) return;
      const o = prefabOrigin(prefab, hover, st().snap && !free, grid());
      const lw = 2 * pixel * CELL;
      const P = (q: Vec2) => [W(o.x + q.x), W(o.y + q.y)] as const;
      g.rect(W(o.x), W(o.y), W(prefab.width), W(prefab.height)).fill({ color: ACCENT, alpha: 0.1 }).stroke({ width: lw, color: ACCENT });
      for (const path of prefab.paths) {
        if (path.points.length < 2) continue;
        g.moveTo(...P(path.points[0]));
        for (const q of path.points.slice(1)) g.lineTo(...P(q));
        g.stroke({ width: Math.max(lw, W(Math.min(path.width, 1))), color: 0x7fb6d8, alpha: 0.6 });
      }
      for (const c of prefab.cliffs) {
        if (c.points.length < 2) continue;
        g.moveTo(...P(c.points[0]));
        for (const q of c.points.slice(1)) g.lineTo(...P(q));
        if (c.closed) g.closePath();
        g.stroke({ width: lw * 1.5, color: 0x8a6a48, alpha: 0.8 });
      }
      for (const ob of prefab.objects) {
        const asset = getAsset(ob.assetId);
        const w = (asset?.footprint.w ?? 1) * ob.scale;
        const h = (asset?.footprint.h ?? 1) * ob.scale;
        const a = (ob.rotation * Math.PI) / 180;
        const pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].flatMap(([x, y]) => P({ x: ob.position.x + x * Math.cos(a) - y * Math.sin(a), y: ob.position.y + x * Math.sin(a) + y * Math.cos(a) }));
        g.poly(pts, true).fill({ color: ACCENT, alpha: 0.18 }).stroke({ width: lw * 0.6, color: ACCENT, alpha: 0.7 });
      }
      for (const w of prefab.walls) {
        const segs = wallSegments({ ...w, layerId: '' });
        for (const [a, b] of segs) g.moveTo(...P(a)).lineTo(...P(b));
        g.stroke({ width: Math.max(W(w.thickness), 3 * pixel * CELL), color: 0x2b2118, alpha: 0.75 });
        for (const op of prefab.openings.filter((x) => x.wallId === w.id)) {
          const geom = openingGeometry({ ...w, layerId: '' }, op);
          if (geom) g.moveTo(...P(geom.a)).lineTo(...P(geom.b)).stroke({ width: Math.max(W(w.thickness) + 2 * lw, 5 * pixel * CELL), color: op.kind === 'window' ? 0x9fd3ff : ACCENT });
        }
      }
    },
    reset() {
      hover = null;
    },
  };
}

// ─── Lumières et notes ──────────────────────────────────────────────────
function createLightTool(): Tool {
  let hover: Vec2 | null = null;
  let pixel = 0.01;
  return {
    id: 'light',
    cursor: 'copy',
    down(e) {
      const lv = level();
      const hit = hitTest(lv, e.p, getAsset, st().viewMode);
      if (hit?.kind === 'light') {
        st().select([hit]);
        return;
      }
      const layer = targetLayer(lv, ['lights']);
      if (!layer) return;
      const p = st().snap && !e.shift ? grid().snapHalf(e.p) : e.p;
      const id = uid('li');
      st().edit((l) => {
        l.lights.push({ id, layerId: layer.id, position: p, brightRadius: 2, dimRadius: 4, color: '#ffb547', intensity: 0.8 });
      });
      st().select([{ kind: 'light', id }]);
    },
    move(e) {
      pixel = e.pixel;
      hover = st().snap && !e.shift ? grid().snapHalf(e.p) : e.p;
    },
    up() {},
    overlay(g) {
      if (hover) crosshair(g, hover, pixel);
    },
    reset() {
      hover = null;
    },
  };
}

function createNoteTool(): Tool {
  return {
    id: 'note',
    cursor: 'copy',
    down(e) {
      const lv = level();
      const hit = hitTest(lv, e.p, getAsset, st().viewMode);
      if (hit?.kind === 'note') {
        st().select([hit]);
        return;
      }
      const layer = targetLayer(lv, ['notes']);
      if (!layer) return;
      const id = uid('n');
      // cliquer sur un objet ou un nom de lieu y rattache la note
      const anchor = hit && (hit.kind === 'object' || hit.kind === 'label') ? { kind: hit.kind, id: hit.id } : undefined;
      const place = anchor ? anchorName(lv, anchor, (a) => getAsset(a)?.name) : null;
      const number = st().noteAutoNumber ? nextNoteNumber(lv.notes) : undefined;
      st().edit((l) => {
        l.notes.push({
          id,
          layerId: layer.id,
          position: { x: Math.round(e.p.x * 100) / 100, y: Math.round(e.p.y * 100) / 100 },
          title: place ?? (number !== undefined ? `Lieu ${number}` : 'Nouvelle note'),
          text: '',
          ...(number !== undefined ? { number } : {}),
          ...(anchor ? { anchor } : {}),
          playerVisible: false,
        });
      });
      st().select([{ kind: 'note', id }]);
    },
    move() {},
    up() {},
    overlay() {},
    reset() {},
  };
}


// ─── Pièges ─────────────────────────────────────────────────────────────
/** Pose un piège sur une zone (en cases) ; retourne son id */
export function addTrap(rect: { x: number; y: number; w: number; h: number }): string | null {
  const layer = targetLayer(level(), ['traps']);
  if (!layer) return null;
  const id = uid('tr');
  const r = (v: number) => Math.round(v * 1000) / 1000;
  st().edit((lv) => {
    lv.traps.push(newTrap(id, layer.id, st().trapKind, { x: r(rect.x), y: r(rect.y), w: r(rect.w), h: r(rect.h) }));
  });
  return id;
}

function createTrapTool(): Tool {
  let hover: Vec2 | null = null;
  let dragStart: Vec2 | null = null;
  let pixel = 0.01;
  const corner = (e: PointerInfo | Vec2, free: boolean): Vec2 => {
    const p = 'p' in e ? e.p : e;
    return free || !st().snap ? { ...p } : grid().snapCorner(p);
  };
  /** Zone d'une case sous le point (la case de la grille carrée, ou centrée sur l'hexagone) */
  const cellRect = (p: Vec2) => {
    const hex = hexMode();
    if (hex) {
      const h = hexAt(hex, p);
      const c = hexCenter(hex, h.col, h.row);
      return { x: c.x - 0.5, y: c.y - 0.5, w: 1, h: 1 };
    }
    if (!st().snap) return { x: p.x - 0.5, y: p.y - 0.5, w: 1, h: 1 };
    return { x: Math.floor(p.x), y: Math.floor(p.y), w: 1, h: 1 };
  };
  const rectOf = (a: Vec2, b: Vec2) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) });
  return {
    id: 'trap',
    cursor: 'crosshair',
    down(e) {
      pixel = e.pixel;
      if (e.button !== 0) return;
      dragStart = corner(e, e.shift);
      hover = { ...e.p };
    },
    move(e) {
      pixel = e.pixel;
      hover = { ...e.p };
    },
    up(e) {
      if (!dragStart) return;
      const start = dragStart;
      dragStart = null;
      const end = corner(e, e.shift);
      if (Math.abs(end.x - start.x) >= 0.5 && Math.abs(end.y - start.y) >= 0.5) {
        const id = addTrap(rectOf(start, end));
        if (id) st().select([{ kind: 'trap', id }]);
        return;
      }
      const existing = trapAt(level().traps, e.p);
      if (existing) {
        st().select([{ kind: 'trap', id: existing.id }]);
        return;
      }
      const id = addTrap(cellRect(e.p));
      if (id) st().select([{ kind: 'trap', id }]);
    },
    key(e) {
      if (e.key === 'Escape' && dragStart) {
        dragStart = null;
        return true;
      }
      return false;
    },
    overlay(g) {
      const lw = 3 * pixel * CELL;
      const RED = 0xd0493a;
      if (!hover) return;
      if (dragStart) {
        const end = corner(hover, !st().snap);
        if (Math.abs(end.x - dragStart.x) >= 0.5 && Math.abs(end.y - dragStart.y) >= 0.5) {
          const r = rectOf(dragStart, end);
          g.rect(W(r.x), W(r.y), W(r.w), W(r.h)).fill({ color: RED, alpha: 0.18 }).stroke({ width: lw, color: RED });
          return;
        }
      }
      if (trapAt(level().traps, hover)) return;
      const r = cellRect(hover);
      g.rect(W(r.x), W(r.y), W(r.w), W(r.h)).fill({ color: RED, alpha: 0.15 }).stroke({ width: lw, color: RED, alpha: 0.8 });
    },
    reset() {
      dragStart = null;
      hover = null;
    },
  };
}

// ─── Toits ──────────────────────────────────────────────────────────────
/** Pose un toit ; retourne son id */
export function addRoof(points: Vec2[]): string | null {
  const layer = targetLayer(level(), ['roofs']);
  if (!layer) return null;
  const { roofStyle, roofShape } = st();
  const id = uid('rf');
  st().edit((lv) => {
    lv.roofs.push({ id, layerId: layer.id, points, style: roofStyle, shape: roofShape, chimney: true, occlusion: 'fade' });
  });
  // on vient de poser un toit : on le montre
  if (!st().showRoofs) st().set({ showRoofs: true });
  return id;
}

/** Bâtiments fermés qui n'ont pas encore de toit */
export function uncoveredBuildings(lv: Level) {
  return lv.walls.filter((w) => {
    if (!w.closed || w.points.length < 3) return false;
    const inner = w.points.reduce((a, p) => ({ x: a.x + p.x / w.points.length, y: a.y + p.y / w.points.length }), { x: 0, y: 0 });
    const probe = pointInPolygon(inner, w.points) ? inner : w.points[0];
    return !(lv.roofs ?? []).some((r) => pointInPolygon(probe, r.points));
  });
}

/** Couvre d'un toit chaque bâtiment fermé qui n'en a pas */
export function roofAllBuildings(): number {
  const walls = uncoveredBuildings(level());
  const layer = targetLayer(level(), ['roofs']);
  if (!layer || !walls.length) return 0;
  const { roofStyle, roofShape } = st();
  st().edit((lv) => {
    for (const w of walls) {
      lv.roofs.push({ id: uid('rf'), layerId: layer.id, points: roofOutlineForWall(w), style: roofStyle, shape: roofShape, chimney: true, occlusion: 'fade' });
    }
  });
  if (!st().showRoofs) st().set({ showRoofs: true });
  return walls.length;
}

function createRoofTool(): Tool {
  let hover: Vec2 | null = null;
  let dragStart: Vec2 | null = null;
  let pixel = 0.01;
  const snapPoint = (e: PointerInfo): Vec2 => (e.shift || !st().snap ? { ...e.p } : grid().snapCorner(e.p));
  /** Contour proposé au survol : le bâtiment sous le curseur, s'il n'a pas de toit */
  const proposal = (p: Vec2): Vec2[] | null => {
    const lv = level();
    if (st().showRoofs && roofAt(lv.roofs, p)) return null;
    const w = buildingAt(lv, p);
    return w ? roofOutlineForWall(w) : null;
  };
  return {
    id: 'roof',
    cursor: 'crosshair',
    down(e) {
      pixel = e.pixel;
      if (e.button !== 0) return;
      dragStart = snapPoint(e);
      hover = { ...e.p };
    },
    move(e) {
      pixel = e.pixel;
      hover = { ...e.p };
    },
    up(e) {
      if (!dragStart) return;
      const end = snapPoint(e);
      const start = dragStart;
      dragStart = null;
      if (Math.abs(end.x - start.x) >= 0.5 && Math.abs(end.y - start.y) >= 0.5) {
        const id = addRoof(rectangleRoom(start, end));
        if (id) st().select([{ kind: 'roof', id }]);
        return;
      }
      const lv = level();
      const existing = st().showRoofs ? roofAt(lv.roofs, e.p) : null;
      if (existing) {
        st().select([{ kind: 'roof', id: existing.id }]);
        return;
      }
      const pts = proposal(e.p);
      if (!pts) {
        status('Clique dans un bâtiment fermé (mur en boucle) pour le couvrir, ou glisse pour tracer un toit rectangulaire.');
        return;
      }
      const id = addRoof(pts);
      if (id) st().select([{ kind: 'roof', id }]);
    },
    key(e) {
      if (e.key === 'Escape' && dragStart) {
        dragStart = null;
        return true;
      }
      return false;
    },
    overlay(g) {
      const lw = 3 * pixel * CELL;
      if (dragStart && hover) {
        const end = grid().snapCorner(hover);
        const b = st().snap ? end : hover;
        if (Math.abs(b.x - dragStart.x) >= 0.5 && Math.abs(b.y - dragStart.y) >= 0.5) {
          g.poly(rectangleRoom(dragStart, b).flatMap((p) => [W(p.x), W(p.y)]), true).fill({ color: ACCENT, alpha: 0.15 }).stroke({ width: lw, color: ACCENT });
          return;
        }
      }
      if (!hover) return;
      const pts = proposal(hover);
      if (pts) g.poly(pts.flatMap((p) => [W(p.x), W(p.y)]), true).fill({ color: ACCENT, alpha: 0.18 }).stroke({ width: lw, color: ACCENT });
      else crosshair(g, hover, pixel);
    },
    reset() {
      dragStart = null;
      hover = null;
    },
  };
}

// ─── Sélection ──────────────────────────────────────────────────────────
export function deleteSelection() {
  const sel = st().selection;
  if (!sel.length) return;
  const ids = (k: SelectionRef['kind']) => new Set(sel.filter((s) => s.kind === k).map((s) => s.id));
  const objects = ids('object');
  const walls = ids('wall');
  const cliffs = ids('cliff');
  const paths = ids('path');
  const labels = ids('label');
  const openings = ids('opening');
  const lights = ids('light');
  const notes = ids('note');
  const roofs = ids('roof');
  const traps = ids('trap');
  st().edit((lv, doc) => {
    if (lv.objects.some((o) => objects.has(o.id) && o.stairs)) forgetStairs(doc as MapDoc, lv.id, objects);
    lv.traps = lv.traps.filter((t) => !traps.has(t.id));
    lv.roofs = lv.roofs.filter((r) => !roofs.has(r.id));
    lv.objects = lv.objects.filter((o) => !objects.has(o.id));
    lv.walls = lv.walls.filter((w) => !walls.has(w.id));
    lv.cliffs = lv.cliffs.filter((c) => !cliffs.has(c.id));
    lv.paths = lv.paths.filter((p) => !paths.has(p.id));
    lv.labels = lv.labels.filter((l) => !labels.has(l.id));
    lv.openings = lv.openings.filter((o) => !openings.has(o.id) && !walls.has(o.wallId));
    lv.lights = lv.lights.filter((l) => !lights.has(l.id));
    lv.notes = lv.notes.filter((n) => !notes.has(n.id));
    // le lieu disparaît : la note reste, détachée
    for (const n of lv.notes) {
      if (n.anchor && ((n.anchor.kind === 'object' && objects.has(n.anchor.id)) || (n.anchor.kind === 'label' && labels.has(n.anchor.id)))) delete n.anchor;
    }
  });
  st().select([]);
}

export function rotateSelection(deg: number) {
  const ids = new Set(st().selection.filter((s) => s.kind === 'object' || s.kind === 'label').map((s) => s.id));
  if (!ids.size) return;
  st().edit((lv) => {
    for (const o of lv.objects) if (ids.has(o.id)) o.rotation = (((o.rotation + deg) % 360) + 360) % 360;
    for (const l of lv.labels) if (ids.has(l.id)) l.rotation = (((l.rotation + deg + 180) % 360) + 360) % 360 - 180;
  });
}

export function mirrorSelection() {
  const ids = new Set(st().selection.filter((s) => s.kind === 'object' || s.kind === 'cliff' || s.kind === 'path').map((s) => s.id));
  if (!ids.size) return;
  st().edit((lv) => {
    for (const o of lv.objects) if (ids.has(o.id)) o.mirror = !o.mirror;
    // falaise : le côté bas passe de l'autre côté
    for (const c of lv.cliffs) if (ids.has(c.id)) c.flip = !c.flip;
    // rivière : la source et l'embouchure s'échangent
    for (const p of lv.paths) if (ids.has(p.id)) p.points.reverse();
  });
}

export function duplicateSelection() {
  const sel = st().selection;
  const next: SelectionRef[] = [];
  st().edit((lv) => {
    for (const s of sel) {
      if (s.kind === 'object') {
        const o = lv.objects.find((x) => x.id === s.id);
        if (o) {
          const id = uid('ob');
          const copy = { ...JSON.parse(JSON.stringify(o)), id, position: { x: o.position.x + 1, y: o.position.y + 1 } };
          // la copie d'un escalier ne mène nulle part : son vis-à-vis garde l'original
          delete copy.stairs;
          lv.objects.push(copy);
          next.push({ kind: 'object', id });
        }
      } else if (s.kind === 'wall') {
        const w = lv.walls.find((x) => x.id === s.id);
        if (w) {
          const id = uid('w');
          lv.walls.push({ ...JSON.parse(JSON.stringify(w)), id, points: w.points.map((p) => ({ x: p.x + 1, y: p.y + 1 })) });
          next.push({ kind: 'wall', id });
        }
      } else if (s.kind === 'cliff') {
        const c = lv.cliffs.find((x) => x.id === s.id);
        if (c) {
          const id = uid('cl');
          lv.cliffs.push({ ...JSON.parse(JSON.stringify(c)), id, points: c.points.map((p) => ({ x: p.x + 1, y: p.y + 1 })) });
          next.push({ kind: 'cliff', id });
        }
      } else if (s.kind === 'path') {
        const c = lv.paths.find((x) => x.id === s.id);
        if (c) {
          const id = uid('pa');
          lv.paths.push({ ...JSON.parse(JSON.stringify(c)), id, points: c.points.map((p) => ({ x: p.x + 1, y: p.y + 1 })) });
          next.push({ kind: 'path', id });
        }
      } else if (s.kind === 'label') {
        const c = lv.labels.find((x) => x.id === s.id);
        if (c) {
          const id = uid('tx');
          lv.labels.push({ ...JSON.parse(JSON.stringify(c)), id, position: { x: c.position.x + 1, y: c.position.y + 1 } });
          next.push({ kind: 'label', id });
        }
      } else if (s.kind === 'roof') {
        const r = lv.roofs.find((x) => x.id === s.id);
        if (r) {
          const id = uid('rf');
          lv.roofs.push({ ...JSON.parse(JSON.stringify(r)), id, points: r.points.map((p) => ({ x: p.x + 1, y: p.y + 1 })) });
          next.push({ kind: 'roof', id });
        }
      } else if (s.kind === 'trap') {
        const t = lv.traps.find((x) => x.id === s.id);
        if (t) {
          const id = uid('tr');
          lv.traps.push({ ...JSON.parse(JSON.stringify(t)), id, x: t.x + 1, y: t.y + 1 });
          next.push({ kind: 'trap', id });
        }
      } else if (s.kind === 'light') {
        const l = lv.lights.find((x) => x.id === s.id);
        if (l) {
          const id = uid('li');
          lv.lights.push({ ...JSON.parse(JSON.stringify(l)), id, position: { x: l.position.x + 1, y: l.position.y + 1 } });
          next.push({ kind: 'light', id });
        }
      }
    }
  });
  if (next.length) st().select(next);
}

export function moveSelection(dx: number, dy: number) {
  const sel = st().selection;
  const has = (k: SelectionRef['kind'], id: string) => sel.some((s) => s.kind === k && s.id === id);
  st().edit((lv) => {
    for (const o of lv.objects) if (has('object', o.id)) o.position = { x: o.position.x + dx, y: o.position.y + dy };
    for (const w of lv.walls) if (has('wall', w.id)) w.points = w.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
    for (const r of lv.roofs) if (has('roof', r.id)) r.points = r.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
    for (const t of lv.traps) if (has('trap', t.id)) Object.assign(t, { x: t.x + dx, y: t.y + dy });
    for (const c of lv.cliffs) if (has('cliff', c.id)) c.points = c.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
    for (const c of lv.paths) if (has('path', c.id)) c.points = c.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
    for (const l of lv.labels) if (has('label', l.id)) l.position = { x: l.position.x + dx, y: l.position.y + dy };
    for (const l of lv.lights) if (has('light', l.id)) l.position = { x: l.position.x + dx, y: l.position.y + dy };
    for (const n of lv.notes) if (has('note', n.id) || (n.anchor && has(n.anchor.kind, n.anchor.id))) n.position = { x: n.position.x + dx, y: n.position.y + dy };
  });
}

function createSelectTool(): Tool {
  let drag: { start: Vec2; base: Level; moved: boolean; free: boolean } | null = null;
  let marquee: { a: Vec2; b: Vec2 } | null = null;
  let pixel = 0.01;

  return {
    id: 'select',
    cursor: 'default',
    down(e) {
      pixel = e.pixel;
      const lv = level();
      const hit = hitTest(lv, e.p, getAsset, st().viewMode, 6 * e.pixel + 0.1, st().showRoofs);
      const sel = st().selection;
      if (hit) {
        const already = sel.some((s) => s.kind === hit.kind && s.id === hit.id);
        if (e.shift) {
          st().select(already ? sel.filter((s) => !(s.kind === hit.kind && s.id === hit.id)) : [...sel, hit]);
          return;
        }
        if (!already) st().select([hit]);
        st().beginGesture();
        drag = { start: e.p, base: level(), moved: false, free: e.alt };
      } else {
        if (!e.shift) st().select([]);
        marquee = { a: e.p, b: e.p };
      }
    },
    move(e, pressed) {
      pixel = e.pixel;
      if (marquee && pressed) {
        marquee.b = e.p;
        return;
      }
      if (!drag || !pressed) return;
      const sel = st().selection;
      let dx = e.p.x - drag.start.x;
      let dy = e.p.y - drag.start.y;
      const snapOn = st().snap && !e.alt;
      const base = drag.base;
      // l'élément « guide » est le premier sélectionné : on aimante sa position
      const lead = sel[0];
      if (snapOn && lead) {
        if (lead.kind === 'object') {
          const o = base.objects.find((x) => x.id === lead.id);
          const asset = o ? getAsset(o.assetId) : undefined;
          if (o) {
            const quarter = Math.round(o.rotation / 90) % 2 !== 0;
            const fp = asset ? (quarter ? { w: asset.footprint.h, h: asset.footprint.w } : asset.footprint) : { w: 1, h: 1 };
            const target = snapObjectCenter({ x: o.position.x + dx, y: o.position.y + dy }, { w: fp.w * o.scale, h: fp.h * o.scale }, grid());
            dx = target.x - o.position.x;
            dy = target.y - o.position.y;
          }
        } else if (lead.kind === 'label' || lead.kind === 'path') {
          // textes et tracés : déplacement libre (pas d'aimant)
        } else if (lead.kind === 'light' || lead.kind === 'note') {
          dx = Math.round(dx * 2) / 2;
          dy = Math.round(dy * 2) / 2;
        } else {
          dx = Math.round(dx);
          dy = Math.round(dy);
        }
      }
      if (!drag.moved && Math.hypot(e.p.x - drag.start.x, e.p.y - drag.start.y) < 4 * e.pixel) return;
      drag.moved = true;
      const has = (k: SelectionRef['kind'], id: string) => sel.some((s) => s.kind === k && s.id === id);
      const openingSel = sel.filter((s) => s.kind === 'opening');
      st().edit((lv) => {
        for (const o of lv.objects) {
          const b = base.objects.find((x) => x.id === o.id);
          if (b && has('object', o.id)) o.position = { x: b.position.x + dx, y: b.position.y + dy };
        }
        for (const w of lv.walls) {
          const b = base.walls.find((x) => x.id === w.id);
          if (b && has('wall', w.id)) w.points = b.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
        }
        for (const r of lv.roofs) {
          const b = base.roofs.find((x) => x.id === r.id);
          if (b && has('roof', r.id)) r.points = b.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
        }
        for (const t of lv.traps) {
          const b = base.traps.find((x) => x.id === t.id);
          if (b && has('trap', t.id)) Object.assign(t, { x: b.x + dx, y: b.y + dy });
        }
        for (const c of lv.cliffs) {
          const b = base.cliffs.find((x) => x.id === c.id);
          if (b && has('cliff', c.id)) c.points = b.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
        }
        for (const c of lv.paths) {
          const b = base.paths.find((x) => x.id === c.id);
          if (b && has('path', c.id)) c.points = b.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
        }
        for (const l of lv.labels) {
          const b = base.labels.find((x) => x.id === l.id);
          if (b && has('label', l.id)) l.position = { x: b.position.x + dx, y: b.position.y + dy };
        }
        for (const l of lv.lights) {
          const b = base.lights.find((x) => x.id === l.id);
          if (b && has('light', l.id)) l.position = { x: b.position.x + dx, y: b.position.y + dy };
        }
        for (const n of lv.notes) {
          const b = base.notes.find((x) => x.id === n.id);
          // une note suit le lieu auquel elle est rattachée
          if (b && (has('note', n.id) || (b.anchor && has(b.anchor.kind, b.anchor.id)))) n.position = { x: b.position.x + dx, y: b.position.y + dy };
        }
        // une ouverture glisse le long de son mur
        for (const s of openingSel) {
          const o = lv.openings.find((x) => x.id === s.id);
          const wall = o && base.walls.find((w) => w.id === o.wallId);
          if (!o || !wall) continue;
          const hit = nearestWallSegment([wall], e.p, Infinity);
          if (!hit) continue;
          const placed = placeOpening(hit, o.width, snapOn);
          if (placed) {
            o.segment = hit.segment;
            o.offset = placed.offset;
          }
        }
      });
    },
    up(e) {
      if (marquee) {
        const found = itemsInRect(level(), marquee.a, marquee.b, st().viewMode, st().showRoofs);
        if (dist(marquee.a, marquee.b) > 3 * e.pixel) {
          const cur = e.shift ? st().selection : [];
          st().select([...cur, ...found.filter((f) => !cur.some((c) => c.kind === f.kind && c.id === f.id))]);
        }
        marquee = null;
      }
      if (drag) {
        st().endGesture();
        drag = null;
      }
    },
    key(e) {
      const sel = st().selection;
      if (!sel.length) return false;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        deleteSelection();
        return true;
      }
      if (e.key === 'r' || e.key === 'R') {
        rotateSelection(e.altKey ? (e.shiftKey ? -15 : 15) : e.shiftKey ? -90 : 90);
        return true;
      }
      if (e.key === 'f' || e.key === 'F') {
        mirrorSelection();
        return true;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'd' || e.key === 'D')) {
        duplicateSelection();
        return true;
      }
      const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const a = arrows[e.key];
      if (a) {
        const k = e.shiftKey ? 0.25 : 1;
        moveSelection(a[0] * k, a[1] * k);
        return true;
      }
      if (e.key === 'Escape') {
        st().select([]);
        return true;
      }
      return false;
    },
    overlay(g) {
      const lv = level();
      const lw = 2 * pixel * CELL;
      for (const s of st().selection) {
        if (s.kind === 'object') {
          const o = lv.objects.find((x) => x.id === s.id);
          if (!o) continue;
          const asset = getAsset(o.assetId);
          const w = (asset?.footprint.w ?? 1) * o.scale;
          const h = (asset?.footprint.h ?? 1) * o.scale;
          const a = (o.rotation * Math.PI) / 180;
          const corners = [
            [-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2],
          ].map(([x, y]) => [W(o.position.x + x * Math.cos(a) - y * Math.sin(a)), W(o.position.y + x * Math.sin(a) + y * Math.cos(a))]);
          g.poly(corners.flat(), true).stroke({ width: lw, color: ACCENT });
          for (const [x, y] of corners) g.rect(x - 4 * pixel * CELL, y - 4 * pixel * CELL, 8 * pixel * CELL, 8 * pixel * CELL).fill(ACCENT);
        } else if (s.kind === 'wall') {
          const w = lv.walls.find((x) => x.id === s.id);
          if (!w) continue;
          for (const [a, b] of wallSegments(w)) g.moveTo(W(a.x), W(a.y)).lineTo(W(b.x), W(b.y));
          g.stroke({ width: W(w.thickness) + 8 * pixel * CELL, color: ACCENT, alpha: 0.35 });
          for (const p of w.points) g.circle(W(p.x), W(p.y), 5 * pixel * CELL).fill(ACCENT);
        } else if (s.kind === 'cliff') {
          const c = lv.cliffs.find((x) => x.id === s.id);
          if (!c) continue;
          const pts = smoothPath(c.points, c.closed, 2);
          g.moveTo(W(pts[0].x), W(pts[0].y));
          for (const p of pts.slice(1)) g.lineTo(W(p.x), W(p.y));
          if (c.closed) g.closePath();
          g.stroke({ width: W(c.height) + 8 * pixel * CELL, color: ACCENT, alpha: 0.3 });
        } else if (s.kind === 'path') {
          const c = lv.paths.find((x) => x.id === s.id);
          if (!c) continue;
          const pts = smoothPath(c.points, false, 2);
          g.moveTo(W(pts[0].x), W(pts[0].y));
          for (const p of pts.slice(1)) g.lineTo(W(p.x), W(p.y));
          g.stroke({ width: W(Math.max(0.15, c.width)) + 8 * pixel * CELL, color: ACCENT, alpha: 0.3, cap: 'round', join: 'round' });
          // la source d'une rivière est marquée d'un point
          g.circle(W(c.points[0].x), W(c.points[0].y), 6 * pixel * CELL).fill(ACCENT);
        } else if (s.kind === 'label') {
          const l = lv.labels.find((x) => x.id === s.id);
          if (!l) continue;
          const { w, h } = labelExtent(l);
          const bend = Math.abs(l.curve) * w * 0.25;
          const a = (l.rotation * Math.PI) / 180;
          const corners = [
            [-w / 2, -h / 2 - bend], [w / 2, -h / 2 - bend], [w / 2, h / 2 + bend], [-w / 2, h / 2 + bend],
          ].map(([x, y]) => [W(l.position.x + x * Math.cos(a) - y * Math.sin(a)), W(l.position.y + x * Math.sin(a) + y * Math.cos(a))]);
          g.poly(corners.flat(), true).stroke({ width: lw, color: ACCENT });
        } else if (s.kind === 'opening') {
          const o = lv.openings.find((x) => x.id === s.id);
          const wall = o && lv.walls.find((w) => w.id === o.wallId);
          const geom = o && wall && openingGeometry(wall, o);
          if (geom) g.moveTo(W(geom.a.x), W(geom.a.y)).lineTo(W(geom.b.x), W(geom.b.y)).stroke({ width: 14 * pixel * CELL, color: ACCENT, alpha: 0.5 });
        } else if (s.kind === 'light') {
          const l = lv.lights.find((x) => x.id === s.id);
          if (!l) continue;
          g.circle(W(l.position.x), W(l.position.y), W(l.brightRadius)).stroke({ width: lw, color: ACCENT, alpha: 0.9 });
          g.circle(W(l.position.x), W(l.position.y), W(l.dimRadius)).stroke({ width: lw, color: ACCENT, alpha: 0.4 });
        } else if (s.kind === 'roof') {
          const r = lv.roofs.find((x) => x.id === s.id);
          if (!r) continue;
          g.poly(r.points.flatMap((p) => [W(p.x), W(p.y)]), true).stroke({ width: lw * 1.5, color: ACCENT });
          for (const p of r.points) g.circle(W(p.x), W(p.y), 5 * pixel * CELL).fill(ACCENT);
        } else if (s.kind === 'note') {
          const n = lv.notes.find((x) => x.id === s.id);
          if (n) g.circle(W(n.position.x), W(n.position.y), 22).stroke({ width: lw, color: ACCENT });
        } else if (s.kind === 'trap') {
          const t = lv.traps.find((x) => x.id === s.id);
          if (t) g.rect(W(t.x), W(t.y), W(t.w), W(t.h)).stroke({ width: lw * 1.5, color: ACCENT });
        }
      }
      if (marquee) {
        const x = Math.min(marquee.a.x, marquee.b.x);
        const y = Math.min(marquee.a.y, marquee.b.y);
        g.rect(W(x), W(y), W(Math.abs(marquee.b.x - marquee.a.x)), W(Math.abs(marquee.b.y - marquee.a.y)))
          .fill({ color: ACCENT, alpha: 0.08 })
          .stroke({ width: lw, color: ACCENT });
      }
    },
    reset() {
      if (drag) st().endGesture();
      drag = null;
      marquee = null;
    },
  };
}

export function createTools(): Record<Exclude<ToolId, 'pan'>, Tool> {
  return {
    select: createSelectTool(),
    wall: createWallTool(),
    cliff: createCliffTool(),
    path: createPathTool(),
    scatter: createScatterTool(),
    label: createLabelTool(),
    door: createDoorTool(),
    terrain: createTerrainTool(),
    object: createObjectTool(),
    prefab: createPrefabTool(),
    light: createLightTool(),
    roof: createRoofTool(),
    trap: createTrapTool(),
    note: createNoteTool(),
  };
}

