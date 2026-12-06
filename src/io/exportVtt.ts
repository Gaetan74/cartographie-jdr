// Fichiers d'export pour tables virtuelles (partie navigateur).
import JSZip from 'jszip';
import type { Renderer } from 'pixi.js';
import type { Level, MapDoc, Roof } from '../model/types';
import { roofsShown } from '../model/roofs';
import { roofImageAt } from '../render/roofDecor';
import { getAsset } from '../state/assets';
import { exportLevelImage, type ImageExportOptions } from './exportImage';
import { buildDd2vtt, buildFoundryScene, buildRoofManifest, collectVttData, hiddenTiles, roofPlacements, type RoofPlacement } from './vttExport';
import { buildFoundryNotes, foundryNotesMacro } from './foundryNotes';
import { buildLevelsManifest, foundryLevelsMacro, foundryLevelsReadme, levelFilePrefix, levelIds, levelSceneName, levelsReadme, stairRegions } from './levelsExport';
import { floorOf } from '../model/levels';

/** Nom de fichier sans espaces ni accents (chemins Foundry, URL) */
export function slug(name: string): string {
  const s = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return s || 'carte';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ''));
    r.onerror = () => reject(r.error ?? new Error("Lecture de l'image impossible"));
    r.readAsDataURL(blob);
  });
}

type ImgOpts = Omit<ImageExportOptions, 'grid' | 'mode' | 'notes' | 'roofs'>;

function canvasBlob(c: HTMLCanvasElement, mime = 'image/png', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error("Le navigateur n'a pas pu créer l'image d'un toit."))), mime, quality),
  );
}

/** Toits visibles des joueurs, chacun en PNG transparent à la résolution de l'export */
async function roofFiles(level: Level, ppc: number, fileOf: (i: number, r: Roof) => string) {
  const roofs = roofsShown(level, 'player').filter((r) => r.points.length >= 3);
  const placements = roofPlacements(roofs, ppc, fileOf);
  const files: { placement: RoofPlacement; canvas: HTMLCanvasElement; blob: Blob }[] = [];
  for (let i = 0; i < roofs.length; i++) {
    const canvas = roofImageAt(roofs[i], ppc);
    files.push({ placement: placements[i], canvas, blob: await canvasBlob(canvas) });
  }
  return files;
}

/** Tous les toits sur une image transparente de la taille de la carte */
async function roofOverlay(doc: MapDoc, files: Awaited<ReturnType<typeof roofFiles>>, ppc: number): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = Math.round(doc.width * ppc);
  c.height = Math.round(doc.height * ppc);
  const ctx = c.getContext('2d')!;
  for (const f of files) ctx.drawImage(f.canvas, f.placement.x, f.placement.y);
  return canvasBlob(c);
}

/** Image transparente de tous les toits (à poser au-dessus de la carte, par ex. dans Roll20) */
export async function exportRoofOverlay(doc: MapDoc, level: Level, ppc: number) {
  const files = await roofFiles(level, ppc, (i) => `toit-${i + 1}.png`);
  return { blob: await roofOverlay(doc, files, ppc), filename: `${slug(doc.name)}-toits.png`, count: files.length };
}

/** Universal VTT : un seul fichier JSON avec l'image en base64 */
export async function exportDd2vtt(renderer: Renderer, doc: MapDoc, level: Level, opts: ImgOpts) {
  const image = await exportLevelImage(renderer, doc, level, { ...opts, format: 'png', grid: false, mode: 'player', night: false });
  const data = collectVttData(level, getAsset, { mode: 'player' });
  const json = buildDd2vtt(doc, data, { ppc: opts.ppc, imageBase64: await blobToBase64(image), ambientLight: level.ambientLight });
  return {
    blob: new Blob([JSON.stringify(json)], { type: 'application/json' }),
    filename: `${slug(doc.name)}.dd2vtt`,
    data,
  };
}

export const FOUNDRY_FOLDER = 'cartographie-jdr';

