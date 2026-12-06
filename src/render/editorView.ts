import { Application, Container, Graphics } from 'pixi.js';
import { linkAt, linkUsable } from '../model/atlas';
import type { Level, MapDoc, Vec2 } from '../model/types';
import { stairAt, stairDestination } from '../model/levels';
import { followLink } from '../io/actions';
import { getAsset } from '../state/assets';
import { currentLevel, useEditor } from '../state/store';
import { createTools, placeObjectAt, type PointerInfo, type Tool } from '../tools/tools';
import { CELL, MapScene } from './scene';

/** Résolution du terrain dans l'éditeur (pixels par case) */
const EDITOR_TERRAIN_PPC = 64;

/**
 * Vue d'édition : application Pixi, caméra (déplacement / zoom), et
 * transmission des événements souris à l'outil actif.
 */
export class EditorView {
  readonly app = new Application();
  private world = new Container();
  private backdrop = new Graphics();
  private scene = new MapScene(true);
  /** Niveau du dessous, en transparence sous le niveau affiché */
  private ghost = new MapScene(false);
  private ghostRoot = new Container({ label: 'niveau du dessous' });
  private ghostCache: { level: Level; objects: Level['objects']; view: Level } | null = null;
  private overlay = new Graphics();
  private tools = createTools();
  private zoom = 0.5;
  private pan = { x: 40, y: 40 };
  private dirty = true;
  private pressed = false;
  private panning: { x: number; y: number; px: number; py: number } | null = null;
  private spaceDown = false;
  private unsub: (() => void) | null = null;
  private lastLevelIndex = -1;
  private lastDocId = '';
  private lastSize = '';
  private cleanup: (() => void)[] = [];
  private ready = false;
  private disposed = false;
  onCursor: ((cell: Vec2 | null) => void) | null = null;
  onZoom: ((zoom: number) => void) | null = null;

  async mount(host: HTMLElement) {
    await this.app.init({
      resizeTo: host,
      background: 0x101216,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(2, window.devicePixelRatio || 1),
      preference: 'webgl',
    });
    if (this.disposed) {
      // démonté pendant l'initialisation (double montage de React en dev)
      this.app.destroy(true, { children: true });
      return;
    }
    host.appendChild(this.app.canvas);
    this.app.canvas.setAttribute('aria-label', 'Carte');
    this.app.canvas.tabIndex = 0;
    this.world.addChild(this.backdrop, this.scene.root, this.overlay);
    this.app.stage.addChild(this.world);
    this.scene.onAsyncChange = () => (this.dirty = true);
    this.ghost.onAsyncChange = () => (this.dirty = true);
    this.ghostRoot.addChild(this.ghost.root);
    this.ghostRoot.alpha = 0.38;
    // teinte bleutée : on distingue le niveau du dessous du niveau affiché
    this.ghostRoot.tint = 0x8fd3ff;

    this.unsub = useEditor.subscribe(() => {
      this.dirty = true;
      // nouvelle carte : cadrage tout de suite, pas à la prochaine image,
      // pour que la caméra (et cellToClient) suive la carte affichée
      this.syncDoc();
    });
    // Pixi redessine toute la scène à chaque image (60 fois par seconde) :
    // on ne la redessine que si quelque chose a changé. Sur une machine sans
    // carte graphique (rendu logiciel), cela libère presque tout le processeur.
    this.app.ticker.remove(this.app.render, this.app);
    this.app.ticker.add(() => this.frame());
    this.bindInput(this.app.canvas);
    this.ready = true;
    this.fit();
  }

  destroy() {
    this.disposed = true;
    this.unsub?.();
    this.cleanup.forEach((f) => f());
    if (this.ready) this.app.destroy(true, { children: true });
  }

  get activeTool(): Tool | null {
    const t = useEditor.getState().tool;
    return t === 'pan' ? null : this.tools[t];
  }

  resetTools() {
    Object.values(this.tools).forEach((t) => t.reset());
    this.dirty = true;
  }

