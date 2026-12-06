// Exports pour tables virtuelles : Universal VTT (.dd2vtt, lu par Roll20,
// Foundry et la plupart des VTT) et scène Foundry v12 native.
//
// Les murs, portes, fenêtres et lumières sont déduits de la carte dessinée :
// - murs tracés (moins les ouvertures), selon « bloque la vue / le passage » ;
// - portes, portes secrètes et fenêtres posées sur les murs ;
// - objets qui bloquent la vue (arbres, rochers, colonnes…) : contour fermé ;
// - lumières posées + lumières automatiques des torches, braseros, feux,
//   cheminées, lampadaires… (sauf si une lumière est déjà posée dessus,
//   ou si l'objet est éteint).
// Ce module est pur (pas de DOM) : il est testé tel quel.

import { cutWall, dist, openingGeometry } from '../model/geometry';
import { collectLights, lightPresetFor, type LightAnimation } from '../model/lights';
import type { AssetDef, Layer, Level, MapDoc, OpeningKind, OpeningState, Roof, RoofOcclusion, RoofShape, RoofStyle, Trap, Vec2 } from '../model/types';
import { trapDCs, trapKind } from '../model/traps';
import { roofFrame } from '../model/roofs';

/** Segment bloquant, en cases */
export interface VttWall {
  a: Vec2;
  b: Vec2;
  blocksSight: boolean;
  blocksMovement: boolean;
  /** Fenêtre : bloque le passage, laisse passer la vue et la lumière */
  window?: boolean;
  /** Contour d'un objet (arbre, rocher…) plutôt qu'un mur de pièce */
  object?: boolean;
}

export interface VttDoor {
  a: Vec2;
  b: Vec2;
  center: Vec2;
  /** Radians */
  angle: number;
  kind: Extract<OpeningKind, 'door' | 'secret'>;
  state: OpeningState;
}

export type { LightAnimation };

export interface VttLight {
  position: Vec2;
  /** Rayons en cases */
  bright: number;
  dim: number;
  color: string;
  intensity: number;
  animation: LightAnimation;
  /** Déduite d'un objet (torche, feu…) plutôt que posée à la main */
  auto: boolean;
}

export interface VttData {
  walls: VttWall[];
  doors: VttDoor[];
  lights: VttLight[];
}

export interface CollectOptions {
  /** Vue joueur : les calques « cachés aux joueurs » ne produisent rien */
  mode: 'gm' | 'player';
}

export { lightPresetFor };

/** Contour fermé d'un objet qui bloque la vue (un peu rentré dans l'image) */
export function objectOutline(center: Vec2, w: number, h: number, rotationDeg: number, round: boolean): Vec2[] {
  const rx = (w / 2) * (round ? 0.7 : 0.85);
  const ry = (h / 2) * (round ? 0.7 : 0.85);
  const local: Vec2[] = round
    ? Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        return { x: Math.cos(a) * rx, y: Math.sin(a) * ry };
      })
    : [
        { x: -rx, y: -ry },
        { x: rx, y: -ry },
        { x: rx, y: ry },
        { x: -rx, y: ry },
      ];
  const r = (rotationDeg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return local.map((p) => ({ x: round2(center.x + p.x * c - p.y * s), y: round2(center.y + p.x * s + p.y * c) }));
}

const round2 = (v: number) => Math.round(v * 1000) / 1000;
const rp = (p: Vec2): Vec2 => ({ x: round2(p.x), y: round2(p.y) });

function layerUsable(layers: Layer[], layerId: string, mode: 'gm' | 'player') {
  const l = layers.find((x) => x.id === layerId);
  if (!l || !l.visible) return false;
  return mode === 'gm' || l.playerVisible;
}