export function foundryReadme(
  sceneFile: string,
  imagePath: string,
  hex?: 'pointy' | 'flat',
  notes?: { macroFile: string; count: number },
  roofs = 0,
  secrets: { traps: number; hidden: number } = { traps: 0, hidden: 0 },
) {
  const secretNote =
    secrets.traps || secrets.hidden
      ? `
Secrets du MJ :${
          secrets.traps
            ? `
- Pièges (${secrets.traps}) : chaque piège est une « région » rouge (calque
  Régions), visible du MJ seul. Quand un personnage de joueur y entre, la
  partie se met en pause : à toi de résoudre le piège. Pour le désactiver,
  ouvre la région, onglet Comportements, et coche « Désactivé ». Le détail
  (DD, effet) est dans le journal « Notes MJ » (voir l'étape 4).`
            : ''
        }${
          secrets.hidden
            ? `
- Objets cachés (${secrets.hidden}) : ce sont des tuiles cachées (onglet
  Tuiles). Le MJ les voit en transparence ; quand les joueurs les trouvent,
  clic droit sur la tuile puis l'icône de l'œil pour la révéler.`
            : ''
        }
`
      : '';
  const roofNote = roofs
    ? `
Toits (${roofs}) : chaque toit est une tuile « en surplomb » (onglet Tuiles,
calque du dessus). Quand un personnage entre dans la maison, son toit
s'efface ; il revient quand il ressort. Le MJ voit les toits en
transparence. Pour qu'un toit reste affiché, ouvre la tuile, onglet
« Surplomb », et mets l'occlusion sur « Aucune ». Les images des toits sont
dans le dossier « ${FOUNDRY_FOLDER} » avec la carte : copie-le en entier.
`
    : '';
  const hexNote = hex
    ? `
Grille hexagonale : la scène est réglée en hexagones ${hex === 'pointy' ? 'pointe en haut, lignes impaires décalées (« Hexagonal Rows - Odd »)' : 'à plat, colonnes impaires décalées (« Hexagonal Columns - Odd »)'}.
Si un hexagone dessiné ne tombe pas pile sous la grille de Foundry, vérifie
dans la configuration de la scène que le décalage de la grille est à 0.
`
    : '';
  const notesStep = notes
    ? `
4. Notes du MJ (${notes.count})${secrets.traps ? ', pièges compris' : ''} : onglet Macros (barre du bas), crée une
   macro de type « Script », colle le contenu de « ${notes.macroFile} »
   et exécute-la, scène ouverte. Elle crée le journal « Notes MJ » (caché
   aux joueurs) et une épingle par note sur la carte ; un clic sur une
   épingle ouvre la page de la note. Les notes « visibles des joueurs » vont
   dans un journal à part, que les joueurs peuvent lire.
`
    : '';
  return `Importer la scène dans Foundry VTT (v12)
=========================================

1. Copie le dossier « ${FOUNDRY_FOLDER} » de cette archive dans le dossier
   « Data » de Foundry (sur Forge ou un hébergeur : téléverse l'image dans un
   dossier « ${FOUNDRY_FOLDER} » avec le navigateur de fichiers de Foundry).
   L'image doit se trouver à : ${imagePath}

2. Dans Foundry, onglet Scènes : crée une scène vide (le nom n'a pas
   d'importance), fais un clic droit dessus puis « Importer des données »
   et choisis « ${sceneFile} ».

3. Ouvre la scène : l'image, la grille, les murs, les portes et les lumières
   sont en place. Les portes secrètes ne sont visibles que par le MJ.

${notesStep}
Astuce : si l'image n'apparaît pas, vérifie son chemin dans la configuration
de la scène (onglet Fond).
${secretNote}${roofNote}${hexNote}`;
}

type FoundryOpts = ImgOpts & { withNotes?: boolean; withRoofs?: boolean; withSecrets?: boolean };

/**
 * Un niveau pour Foundry : image (sans toits), images des toits et des objets
 * cachés, données de la scène et notes du MJ. `names` place les fichiers.
 */
async function foundryLevel(
  renderer: Renderer,
  doc: MapDoc,
  level: Level,
  opts: FoundryOpts,
  names: { image: string; roofDir: string; objectDir: string },
  extra: { regions?: Record<string, unknown>[] } = {},
) {
  // la carte part sans toits : ils deviennent des tuiles qui s'effacent
  const image = await exportLevelImage(renderer, doc, level, { ...opts, grid: false, mode: 'player', night: false, roofs: false });
  const files = new Map<string, Blob>([[names.image, image]]);
  const data = collectVttData(level, getAsset, { mode: 'player' });
  const roofs = opts.withRoofs === false ? [] : await roofFiles(level, opts.ppc, (i) => `${names.roofDir}/toit-${String(i + 1).padStart(2, '0')}.png`);
  for (const r of roofs) files.set(r.placement.file, r.blob);
  // objets cachés : une image par sorte d'objet, puis une tuile cachée chacun
  const assetFiles = new Map<string, { path: string; blob: Blob }>();
  const withSecrets = opts.withSecrets !== false;
  const hidden = withSecrets ? hiddenTiles(level, getAsset, (assetId) => `${names.objectDir}/${slug(assetId)}`) : [];
  for (const t of hidden) {
    if (assetFiles.has(t.file)) continue;
    const a = getAsset(level.objects.find((o) => o.id === t.id)!.assetId);
    if (!a) continue;
    const blob = await (await fetch(a.url)).blob();
    const ext = blob.type.includes('svg') ? 'svg' : blob.type.includes('webp') ? 'webp' : blob.type.includes('jpeg') ? 'jpg' : 'png';
    assetFiles.set(t.file, { path: `${t.file}.${ext}`, blob });
  }
  for (const f of assetFiles.values()) files.set(f.path, f.blob);
  const tiles = hidden.filter((t) => assetFiles.has(t.file)).map((t) => ({ ...t, file: assetFiles.get(t.file)!.path }));
  const traps = withSecrets ? (level.traps ?? []).filter((t) => level.layers.some((l) => l.id === t.layerId && l.visible)) : [];
  const scene = buildFoundryScene(doc, data, { ppc: opts.ppc, imagePath: names.image, ambientLight: level.ambientLight, roofs: roofs.map((r) => r.placement), traps, hiddenTiles: tiles });
  if (extra.regions?.length) scene.regions = [...scene.regions, ...(extra.regions as typeof scene.regions)];
  const notes = opts.withNotes === false && !traps.length ? null : buildFoundryNotes(doc, opts.withNotes === false ? { ...level, notes: [] } : level, { ppc: opts.ppc, withTraps: withSecrets });
  return { files, scene, data, notes, roofs: roofs.length, traps: traps.length, hidden: tiles.length };
}

/** Scène Foundry : archive ZIP avec l'image, le JSON de scène et un mode d'emploi */
export async function exportFoundry(renderer: Renderer, doc: MapDoc, level: Level, opts: FoundryOpts) {
  const base = slug(doc.name);
  const imagePath = `${FOUNDRY_FOLDER}/${base}.${opts.format}`;
  const out = await foundryLevel(renderer, doc, level, opts, { image: imagePath, roofDir: `${FOUNDRY_FOLDER}/${base}-toits`, objectDir: `${FOUNDRY_FOLDER}/${base}-objets` });
  const { scene, notes } = out;
  const sceneFile = `fvtt-Scene-${base}.json`;
  const zip = new JSZip();
  for (const [path, blob] of out.files) zip.file(path, blob);
  zip.file(sceneFile, JSON.stringify(scene, null, 2));
  const macroFile = `macro-notes-mj-${base}.js`;
  if (notes) {
    zip.file(macroFile, foundryNotesMacro(doc, notes));
    // le journal seul, pour « Importer des données » sur un journal vide (sans épingles)
    zip.file(`fvtt-JournalEntry-${base}-notes.json`, JSON.stringify(notes.journals[0], null, 2));
  }
  zip.file(
    'LISEZMOI.txt',
    foundryReadme(
      sceneFile,
      imagePath,
      doc.grid.type === 'hex' ? (doc.grid.orientation === 'pointy' ? 'pointy' : 'flat') : undefined,
      notes ? { macroFile, count: notes.notes.length } : undefined,
      out.roofs,
      { traps: out.traps, hidden: out.hidden },
    ),
  );
  return {
    blob: await zip.generateAsync({ type: 'blob' }),
    filename: `${base}-foundry.zip`,
    data: out.data,
    notes: notes?.notes.length ?? 0,
    roofs: out.roofs,
    traps: out.traps,
    hidden: out.hidden,
  };
}

/**
 * Tous les niveaux pour Foundry : une scène par niveau, les escaliers
 * reliés d'une scène à l'autre (régions « Téléporter le jeton »), et une
 * macro qui crée le tout en gardant les identifiants.
 */
export async function exportFoundryLevels(renderer: Renderer, doc: MapDoc, opts: FoundryOpts, onProgress?: (i: number, n: number) => void) {
  const base = slug(doc.name);
  const ids = levelIds(doc);
  const zip = new JSZip();
  const scenes: Record<string, unknown>[] = [];
  const journals: unknown[] = [];
  const pins: { sceneId: string; notes: unknown[] }[] = [];
  const sceneFiles: string[] = [];
  let stairs = 0;
  let notesCount = 0;
  const totals = { roofs: 0, traps: 0, hidden: 0 };
  let data: ReturnType<typeof collectVttData> | null = null;
  for (let i = 0; i < doc.levels.length; i++) {
    onProgress?.(i, doc.levels.length);
    const level = doc.levels[i];
    const prefix = levelFilePrefix(level, i, slug);
    const regions = stairRegions(doc, i, opts.ppc, getAsset, ids);
    stairs += regions.length;
    const out = await foundryLevel(
      renderer,
      doc,
      level,
      opts,
      { image: `${FOUNDRY_FOLDER}/${base}/${prefix}.${opts.format}`, roofDir: `${FOUNDRY_FOLDER}/${base}/${prefix}-toits`, objectDir: `${FOUNDRY_FOLDER}/${base}/objets` },
      { regions },
    );
    for (const [path, blob] of out.files) zip.file(path, blob);
    const scene = {
      ...out.scene,
      _id: ids.scenes[i],
      name: levelSceneName(doc, level),
      navName: level.name,
      navigation: true,
      navOrder: doc.levels.length - i,
      flags: { 'cartographie-jdr': { ...(out.scene.flags['cartographie-jdr'] as object), levelId: level.id, floor: floorOf(level) } },
    };
    scenes.push(scene);
    // sans les régions des escaliers : importé à la main, l'id de la scène change
    const file = `fvtt-Scene-${base}-${prefix}.json`;
    sceneFiles.push(file);
    const { _id: _drop, ...manual } = scene;
    zip.file(file, JSON.stringify({ ...manual, regions: manual.regions.filter((r) => !(r.flags['cartographie-jdr'] as { stairId?: string }).stairId) }, null, 2));
    if (out.notes) {
      journals.push(...out.notes.journals);
      pins.push({ sceneId: ids.scenes[i], notes: out.notes.notes });
      notesCount += out.notes.notes.length;
    }
    totals.roofs += out.roofs;
    totals.traps += out.traps;
    totals.hidden += out.hidden;
    data = data ? mergeVtt(data, out.data) : out.data;
  }
  const macroFile = `macro-creer-niveaux-${base}.js`;
  const ground = doc.levels.findIndex((lv) => floorOf(lv) === 0);
  zip.file(macroFile, foundryLevelsMacro(doc, scenes, { journals, pins }, ids.scenes[ground >= 0 ? ground : 0]));
  zip.file('LISEZMOI.txt', foundryLevelsReadme(doc, FOUNDRY_FOLDER, macroFile, sceneFiles, stairs));
  return {
    blob: await zip.generateAsync({ type: 'blob' }),
    filename: `${base}-${doc.levels.length}-niveaux-foundry.zip`,
    data: data!,
    notes: notesCount,
    stairs,
    levels: doc.levels.length,
    ...totals,
  };
}

function mergeVtt(a: ReturnType<typeof collectVttData>, b: ReturnType<typeof collectVttData>): ReturnType<typeof collectVttData> {
  const out = { ...a } as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(b)) {
    const prev = out[k];
    out[k] = Array.isArray(prev) && Array.isArray(v) ? [...prev, ...v] : typeof prev === 'number' && typeof v === 'number' ? prev + v : prev;
  }
  return out as unknown as ReturnType<typeof collectVttData>;
}

/** Universal VTT, tous les niveaux : un .dd2vtt par niveau dans une archive */
export async function exportDd2vttLevels(renderer: Renderer, doc: MapDoc, opts: ImgOpts, onProgress?: (i: number, n: number) => void) {
  const zip = new JSZip();
  const files: { image: string }[] = [];
  let data: ReturnType<typeof collectVttData> | null = null;
  for (let i = 0; i < doc.levels.length; i++) {
    onProgress?.(i, doc.levels.length);
    const out = await exportDd2vtt(renderer, doc, doc.levels[i], opts);
    const name = `${levelFilePrefix(doc.levels[i], i, slug)}.dd2vtt`;
    zip.file(name, out.blob);
    files.push({ image: name });
    data = data ? mergeVtt(data, out.data) : out.data;
  }
  zip.file('LISEZMOI.txt', levelsReadme(doc, files, opts.ppc, 'dd2vtt'));
  return { blob: await zip.generateAsync({ type: 'blob' }), filename: `${slug(doc.name)}-${doc.levels.length}-niveaux-dd2vtt.zip`, data: data! };
}

/**
 * Image (Eryndral ou autre), tous les niveaux : une image par niveau, les
 * toits séparés de chaque niveau dans un dossier à son nom s'il le faut, et
 * niveaux.json qui décrit les escaliers d'un niveau à l'autre.
 */
export async function exportImageLevels(
  renderer: Renderer,
  doc: MapDoc,
  opts: ImgOpts & Pick<ImageExportOptions, 'grid' | 'mode' | 'notes' | 'night'>,
  roofMode: 'with' | 'without' | 'separate',
  onProgress?: (i: number, n: number) => void,
) {
  const zip = new JSZip();
  const files: { image: string; roofs?: string }[] = [];
  let roofCount = 0;
  for (let i = 0; i < doc.levels.length; i++) {
    onProgress?.(i, doc.levels.length);
    const level = doc.levels[i];
    const prefix = levelFilePrefix(level, i, slug);
    const separate = roofMode === 'separate' && level.roofs.length > 0;
    if (separate) {
      // un dossier par niveau, au format « toits séparés » habituel (carte.png, toits/, toits.json)
      const image = `${prefix}/carte.${opts.format}`;
      zip.file(image, await exportLevelImage(renderer, doc, level, { ...opts, roofs: false }));
      const roofs = await roofFiles(level, opts.ppc, (j) => `toits/toit-${String(j + 1).padStart(2, '0')}.png`);
      for (const f of roofs) zip.file(`${prefix}/${f.placement.file}`, f.blob);
      zip.file(`${prefix}/toits.png`, await roofOverlay(doc, roofs, opts.ppc));
      const manifest = buildRoofManifest(doc, roofs.map((f) => f.placement), { ppc: opts.ppc, mapImage: `carte.${opts.format}`, overlayImage: 'toits.png' });
      zip.file(`${prefix}/toits.json`, JSON.stringify(manifest, null, 2));
      roofCount += roofs.length;
      files.push({ image, roofs: `${prefix}/toits.json` });
    } else {
      const image = `${prefix}.${opts.format}`;
      zip.file(image, await exportLevelImage(renderer, doc, level, { ...opts, roofs: roofMode === 'with' }));
      files.push({ image });
    }
  }
  zip.file('niveaux.json', JSON.stringify(buildLevelsManifest(doc, files, opts.ppc, getAsset, opts.mode), null, 2));
  zip.file('LISEZMOI.txt', levelsReadme(doc, files, opts.ppc, 'image') + (roofCount ? `\nNiveaux avec des toits : un dossier au nom du niveau, avec la carte sans toits\n(carte.*), les toits séparés et toits.json, décrit ci-dessous.\n\n${roofPackReadme(opts.ppc, roofCount)}` : ''));
  const suffix = opts.mode === 'gm' ? '-MJ' : '';
  return { blob: await zip.generateAsync({ type: 'blob' }), filename: `${slug(doc.name)}${suffix}-${doc.levels.length}-niveaux-${opts.ppc}px.zip`, roofs: roofCount };
}

/**
 * Carte sans toits + toits séparés, pour une table virtuelle qui sait les
 * afficher et les effacer elle-même (Eryndral). Archive ZIP :
 *   carte.png (ou .webp)  la carte, sans les toits
 *   toits/toit-01.png …   un PNG transparent par toit, ombre comprise
 *   toits.png             tous les toits sur une image de la taille de la carte
 *   toits.json            place et contour de chaque toit (voir LISEZMOI.txt)
 */
export async function exportRoofPack(renderer: Renderer, doc: MapDoc, level: Level, opts: ImgOpts & Pick<ImageExportOptions, 'grid' | 'mode'>) {
  const map = await exportLevelImage(renderer, doc, level, { ...opts, roofs: false });
  const mapImage = `carte.${opts.format}`;
  const files = await roofFiles(level, opts.ppc, (i) => `toits/toit-${String(i + 1).padStart(2, '0')}.png`);
  const manifest = buildRoofManifest(doc, files.map((f) => f.placement), { ppc: opts.ppc, mapImage, overlayImage: 'toits.png' });
  const zip = new JSZip();
  zip.file(mapImage, map);
  for (const f of files) zip.file(f.placement.file, f.blob);
  zip.file('toits.png', await roofOverlay(doc, files, opts.ppc));
  zip.file('toits.json', JSON.stringify(manifest, null, 2));
  zip.file('LISEZMOI.txt', roofPackReadme(opts.ppc, files.length));
  return { blob: await zip.generateAsync({ type: 'blob' }), filename: `${slug(doc.name)}-toits-separes.zip`, count: files.length };
}

export function roofPackReadme(ppc: number, count: number) {
  return `Carte et toits séparés (Cartographie JDR)
=========================================

carte.*         La carte, SANS les toits : l'intérieur des maisons est visible.
                1 case = ${ppc} px. Aucune grille n'est dessinée.
toits.png       Tous les toits (${count}) sur une image transparente de la
                même taille que la carte : à poser par-dessus, au pixel près.
toits/          Un PNG transparent par toit, ombre portée comprise.
toits.json      Où poser chaque toit, et son contour exact.

Format de toits.json (version 1)
--------------------------------
{
  "format": "cartographie-jdr/toits",
  "version": 1,
  "map": {
    "image": "carte.png",        image de la carte, sans toits
    "width": 3000, "height": 2000,   taille de l'image, en pixels
    "pixelsPerCell": ${ppc},          pixels par case (ou par hexagone)
    "cellsWide": 30, "cellsHigh": 20,
    "grid": "square" | "hex-flat" | "hex-pointy",
    "cellDistance": 1.5, "unit": "m" | "ft" | "km" | "mi"
  },
  "overlay": "toits.png",        tous les toits sur une seule image
  "roofs": [
    {
      "id": "…",                 identifiant stable du toit
      "image": "toits/toit-01.png",
      "x": 120, "y": 80,          coin haut-gauche de l'image sur la carte,
                                  en pixels (peut être négatif au bord)
      "width": 650, "height": 540, taille de l'image, en pixels (dessin 1:1)
      "cells": { "x", "y", "width", "height" }   le même cadre, en cases
      "outline": [[x, y], …],    contour exact du toit (polygone fermé, sans
                                  l'ombre), en pixels de la carte
      "outlineCells": [[x, y], …], le même contour, en cases
      "material": "tiles" | "thatch" | "slate" | "shingles",
      "shape": "hip" | "gable",
      "hide": "fade" | "vision"
    }
  ]
}

Pour afficher les toits dans une table virtuelle
------------------------------------------------
1. Dessine la carte, puis chaque image de toit à (x, y), en taille
   (width, height), dans l'ordre de la liste (le dernier est au-dessus).
2. Un jeton est « sous un toit » si son centre est dans le polygone
   « outline » (test du point dans le polygone ; les coordonnées sont celles
   de l'image de la carte). Ne te sers pas du rectangle de l'image : il
   contient aussi l'ombre, qui déborde sur la rue.
3. "hide": "fade"   -> le toit s'efface entièrement tant qu'un jeton (de
                        joueur) est dessous, et revient quand il ressort.
   "hide": "vision" -> idem, mais Foundry n'efface que la partie que le
                        personnage voit ; à défaut, traite-le comme "fade".
4. Le MJ peut voir les toits en transparence (par exemple à 30 %).
`;
}