  /** Cadre toute la carte dans la vue */
  fit() {
    const { doc } = useEditor.getState();
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const z = Math.min((w - 80) / (doc.width * CELL), (h - 80) / (doc.height * CELL));
    this.zoom = Math.max(0.05, Math.min(4, z));
    this.pan = { x: (w - doc.width * CELL * this.zoom) / 2, y: (h - doc.height * CELL * this.zoom) / 2 };
    this.onZoom?.(this.zoom);
    this.dirty = true;
  }

  /** Centre la vue sur une case, en zoomant au besoin pour bien la voir */
  centerOn(p: Vec2, minZoom = 0.6) {
    this.zoom = Math.max(this.zoom, Math.min(4, minZoom));
    this.pan = { x: this.app.screen.width / 2 - p.x * CELL * this.zoom, y: this.app.screen.height / 2 - p.y * CELL * this.zoom };
    this.onZoom?.(this.zoom);
    this.dirty = true;
  }

  zoomBy(factor: number, at?: { x: number; y: number }) {
    const c = at ?? { x: this.app.screen.width / 2, y: this.app.screen.height / 2 };
    const next = Math.max(0.05, Math.min(4, this.zoom * factor));
    const wx = (c.x - this.pan.x) / this.zoom;
    const wy = (c.y - this.pan.y) / this.zoom;
    this.zoom = next;
    this.pan = { x: c.x - wx * next, y: c.y - wy * next };
    this.onZoom?.(this.zoom);
    this.dirty = true;
  }

  /** Cases -> coordonnées client (page), pour les tests */
  cellToClient(x: number, y: number): { x: number; y: number } {
    const r = this.app.canvas.getBoundingClientRect();
    return { x: r.left + this.pan.x + x * CELL * this.zoom, y: r.top + this.pan.y + y * CELL * this.zoom };
  }

  /** Coordonnées écran (relatives au canvas) -> cases */
  toCell(sx: number, sy: number): Vec2 {
    return { x: (sx - this.pan.x) / this.zoom / CELL, y: (sy - this.pan.y) / this.zoom / CELL };
  }

  /** Coordonnées client (page) -> cases */
  clientToCell(cx: number, cy: number): Vec2 {
    const r = this.app.canvas.getBoundingClientRect();
    return this.toCell(cx - r.left, cy - r.top);
  }

  /** Changement de carte ou de niveau : scène à refaire, et cadrage sur la nouvelle carte */
  private syncDoc() {
    const s = useEditor.getState();
    if (s.levelIndex !== this.lastLevelIndex || s.doc.id !== this.lastDocId) {
      this.scene.invalidate();
      const docChanged = s.doc.id !== this.lastDocId && !!this.lastDocId;
      this.lastLevelIndex = s.levelIndex;
      this.lastDocId = s.doc.id;
      if (docChanged) this.fit();
    }
  }

  private frame() {
    const s = useEditor.getState();
    this.syncDoc();
    // la zone de dessin a changé de taille : le canvas a été vidé
    const size = `${this.app.screen.width}x${this.app.screen.height}`;
    if (size !== this.lastSize) {
      this.lastSize = size;
      this.dirty = true;
    }
    if (!this.dirty) return;
    this.dirty = false;
    this.world.position.set(this.pan.x, this.pan.y);
    this.world.scale.set(this.zoom);
    const level = currentLevel(s);
    const pixel = 1 / this.zoom;
    this.scene.update(s.doc, level, {
      mode: s.viewMode,
      showGrid: s.showGrid,
      gridWidth: Math.max(1, Math.round(pixel * 100) / 100),
      editorMarkers: true,
      ambiance: s.ambiance,
      night: s.nightPreview,
      roofs: s.showRoofs,
      roofPpc: 48,
      terrainPpc: EDITOR_TERRAIN_PPC,
      getAsset,
    });
    this.drawGhost(s.doc, s.levelIndex, s.showLevelBelow && s.viewMode === 'gm');
    const b = this.backdrop;
    b.clear();
    b.rect(10, 14, s.doc.width * CELL, s.doc.height * CELL).fill({ color: 0x000000, alpha: 0.45 });
    b.rect(0, 0, s.doc.width * CELL, s.doc.height * CELL).fill(0x2a2d33);
    this.overlay.clear();
    this.overlay.rect(0, 0, s.doc.width * CELL, s.doc.height * CELL).stroke({ width: 2 * pixel, color: 0x000000, alpha: 0.6 });
    this.drawLinkBadges(level, s.viewMode, s.mapNames, pixel);
    this.drawStairBadges(s.doc, s.levelIndex, s.viewMode, pixel);
    this.tools.select.overlay(this.overlay); // sélection, toujours visible
    if (this.activeTool && this.activeTool !== this.tools.select) this.activeTool.overlay(this.overlay);
    this.app.render();
  }

