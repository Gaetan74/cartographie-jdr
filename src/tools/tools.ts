import type { Graphics } from 'pixi.js';
import { uid, layerOfKind } from '../model/doc';
import {
  dist,
  gridFor,
  nearestWallSegment,
  nearestWallVertex,
  openingGeometry,
  placeOpening,
  rectangleRoom,
  snapObjectCenter,
  wallSegments,
} from '../model/geometry';
import { paintTerrain } from '../model/terrain';
import type { Layer, LayerKind, Level, Vec2 } from '../model/types';
import { getAsset } from '../state/assets';
import { currentLevel, useEditor, type SelectionRef, type ToolId } from '../state/store';
import { CELL } from '../render/scene';
import { hitTest, itemsInRect } from './hit';
import { smoothPath } from '../render/cliffDecor';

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
const grid = () => gridFor(st().doc.grid.type);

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

  const dab = (p: Vec2) => {
    const { brush, doc } = st();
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
  const position = free || !st().snap ? { ...p } : snapObjectCenter(p, fp);
  const id = uid('ob');
  st().edit((lv) => {
    lv.objects.push({
      id, layerId: layer.id, assetId, position, rotation: placing.rotation, scale: 1, mirror: placing.mirror, blocksSight: !!asset.blocksSight,
    });
  });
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
      const c = st().snap ? snapObjectCenter(hover, fp) : hover;
      g.rect(W(c.x - fp.w / 2), W(c.y - fp.h / 2), W(fp.w), W(fp.h))
        .fill({ color: ACCENT, alpha: 0.15 })
        .stroke({ width: 2 * pixel * CELL, color: ACCENT });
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
      st().edit((l) => {
        l.notes.push({ id, layerId: layer.id, position: { ...e.p }, text: 'Nouvelle note', playerVisible: false });
      });
      st().select([{ kind: 'note', id }]);
    },
    move() {},
    up() {},
    overlay() {},
    reset() {},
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
  const openings = ids('opening');
  const lights = ids('light');
  const notes = ids('note');
  st().edit((lv) => {
    lv.objects = lv.objects.filter((o) => !objects.has(o.id));
    lv.walls = lv.walls.filter((w) => !walls.has(w.id));
    lv.cliffs = lv.cliffs.filter((c) => !cliffs.has(c.id));
    lv.openings = lv.openings.filter((o) => !openings.has(o.id) && !walls.has(o.wallId));
    lv.lights = lv.lights.filter((l) => !lights.has(l.id));
    lv.notes = lv.notes.filter((n) => !notes.has(n.id));
  });
  st().select([]);
}

export function rotateSelection(deg: number) {
  const ids = new Set(st().selection.filter((s) => s.kind === 'object').map((s) => s.id));
  if (!ids.size) return;
  st().edit((lv) => {
    for (const o of lv.objects) if (ids.has(o.id)) o.rotation = (((o.rotation + deg) % 360) + 360) % 360;
  });
}

export function mirrorSelection() {
  const ids = new Set(st().selection.filter((s) => s.kind === 'object' || s.kind === 'cliff').map((s) => s.id));
  if (!ids.size) return;
  st().edit((lv) => {
    for (const o of lv.objects) if (ids.has(o.id)) o.mirror = !o.mirror;
    // falaise : le côté bas passe de l'autre côté
    for (const c of lv.cliffs) if (ids.has(c.id)) c.flip = !c.flip;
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
          lv.objects.push({ ...JSON.parse(JSON.stringify(o)), id, position: { x: o.position.x + 1, y: o.position.y + 1 } });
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
    for (const c of lv.cliffs) if (has('cliff', c.id)) c.points = c.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
    for (const l of lv.lights) if (has('light', l.id)) l.position = { x: l.position.x + dx, y: l.position.y + dy };
    for (const n of lv.notes) if (has('note', n.id)) n.position = { x: n.position.x + dx, y: n.position.y + dy };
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
      const hit = hitTest(lv, e.p, getAsset, st().viewMode, 6 * e.pixel + 0.1);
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
            const target = snapObjectCenter({ x: o.position.x + dx, y: o.position.y + dy }, { w: fp.w * o.scale, h: fp.h * o.scale });
            dx = target.x - o.position.x;
            dy = target.y - o.position.y;
          }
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
        for (const c of lv.cliffs) {
          const b = base.cliffs.find((x) => x.id === c.id);
          if (b && has('cliff', c.id)) c.points = b.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
        }
        for (const l of lv.lights) {
          const b = base.lights.find((x) => x.id === l.id);
          if (b && has('light', l.id)) l.position = { x: b.position.x + dx, y: b.position.y + dy };
        }
        for (const n of lv.notes) {
          const b = base.notes.find((x) => x.id === n.id);
          if (b && has('note', n.id)) n.position = { x: b.position.x + dx, y: b.position.y + dy };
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
        const found = itemsInRect(level(), marquee.a, marquee.b, st().viewMode);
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
        } else if (s.kind === 'note') {
          const n = lv.notes.find((x) => x.id === s.id);
          if (n) g.circle(W(n.position.x), W(n.position.y), 22).stroke({ width: lw, color: ACCENT });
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
    door: createDoorTool(),
    terrain: createTerrainTool(),
    object: createObjectTool(),
    light: createLightTool(),
    note: createNoteTool(),
  };
}