/** Déduit murs, portes et lumières d'un niveau */
export function collectVttData(
  level: Level,
  getAsset: (id: string) => AssetDef | undefined,
  opts: CollectOptions = { mode: 'player' },
): VttData {
  const walls: VttWall[] = [];
  const doors: VttDoor[] = [];
  const lights: VttLight[] = [];

  for (const wall of level.walls) {
    if (!layerUsable(level.layers, wall.layerId, opts.mode)) continue;
    if (!wall.blocksSight && !wall.blocksMovement) continue;
    // une porte secrète est une vraie porte (cachée aux joueurs par le VTT)
    for (const piece of cutWall(wall, level.openings)) {
      if (dist(piece.a, piece.b) < 0.01) continue;
      walls.push({ a: rp(piece.a), b: rp(piece.b), blocksSight: wall.blocksSight, blocksMovement: wall.blocksMovement });
    }
    for (const o of level.openings) {
      if (o.wallId !== wall.id) continue;
      const g = openingGeometry(wall, o);
      if (!g || dist(g.a, g.b) < 0.01) continue;
      if (o.kind === 'window') {
        walls.push({ a: rp(g.a), b: rp(g.b), blocksSight: false, blocksMovement: true, window: true });
      } else {
        doors.push({ a: rp(g.a), b: rp(g.b), center: rp(g.center), angle: g.angle, kind: o.kind, state: o.state });
      }
    }
  }

  for (const obj of level.objects) {
    if (!layerUsable(level.layers, obj.layerId, opts.mode)) continue;
    // un objet caché ne doit pas se trahir par son contour
    if (obj.hidden && opts.mode === 'player') continue;
    const asset = getAsset(obj.assetId);
    if (obj.blocksSight && asset) {
      const round = asset.category === 'paysage' || asset.tags.some((t) => ['arbre', 'rocher', 'colonne'].includes(t));
      const pts = objectOutline(obj.position, asset.footprint.w * obj.scale, asset.footprint.h * obj.scale, obj.rotation, round);
      pts.forEach((p, i) => {
        walls.push({ a: p, b: pts[(i + 1) % pts.length], blocksSight: true, blocksMovement: !round, object: true });
      });
    }
  }

  for (const l of collectLights(level, getAsset, (id) => layerUsable(level.layers, id, opts.mode), opts.mode)) {
    const { layerId: _layer, ...rest } = l;
    void _layer;
    lights.push({ ...rest, position: rp(l.position) });
  }

  return { walls, doors, lights };
}

// ---------------------------------------------------------------------------
// Universal VTT (.dd2vtt) — coordonnées en cases, origine en haut à gauche.

/** "#rrggbb" -> "aarrggbb" (format des couleurs du .dd2vtt) */
export function argb(hex: string, alpha = 1): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const rgb = m ? m[1].toLowerCase() : 'ffffff';
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255)
    .toString(16)
    .padStart(2, '0');
  return a + rgb;
}

/** Enchaîne les segments bout à bout en polylignes (fichier plus léger) */
export function chainSegments(segs: { a: Vec2; b: Vec2 }[]): Vec2[][] {
  const lines: Vec2[][] = [];
  const same = (p: Vec2, q: Vec2) => Math.abs(p.x - q.x) < 1e-6 && Math.abs(p.y - q.y) < 1e-6;
  for (const s of segs) {
    const last = lines[lines.length - 1];
    if (last && same(last[last.length - 1], s.a)) last.push(s.b);
    else lines.push([s.a, s.b]);
  }
  return lines;
}

export interface Dd2vttOptions {
  ppc: number;
  /** Image encodée en base64, sans le préfixe data: */
  imageBase64: string;
  ambientLight: number;
}

export function buildDd2vtt(doc: MapDoc, raw: VttData, opts: Dd2vttOptions) {
  // une porte secrète reste un mur pour les joueurs
  const data = withSecretDoorsAsWalls(raw);
  const sight = data.walls.filter((w) => w.blocksSight && !w.window);
  return {
    format: 0.3,
    resolution: {
      map_origin: { x: 0, y: 0 },
      map_size: { x: doc.width, y: doc.height },
      pixels_per_grid: opts.ppc,
    },
    line_of_sight: chainSegments(sight.filter((w) => !w.object)),
    objects_line_of_sight: chainSegments(sight.filter((w) => w.object)),
    // portes (les fenêtres laissent passer la vue : rien à déclarer)
    portals: [
      ...data.doors
        .filter((d) => d.kind === 'door')
        .map((d) => ({
          position: d.center,
          bounds: [d.a, d.b],
          rotation: d.angle,
          closed: d.state !== 'open',
          freestanding: false,
        })),
    ],
    environment: {
      baked_lighting: true,
      ambient_light: argb('#ffffff', Math.max(0, Math.min(1, opts.ambientLight))),
    },
    lights: data.lights.map((l) => ({
      position: l.position,
      range: l.dim,
      intensity: l.intensity,
      color: argb(l.color),
      shadows: true,
    })),
    image: opts.imageBase64,
  };
}

