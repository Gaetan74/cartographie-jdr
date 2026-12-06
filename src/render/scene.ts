import { ambianceCanvas, fogCanvas, glowCanvas } from './ambiance';
import { BlurFilter, Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { cutWall, hexOrientation, openingGeometry, type WallPiece } from '../model/geometry';
import { hexGridSegments } from '../model/hex';
import type { AssetDef, Layer, Level, MapDoc, Roof, Vec2, Wall, WallStyle } from '../model/types';
import { roofRaster } from './roofDecor';
import { roofsShown, underRoof } from '../model/roofs';
import { assetTexture, cachedAssetTexture } from './assetTextures';
import { drawWallDecor } from './wallDecor';
import { drawCliff } from './cliffDecor';
import { PATH_ORDER, bridgeSpots, drawBridge, drawPath } from './pathDecor';
import { buildLabel, labelFontsReady } from './labelDecor';
import { drawTerrainRegion, terrainDiff, type CellRect } from './terrainCompose';
import { buildDecor } from './mapDecor';
import { collectLights, layerShown } from '../model/lights';
import { objectShown, trapKind, trapsShown } from '../model/traps';
import { colorNumber, lightmapCanvas } from './lighting';

/** Unités du monde Pixi par case */
export const CELL = 100;
/** Côté d'une tuile de terrain, en cases */
const TERRAIN_TILE = 4;

const INK = 0x2b2620;

/** Change quand le type ou l'orientation de la grille change */
const gridKey = (doc: MapDoc) => (doc.grid.type === 'hex' ? `hex-${hexOrientation(doc.grid)}` : 'square');
const SHADOW = 0x3b2a63;

const WALL_FILL: Record<WallStyle, number> = { stone: 0x4e4954, wood: 0x6b4527, cave: 0x443e39 };

export interface SceneOptions {
  mode: 'gm' | 'player';
  showGrid: boolean;
  /** Épaisseur des lignes de grille, en unités du monde */
  gridWidth: number;
  /** Repères d'édition (icônes des lumières) */
  editorMarkers: boolean;
  /** Pixels par case du terrain composé */
  terrainPpc: number;
  getAsset: (id: string) => AssetDef | undefined;
  /** Lavis froid, vignettage et grain de papier sur toute la carte */
  ambiance: boolean;
  /**
   * Notes MJ : repère et titre (éditeur), repère numéroté seul (export du
   * plan du MJ) ou rien. En vue joueur, seules les notes « visibles des
   * joueurs » apparaissent. Défaut : full.
   */
  notes?: 'full' | 'markers' | 'none';
  /**
   * Aperçu de nuit : la carte s'assombrit selon la lumière ambiante du
   * niveau, et seules les lumières l'éclairent. Défaut : non.
   */
  night?: boolean;
  /** Toits affichés (bouton « Toits » de l'éditeur, export « avec les toits »). Défaut : oui */
  roofs?: boolean;
  /** Pixels par case des images de toit. Défaut : terrainPpc */
  roofPpc?: number;
}

interface LayerNode {
  container: Container;
  shadow?: Graphics;
  ao?: Graphics;
  cliffShadow?: Graphics;
  cliffs?: Graphics;
  paths?: Graphics;
  labels?: Container;
  walls?: Graphics;
  openings?: Graphics;
  objects?: Map<string, Sprite>;
  roofs?: Map<string, { roof: Roof; ppc: number; sprite: Sprite }>;
}

let glowTexture: Texture | null = null;
function getGlowTexture(): Texture {
  if (!glowTexture) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    glowTexture = Texture.from(c);
  }
  return glowTexture;
}

const same = (a: Vec2, b: Vec2) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6;

interface Run {
  points: Vec2[];
  closed: boolean;
}

/** Regroupe les morceaux contigus d'un mur en tracés continus (angles nets) */
export function wallRuns(wall: Wall, pieces: WallPiece[]): Run[] {
  const runs: Run[] = [];
  for (const p of pieces) {
    const last = runs[runs.length - 1];
    if (last && same(last.points[last.points.length - 1], p.a)) last.points.push(p.b);
    else runs.push({ points: [p.a, p.b], closed: false });
  }
  if (wall.closed && runs.length > 1) {
    const first = runs[0];
    const last = runs[runs.length - 1];
    if (same(last.points[last.points.length - 1], first.points[0])) {
      runs[0] = { points: [...last.points, ...first.points.slice(1)], closed: false };
      runs.pop();
    }
  } else if (wall.closed && runs.length === 1) {
    const r = runs[0];
    if (same(r.points[0], r.points[r.points.length - 1])) {
      r.points.pop();
      r.closed = true;
    }
  }
  return runs;
}

/**
 * Rendu d'un niveau dans un conteneur Pixi. Utilisé par l'éditeur (mises à
 * jour incrémentales) et par l'export (rendu unique).
 */
