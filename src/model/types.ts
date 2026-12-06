// Modèle de données d'une carte.
// Toutes les positions sont exprimées en CASES (pas en pixels) : la résolution
// d'export peut changer sans rien casser. (0,0) = coin haut-gauche de la carte.

export interface Vec2 {
  x: number;
  y: number;
}

export const DOC_VERSION = 1;

export type GridType = 'square' | 'hex';

export interface GridSettings {
  type: GridType;
  /**
   * Grille hexagonale : « pointe en haut » (lignes décalées) ou « à plat »
   * (colonnes décalées). Un hexagone mesure 1 case entre côtés opposés.
   */
  orientation?: 'pointy' | 'flat';
  /** Distance représentée par une case (ex. 1.5) */
  cellDistance: number;
  unit: 'm' | 'ft' | 'km' | 'mi';
}

export type LayerKind = 'terrain' | 'floor' | 'walls' | 'objects' | 'lights' | 'roofs' | 'labels' | 'traps' | 'notes';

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

export type PathKind = 'river' | 'royal' | 'road' | 'trail' | 'searoute' | 'border';

/**
 * Tracé à main levée : rivière (s'élargit vers l'aval, c.-à-d. vers la fin
 * du tracé), route royale, route, sentier, route maritime ou frontière.
 */
export interface MapPath {
  id: string;
  layerId: string;
  points: Vec2[];
  kind: PathKind;
  /** Largeur en cases (à l'embouchure pour une rivière) */
  width: number;
  /** Couleur (frontières) */
  color?: string;
}

export type LabelStyle = 'realm' | 'place' | 'water';

/**
 * Lien de zoom : un lieu (symbole ou nom) ouvre une autre carte de
 * l'atlas, par exemple le plan d'une ville posée sur la carte du royaume.
 */
export interface MapLink {
  /** Id de la carte ouverte au double-clic */
  mapId: string;
  /** Lien réservé au MJ : invisible et inactif en vue joueur */
  gmOnly?: boolean;
}

/** Texte posé sur la carte : nom de royaume, de ville, de mer… */
export interface MapLabel {
  id: string;
  layerId: string;
  position: Vec2;
  text: string;
  style: LabelStyle;
  /** Hauteur des lettres, en cases */
  size: number;
  /** Degrés, sens horaire */
  rotation: number;
  /** Courbure de -1 (creux) à 1 (bosse) ; 0 = droit */
  curve: number;
  /** Carte de détail ouverte au double-clic */
  link?: MapLink;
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
  /** Objet lumineux éteint : ni halo ni lumière exportée */
  lightOff?: boolean;
  /** Carte de détail ouverte au double-clic */
  link?: MapLink;
  /**
   * Objet caché (trésor dissimulé, levier secret…) : vu du MJ seulement.
   * Absent de la vue joueur et des images ; tuile cachée dans Foundry.
   */
  hidden?: boolean;
  /**
   * Escalier, échelle ou trappe qui mène à un autre niveau du même bâtiment
   * (voir model/levels.ts). Double-clic : on passe à ce niveau.
   */
  stairs?: StairLink;
}

/** Passage vers un autre niveau de la même carte */
export interface StairLink {
  /** Niveau d'arrivée */
  levelId: string;
  /** Escalier correspondant sur le niveau d'arrivée (absent = arrivée au même endroit) */
  objectId?: string;
}

export type TrapKind = 'pit' | 'darts' | 'blade' | 'net' | 'rune' | 'gas' | 'rocks' | 'plate';

/**
 * Piège : une zone rectangulaire (alignée sur la grille, en cases) que le
 * MJ voit en rouge. Caché aux joueurs tant qu'il n'est pas « découvert ».
 * Dans Foundry : une région visible du MJ seul qui met la partie en pause
 * quand un personnage y entre, et une page dans le journal du MJ.
 */
export interface Trap {
  id: string;
  layerId: string;
  /** Coin haut-gauche de la zone, en cases */
  x: number;
  y: number;
  /** Taille de la zone, en cases */
  w: number;
  h: number;
  kind: TrapKind;
  /** Nom court (« Fosse à pieux ») */
  name: string;
  /** Degré de difficulté pour le repérer (Sagesse/Perception) ; absent = non précisé */
  detectDC?: number;
  /** Degré de difficulté pour le désamorcer ; absent = non précisé */
  disarmDC?: number;
  /** Effet, dégâts, déclencheur… en Markdown léger */
  text: string;
  /** Découvert par les joueurs : il apparaît en vue joueur et sur les images */
  revealed: boolean;
  /** Foundry : la partie se met en pause quand un personnage entre dans la zone */
  pauseOnEnter: boolean;
}