/**
 * Pour le .dd2vtt, une porte secrète doit bloquer la vue comme un mur : on
 * l'ajoute aux murs avant l'export.
 */
export function withSecretDoorsAsWalls(data: VttData): VttData {
  const extra: VttWall[] = data.doors
    .filter((d) => d.kind === 'secret')
    .map((d) => ({ a: d.a, b: d.b, blocksSight: true, blocksMovement: true }));
  return { ...data, walls: [...data.walls, ...extra] };
}

// ---------------------------------------------------------------------------
// Scène Foundry VTT v12 — coordonnées en pixels, padding 0 pour que la carte
// commence en (0,0).

/** CONST.WALL_SENSE_TYPES / WALL_MOVEMENT_TYPES / WALL_DOOR_TYPES / WALL_DOOR_STATES */
export const FOUNDRY = {
  SENSE_NONE: 0,
  SENSE_LIMITED: 10,
  SENSE_NORMAL: 20,
  MOVE_NONE: 0,
  MOVE_NORMAL: 20,
  DOOR_NONE: 0,
  DOOR_DOOR: 1,
  DOOR_SECRET: 2,
  DS_CLOSED: 0,
  DS_OPEN: 1,
  DS_LOCKED: 2,
  GRID_SQUARE: 1,
  /** CONST.OCCLUSION_MODES : tout le toit s'efface quand un jeton est dessous */
  OCCLUSION_FADE: 1,
  /** Le toit s'efface là où le personnage voit (par une porte, une fenêtre) */
  OCCLUSION_VISION: 4,
  /** Hexagones pointe en haut, lignes impaires décalées */
  GRID_HEXODDR: 2,
  /** Hexagones à plat, colonnes impaires décalées */
  GRID_HEXODDQ: 4,
} as const;

/**
 * Type de grille Foundry. Sur une grille hexagonale, `grid.size` est la
 * distance entre deux côtés opposés : exactement nos « pixels par case ».
 */
export function foundryGridType(doc: MapDoc): number {
  if (doc.grid.type !== 'hex') return FOUNDRY.GRID_SQUARE;
  return doc.grid.orientation === 'pointy' ? FOUNDRY.GRID_HEXODDR : FOUNDRY.GRID_HEXODDQ;
}

/** Identifiant de document Foundry : 16 caractères alphanumériques */
export function foundryId(rand: () => number = Math.random): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < 16; i++) s += chars[Math.floor(rand() * chars.length)];
  return s;
}

const UNITS: Record<MapDoc['grid']['unit'], string> = { m: 'm', ft: 'ft', km: 'km', mi: 'mi' };

export interface FoundryOptions {
  ppc: number;
  /** Chemin de l'image dans les données de Foundry, ex. "cartographie-jdr/taverne.webp" */
  imagePath: string;
  ambientLight: number;
  rand?: () => number;
  /** Toits : tuiles en surplomb qui s'effacent quand un jeton entre dessous */
  roofs?: RoofPlacement[];
  /** Pièges : régions visibles du MJ seul */
  traps?: Trap[];
  /** Objets cachés : tuiles cachées aux joueurs, que le MJ peut révéler */
  hiddenTiles?: HiddenTile[];
}

/** Objet caché exporté comme tuile cachée */
export interface HiddenTile {
  id: string;
  /** Chemin de l'image de l'objet dans les données de Foundry */
  file: string;
  /** Centre, en cases */
  center: Vec2;
  /** Taille, en cases */
  w: number;
  h: number;
  rotation: number;
  mirror: boolean;
  name: string;
}

