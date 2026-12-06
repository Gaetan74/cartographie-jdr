import { create } from 'zustand';
import { produce, type Draft } from 'immer';
import { createDoc } from '../model/doc';
import type { Prefab } from '../model/prefab';
import type { AssetDef, CliffStyle, RoofShape, RoofStyle, LabelStyle, Level, MapDoc, OpeningKind, PathKind, TrapKind, WallStyle } from '../model/types';

export type ToolId = 'select' | 'wall' | 'cliff' | 'path' | 'door' | 'terrain' | 'scatter' | 'object' | 'prefab' | 'label' | 'light' | 'roof' | 'trap' | 'note' | 'pan';

export type SelectionKind = 'object' | 'wall' | 'cliff' | 'path' | 'label' | 'opening' | 'light' | 'roof' | 'trap' | 'note';
export interface SelectionRef {
  kind: SelectionKind;
  id: string;
}

export interface BrushSettings {
  textureId: string;
  /** rayon en cases */
  radius: number;
  strength: number;
  softness: number;
  erase: boolean;
  /** Grille hexagonale : remplir des hexagones entiers */
  perHex: boolean;
}

export interface ScatterSettings {
  /** Jeu d'objets semés (voir SCATTER_SETS) */
  setId: string;
  /** rayon en cases */
  radius: number;
  /** 0.2 (clairsemé) – 1.5 (dense) */
  density: number;
  /** taille des objets semés (multiplicateur) */
  scale: number;
  erase: boolean;
  /** Grille hexagonale : symboles posés au centre des hexagones */
  perHex: boolean;
}

export interface EditorState {
  doc: MapDoc;
  levelIndex: number;
  past: MapDoc[];
  future: MapDoc[];
  /** Document au début du geste en cours (glisser, coup de pinceau…) */
  gestureBase: MapDoc | null;
  /** Incrémenté à chaque modification : déclenche la sauvegarde auto */
  revision: number;

  tool: ToolId;
  selection: SelectionRef[];
  snap: boolean;
  showGrid: boolean;
  /** Lavis, vignettage et grain de papier */
  ambiance: boolean;
  /** Aperçu de nuit : la carte s'assombrit selon la lumière ambiante du niveau */
  nightPreview: boolean;
  /** Toits affichés dans l'éditeur (masqués : on voit et on modifie l'intérieur) */
  showRoofs: boolean;
  /** Niveau du dessous en transparence sous le niveau affiché */
  showLevelBelow: boolean;
  roofStyle: RoofStyle;
  roofShape: RoofShape;
  viewMode: 'gm' | 'player';
  brush: BrushSettings;
  wallStyle: WallStyle;
  wallThickness: number;
  cliffHeight: number;
  cliffStyle: CliffStyle;
  pathKind: PathKind;
  pathWidth: Record<PathKind, number>;
  /** Couleur des nouvelles frontières */
  borderColor: string;
  scatter: ScatterSettings;
  labelStyle: LabelStyle;
  labelSize: number;
  openingKind: OpeningKind;
  openingWidth: number;
  /** Type des nouveaux pièges */
  trapKind: TrapKind;
  /** Outil Notes : numéroter les nouveaux repères */
  noteAutoNumber: boolean;
  /** Asset choisi pour l'outil Objet */
  placingAssetId: string | null;
  /** Calque choisi dans le panneau (reçoit les objets s'il est de type sol/objets) */
  activeLayerId: string | null;
  userAssets: AssetDef[];
  /** Prefabs enregistrés par l'utilisateur (les prefabs fournis sont à part) */
  userPrefabs: Prefab[];
  /** Prefab choisi pour l'outil Prefab */
  placingPrefabId: string | null;
  /** Rotation (quarts de tour, sens horaire) et miroir du prefab à poser */
  prefabRotation: number;
  prefabMirror: boolean;
  /** Fenêtre « Enregistrer comme prefab » ouverte */
  savePrefabOpen: boolean;
  /** Fenêtre « Créer un objet avec l'IA » ouverte */
  aiAssetOpen: boolean;
  /** Fenêtre « Livret du MJ » ouverte */
  notesBookOpen: boolean;
  /** Noms des cartes enregistrées (liens de zoom, fil d'Ariane) ; rafraîchi au changement de carte */
  mapNames: Record<string, string>;
  status: string;
  lastSavedAt: number | null;

  setTool(tool: ToolId): void;
  /**
   * Modifie le niveau courant. Hors geste, crée une entrée d'historique.
   * `coalesce` : des modifications successives avec la même clé (curseur,
   * saisie au clavier) ne forment qu'une seule entrée d'historique.
   */
  edit(recipe: (level: Draft<Level>, doc: Draft<MapDoc>) => void, coalesce?: string): void;
  editDoc(recipe: (doc: Draft<MapDoc>) => void, coalesce?: string): void;
  beginGesture(): void;
  endGesture(): void;
  /** Annule le geste en cours sans l'enregistrer */
  cancelGesture(): void;
  undo(): void;
  redo(): void;
  loadDoc(doc: MapDoc): void;
  /** Passe à un autre niveau de la carte (cave, étage…) */
  setLevel(index: number): void;
  select(sel: SelectionRef[]): void;
  set(partial: Partial<EditorState>): void;
}

