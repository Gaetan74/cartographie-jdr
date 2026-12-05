// Fichiers d'export pour tables virtuelles (partie navigateur).
import JSZip from 'jszip';
import type { Renderer } from 'pixi.js';
import type { Level, MapDoc } from '../model/types';
import { getAsset } from '../state/assets';
import { exportLevelImage, type ImageExportOptions } from './exportImage';
import { buildDd2vtt, buildFoundryScene, collectVttData } from './vttExport';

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

type ImgOpts = Omit<ImageExportOptions, 'grid' | 'mode'>;

/** Universal VTT : un seul fichier JSON avec l'image en base64 */
export async function exportDd2vtt(renderer: Renderer, doc: MapDoc, level: Level, opts: ImgOpts) {
  const image = await exportLevelImage(renderer, doc, level, { ...opts, format: 'png', grid: false, mode: 'player' });
  const data = collectVttData(level, getAsset, { mode: 'player' });
  const json = buildDd2vtt(doc, data, { ppc: opts.ppc, imageBase64: await blobToBase64(image), ambientLight: level.ambientLight });
  return {
    blob: new Blob([JSON.stringify(json)], { type: 'application/json' }),
    filename: `${slug(doc.name)}.dd2vtt`,
    data,
  };
}

export const FOUNDRY_FOLDER = 'cartographie-jdr';

export function foundryReadme(sceneFile: string, imagePath: string, hex?: 'pointy' | 'flat') {
  const hexNote = hex
    ? `
Grille hexagonale : la scène est réglée en hexagones ${hex === 'pointy' ? 'pointe en haut, lignes impaires décalées (« Hexagonal Rows - Odd »)' : 'à plat, colonnes impaires décalées (« Hexagonal Columns - Odd »)'}.
Si un hexagone dessiné ne tombe pas pile sous la grille de Foundry, vérifie
dans la configuration de la scène que le décalage de la grille est à 0.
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

Astuce : si l'image n'apparaît pas, vérifie son chemin dans la configuration
de la scène (onglet Fond).
${hexNote}`;
}

/** Scène Foundry : archive ZIP avec l'image, le JSON de scène et un mode d'emploi */
export async function exportFoundry(renderer: Renderer, doc: MapDoc, level: Level, opts: ImgOpts) {
  const image = await exportLevelImage(renderer, doc, level, { ...opts, grid: false, mode: 'player' });
  const base = slug(doc.name);
  const imagePath = `${FOUNDRY_FOLDER}/${base}.${opts.format}`;
  const data = collectVttData(level, getAsset, { mode: 'player' });
  const scene = buildFoundryScene(doc, data, { ppc: opts.ppc, imagePath, ambientLight: level.ambientLight });
  const sceneFile = `fvtt-Scene-${base}.json`;
  const zip = new JSZip();
  zip.file(imagePath, image);
  zip.file(sceneFile, JSON.stringify(scene, null, 2));
  zip.file('LISEZMOI.txt', foundryReadme(sceneFile, imagePath, doc.grid.type === 'hex' ? (doc.grid.orientation === 'pointy' ? 'pointy' : 'flat') : undefined));
  return {
    blob: await zip.generateAsync({ type: 'blob' }),
    filename: `${base}-foundry.zip`,
    data,
  };
}