export function buildFoundryScene(doc: MapDoc, data: VttData, opts: FoundryOptions) {
  const { ppc } = opts;
  const id = () => foundryId(opts.rand);
  const px = (v: number) => Math.round(v * ppc);
  const seg = (a: Vec2, b: Vec2) => [px(a.x), px(a.y), px(b.x), px(b.y)];
  const toDistance = (cells: number) => Math.round(cells * doc.grid.cellDistance * 100) / 100;
  const threshold = { light: null, sight: null, sound: null, attenuation: false };
  const S = FOUNDRY;

  const walls = [
    ...data.walls.map((w) => ({
      _id: id(),
      c: seg(w.a, w.b),
      light: w.blocksSight ? S.SENSE_NORMAL : S.SENSE_NONE,
      sight: w.blocksSight ? S.SENSE_NORMAL : S.SENSE_NONE,
      sound: w.window ? S.SENSE_LIMITED : w.blocksSight ? S.SENSE_NORMAL : S.SENSE_NONE,
      move: w.blocksMovement ? S.MOVE_NORMAL : S.MOVE_NONE,
      dir: 0,
      door: S.DOOR_NONE,
      ds: S.DS_CLOSED,
      threshold,
      flags: {},
    })),
    ...data.doors.map((d) => ({
      _id: id(),
      c: seg(d.a, d.b),
      light: S.SENSE_NORMAL,
      sight: S.SENSE_NORMAL,
      sound: S.SENSE_NORMAL,
      move: S.MOVE_NORMAL,
      dir: 0,
      door: d.kind === 'secret' ? S.DOOR_SECRET : S.DOOR_DOOR,
      ds: d.state === 'open' ? S.DS_OPEN : d.state === 'locked' ? S.DS_LOCKED : S.DS_CLOSED,
      threshold,
      flags: {},
    })),
  ];

  const lights = data.lights.map((l) => ({
    _id: id(),
    x: px(l.position.x),
    y: px(l.position.y),
    rotation: 0,
    walls: true,
    vision: false,
    hidden: false,
    config: {
      bright: toDistance(l.bright),
      dim: toDistance(l.dim),
      color: l.color,
      alpha: Math.round(Math.max(0.05, Math.min(1, l.intensity * 0.5)) * 100) / 100,
      angle: 360,
      coloration: 1,
      attenuation: 0.5,
      luminosity: 0.5,
      saturation: 0,
      contrast: 0,
      shadows: 0,
      animation: l.animation === 'none' ? { type: null, speed: 5, intensity: 5, reverse: false } : { type: l.animation, speed: 3, intensity: 3, reverse: false },
      darkness: { min: 0, max: 1 },
    },
    flags: {},
  }));

  const width = px(doc.width);
  const height = px(doc.height);
  return {
    name: doc.name,
    navName: '',
    width,
    height,
    padding: 0,
    shiftX: 0,
    shiftY: 0,
    initial: { x: Math.round(width / 2), y: Math.round(height / 2), scale: 0.5 },
    backgroundColor: '#1a1a1a',
    background: { src: opts.imagePath, offsetX: 0, offsetY: 0, scaleX: 1, scaleY: 1, rotation: 0, tint: '#ffffff', alphaThreshold: 0 },
    foreground: null,
    thumb: null,
    grid: {
      type: foundryGridType(doc),
      size: ppc,
      style: 'solidLines',
      thickness: 1,
      color: '#000000',
      alpha: 0.2,
      distance: doc.grid.cellDistance,
      units: UNITS[doc.grid.unit],
    },
    tokenVision: true,
    fog: { exploration: true, overlay: null, colors: { explored: null, unexplored: null } },
    environment: {
      darknessLevel: Math.round((1 - Math.max(0, Math.min(1, opts.ambientLight))) * 100) / 100,
      darknessLock: false,
      globalLight: { enabled: opts.ambientLight >= 0.75, alpha: 0.5, bright: false, color: null, coloration: 1, luminosity: 0, saturation: 0, contrast: 0, shadows: 0, darkness: { min: 0, max: 1 } },
      cycle: true,
    },
    // les tuiles dont l'élévation atteint celle du premier plan sont « en surplomb »
    foregroundElevation: roofElevation(doc),
    walls,
    lights,
    tokens: [],
    tiles: [...(opts.roofs ?? []).map((r, i) => ({
      _id: id(),
      texture: { src: r.file, anchorX: 0.5, anchorY: 0.5, offsetX: 0, offsetY: 0, fit: 'fill', scaleX: 1, scaleY: 1, rotation: 0, tint: '#ffffff', alphaThreshold: 0.75 },
      x: r.x,
      y: r.y,
      width: r.width,
      height: r.height,
      elevation: roofElevation(doc),
      sort: i,
      rotation: 0,
      alpha: 1,
      hidden: false,
      locked: false,
      // le toit disparaît complètement (alpha 0) quand un personnage entre
      occlusion: { mode: r.occlusion === 'vision' ? FOUNDRY.OCCLUSION_VISION : FOUNDRY.OCCLUSION_FADE, alpha: 0 },
      restrictions: { light: true, weather: true },
      video: { loop: true, autoplay: true, volume: 0 },
      flags: { 'cartographie-jdr': { roofId: r.id } },
    })),
    ...(opts.hiddenTiles ?? []).map((t, i) => hiddenTileDoc(t, ppc, id(), i)),
    ],
    drawings: [],
    notes: [],
    sounds: [],
    regions: (opts.traps ?? []).map((t) => trapRegion(t, ppc, id)),
    templates: [],
    flags: { 'cartographie-jdr': { source: 'Cartographie JDR', docId: doc.id, pixelsPerCell: ppc } },
  };
}