export class MapScene {
  readonly root = new Container();
  /** Terrain découpé en tuiles : un coup de pinceau ne redessine que les tuiles touchées */
  private terrainRoot = new Container({ label: 'terrain' });
  private terrainTiles = new Map<string, { canvas: HTMLCanvasElement; sprite: Sprite; rect: CellRect }>();
  private terrainPpc = 0;
  private grid = new Graphics();
  private ambiance: Container | null = null;
  private decor: Container | null = null;
  private echo = false;
  private nodes = new Map<string, LayerNode>();
  /** Repères des notes, au-dessus de tout le reste */
  private notesRoot = new Container({ label: 'notes' });
  /** Zones des pièges et repères des objets cachés */
  private trapsRoot = new Container({ label: 'pièges' });
  /** Halos des lumières (posées et objets lumineux) et voile de nuit */
  private lightsRoot = new Container({ label: 'lumières' });
  private last: Partial<{
    terrain: unknown; walls: unknown; roofs: unknown; traps: unknown; showRoofs: boolean; roofPpc: number; cliffs: unknown; paths: unknown; labels: unknown; openings: unknown; objects: unknown; lights: unknown; notes: unknown;
    layers: unknown; decor: unknown; mode: string; night: boolean; ambient: number; notesMode: string; w: number; h: number; showGrid: boolean; gridWidth: number; gridKey: string; markers: boolean; ambiance: boolean;
  }> = {};
  private destroyed = false;
  /** Posé juste au-dessus du terrain (aperçu du niveau du dessous) */
  private underlay: Container | null = null;
  /** Appelé quand une texture d'asset finit de charger */
  onAsyncChange: (() => void) | null = null;

  constructor(private readonly withTerrain = true) {
    this.root.sortableChildren = false;
    // les textes sont redessinés quand leur police finit de charger
    labelFontsReady.then(() => {
      if (this.destroyed) return;
      this.last.labels = undefined;
      this.last.decor = undefined;
      this.onAsyncChange?.();
    });
  }

  update(doc: MapDoc, level: Level, opts: SceneOptions) {
    const L = this.last;
    const sizeChanged = L.w !== doc.width || L.h !== doc.height;
    const modeChanged = L.mode !== opts.mode;
    if (L.layers !== level.layers || modeChanged) this.syncLayers(level.layers, opts.mode);

    const echo = !!doc.decor?.coastEcho;
    const echoChanged = echo !== this.echo;
    this.echo = echo;
    if (this.withTerrain && (L.terrain !== level.terrain || sizeChanged || echoChanged))
      this.drawTerrain(doc, level, opts.terrainPpc, sizeChanged || echoChanged ? undefined : (L.terrain as Level['terrain'] | undefined), echoChanged);
    if (L.walls !== level.walls || L.openings !== level.openings || modeChanged || L.layers !== level.layers)
      this.drawWalls(level, opts.mode);
    if (L.paths !== level.paths || L.layers !== level.layers) this.drawPaths(level);
    if (L.cliffs !== level.cliffs || L.layers !== level.layers) this.drawCliffs(level);
    if (L.labels !== level.labels || L.layers !== level.layers) this.drawLabels(level);
    if (L.objects !== level.objects || L.layers !== level.layers || modeChanged || L.markers !== opts.editorMarkers) this.syncObjects(level, opts);
    if (L.traps !== level.traps || L.objects !== level.objects || L.layers !== level.layers || modeChanged || L.markers !== opts.editorMarkers)
      this.drawTraps(level, opts);
    const showRoofs = opts.roofs !== false;
    const roofPpc = opts.roofPpc ?? opts.terrainPpc;
    if (L.roofs !== level.roofs || L.layers !== level.layers || L.roofPpc !== roofPpc) this.syncRoofs(level, roofPpc);
    if (L.layers !== level.layers || modeChanged || L.showRoofs !== showRoofs) {
      for (const layer of level.layers) {
        if (layer.kind !== 'roofs') continue;
        const node = this.node(layer.id);
        if (node) node.container.visible = showRoofs && layer.visible && (opts.mode === 'gm' || layer.playerVisible);
      }
    }
    const night = !!opts.night;
    if (
      L.lights !== level.lights || L.objects !== level.objects || L.layers !== level.layers || L.markers !== opts.editorMarkers ||
      L.roofs !== level.roofs || L.showRoofs !== showRoofs ||
      modeChanged || sizeChanged || L.night !== night || L.ambient !== level.ambientLight
    )
      this.drawLights(doc, level, opts);
    if (L.notes !== level.notes || L.layers !== level.layers || modeChanged || L.notesMode !== (opts.notes ?? 'full')) this.drawNotes(level, opts.mode, opts.notes ?? 'full');
    if (sizeChanged || L.showGrid !== opts.showGrid || L.gridWidth !== opts.gridWidth || L.gridKey !== gridKey(doc)) this.drawGrid(doc, opts);
    if (sizeChanged || L.ambiance !== opts.ambiance) this.drawAmbiance(doc, opts.ambiance);
    if (sizeChanged || L.decor !== doc.decor || (doc.decor?.legend && L.objects !== level.objects) || L.layers !== level.layers) this.drawDecor(doc, level, opts);

    Object.assign(L, {
      terrain: level.terrain, walls: level.walls, roofs: level.roofs, traps: level.traps, showRoofs, roofPpc, cliffs: level.cliffs, paths: level.paths, labels: level.labels, openings: level.openings, objects: level.objects,
      lights: level.lights, notes: level.notes, layers: level.layers, decor: doc.decor, mode: opts.mode, notesMode: opts.notes ?? 'full',
      w: doc.width, h: doc.height, showGrid: opts.showGrid, gridWidth: opts.gridWidth, gridKey: gridKey(doc), markers: opts.editorMarkers,
      ambiance: opts.ambiance, night, ambient: level.ambientLight,
    });
  }

  /**
   * Calque glissé juste au-dessus du terrain, sous les murs et les objets
   * du niveau : l'éditeur y montre le niveau du dessous en transparence.
   */
  setUnderlay(c: Container | null) {
    if (this.underlay === c) return;
    if (this.underlay?.parent) this.underlay.parent.removeChild(this.underlay);
    this.underlay = c;
    // replacé au prochain update, avec les calques
    this.last.layers = undefined;
  }