  /** Passe à un autre niveau, centré sur un point (l'escalier d'arrivée, sélectionné) */
  goToLevel(index: number, focus?: Vec2, selectId?: string) {
    const s = useEditor.getState();
    s.setLevel(index);
    if (selectId && s.viewMode === 'gm' && s.tool === 'select') s.select([{ kind: 'object', id: selectId }]);
    if (focus) this.centerOn(focus, this.zoom);
    const lv = useEditor.getState().doc.levels[index];
    if (lv) s.set({ status: `Niveau : ${lv.name}` });
    this.dirty = true;
  }

  /** Redessine la carte à la prochaine image (après un usage du moteur hors de la vue) */
  requestRender() {
    this.dirty = true;
  }

  /**
   * Niveau du dessous en transparence (murs, portes, objets ; ni sol ni lumières),
   * juste au-dessus du terrain : pour poser les murs d'un étage pile
   * au-dessus de ceux du rez-de-chaussée. Repère d'éditeur, jamais exporté.
   */
  private drawGhost(doc: MapDoc, index: number, enabled: boolean) {
    const below = enabled && index > 0 ? doc.levels[index - 1] : null;
    if (!below) {
      this.scene.setUnderlay(null);
      this.ghostCache = null;
      return;
    }
    let c = this.ghostCache;
    if (!c || c.level !== below) {
      const objects = below.objects;
      const view: Level = {
        ...below,
        objects,
        labels: [], paths: [], cliffs: [], lights: [], roofs: [], traps: [], notes: [],
        // calques de la vue fantôme : visibles même si masqués sur le niveau du dessous
        layers: c && c.level.layers === below.layers ? c.view.layers : below.layers.map((l) => ({ ...l, visible: true })),
      };
      c = this.ghostCache = { level: below, objects, view };
    }
    this.ghost.update(doc, c.view, {
      mode: 'gm',
      showGrid: false,
      gridWidth: 1,
      editorMarkers: false,
      ambiance: false,
      notes: 'none',
      roofs: false,
      roofPpc: 48,
      terrainPpc: EDITOR_TERRAIN_PPC,
      getAsset,
    });
    this.scene.setUnderlay(this.ghostRoot);
  }

  /**
   * Pastille sur chaque escalier relié à un autre niveau : flèche vers le
   * haut ou vers le bas (rouge si le niveau d'arrivée n'existe plus).
   */
  private drawStairBadges(doc: MapDoc, index: number, mode: 'gm' | 'player', pixel: number) {
    const level = doc.levels[index];
    const g = this.overlay;
    for (const o of level.objects) {
      if (!o.stairs || (mode === 'player' && o.hidden)) continue;
      const l = level.layers.find((x) => x.id === o.layerId);
      if (!l || !l.visible || (mode === 'player' && !l.playerVisible)) continue;
      const dest = stairDestination(doc, o);
      const a = getAsset(o.assetId);
      const quarter = Math.round(o.rotation / 90) % 2 !== 0;
      const w = (a?.footprint.w ?? 1) * o.scale;
      const h = (a?.footprint.h ?? 1) * o.scale;
      const x = (o.position.x - (quarter ? h : w) * 0.42) * CELL;
      const y = (o.position.y - (quarter ? w : h) * 0.42) * CELL;
      const r = 9 * pixel;
      g.circle(x, y, r + 2 * pixel).fill({ color: 0x101216, alpha: 0.85 });
      g.circle(x, y, r).fill(dest ? 0x6cc6c0 : 0xe07a6a);
      const up = !dest || dest.levelIndex > index;
      const d = up ? -1 : 1;
      // d = -1 : flèche vers le haut (on monte)
      g.moveTo(x, y - d * 5 * pixel).lineTo(x, y + d * 2 * pixel).stroke({ width: 2 * pixel, color: 0x0d1a1a, cap: 'round' });
      g.poly([x - 4 * pixel, y + d * 0.5 * pixel, x, y + d * 5.5 * pixel, x + 4 * pixel, y + d * 0.5 * pixel]).fill(0x0d1a1a);
    }
  }

