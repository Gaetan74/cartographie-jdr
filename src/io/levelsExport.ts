// Exports d'une carte à plusieurs niveaux (cave, rez-de-chaussée, étages).
// Module pur, testé tel quel : la partie navigateur (images) est dans
// exportVtt.ts.
//
// Foundry VTT v12 : une scène par niveau. Chaque escalier relié devient une
// région avec le comportement « Téléporter le jeton » (teleportToken) dont
// la destination est la région de l'escalier d'arrivée, sur la scène de
// l'autre niveau. La destination est un UUID « Scene.<id>.Region.<id> » :
// les scènes doivent donc garder les identifiants choisis ici, ce que fait
// la macro fournie (création avec keepId). Schéma vu dans la doc de l'API
// v12 (foundry.data.regionBehaviors.TeleportTokenRegionBehaviorType), pas
// essayé dans un vrai Foundry.

import { floorOf, objectBox, stairsOf } from '../model/levels';
import type { AssetDef, Level, MapDoc } from '../model/types';
import { foundryId } from './vttExport';

type GetAsset = (id: string) => AssetDef | undefined;

/** CONST.REGION_VISIBILITY.LAYER : visible seulement sur le calque des régions (MJ) */
export const REGION_VISIBILITY_LAYER = 0;

/** « 02-rez-de-chaussee » : préfixe de fichier d'un niveau, dans l'ordre de bas en haut */
export function levelFilePrefix(level: Pick<Level, 'name'>, index: number, slug: (s: string) => string): string {
  return `${String(index + 1).padStart(2, '0')}-${slug(level.name || 'niveau')}`;
}

/** Identifiants Foundry choisis d'avance : une scène par niveau, une région par escalier relié */
export interface LevelIds {
  scenes: string[];
  /** id de l'objet escalier -> id de sa région */
  regions: Map<string, string>;
}

export function levelIds(doc: Pick<MapDoc, 'levels'>, rand: () => number = Math.random): LevelIds {
  const regions = new Map<string, string>();
  doc.levels.forEach((_, i) => {
    for (const s of stairsOf(doc, i)) regions.set(s.object.id, foundryId(rand));
  });
  return { scenes: doc.levels.map(() => foundryId(rand)), regions };
}

export const sceneUuid = (sceneId: string, regionId: string) => `Scene.${sceneId}.Region.${regionId}`;

/** Nom de la scène Foundry d'un niveau */
export const levelSceneName = (doc: Pick<MapDoc, 'name'>, level: Pick<Level, 'name'>) => `${doc.name} — ${level.name}`;

/**
 * Régions des escaliers d'un niveau : un rectangle sur l'escalier, qui
 * envoie le jeton qui y entre sur l'escalier d'arrivée (l'autre scène).
 * Si l'escalier d'arrivée a disparu, la région est posée sans comportement.
 */
export function stairRegions(doc: MapDoc, levelIndex: number, ppc: number, getAsset: GetAsset, ids: LevelIds, rand: () => number = Math.random) {
  const px = (v: number) => Math.round(v * ppc);
  return stairsOf(doc, levelIndex).map(({ object, toIndex, twin }) => {
    const b = objectBox(object, getAsset);
    const dest = doc.levels[toIndex];
    const up = toIndex > levelIndex;
    const destRegion = twin ? ids.regions.get(twin.id) : undefined;
    return {
      _id: ids.regions.get(object.id) ?? foundryId(rand),
      name: `${up ? 'Monter' : 'Descendre'} : ${dest.name}`,
      color: '#3fa7a0',
      shapes: [{ type: 'rectangle', x: px(b.x - b.w / 2), y: px(b.y - b.h / 2), width: px(b.w), height: px(b.h), rotation: 0, hole: false }],
      elevation: { bottom: null, top: null },
      behaviors: destRegion
        ? [
            {
              _id: foundryId(rand),
              name: `Vers ${dest.name}`,
              type: 'teleportToken',
              // choice : Foundry demande au joueur s'il veut changer de niveau
              system: { destination: sceneUuid(ids.scenes[toIndex], destRegion), choice: true },
              disabled: false,
              flags: {},
            },
          ]
        : [],
      visibility: REGION_VISIBILITY_LAYER,
      locked: false,
      flags: { 'cartographie-jdr': { stairId: object.id, toLevelId: dest.id } },
    };
  });
}