  /** Force un rendu complet au prochain update (changement de niveau…) */
  invalidate() {
    this.last = {};
  }

  private syncLayers(layers: Layer[], mode: 'gm' | 'player') {
    const keep = new Set(layers.map((l) => l.id));
    for (const [id, node] of this.nodes) {
      if (!keep.has(id)) {
        // le terrain survit au changement de carte : on le détache avant de détruire le calque
        if (this.terrainRoot.parent === node.container) node.container.removeChild(this.terrainRoot);
        node.container.destroy({ children: true });
        this.nodes.delete(id);
      }
    }
    this.root.removeChildren();
    for (const layer of layers) {
      let node = this.nodes.get(layer.id);
      if (!node) {
        node = { container: new Container({ label: layer.name }) };
        this.nodes.set(layer.id, node);
      }
      node.container.visible = layer.visible && (mode === 'gm' || layer.playerVisible);
      if (layer.kind === 'terrain' && this.withTerrain && this.terrainRoot.parent !== node.container) {
        node.container.addChildAt(this.terrainRoot, 0);
      }
      this.root.addChild(node.container);
      if (layer.kind === 'terrain' && this.underlay) this.root.addChild(this.underlay);
    }
    // le voile de nuit passe aussi sur l'ambiance (lavis, brume)
    if (this.ambiance) this.root.addChild(this.ambiance);
    this.root.addChild(this.lightsRoot);
    if (this.decor) this.root.addChild(this.decor);
    this.root.addChild(this.trapsRoot);
    this.root.addChild(this.grid);
    this.root.addChild(this.notesRoot);
  }

  private node(layerId: string): LayerNode | undefined {
    return this.nodes.get(layerId);
  }

  private drawTerrain(doc: MapDoc, level: Level, wantedPpc: number, prev?: Level['terrain'], force = false) {
    // limite la mémoire graphique sur les grandes cartes (≈ 4096 px de côté)
    const ppc = Math.max(4, Math.min(wantedPpc, Math.floor(4096 / Math.max(doc.width, doc.height))));
    const topts = { echo: this.echo };
    let diff = this.terrainTiles.size && ppc === this.terrainPpc && !force ? terrainDiff(prev, level.terrain) : 'all';
    if (diff === null) return;
    if (diff === 'all') {
      this.clearTerrainTiles();
      this.terrainPpc = ppc;
      diff = { x0: 0, y0: 0, x1: doc.width, y1: doc.height };
    }
    const T = TERRAIN_TILE;
    // une case de marge : le lissage des bords déborde sur les tuiles voisines
    const tx0 = Math.max(0, Math.floor((diff.x0 - 1) / T));
    const ty0 = Math.max(0, Math.floor((diff.y0 - 1) / T));
    const tx1 = Math.min(Math.ceil(doc.width / T), Math.ceil((diff.x1 + 1) / T));
    const ty1 = Math.min(Math.ceil(doc.height / T), Math.ceil((diff.y1 + 1) / T));
    for (let ty = ty0; ty < ty1; ty++) {
      for (let tx = tx0; tx < tx1; tx++) {
        const key = `${tx},${ty}`;
        let tile = this.terrainTiles.get(key);
        if (!tile) {
          const rect = { x0: tx * T, y0: ty * T, x1: Math.min(doc.width, (tx + 1) * T), y1: Math.min(doc.height, (ty + 1) * T) };
          const c = document.createElement('canvas');
          c.width = (rect.x1 - rect.x0) * ppc;
          c.height = (rect.y1 - rect.y0) * ppc;
          const sprite = new Sprite(Texture.from(c));
          sprite.position.set(rect.x0 * CELL, rect.y0 * CELL);
          sprite.width = (rect.x1 - rect.x0) * CELL;
          sprite.height = (rect.y1 - rect.y0) * CELL;
          tile = { canvas: c, sprite, rect };
          this.terrainTiles.set(key, tile);
          this.terrainRoot.addChild(sprite);
          drawTerrainRegion(c.getContext('2d')!, level.terrain, doc.width, doc.height, ppc, rect, topts);
          sprite.texture.source.update();
          continue;
        }
        drawTerrainRegion(tile.canvas.getContext('2d')!, level.terrain, doc.width, doc.height, ppc, tile.rect, topts);
        tile.sprite.texture.source.update();
      }
    }
  }

  private clearTerrainTiles() {
    for (const t of this.terrainTiles.values()) t.sprite.destroy({ texture: true, textureSource: true });
    this.terrainTiles.clear();
  }

