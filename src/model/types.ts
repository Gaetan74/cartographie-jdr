// Modèle de données d'une carte.
// Toutes les positions sont exprimées en CASES (pas en pixels) : la résolution
// d'export peut changer sans rien casser. (0,0) = coin haut-gauche de la carte.

export interface Vec2 {
  x: number;
  y: number;
}

export const DOC_VERSION = 1;

export type GridType = 'square' | 'hex'; // 'hex' : prévu, pas encore géré par l'éditeur

export interface GridSettings {
  type: GridType;
  /** Distance représentée par une case (ex. 1.5) */
  cellDistance: number;
  unit: 'm' | 'ft';
}

export type LayerKind = 'terrain' | 'floor' | 'walls' | 'objects' | 'lights' | 'notes';

export interface Layer {
  id: string;
  kind: LayerKind;
  name: string;
  visible: boolean;
  locked: boolean;
  /** false = caché en vue joueur et dans l'export « vue joueur » */
  playerVisible: boolean;
}

/** Sous-cases par case pour la grille de poids du terrain */
export const TERRAIN_SUBDIV = 4;
/** Taille d'un bloc de terrain, en sous-cases */
export const TERRAIN_CHUNK = 32;

export interface TerrainLayer {
  textureId: string;
  /**
   * Poids 0–255 par sous-case, découpés en blocs de TERRAIN_CHUNK² sous-cases.
   * Clé = "cx,cy". Bloc absent = poids nul partout.
   * Le découpage garde l'historique (annuler) léger : un coup de pinceau ne
   * recopie que les blocs touchés.
   */
  chunks: Record<string, number[]>;
}

export interface TerrainData {
  /** Texture de fond, visible là où rien n'est peint */
  baseTextureId: string;
  /** Ordonnées de bas en haut */
  layers: TerrainLayer[];
}

export type WallStyle = 'stone' | 'wood' | 'cave';

export interface Wall {
  id: string;
  layerId: string;
  points: Vec2[];
  closed: boolean;
  style: WallStyle;
  /** Épaisseur en cases */
  thickness: number;
  blocksSight: boolean;
  blocksMovement: boolean;
}

export type CliffStyle = 'earth' | 'rock';

/**
 * Bord de falaise, de berge ou de crevasse tracé à main levée.
 * La paroi tombe à droite du sens de tracé (vers l'extérieur pour une
 * boucle : un plateau) ; `flip` l'inverse.
 */
export interface Cliff {
  id: string;
  layerId: string;
  points: Vec2[];
  closed: boolean;
  /** Largeur de la paroi vue de dessus, en cases (≈ hauteur de la falaise) */
  height: number;
  flip: boolean;
  style: CliffStyle;
}

export type OpeningKind = 'door' | 'secret' | 'window';
export type OpeningState = 'closed' | 'open' | 'locked';

export interface Opening {
  id: string;
  wallId: string;
  /** Index du segment du mur (points[i] -> points[i+1], ou retour au début si fermé) */
  segment: number;
  /** Position du centre le long du segment, en cases depuis son début */
  offset: number;
  /** Largeur en cases */
  width: number;
  kind: OpeningKind;
  state: OpeningState;
}

export interface PlacedObject {
  id: string;
  layerId: string;
  assetId: string;
  /** Centre de l'objet */
  position: Vec2;
  /** Degrés, sens horaire */
  rotation: number;
  scale: number;
  mirror: boolean;
  blocksSight: boolean;
}

export interface Light {
  id: string;
  layerId: string;
  position: Vec2;
  /** Rayons en cases */
  brightRadius: number;
  dimRadius: number;
  color: string;
  intensity: number;
}

export interface Note {
  id: string;
  layerId: string;
  position: Vec2;
  text: string;
  playerVisible: boolean;
}

export interface Level {
  id: string;
  name: string;
  layers: Layer[];
  terrain: TerrainData;
  walls: Wall[];
  cliffs: Cliff[];
  openings: Opening[];
  objects: PlacedObject[];
  lights: Light[];
  notes: Note[];
  /** Lumière ambiante 0 (nuit noire) – 1 (plein jour) */
  ambientLight: number;
}

export interface MapDoc {
  version: number;
  id: string;
  name: string;
  /** Dimensions en cases */
  width: number;
  height: number;
  grid: GridSettings;
  levels: Level[];
  createdAt: number;
  updatedAt: number;
}

export type AssetCategory =
  | 'mobilier'
  | 'paysage'
  | 'ponts'
  | 'routes'
  | 'batiments'
  | 'donjon'
  | 'lumieres'
  | 'perso';

export interface AssetDef {
  id: string;
  name: string;
  category: AssetCategory;
  tags: string[];
  /** URL d'image (data: pour les assets intégrés, blob: pour les imports) */
  url: string;
  /** Empreinte en cases à l'échelle 1 */
  footprint: { w: number; h: number };
  blocksSight?: boolean;
  builtin: boolean;
}

export interface TerrainTextureDef {
  id: string;
  name: string;
  /** Couleur moyenne (aperçu, fond) */
  color: string;
}
