import { normalizeFloors } from './levels';
import { normalizeNote } from './notes';
import { normalizeRoof } from './roofs';
import { normalizeTrap } from './traps';
import { DOC_VERSION, type GridSettings, type Layer, type LayerKind, type Level, type MapDecor, type MapDoc, type MapTarget } from './types';

let counter = 0;
export function uid(prefix = ''): string {
  counter = (counter + 1) % 1_000_000;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}${rand}`;
}

/** Ordre d'affichage par défaut, de bas en haut */
export const DEFAULT_LAYERS: { kind: LayerKind; name: string; playerVisible: boolean }[] = [
  { kind: 'terrain', name: 'Terrain', playerVisible: true },
  { kind: 'floor', name: 'Sol', playerVisible: true },
  { kind: 'objects', name: 'Objets', playerVisible: true },
  { kind: 'lights', name: 'Lumières', playerVisible: true },
  { kind: 'walls', name: 'Murs et portes', playerVisible: true },
  { kind: 'roofs', name: 'Toits', playerVisible: true },
  { kind: 'labels', name: 'Textes', playerVisible: true },
  { kind: 'traps', name: 'Pièges', playerVisible: false },
  { kind: 'notes', name: 'Notes MJ', playerVisible: false },
];

export function createLevel(name = 'Rez-de-chaussée'): Level {
  const layers: Layer[] = DEFAULT_LAYERS.map((l) => ({
    id: uid('L'),
    kind: l.kind,
    name: l.name,
    visible: true,
    locked: false,
    playerVisible: l.playerVisible,
  }));
  return {
    id: uid('lvl'),
    name,
    floor: 0,
    layers,
    terrain: { baseTextureId: 'grass', layers: [] },
    walls: [],
    cliffs: [],
    paths: [],
    labels: [],
    openings: [],
    objects: [],
    lights: [],
    roofs: [],
    traps: [],
    notes: [],
    ambientLight: 1,
  };
}

export function createDoc(opts: { name?: string; width?: number; height?: number; target?: MapTarget } = {}): MapDoc {
  const now = Date.now();
  return {
    version: DOC_VERSION,
    id: uid('map'),
    name: opts.name ?? 'Nouvelle carte',
    width: opts.width ?? 30,
    height: opts.height ?? 20,
    ...(opts.target ? { target: opts.target } : {}),
    grid: { type: 'square', cellDistance: 1.5, unit: 'm' },
    levels: [createLevel()],
    createdAt: now,
    updatedAt: now,
  };
}

/** Premier calque d'un type donné (les éléments y sont créés par défaut) */
export function layerOfKind(level: Level, kind: LayerKind): Layer {
  const layer = level.layers.find((l) => l.kind === kind);
  if (!layer) throw new Error(`Calque ${kind} introuvable`);
  return layer;
}

export function findLayer(level: Level, id: string): Layer | undefined {
  return level.layers.find((l) => l.id === id);
}

/**
 * Vérifie et complète un document chargé (fichier .carte ou sauvegarde).
 * Lève une erreur lisible si le contenu n'est pas une carte.
 */
export function normalizeDoc(raw: unknown): MapDoc {
  if (!raw || typeof raw !== 'object') throw new Error("Ce fichier ne contient pas de carte.");
  const d = raw as Partial<MapDoc>;
  if (typeof d.width !== 'number' || typeof d.height !== 'number' || !Array.isArray(d.levels)) {
    throw new Error("Ce fichier ne contient pas de carte valide.");
  }
  if ((d.version ?? 0) > DOC_VERSION) {
    throw new Error("Cette carte vient d'une version plus récente de l'éditeur.");
  }
  const levels = d.levels.map((lv) => {
    const base = createLevel(lv.name);
    let layers = lv.layers?.length ? lv.layers : base.layers;
    // cartes plus anciennes : le calque des textes n'existait pas
    if (!layers.some((l) => l.kind === 'labels')) {
      const labels = base.layers.find((l) => l.kind === 'labels')!;
      const notesAt = layers.findIndex((l) => l.kind === 'notes');
      layers = notesAt < 0 ? [...layers, labels] : [...layers.slice(0, notesAt), labels, ...layers.slice(notesAt)];
    }
    // cartes d'avant les toits : calque « Toits » juste sous les textes
    if (!layers.some((l) => l.kind === 'roofs')) {
      const roofs = base.layers.find((l) => l.kind === 'roofs')!;
      const at = layers.findIndex((l) => l.kind === 'labels' || l.kind === 'notes');
      layers = at < 0 ? [...layers, roofs] : [...layers.slice(0, at), roofs, ...layers.slice(at)];
    }
    // cartes d'avant les pièges : calque « Pièges » juste sous les notes
    if (!layers.some((l) => l.kind === 'traps')) {
      const traps = base.layers.find((l) => l.kind === 'traps')!;
      const at = layers.findIndex((l) => l.kind === 'notes');
      layers = at < 0 ? [...layers, traps] : [...layers.slice(0, at), traps, ...layers.slice(at)];
    }
    return {
      ...base,
      ...lv,
      layers,
      terrain: lv.terrain ?? base.terrain,
      walls: lv.walls ?? [],
      cliffs: lv.cliffs ?? [],
      paths: lv.paths ?? [],
      labels: lv.labels ?? [],
      openings: lv.openings ?? [],
      objects: lv.objects ?? [],
      lights: lv.lights ?? [],
      roofs: (lv.roofs ?? []).map(normalizeRoof),
      traps: (lv.traps ?? []).map(normalizeTrap),
      notes: (lv.notes ?? []).map(normalizeNote),
    };
  });
  return {
    version: DOC_VERSION,
    id: d.id ?? uid('map'),
    name: d.name ?? 'Carte',
    width: d.width,
    height: d.height,
    ...(d.target === 'eryndral' || d.target === 'other' ? { target: d.target } : {}),
    grid: d.grid ?? { type: 'square', cellDistance: 1.5, unit: 'm' },
    ...(d.decor ? { decor: d.decor } : {}),
    levels: normalizeFloors(levels),
    ...(typeof d.parentId === 'string' ? { parentId: d.parentId } : {}),
    createdAt: d.createdAt ?? Date.now(),
    updatedAt: d.updatedAt ?? Date.now(),
  };
}

/** Habillage par défaut d'une nouvelle carte de région */
export const REGION_DECOR: MapDecor = { frame: 'ornate', aging: 0.45, scaleBar: true, legend: true, coastEcho: true };
/** Aucun habillage */
export const NO_DECOR: MapDecor = { frame: 'none', aging: 0, scaleBar: false, legend: false, coastEcho: false };

/** Choix de grille proposé dans l'interface */
export type GridChoice = 'square' | 'hex-pointy' | 'hex-flat';

export const GRID_CHOICES: { id: GridChoice; name: string; short: string }[] = [
  { id: 'square', name: 'Carrée', short: 'Carrée' },
  { id: 'hex-flat', name: 'Hexagones à plat', short: 'Hex à plat' },
  { id: 'hex-pointy', name: 'Hexagones pointe en haut', short: 'Hex pointe' },
];

export function gridChoiceOf(g: GridSettings): GridChoice {
  if (g.type !== 'hex') return 'square';
  return g.orientation === 'pointy' ? 'hex-pointy' : 'hex-flat';
}

/** Réglages de grille pour un choix, en gardant la distance et l'unité */
export function withGridChoice(g: GridSettings, choice: GridChoice): GridSettings {
  if (choice === 'square') return { type: 'square', cellDistance: g.cellDistance, unit: g.unit };
  return { type: 'hex', orientation: choice === 'hex-pointy' ? 'pointy' : 'flat', cellDistance: g.cellDistance, unit: g.unit };
}

/** « Grille carrée · 1 case = 1,5 m » / « Hexagones à plat · 1 hexagone = 5 km » */
export function gridLabel(g: GridSettings): string {
  const d = `${String(g.cellDistance).replace('.', ',')} ${g.unit}`;
  if (g.type !== 'hex') return `Grille carrée · 1 case = ${d}`;
  return `${g.orientation === 'pointy' ? 'Hexagones pointe en haut' : 'Hexagones à plat'} · 1 hexagone = ${d}`;
}