  /**
   * Pastille « loupe » sur chaque lieu relié à une autre carte (rouge si
   * la carte n'existe plus). Repère d'éditeur : jamais dans les exports.
   */
  private drawLinkBadges(level: Level, mode: 'gm' | 'player', names: Record<string, string>, pixel: number) {
    const g = this.overlay;
    const shown = (layerId: string) => {
      const l = level.layers.find((x) => x.id === layerId);
      return !!l && l.visible && (mode === 'gm' || l.playerVisible);
    };
    const badge = (x: number, y: number, missing: boolean, gmOnly: boolean) => {
      const r = 9 * pixel;
      g.circle(x, y, r + 2 * pixel).fill({ color: 0x101216, alpha: 0.85 });
      g.circle(x, y, r).fill(missing ? 0xe07a6a : gmOnly ? 0x9aa0aa : 0xe0a458);
      g.circle(x - 1.5 * pixel, y - 1.5 * pixel, 3.6 * pixel).stroke({ width: 1.8 * pixel, color: 0x1a1408 });
      g.moveTo(x + 1.2 * pixel, y + 1.2 * pixel).lineTo(x + 4.6 * pixel, y + 4.6 * pixel).stroke({ width: 2.2 * pixel, color: 0x1a1408, cap: 'round' });
    };
    for (const o of level.objects) {
      if (!linkUsable(o.link, mode) || !shown(o.layerId)) continue;
      const a = getAsset(o.assetId);
      const w = (a?.footprint.w ?? 1) * o.scale;
      const h = (a?.footprint.h ?? 1) * o.scale;
      badge((o.position.x + w * 0.42) * CELL, (o.position.y - h * 0.42) * CELL, !(o.link.mapId in names), !!o.link.gmOnly);
    }
    for (const l of level.labels) {
      if (!linkUsable(l.link, mode) || !shown(l.layerId)) continue;
      badge(l.position.x * CELL, (l.position.y - l.size * 0.75) * CELL, !(l.link.mapId in names), !!l.link.gmOnly);
    }
  }

  private info(e: PointerEvent | MouseEvent): PointerInfo {
    const r = this.app.canvas.getBoundingClientRect();
    return {
      p: this.toCell(e.clientX - r.left, e.clientY - r.top),
      shift: e.shiftKey,
      alt: e.altKey,
      ctrl: e.ctrlKey || e.metaKey,
      button: e.button,
      pixel: 1 / (this.zoom * CELL),
      detail: e.detail,
    };
  }