/** CONST.REGION_VISIBILITY : toujours visible du MJ, jamais des joueurs */
export const REGION_VISIBILITY_GAMEMASTER = 1;

/**
 * Piège -> région Foundry v12 : rectangle rouge que seul le MJ voit, et qui
 * met la partie en pause quand un personnage de joueur y entre (comportement
 * « Mettre en pause » du cœur de Foundry).
 */
export function trapRegion(t: Trap, ppc: number, id: () => string) {
  const px = (v: number) => Math.round(v * ppc);
  const dcs = trapDCs(t);
  const name = `Piège : ${t.name.trim() || trapKind(t.kind).label}${dcs ? ` (${dcs})` : ''}`;
  return {
    _id: id(),
    name,
    color: t.revealed ? '#c98a1b' : '#b3261e',
    shapes: [{ type: 'rectangle', x: px(t.x), y: px(t.y), width: px(t.w), height: px(t.h), rotation: 0, hole: false }],
    elevation: { bottom: null, top: null },
    behaviors: t.pauseOnEnter
      ? [{ _id: id(), name: 'Pause : piège déclenché', type: 'pauseGame', system: { once: false }, disabled: false, flags: {} }]
      : [],
    visibility: REGION_VISIBILITY_GAMEMASTER,
    locked: false,
    flags: { 'cartographie-jdr': { trapId: t.id, kind: t.kind, revealed: t.revealed } },
  };
}

/** Objet caché -> tuile cachée (le MJ la voit en transparence et peut la révéler) */
export function hiddenTileDoc(t: HiddenTile, ppc: number, _id: string, sort: number) {
  const width = Math.round(t.w * ppc);
  const height = Math.round(t.h * ppc);
  return {
    _id,
    texture: { src: t.file, anchorX: 0.5, anchorY: 0.5, offsetX: 0, offsetY: 0, fit: 'fill', scaleX: t.mirror ? -1 : 1, scaleY: 1, rotation: 0, tint: '#ffffff', alphaThreshold: 0.75 },
    // x, y : coin haut-gauche de la tuile avant rotation
    x: Math.round(t.center.x * ppc - width / 2),
    y: Math.round(t.center.y * ppc - height / 2),
    width,
    height,
    elevation: 0,
    sort: 1000 + sort,
    rotation: t.rotation,
    alpha: 1,
    hidden: true,
    locked: false,
    occlusion: { mode: 0, alpha: 0 },
    restrictions: { light: false, weather: false },
    video: { loop: true, autoplay: true, volume: 0 },
    flags: { 'cartographie-jdr': { objectId: t.id, name: t.name } },
  };
}

/** Objets cachés d'un niveau, prêts à devenir des tuiles */
export function hiddenTiles(level: Level, getAsset: (id: string) => AssetDef | undefined, fileOf: (assetId: string) => string): HiddenTile[] {
  return level.objects
    .filter((o) => o.hidden && layerUsable(level.layers, o.layerId, 'gm'))
    .map((o) => {
      const a = getAsset(o.assetId);
      return {
        id: o.id,
        file: fileOf(o.assetId),
        center: rp(o.position),
        w: round2((a?.footprint.w ?? 1) * o.scale),
        h: round2((a?.footprint.h ?? 1) * o.scale),
        rotation: o.rotation,
        mirror: o.mirror,
        name: a?.name ?? 'Objet caché',
      };
    });
}