  private drawWalls(level: Level, mode: 'gm' | 'player') {
    for (const layer of level.layers) {
      if (layer.kind !== 'walls') continue;
      const node = this.node(layer.id);
      if (!node) continue;
      if (!node.walls) {
        node.shadow = new Graphics();
        node.shadow.filters = [new BlurFilter({ strength: 6, quality: 3 })];
        node.shadow.alpha = 0.4;
        node.walls = new Graphics();
        node.openings = new Graphics();
        // ombre douce au pied des murs, des deux côtés (sans filtre : identique à tout zoom)
        node.ao = new Graphics();
        node.container.addChild(node.ao, node.shadow, node.walls, node.openings);
      }
      const shadow = node.shadow!;
      const g = node.walls;
      const og = node.openings!;
      shadow.clear();
      node.ao!.clear();
      g.clear();
      og.clear();
      og.removeChildren().forEach((c) => c.destroy());

      const walls = level.walls.filter((w) => w.layerId === layer.id);
      const prepared = walls.map((wall) => {
        // les portes secrètes ne coupent pas le mur : il reste plein
        const pieces = cutWall(wall, level.openings, true);
        const runs = wallRuns(wall, pieces);
        const gaps: Vec2[] = [];
        for (const o of level.openings) {
          if (o.wallId !== wall.id || o.kind === 'secret') continue;
          const geom = openingGeometry(wall, o);
          if (geom) gaps.push(geom.a, geom.b);
        }
        return { wall, runs, gaps };
      });

      const traceRun = (gr: Graphics, run: Run, dx = 0, dy = 0) => {
        gr.moveTo(run.points[0].x * CELL + dx, run.points[0].y * CELL + dy);
        for (let i = 1; i < run.points.length; i++) gr.lineTo(run.points[i].x * CELL + dx, run.points[i].y * CELL + dy);
        if (run.closed) gr.closePath();
      };
      // extrémités libres : un carré bouche l'angle avec les murs voisins
      const caps = (run: Run, gaps: Vec2[]) =>
        run.closed ? [] : [run.points[0], run.points[run.points.length - 1]].filter((p) => !gaps.some((q) => same(p, q)));

      const inkW = 0.05 * CELL;
      // 0. occlusion : bandes concentriques très légères, plus sombres près du mur
      const ao = node.ao!;
      for (let k = 6; k >= 1; k--) {
        for (const { wall, runs } of prepared) {
          const t = wall.thickness * CELL + k * 0.12 * CELL;
          for (const run of runs) {
            traceRun(ao, run);
            ao.stroke({ width: t, color: 0x1e1830, alpha: 0.11, join: 'round', cap: 'round' });
          }
        }
      }
      // 1. ombre portée violette
      for (const { wall, runs, gaps } of prepared) {
        const t = wall.thickness * CELL + inkW * 2;
        for (const run of runs) {
          traceRun(shadow, run, 7, 9);
          shadow.stroke({ width: t, color: SHADOW, join: 'miter', cap: 'butt', miterLimit: 4 });
          for (const p of caps(run, gaps)) shadow.rect(p.x * CELL - t / 2 + 7, p.y * CELL - t / 2 + 9, t, t).fill(SHADOW);
        }
      }
      // 2. encre (tous les murs d'abord : les raccords se fondent)
      for (const { wall, runs, gaps } of prepared) {
        const t = wall.thickness * CELL + inkW * 2;
        for (const run of runs) {
          traceRun(g, run);
          g.stroke({ width: t, color: INK, join: 'miter', cap: 'butt', miterLimit: 4 });
          for (const p of caps(run, gaps)) g.rect(p.x * CELL - t / 2, p.y * CELL - t / 2, t, t).fill(INK);
        }
      }
      // 3. remplissage
      for (const { wall, runs, gaps } of prepared) {
        const t = wall.thickness * CELL;
        for (const run of runs) {
          traceRun(g, run);
          g.stroke({ width: t, color: WALL_FILL[wall.style], join: 'miter', cap: 'butt', miterLimit: 4 });
          for (const p of caps(run, gaps)) g.rect(p.x * CELL - t / 2, p.y * CELL - t / 2, t, t).fill(WALL_FILL[wall.style]);
        }
      }
      // 4. habillage : pierres, planches et poteaux, roche
      for (const { wall, runs, gaps } of prepared) {
        drawWallDecor(g, wall, runs, (p) => !gaps.some((q) => same(p, q)), CELL);
      }
      // 5. ouvertures
      for (const wall of walls) {
        for (const o of level.openings) {
          if (o.wallId !== wall.id) continue;
          const geom = openingGeometry(wall, o);
          if (!geom) continue;
          const len = Math.hypot(geom.b.x - geom.a.x, geom.b.y - geom.a.y) * CELL;
          const t = wall.thickness * CELL;
          const piece = new Graphics();
          piece.position.set(geom.a.x * CELL, geom.a.y * CELL);
          piece.rotation = geom.angle;
          const jamb = (x: number) =>
            piece.rect(x - t * 0.35, -t * 0.6, t * 0.7, t * 1.2).fill(0x5e3d22).stroke({ width: 3, color: INK });
          if (o.kind === 'door') {
            const dt = Math.max(7, t * 0.6);
            const leaf = (w: number, h: number, x: number, y: number) => {
              piece.rect(x, y, w, h).fill(0xa8784a).stroke({ width: 3, color: INK });
              // planches et traverses
              const vertical = h > w;
              const n = Math.max(2, Math.round((vertical ? h : w) / 22));
              for (let i = 1; i < n; i++) {
                if (vertical) piece.moveTo(x + 1.5, y + (h * i) / n).lineTo(x + w - 1.5, y + (h * i) / n);
                else piece.moveTo(x + (w * i) / n, y + 1.5).lineTo(x + (w * i) / n, y + h - 1.5);
              }
              piece.stroke({ width: 1.5, color: 0x6b4626 });
              if (vertical) piece.moveTo(x + w / 2, y + 2).lineTo(x + w / 2, y + h - 2);
              else piece.moveTo(x + 2, y + h / 2).lineTo(x + w - 2, y + h / 2);
              piece.stroke({ width: 1.2, color: 0xd6a774, alpha: 0.6 });
            };
            if (o.state === 'open') {
              leaf(dt, len - 4, 2, -len + 2);
              piece.moveTo(dt, -len).arc(0, 0, len, -Math.PI / 2, 0).stroke({ width: 1.5, color: INK, alpha: 0.35 });
            } else {
              leaf(len, dt, 0, -dt / 2);
              const knobX = len * 0.8;
              piece.circle(knobX, 0, Math.max(2.5, dt * 0.18)).fill(o.state === 'locked' ? 0xe0b040 : 0x3a3530).stroke({ width: 1.5, color: INK });
              if (o.state === 'locked') piece.rect(len * 0.4, -dt / 2 - 2, 5, dt + 4).fill(0x55504a).stroke({ width: 1.5, color: INK });
            }
            jamb(0);
            jamb(len);
          } else if (o.kind === 'window') {
            const wt = Math.max(6, t * 0.45);
            piece.rect(0, -wt / 2, len, wt).fill(0xa9d3e6).stroke({ width: 3, color: INK });
            piece.moveTo(len * 0.12, -wt * 0.15).lineTo(len * 0.45, -wt * 0.15).stroke({ width: 2, color: 0xf2fbff, alpha: 0.9 });
            piece.moveTo(len / 2, -wt / 2).lineTo(len / 2, wt / 2).stroke({ width: 2.5, color: 0x5e3d22 });
            // rebords de pierre de chaque côté
            piece.rect(-2, -t * 0.55, 6, t * 1.1).fill(0x8a8490).stroke({ width: 2, color: INK });
            piece.rect(len - 4, -t * 0.55, 6, t * 1.1).fill(0x8a8490).stroke({ width: 2, color: INK });
          } else if (o.kind === 'secret' && mode === 'gm') {
            const st = t + 10;
            dashedRect(piece, 0, -st / 2, len, st, 0xe0a458);
            const label = new Text({ text: 'S', style: { fontFamily: 'Inter, sans-serif', fontSize: 22, fontWeight: '700', fill: 0xe0a458 } });
            label.anchor.set(0.5);
            label.position.set(len / 2, -st / 2 - 14);
            label.rotation = -geom.angle;
            piece.addChild(label);
          }
          og.addChild(piece);
        }
      }
    }
  }