export type RoofStyle = 'tiles' | 'thatch' | 'slate' | 'shingles';
/** Toit à quatre pans (croupes) ou à deux pans (pignons aux deux bouts) */
export type RoofShape = 'hip' | 'gable';
/**
 * Comportement du toit dans Foundry quand un jeton entre dessous :
 * « fade » = tout le toit s'efface ; « vision » = seule la partie vue
 * par le personnage s'efface (par une porte ou une fenêtre ouverte).
 */
export type RoofOcclusion = 'fade' | 'vision';

/**
 * Toit posé sur un bâtiment. Il couvre l'intérieur dans l'éditeur (bouton
 * « Toits ») et sur l'image exportée si on le demande ; dans Foundry il
 * devient une tuile en surplomb qui s'efface quand un personnage entre.
 */
export interface Roof {
  id: string;
  layerId: string;
  /** Contour du toit (débord compris), en cases, polygone fermé */
  points: Vec2[];
  style: RoofStyle;
  shape: RoofShape;
  /** Cheminée sur le faîte */
  chimney: boolean;
  occlusion: RoofOcclusion;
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

/** Élément de la carte auquel une note est rattachée */
export interface NoteAnchor {
  kind: 'object' | 'label';
  id: string;
}

/**
 * Note du MJ : un repère numéroté posé sur un lieu, une salle ou un objet.
 * Cachée en vue joueur et dans les exports, sauf si `playerVisible`.
 */
export interface Note {
  id: string;
  layerId: string;
  position: Vec2;
  /** Titre court, affiché à côté du repère (« Salle du trésor ») */
  title: string;
  /**
   * Texte de la note, en Markdown léger : **gras**, *italique*,
   * listes « - », titres « # ».
   */
  text: string;
  /** Numéro du repère (1, 2, 3…) ; absent = simple épingle */
  number?: number;
  /** Lieu suivi : la note se déplace avec lui */
  anchor?: NoteAnchor;
  playerVisible: boolean;
}

export interface Level {
  id: string;
  name: string;
  /**
   * Étage : 0 = rez-de-chaussée, 1 = premier étage, -1 = cave… Les niveaux
   * d'une carte sont rangés du plus bas au plus haut. Absent = 0.
   */
  floor?: number;
  layers: Layer[];
  terrain: TerrainData;
  walls: Wall[];
  cliffs: Cliff[];
  paths: MapPath[];
  labels: MapLabel[];
  openings: Opening[];
  objects: PlacedObject[];
  lights: Light[];
  roofs: Roof[];
  traps: Trap[];
  notes: Note[];
  /** Lumière ambiante 0 (nuit noire) – 1 (plein jour) */
  ambientLight: number;
}

export type FrameStyle = 'none' | 'simple' | 'ornate';

/** Habillage d'une carte de région : cadre, parchemin vieilli, échelle, légende */
export interface MapDecor {
  frame: FrameStyle;
  /** Vieillissement du parchemin, 0 – 1 */
  aging: number;
  scaleBar: boolean;
  legend: boolean;
  /** Lignes d'écho le long des côtes, dans l'eau */
  coastEcho: boolean;
}

/**
 * Table virtuelle visée : « eryndral » borne la carte à 60 × 60 cases
 * (exports compris) ; absent = « other » (cartes d'avant ce réglage).
 */
export type MapTarget = 'eryndral' | 'other';

export interface MapDoc {
  version: number;
  id: string;
  name: string;
  /** Dimensions en cases */
  width: number;
  height: number;
  /** Table virtuelle visée (voir model/target.ts) */
  target?: MapTarget;
  grid: GridSettings;
  /** Absent = aucun habillage (cartes de combat) */
  decor?: MapDecor;
  levels: Level[];
  /**
   * Carte « au-dessus » dans l'atlas (la région qui contient cette ville).
   * Sert au fil d'Ariane pour remonter.
   */
  parentId?: string;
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
  | 'region'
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