/** Résumé lisible pour l'interface */
export function vttSummary(data: VttData) {
  return {
    wallSegments: data.walls.filter((w) => !w.window && !w.object).length,
    objectSegments: data.walls.filter((w) => w.object).length,
    doors: data.doors.filter((d) => d.kind === 'door').length,
    secretDoors: data.doors.filter((d) => d.kind === 'secret').length,
    windows: data.walls.filter((w) => w.window).length,
    lights: data.lights.length,
    autoLights: data.lights.filter((l) => l.auto).length,
  };
}

// ─── Toits ──────────────────────────────────────────────────────────────

/** Toit placé sur l'image exportée */
export interface RoofPlacement {
  id: string;
  /** Chemin de l'image du toit (PNG transparent, ombre comprise) */
  file: string;
  /** Coin haut-gauche et taille de l'image sur la carte, en pixels */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Même cadre, en cases */
  cells: { x: number; y: number; width: number; height: number };
  /** Contour exact du toit (sans l'ombre), en pixels de la carte */
  outline: [number, number][];
  /** Contour exact du toit, en cases */
  outlineCells: [number, number][];
  style: RoofStyle;
  shape: RoofShape;
  occlusion: RoofOcclusion;
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function roofPlacements(roofs: Roof[], ppc: number, fileOf: (index: number, roof: Roof) => string): RoofPlacement[] {
  return roofs
    .filter((r) => r.points.length >= 3)
    .map((roof, i) => {
      const f = roofFrame(roof.points, ppc);
      return {
        id: roof.id,
        file: fileOf(i, roof),
        ...f.px,
        cells: { x: r3(f.cells.x), y: r3(f.cells.y), width: r3(f.cells.width), height: r3(f.cells.height) },
        outline: roof.points.map((p) => [Math.round(p.x * ppc * 10) / 10, Math.round(p.y * ppc * 10) / 10] as [number, number]),
        outlineCells: roof.points.map((p) => [r3(p.x), r3(p.y)] as [number, number]),
        style: roof.style,
        shape: roof.shape,
        occlusion: roof.occlusion,
      };
    });
}

/** Hauteur des toits dans Foundry (unités de la grille) : au-dessus des jetons */
export function roofElevation(doc: MapDoc): number {
  return Math.max(1, Math.round(doc.grid.cellDistance * 4 * 100) / 100);
}

export const ROOF_MANIFEST_FORMAT = 'cartographie-jdr/toits';

/**
 * Description des toits pour une table virtuelle qui sait les afficher
 * (Eryndral) : la carte sans toits, un PNG par toit et sa place.
 * Format documenté dans LISEZMOI.txt de l'archive et dans le dépôt.
 */
export function buildRoofManifest(
  doc: MapDoc,
  placements: RoofPlacement[],
  opts: { ppc: number; mapImage: string; overlayImage: string },
) {
  return {
    format: ROOF_MANIFEST_FORMAT,
    version: 1,
    map: {
      name: doc.name,
      image: opts.mapImage,
      width: Math.round(doc.width * opts.ppc),
      height: Math.round(doc.height * opts.ppc),
      pixelsPerCell: opts.ppc,
      cellsWide: doc.width,
      cellsHigh: doc.height,
      grid: doc.grid.type === 'hex' ? (doc.grid.orientation === 'pointy' ? 'hex-pointy' : 'hex-flat') : 'square',
      cellDistance: doc.grid.cellDistance,
      unit: doc.grid.unit,
    },
    overlay: opts.overlayImage,
    roofs: placements.map((p) => ({
      id: p.id,
      image: p.file,
      x: p.x,
      y: p.y,
      width: p.width,
      height: p.height,
      cells: p.cells,
      outline: p.outline,
      outlineCells: p.outlineCells,
      material: p.style,
      shape: p.shape,
      hide: p.occlusion,
    })),
  };
}