/**
 * Macro Foundry (type Script) : crée toutes les scènes des niveaux avec
 * leurs identifiants (pour que les escaliers se retrouvent d'une scène à
 * l'autre), puis les journaux et épingles des notes du MJ. Relancer la
 * macro ne crée pas de doublons.
 */
export function foundryLevelsMacro(
  doc: Pick<MapDoc, 'id' | 'name'>,
  scenes: Record<string, unknown>[],
  notes: { journals: unknown[]; pins: { sceneId: string; notes: unknown[] }[] },
  startSceneId?: string,
): string {
  const payload = JSON.stringify({ docId: doc.id, start: startSceneId ?? (scenes[0] as { _id?: string } | undefined)?._id, scenes, journals: notes.journals, pins: notes.pins });
  return `// Cartographie JDR — niveaux de « ${doc.name.replace(/[\r\n]/g, ' ')} »
// Crée une scène par niveau (escaliers reliés d'une scène à l'autre), puis
// les notes du MJ. Foundry VTT v12 : crée une macro de type « Script »,
// colle ce texte, puis exécute-la. Copie d'abord le dossier des images.
(async () => {
  const DATA = ${payload};
  let made = 0;
  for (const s of DATA.scenes) {
    if (game.scenes.get(s._id)) continue;
    await Scene.create(s, { keepId: true });
    made++;
  }
  for (const j of DATA.journals) {
    if (!game.journal.get(j._id)) await JournalEntry.create(j, { keepId: true });
  }
  let pins = 0;
  for (const p of DATA.pins) {
    const scene = game.scenes.get(p.sceneId);
    if (!scene) continue;
    const existing = new Set(scene.notes.map((n) => n.id));
    const todo = p.notes.filter((n) => !existing.has(n._id));
    if (todo.length) await scene.createEmbeddedDocuments('Note', todo, { keepId: true });
    pins += todo.length;
  }
  const first = game.scenes.get(DATA.start);
  ui.notifications.info(made + ' scène(s) créée(s)' + (pins ? ', ' + pins + ' note(s) posée(s)' : '') + '. Les escaliers mènent d’une scène à l’autre.');
  if (first) first.view();
})();
`;
}

/** Description des niveaux pour une table virtuelle qui sait les enchaîner (Eryndral) */
export interface LevelsManifest {
  format: 'cartographie-jdr/niveaux';
  version: 1;
  name: string;
  pixelsPerCell: number;
  cellsWide: number;
  cellsHigh: number;
  levels: {
    id: string;
    name: string;
    floor: number;
    image: string;
    /** Toits séparés de ce niveau, s'il en a : son toits.json (format « cartographie-jdr/toits ») */
    roofs?: string;
    stairs: {
      id: string;
      name: string;
      /** Zone de l'escalier, en pixels de l'image */
      x: number;
      y: number;
      width: number;
      height: number;
      /** Niveau d'arrivée (id) et escalier d'arrivée (id), s'il existe */
      toLevel: string;
      toStair?: string;
      direction: 'up' | 'down';
    }[];
  }[];
}