const HISTORY_LIMIT = 1000;
const COALESCE_MS = 1200;
let lastEdit: { key: string; at: number } | null = null;

function pushPast(past: MapDoc[], doc: MapDoc): MapDoc[] {
  const next = past.length >= HISTORY_LIMIT ? past.slice(past.length - HISTORY_LIMIT + 1) : past.slice();
  next.push(doc);
  return next;
}

export const useEditor = create<EditorState>()((set, get) => ({
  doc: createDoc(),
  levelIndex: 0,
  past: [],
  future: [],
  gestureBase: null,
  revision: 0,

  tool: 'wall',
  selection: [],
  snap: true,
  showGrid: true,
  ambiance: true,
  nightPreview: false,
  showRoofs: true,
  showLevelBelow: true,
  roofStyle: 'tiles',
  roofShape: 'gable',
  viewMode: 'gm',
  noteAutoNumber: true,
  trapKind: 'pit',
  notesBookOpen: false,
  brush: { textureId: 'dirt', radius: 1.5, strength: 0.5, softness: 0.7, erase: false, perHex: true },
  wallStyle: 'stone',
  wallThickness: 0.25,
  cliffHeight: 0.6,
  cliffStyle: 'earth',
  pathKind: 'river',
  pathWidth: { river: 0.9, royal: 0.4, road: 0.6, trail: 0.08, searoute: 0.06, border: 0.6 },
  borderColor: '#b03a2e',
  scatter: { setId: 'feuillus', radius: 2.5, density: 0.8, scale: 1, erase: false, perHex: true },
  labelStyle: 'place',
  labelSize: 1,
  openingKind: 'door',
  openingWidth: 1,
  placingAssetId: null,
  activeLayerId: null,
  userAssets: [],
  userPrefabs: [],
  placingPrefabId: null,
  prefabRotation: 0,
  prefabMirror: false,
  savePrefabOpen: false,
  aiAssetOpen: false,
  mapNames: {},
  status: '',
  lastSavedAt: null,

  setTool: (tool) => set({ tool, selection: tool === 'select' ? get().selection : [] }),

  edit(recipe, coalesce) {
    const { levelIndex } = get();
    get().editDoc((doc) => recipe(doc.levels[levelIndex], doc), coalesce);
  },

  editDoc(recipe, coalesce) {
    const s = get();
    const next = produce(s.doc, (d) => {
      recipe(d);
    });
    if (next === s.doc) return;
    const stamped = { ...next, updatedAt: Date.now() };
    const now = Date.now();
    const merge = !!coalesce && lastEdit?.key === coalesce && now - lastEdit.at < COALESCE_MS && s.past.length > 0;
    lastEdit = coalesce ? { key: coalesce, at: now } : null;
    if (s.gestureBase || merge) {
      set({ doc: stamped, revision: s.revision + 1, future: merge ? [] : s.future });
    } else {
      set({ doc: stamped, past: pushPast(s.past, s.doc), future: [], revision: s.revision + 1 });
    }
  },

  beginGesture() {
    if (!get().gestureBase) set({ gestureBase: get().doc });
  },

  endGesture() {
    const s = get();
    if (!s.gestureBase) return;
    if (s.gestureBase !== s.doc) {
      set({ past: pushPast(s.past, s.gestureBase), future: [], gestureBase: null });
    } else {
      set({ gestureBase: null });
    }
  },

  cancelGesture() {
    const s = get();
    if (!s.gestureBase) return;
    set({ doc: s.gestureBase, gestureBase: null, revision: s.revision + 1 });
  },

  undo() {
    const s = get();
    if (s.gestureBase || !s.past.length) return;
    const prev = s.past[s.past.length - 1];
    set({
      doc: prev,
      past: s.past.slice(0, -1),
      future: [s.doc, ...s.future],
      selection: [],
      revision: s.revision + 1,
      levelIndex: Math.min(s.levelIndex, prev.levels.length - 1),
    });
  },

  redo() {
    const s = get();
    if (s.gestureBase || !s.future.length) return;
    const [next, ...rest] = s.future;
    set({
      doc: next,
      past: pushPast(s.past, s.doc),
      future: rest,
      selection: [],
      revision: s.revision + 1,
      levelIndex: Math.min(s.levelIndex, next.levels.length - 1),
    });
  },

  loadDoc(doc) {
    set({ doc, levelIndex: 0, past: [], future: [], gestureBase: null, selection: [], revision: get().revision + 1 });
  },

  setLevel(index) {
    const s = get();
    if (index < 0 || index >= s.doc.levels.length || index === s.levelIndex) return;
    s.cancelGesture();
    set({ levelIndex: index, selection: [] });
  },

  select: (selection) => set({ selection }),
  set: (partial) => set(partial),
}));

export const currentLevel = (s: Pick<EditorState, 'doc' | 'levelIndex'>): Level => s.doc.levels[s.levelIndex];