  private syncObjects(level: Level, opts: SceneOptions) {
    const live = new Set<string>();
    for (const obj of level.objects) {
      live.add(obj.id);
      const node = this.node(obj.layerId);
      if (!node) continue;
      node.objects ??= new Map();
      let sprite = node.objects.get(obj.id);
      if (!sprite) {
        // l'objet a peut-être changé de calque
        for (const n of this.nodes.values()) {
          const s = n.objects?.get(obj.id);
          if (s) {
            n.objects!.delete(obj.id);
            sprite = s;
          }
        }
        sprite ??= new Sprite();
        sprite.anchor.set(0.5);
        node.objects.set(obj.id, sprite);
        node.container.addChild(sprite);
      }
      const asset = opts.getAsset(obj.assetId);
      const fw = asset?.footprint.w ?? 1;
      const fh = asset?.footprint.h ?? 1;
      let tex = cachedAssetTexture(obj.assetId);
      if (!tex && asset) {
        assetTexture(asset)
          .then(() => {
            if (this.destroyed) return;
            this.last.objects = undefined;
            this.onAsyncChange?.();
          })
          .catch(() => {});
      }
      tex ??= Texture.WHITE;
      sprite.texture = tex;
      sprite.tint = tex === Texture.WHITE ? 0xcc4444 : 0xffffff;
      // objet caché : invisible des joueurs, en transparence pour le MJ dans l'éditeur
      sprite.visible = objectShown(obj, opts.mode);
      sprite.alpha = tex === Texture.WHITE ? 0.4 : obj.hidden && opts.editorMarkers ? 0.6 : 1;
      sprite.position.set(obj.position.x * CELL, obj.position.y * CELL);
      sprite.rotation = (obj.rotation * Math.PI) / 180;
      const sx = ((fw * CELL) / tex.width) * obj.scale;
      const sy = ((fh * CELL) / tex.height) * obj.scale;
      sprite.scale.set(obj.mirror ? -sx : sx, sy);
    }
    // ordre d'empilement = ordre du tableau ; suppression des disparus
    for (const [layerId, node] of this.nodes) {
      if (!node.objects) continue;
      for (const [id, sprite] of node.objects) {
        if (!live.has(id)) {
          sprite.destroy();
          node.objects.delete(id);
        }
      }
      const ordered = level.objects.filter((o) => o.layerId === layerId).map((o) => node.objects!.get(o.id)!).filter(Boolean);
      const base = node.container.children.length - ordered.length;
      ordered.forEach((s, i) => node.container.setChildIndex(s, Math.max(0, base + i)));
    }
  }