export function buildLevelsManifest(
  doc: MapDoc,
  files: { image: string; roofs?: string }[],
  ppc: number,
  getAsset: GetAsset,
  mode: 'gm' | 'player' = 'player',
): LevelsManifest {
  const px = (v: number) => Math.round(v * ppc);
  return {
    format: 'cartographie-jdr/niveaux',
    version: 1,
    name: doc.name,
    pixelsPerCell: ppc,
    cellsWide: doc.width,
    cellsHigh: doc.height,
    levels: doc.levels.map((lv, i) => ({
      id: lv.id,
      name: lv.name,
      floor: floorOf(lv),
      image: files[i].image,
      ...(files[i].roofs ? { roofs: files[i].roofs } : {}),
      stairs: stairsOf(doc, i)
        .filter(({ object }) => mode === 'gm' || !object.hidden)
        .map(({ object, toIndex, twin }) => {
          const b = objectBox(object, getAsset);
          return {
            id: object.id,
            name: getAsset(object.assetId)?.name ?? 'Escalier',
            x: px(b.x - b.w / 2),
            y: px(b.y - b.h / 2),
            width: px(b.w),
            height: px(b.h),
            toLevel: doc.levels[toIndex].id,
            ...(twin ? { toStair: twin.id } : {}),
            direction: toIndex > i ? ('up' as const) : ('down' as const),
          };
        }),
    })),
  };
}

export function levelsReadme(doc: MapDoc, files: { image: string; roofs?: string }[], ppc: number, kind: 'image' | 'dd2vtt'): string {
  const list = doc.levels
    .map((lv, i) => `  ${files[i].image.padEnd(40)} ${lv.name}${files[i].roofs ? ` (toits séparés : ${files[i].roofs})` : ''}`)
    .reverse()
    .join('\n');
  return `${doc.name} — ${doc.levels.length} niveaux (Cartographie JDR)
${'='.repeat(Math.min(70, doc.name.length + 30))}

Un fichier par niveau, du plus haut au plus bas :
${list}

Tous les niveaux ont la même taille (${doc.width} × ${doc.height} cases) : un
escalier est au même endroit sur les deux niveaux qu'il relie.
${kind === 'image' ? `1 case = ${ppc} px, aucune grille dessinée : règle la grille de la table
virtuelle sur ${ppc} px pour chaque niveau.

niveaux.json décrit les niveaux et leurs escaliers (format
« cartographie-jdr/niveaux », version 1) : pour chaque escalier, sa zone
en pixels de l'image (x, y, width, height), le niveau où il mène
(toLevel = id d'un niveau de la liste) et l'escalier d'arrivée (toStair).
Une table virtuelle qui le lit peut changer de carte quand un jeton entre
dans la zone d'un escalier, et le poser sur l'escalier d'arrivée.
` : `Importe chaque fichier .dd2vtt comme une carte à part (une page Roll20
ou une scène par niveau).
`}`;
}

export function foundryLevelsReadme(doc: MapDoc, folder: string, macroFile: string, sceneFiles: string[], stairs: number): string {
  return `Importer les ${doc.levels.length} niveaux dans Foundry VTT (v12)
${'='.repeat(48)}

Une scène par niveau : ${doc.levels
    .map((lv) => lv.name)
    .reverse()
    .join(', ')}.

1. Copie le dossier « ${folder} » de cette archive dans le dossier « Data »
   de Foundry (sur Forge ou un hébergeur : téléverse les images dans un
   dossier « ${folder} » avec le navigateur de fichiers de Foundry).

2. Dans Foundry, onglet Macros (barre du bas) : crée une macro de type
   « Script », colle le contenu de « ${macroFile} » et exécute-la.
   Elle crée toutes les scènes, avec murs, portes, lumières, toits, pièges
   et notes du MJ, et ouvre le rez-de-chaussée (ou le niveau le plus bas).

3. Escaliers (${stairs}) : chaque escalier relié est une « région » (calque
   Régions, visible du MJ seul). Quand un jeton y entre, Foundry propose
   au joueur de changer de niveau, et le jeton arrive sur l'escalier
   correspondant, dans la scène de l'autre niveau.

Sans la macro : les fichiers ${sceneFiles[0]}… s'importent un par un
(scène vide › clic droit › « Importer des données »), mais les escaliers
n'y mènent alors nulle part (Foundry change l'identifiant des scènes
importées ainsi). Passe plutôt par la macro.
`;
}