  private bindInput(canvas: HTMLCanvasElement) {
    const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, type: K, fn: (e: HTMLElementEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      el.addEventListener(type, fn as EventListener, opts);
      this.cleanup.push(() => el.removeEventListener(type, fn as EventListener, opts));
    };

    on(canvas, 'contextmenu', (e) => e.preventDefault());
    on(canvas, 'pointerdown', (e) => {
      canvas.focus();
      canvas.setPointerCapture(e.pointerId);
      const s = useEditor.getState();
      if (e.button === 1 || (e.button === 0 && (this.spaceDown || s.tool === 'pan')) || (e.button === 2 && s.tool !== 'wall')) {
        this.panning = { x: e.clientX, y: e.clientY, px: this.pan.x, py: this.pan.y };
        canvas.style.cursor = 'grabbing';
        return;
      }
      if (e.button !== 0 && e.button !== 2) return;
      this.pressed = e.button === 0;
      this.activeTool?.down(this.info(e));
      this.dirty = true;
    });
    on(canvas, 'pointermove', (e) => {
      if (this.panning) {
        this.pan = { x: this.panning.px + e.clientX - this.panning.x, y: this.panning.py + e.clientY - this.panning.y };
        this.dirty = true;
        return;
      }
      const info = this.info(e);
      this.onCursor?.(info.p);
      this.activeTool?.move(info, this.pressed);
      this.dirty = true;
    });
    const end = (e: PointerEvent) => {
      if (this.panning) {
        this.panning = null;
        this.updateCursor();
        return;
      }
      if (!this.pressed) return;
      this.pressed = false;
      this.activeTool?.up(this.info(e));
      this.dirty = true;
    };
    on(canvas, 'pointerup', end);
    on(canvas, 'pointercancel', end);
    // double-clic sur un lieu relié : on descend dans sa carte
    on(canvas, 'dblclick', (e) => {
      const s = useEditor.getState();
      if (s.tool !== 'select' && s.tool !== 'pan' && s.viewMode !== 'player') return;
      const p = this.clientToCell(e.clientX, e.clientY);
      // escalier relié : on passe à l'autre niveau, sur l'escalier d'arrivée
      const stair = stairAt(currentLevel(s), p, getAsset, s.viewMode);
      const dest = stair && stairDestination(s.doc, stair);
      if (dest) {
        e.preventDefault();
        this.goToLevel(dest.levelIndex, dest.position, dest.objectId);
        return;
      }
      const hit = linkAt(currentLevel(s), p, getAsset, s.viewMode);
      if (!hit) return;
      e.preventDefault();
      s.cancelGesture();
      followLink(hit.link.mapId);
    });
    on(canvas, 'pointerleave', () => {
      this.onCursor?.(null);
    });
    on(
      canvas,
      'wheel',
      (e) => {
        e.preventDefault();
        const r = canvas.getBoundingClientRect();
        if (e.ctrlKey || !e.shiftKey) this.zoomBy(Math.exp(-e.deltaY * 0.0015), { x: e.clientX - r.left, y: e.clientY - r.top });
        else {
          this.pan = { x: this.pan.x - e.deltaY, y: this.pan.y };
          this.dirty = true;
        }
      },
      { passive: false },
    );
    on(window, 'keydown', (e) => {
      if (e.key === ' ' && !isTyping(e)) {
        this.spaceDown = true;
        canvas.style.cursor = 'grab';
        e.preventDefault();
      }
    });
    on(window, 'keyup', (e) => {
      if (e.key === ' ') {
        this.spaceDown = false;
        this.updateCursor();
      }
    });

    // glisser-déposer depuis la bibliothèque
    on(canvas, 'dragover', (e) => {
      if (e.dataTransfer?.types.includes('application/x-carte-asset')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }
    });
    on(canvas, 'drop', (e) => {
      const id = e.dataTransfer?.getData('application/x-carte-asset');
      if (!id) return;
      e.preventDefault();
      const p = this.clientToCell(e.clientX, e.clientY);
      const placed = placeObjectAt(id, p, e.shiftKey);
      if (placed) {
        useEditor.getState().set({ tool: 'select', placingAssetId: id });
        useEditor.getState().select([{ kind: 'object', id: placed }]);
      }
      canvas.focus();
    });
  }

  /** Gestion clavier de l'outil actif (appelée par l'interface) */
  handleKey(e: KeyboardEvent): boolean {
    const handled = this.activeTool?.key?.(e) ?? false;
    if (handled) this.dirty = true;
    return handled;
  }

  updateCursor() {
    const t = this.activeTool;
    this.app.canvas.style.cursor = this.spaceDown ? 'grab' : t ? t.cursor : 'grab';
    this.dirty = true;
  }
}

export function isTyping(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
}