  /** Un sprite par toit ; l'image n'est repeinte que si le toit change */
  private syncRoofs(level: Level, ppc: number) {
    const live = new Set<string>();
    const roofs = level.roofs ?? [];
    for (const roof of roofs) {
      const node = this.node(roof.layerId);
      if (!node) continue;
      live.add(roof.id);
      node.roofs ??= new Map();
      let entry = node.roofs.get(roof.id);
      if (!entry) {
        for (const n of this.nodes.values()) {
          const e = n.roofs?.get(roof.id);
          if (e) {
            n.roofs!.delete(roof.id);
            entry = e;
          }
        }
        if (entry) node.roofs.set(roof.id, entry);
      }
      if (entry && entry.roof === roof && entry.ppc === ppc) {
        if (entry.sprite.parent !== node.container) node.container.addChild(entry.sprite);
        continue;
      }
      const r = roofRaster(roof, ppc);
      // pas de cache Pixi : la même image peut revenir après un « annuler »
      const tex = Texture.from(r.canvas, true);
      if (entry) entry.sprite.texture.destroy(true);
      const sprite = entry?.sprite ?? new Sprite();
      sprite.texture = tex;
      sprite.position.set(r.x * CELL, r.y * CELL);
      sprite.width = r.w * CELL;
      sprite.height = r.h * CELL;
      node.roofs.set(roof.id, { roof, ppc, sprite });
      if (sprite.parent !== node.container) node.container.addChild(sprite);
    }
    for (const node of this.nodes.values()) {
      if (!node.roofs) continue;
      for (const [id, e] of node.roofs) {
        if (!live.has(id)) {
          e.sprite.destroy({ texture: true, textureSource: true });
          node.roofs.delete(id);
        }
      }
      // ordre d'empilement = ordre du tableau
      roofs.forEach((r) => {
        const e = node.roofs!.get(r.id);
        if (e) node.container.addChild(e.sprite);
      });
    }
  }

  private drawLights(doc: MapDoc, level: Level, opts: SceneOptions) {
    const root = this.lightsRoot;
    root.removeChildren().forEach((c) => c.destroy({ children: true, texture: c.label === 'nuit', textureSource: c.label === 'nuit' }));
    // sous un toit affiché, une lumière ne se voit pas (ni halo ni éclairage de nuit)
    const covering = opts.roofs !== false ? roofsShown(level, opts.mode) : [];
    const spots = collectLights(level, opts.getAsset, (id) => layerShown(level.layers, id, opts.mode), opts.mode).filter((l) => !underRoof(covering, l.position));
    const night = !!opts.night && level.ambientLight < 0.999;
    if (night) {
      // voile de nuit : la carte de lumière, en mode produit
      const veil = new Sprite(Texture.from(lightmapCanvas(doc.width, doc.height, level.ambientLight, spots)));
      veil.label = 'nuit';
      veil.blendMode = 'multiply';
      veil.width = doc.width * CELL;
      veil.height = doc.height * CELL;
      root.addChild(veil);
    }
    for (const l of spots) {
      const glow = new Sprite(getGlowTexture());
      glow.anchor.set(0.5);
      glow.position.set(l.position.x * CELL, l.position.y * CELL);
      // de jour, un objet lumineux garde un halo discret autour de la flamme
      // de nuit, la carte de lumière éclaire déjà : juste un cœur chaud autour de la flamme
      const r = night ? Math.max(0.5, l.bright * 0.6) : l.auto ? Math.max(0.6, l.bright) : l.dim;
      glow.width = glow.height = r * 2 * CELL;
      glow.tint = colorNumber(l.color);
      const k = Math.max(0, Math.min(1, l.intensity));
      glow.alpha = k * (night ? 0.3 : l.auto ? 0.4 : 0.55);
      glow.blendMode = 'add';
      root.addChild(glow);
    }
    if (opts.editorMarkers) {
      for (const light of level.lights) {
        if (!layerShown(level.layers, light.layerId, opts.mode)) continue;
        const m = new Graphics();
        m.position.set(light.position.x * CELL, light.position.y * CELL);
        m.circle(0, 0, 13).fill(0xf6c453).stroke({ width: 3, color: INK });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          m.moveTo(Math.cos(a) * 17, Math.sin(a) * 17).lineTo(Math.cos(a) * 24, Math.sin(a) * 24);
        }
        m.stroke({ width: 3, color: INK });
        root.addChild(m);
      }
    }
  }

  /**
   * Pièges (zones hachurées) et repères des objets cachés. Vue joueur :
   * seulement les pièges découverts, sans les objets cachés.
   */
  private drawTraps(level: Level, opts: SceneOptions) {
    const root = this.trapsRoot;
    root.removeChildren().forEach((c) => c.destroy({ children: true }));
    for (const t of trapsShown(level, opts.mode)) {
      const c = new Container({ label: `piège:${t.id}` });
      c.position.set(t.x * CELL, t.y * CELL);
      const w = t.w * CELL;
      const h = t.h * CELL;
      const color = t.revealed ? 0xc98a1b : 0xb3261e;
      const g = new Graphics();
      g.rect(0, 0, w, h).fill({ color, alpha: 0.16 });
      // hachures à 45°
      const step = 22;
      for (let d = step; d < w + h; d += step) {
        const x0 = Math.max(0, d - h);
        const y0 = Math.min(d, h);
        const x1 = Math.min(d, w);
        const y1 = Math.max(0, d - w);
        g.moveTo(x0, y0).lineTo(x1, y1);
      }
      g.stroke({ width: 2.5, color, alpha: 0.45 });
      dashedRect(g, 0, 0, w, h, color);
      // médaillon au centre : triangle d'alerte et signe du type de piège
      const r = Math.min(30, Math.min(w, h) * 0.32);
      const cx = w / 2;
      const cy = h / 2;
      g.poly([cx, cy - r * 1.1, cx + r, cy + r * 0.75, cx - r, cy + r * 0.75], true).fill(color).stroke({ width: 3, color: 0xf6eedc, join: 'round' });
      c.addChild(g);
      const glyph = new Text({ text: trapKind(t.kind).glyph, style: { fontFamily: 'DejaVu Sans, Segoe UI Symbol, sans-serif', fontSize: Math.round(r * 0.95), fontWeight: 'bold', fill: 0xffffff } });
      glyph.anchor.set(0.5);
      glyph.position.set(cx, cy + r * 0.18);
      c.addChild(glyph);
      if (opts.mode === 'gm' && (opts.notes ?? 'full') !== 'none') {
        const name = t.name.trim() || trapKind(t.kind).label;
        const label = new Text({
          text: name.length > 32 ? name.slice(0, 30) + '…' : name,
          style: { fontFamily: 'Inter, sans-serif', fontSize: 20, fontWeight: '600', fill: 0xffffff },
        });
        label.anchor.set(0.5, 0);
        label.position.set(cx, h + 6);
        const bg = new Graphics();
        bg.roundRect(cx - label.width / 2 - 8, h + 2, label.width + 16, label.height + 8, 6).fill({ color, alpha: 0.9 });
        c.addChild(bg, label);
      }
      root.addChild(c);
    }
    if (opts.mode !== 'gm') return;
    // objets cachés : contour pointillé violet et œil barré
    const marks = new Graphics();
    for (const o of level.objects) {
      if (!o.hidden || !layerShown(level.layers, o.layerId, 'gm')) continue;
      const a = opts.getAsset(o.assetId);
      const ow = (a?.footprint.w ?? 1) * o.scale * CELL;
      const oh = (a?.footprint.h ?? 1) * o.scale * CELL;
      const box = new Graphics();
      box.position.set(o.position.x * CELL, o.position.y * CELL);
      box.rotation = (o.rotation * Math.PI) / 180;
      dashedRect(box, -ow / 2 - 4, -oh / 2 - 4, ow + 8, oh + 8, 0x7a4fc9);
      root.addChild(box);
      const bx = o.position.x * CELL + ow * 0.42;
      const by = o.position.y * CELL - oh * 0.42;
      marks.circle(bx, by, 15).fill(0x7a4fc9).stroke({ width: 3, color: 0xf6eedc });
      marks.ellipse(bx, by, 9, 5.5).stroke({ width: 2.2, color: 0xffffff });
      marks.circle(bx, by, 2.4).fill(0xffffff);
      marks.moveTo(bx - 9, by + 8).lineTo(bx + 9, by - 8).stroke({ width: 2.6, color: 0xffffff });
    }
    root.addChild(marks);
  }

  private drawNotes(level: Level, mode: 'gm' | 'player', how: 'full' | 'markers' | 'none') {
    this.notesRoot.removeChildren().forEach((c) => c.destroy({ children: true }));
    if (how === 'none') return;
    for (const note of level.notes) {
      // en vue joueur, c'est la note qui décide (le calque Notes MJ est caché aux joueurs)
      const layer = level.layers.find((l) => l.id === note.layerId);
      if (!layer?.visible) continue;
      if (mode === 'player' && !note.playerVisible) continue;
      const pin = new Container({ label: `note:${note.id}` });
      pin.position.set(note.position.x * CELL, note.position.y * CELL);
      const g = new Graphics();
      const seal = note.playerVisible ? 0x2f6b3a : 0x8a2a1a;
      if (note.number !== undefined) {
        g.circle(0, 3, 31).fill({ color: 0x000000, alpha: 0.35 });
        g.circle(0, 0, 30).fill(seal).stroke({ width: 4, color: 0xf6eedc });
        g.circle(0, 0, 23).stroke({ width: 2, color: 0xf6eedc, alpha: 0.55 });
        pin.addChild(g);
        const num = new Text({
          text: String(note.number),
          style: { fontFamily: 'Georgia, serif', fontWeight: 'bold', fontSize: note.number >= 100 ? 24 : 32, fill: 0xffffff },
        });
        num.anchor.set(0.5);
        num.position.set(0, 1);
        pin.addChild(num);
      } else {
        g.circle(0, 0, 20).fill(seal).stroke({ width: 4, color: 0xf6eedc });
        g.circle(0, 0, 6).fill(0xf6eedc);
        pin.addChild(g);
      }
      if (how === 'full') {
        const title = note.title.trim() || 'Note';
        const label = new Text({
          text: title.length > 48 ? title.slice(0, 45) + '…' : title,
          style: { fontFamily: 'Inter, sans-serif', fontSize: 26, fill: 0xf3e9d8, wordWrap: true, wordWrapWidth: 380 },
        });
        const bg = new Graphics();
        bg.roundRect(36, -label.height / 2 - 6, label.width + 22, label.height + 12, 7).fill({ color: 0x1e2128, alpha: 0.88 });
        label.position.set(47, -label.height / 2);
        pin.addChild(bg, label);
      }
      this.notesRoot.addChild(pin);
    }
  }

  private drawCliffs(level: Level) {
    for (const layer of level.layers) {
      const node = this.node(layer.id);
      if (!node) continue;
      const cliffs = level.cliffs.filter((c) => c.layerId === layer.id);
      if (!node.cliffs) {
        if (!cliffs.length) continue;
        node.cliffShadow = new Graphics();
        node.cliffShadow.filters = [new BlurFilter({ strength: 10, quality: 3 })];
        node.cliffs = new Graphics();
        // sous les objets du calque, mais au-dessus du terrain
        const at = this.terrainRoot.parent === node.container ? 1 : 0;
        node.container.addChildAt(node.cliffShadow, at);
        node.container.addChildAt(node.cliffs, at + 1);
      }
      node.cliffShadow!.clear();
      node.cliffs.clear();
      for (const c of cliffs) drawCliff(node.cliffs, node.cliffShadow!, c, CELL);
    }
  }

  private drawPaths(level: Level) {
    for (const layer of level.layers) {
      const node = this.node(layer.id);
      if (!node) continue;
      const paths = level.paths.filter((p) => p.layerId === layer.id);
      if (!node.paths) {
        if (!paths.length) continue;
        node.paths = new Graphics();
        // juste au-dessus du terrain, sous les falaises et les objets
        const at = this.terrainRoot.parent === node.container ? 1 : 0;
        node.container.addChildAt(node.paths, at);
      }
      node.paths.clear();
      // routes d'abord, puis les rivières par-dessus, puis un pont à chaque croisement
      const sorted = [...paths].sort((a, b) => (PATH_ORDER[a.kind] ?? 0) - (PATH_ORDER[b.kind] ?? 0));
      let bridged = false;
      for (const p of sorted) {
        if (!bridged && PATH_ORDER[p.kind] > PATH_ORDER.river) {
          for (const b of bridgeSpots(paths)) drawBridge(node.paths, b, CELL);
          bridged = true;
        }
        drawPath(node.paths, p, CELL);
      }
      if (!bridged) for (const b of bridgeSpots(paths)) drawBridge(node.paths, b, CELL);
    }
  }

  private drawLabels(level: Level) {
    for (const node of this.nodes.values()) node.labels?.removeChildren().forEach((c) => c.destroy({ children: true }));
    for (const label of level.labels) {
      const node = this.node(label.layerId);
      if (!node) continue;
      if (!node.labels) {
        node.labels = new Container({ label: 'labels' });
        node.container.addChild(node.labels);
      }
      node.labels.addChild(buildLabel(label, CELL));
    }
  }

  private drawAmbiance(doc: MapDoc, on: boolean) {
    if (this.ambiance) {
      this.ambiance.destroy({ children: true }); // les textures restent en cache (une par taille de carte)
      this.ambiance = null;
    }
    if (!on) return;
    const box = new Container({ label: 'ambiance' });
    const layer = (c: HTMLCanvasElement, blend: 'multiply' | 'screen' | 'normal') => {
      const sp = new Sprite(Texture.from(c));
      sp.blendMode = blend;
      sp.width = doc.width * CELL;
      sp.height = doc.height * CELL;
      box.addChild(sp);
    };
    layer(glowCanvas(doc.width, doc.height), 'screen');
    layer(ambianceCanvas(doc.width, doc.height), 'multiply');
    layer(fogCanvas(doc.width, doc.height), 'normal');
    const sprite = box;
    this.ambiance = sprite;
    if (this.lightsRoot.parent === this.root) this.root.addChildAt(sprite, this.root.getChildIndex(this.lightsRoot));
    else if (this.grid.parent === this.root) this.root.addChildAt(sprite, this.root.getChildIndex(this.grid));
    else this.root.addChild(sprite);
  }

  private drawDecor(doc: MapDoc, level: Level, opts: SceneOptions) {
    if (this.decor) {
      this.decor.destroy({ children: true });
      this.decor = null;
    }
    const d = doc.decor;
    if (!d || (d.frame === 'none' && d.aging <= 0.01 && !d.scaleBar && !d.legend)) return;
    let pending = false;
    const texture = (a: AssetDef) => {
      const t = cachedAssetTexture(a.id);
      if (t) return t;
      if (!pending) {
        pending = true;
        assetTexture(a)
          .then(() => {
            if (this.destroyed) return;
            this.last.decor = undefined;
            this.onAsyncChange?.();
          })
          .catch(() => {});
      }
      return null;
    };
    this.decor = buildDecor(doc, level, d, CELL, opts.getAsset, texture);
    if (this.grid.parent === this.root) this.root.addChildAt(this.decor, this.root.getChildIndex(this.grid));
    else this.root.addChild(this.decor);
  }

  private drawGrid(doc: MapDoc, opts: SceneOptions) {
    const g = this.grid;
    g.clear();
    if (!opts.showGrid) return;
    if (doc.grid.type === 'hex') {
      for (const [a, b] of hexGridSegments(hexOrientation(doc.grid), doc.width, doc.height)) g.moveTo(a.x * CELL, a.y * CELL).lineTo(b.x * CELL, b.y * CELL);
      g.stroke({ width: opts.gridWidth, color: 0x1a1612, alpha: 0.32, cap: 'round' });
      return;
    }
    for (let x = 0; x <= doc.width; x++) g.moveTo(x * CELL, 0).lineTo(x * CELL, doc.height * CELL);
    for (let y = 0; y <= doc.height; y++) g.moveTo(0, y * CELL).lineTo(doc.width * CELL, y * CELL);
    g.stroke({ width: opts.gridWidth, color: 0x1a1612, alpha: 0.28 });
  }

  destroy() {
    this.destroyed = true;
    this.clearTerrainTiles();
    this.root.destroy({ children: true });
  }
}

function dashedRect(g: Graphics, x: number, y: number, w: number, h: number, color: number) {
  const dash = 10;
  const gap = 7;
  const edge = (x0: number, y0: number, x1: number, y1: number) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const ux = (x1 - x0) / len;
    const uy = (y1 - y0) / len;
    for (let d = 0; d < len; d += dash + gap) {
      const e = Math.min(len, d + dash);
      g.moveTo(x0 + ux * d, y0 + uy * d).lineTo(x0 + ux * e, y0 + uy * e);
    }
  };
  edge(x, y, x + w, y);
  edge(x + w, y, x + w, y + h);
  edge(x + w, y + h, x, y + h);
  edge(x, y + h, x, y);
  g.stroke({ width: 3, color });
}
