import { generateMap, type GenOptions } from '../gen';
import { REGION_DECOR, createDoc, uid, withGridChoice, type GridChoice } from '../model/doc';
import type { AssetDef } from '../model/types';
import { useEditor } from '../state/store';
import { downloadBlob, packCarte, safeFileName, unpackCarte, usedAssetIds, type PackedAsset } from './carteFile';
import { getUserAssetBlob, loadUserAssets, putUserAsset, saveMap } from './db';

const st = () => useEditor.getState();

export async function newMap(opts: { name: string; width: number; height: number; base: string; region?: boolean; grid?: GridChoice }) {
  await flushSave();
  const doc = createDoc({ name: opts.name, width: opts.width, height: opts.height });
  doc.levels[0].terrain.baseTextureId = opts.base;
  if (opts.region) {
    // carte de région : une case = 5 km, pas de grille de combat, outils de région en tête
    doc.grid = { type: 'square', cellDistance: 5, unit: 'km' };
    doc.levels[0].name = 'Région';
    doc.decor = { ...REGION_DECOR };
  }
  if (opts.grid) doc.grid = withGridChoice(doc.grid, opts.grid);
  const hex = doc.grid.type === 'hex';
  st().loadDoc(doc);
  // une région n'affiche pas la grille carrée ; une grille hexagonale, si
  if (opts.region) st().set({ showGrid: hex, tool: 'scatter' });
  else st().set({ showGrid: true });
  await saveMap(doc);
}

/** Crée une nouvelle carte générée : tout y reste modifiable (murs, portes, sols, objets…) */
export async function generateNewMap(opts: GenOptions) {
  await flushSave();
  const doc = generateMap(opts);
  st().loadDoc(doc);
  const region = opts.kind === 'region';
  st().set({ showGrid: !region || doc.grid.type === 'hex', tool: region ? 'scatter' : 'select', status: `Carte générée avec la graine « ${opts.seed} ». Tout se retouche : murs, portes, sols, objets, tracés, textes.` });
  await saveMap(doc);
  return doc;
}

/** Enregistre tout de suite (utilisé avant de changer de carte) */
export async function flushSave() {
  const { doc } = st();
  await saveMap(doc);
  st().set({ lastSavedAt: Date.now() });
}

export async function saveCarteFile() {
  const { doc } = st();
  const ids = usedAssetIds(doc);
  const packed: PackedAsset[] = [];
  for (const id of ids) {
    const stored = await getUserAssetBlob(id);
    if (stored) packed.push({ id, name: stored.name, tags: stored.tags, footprint: stored.footprint, blob: stored.blob });
  }
  const blob = await packCarte(doc, packed);
  downloadBlob(blob, `${safeFileName(doc.name)}.carte`);
  st().set({ status: `Fichier « ${safeFileName(doc.name)}.carte » enregistré.` });
}

export async function openCarteFile(file: File) {
  const { doc, assets } = await unpackCarte(await file.arrayBuffer());
  for (const a of assets) {
    if (!(await getUserAssetBlob(a.id))) await putUserAsset({ ...a, createdAt: Date.now() });
  }
  st().set({ userAssets: await loadUserAssets() });
  await flushSave();
  st().loadDoc(doc);
  await saveMap(doc);
  st().set({ status: `Carte « ${doc.name} » ouverte.` });
}

function imageSize(blob: Blob): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      resolve({ w: img.naturalWidth, h: img.naturalHeight });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Image illisible'));
    };
    img.src = url;
  });
}

/**
 * Ajoute des images à « Mes assets ». L'empreinte en cases est estimée à
 * partir d'une densité courante des packs (200 px par case) ; on peut
 * ensuite ajuster l'échelle de chaque objet posé.
 */
export async function importImages(files: FileList | File[], pxPerCell = 200): Promise<AssetDef[]> {
  const added: AssetDef[] = [];
  const rejected: string[] = [];
  for (const file of Array.from(files)) {
    if (!/^image\/(png|webp|jpeg|svg\+xml|gif)$/.test(file.type)) {
      rejected.push(file.name);
      continue;
    }
    try {
      const { w, h } = await imageSize(file);
      const footprint = {
        w: Math.max(0.5, Math.round((w / pxPerCell) * 2) / 2),
        h: Math.max(0.5, Math.round((h / pxPerCell) * 2) / 2),
      };
      const name = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Image';
      added.push(
        await putUserAsset({
          id: uid('img'),
          name,
          tags: name.toLowerCase().split(/\s+/),
          footprint,
          blob: file,
          createdAt: Date.now(),
        }),
      );
    } catch {
      rejected.push(file.name);
    }
  }
  st().set({ userAssets: await loadUserAssets() });
  if (rejected.length) st().set({ status: `Non importé (format non pris en charge) : ${rejected.join(', ')}` });
  else if (added.length) st().set({ status: `${added.length} image(s) ajoutée(s) à « Mes assets ».` });
  return added;
}

/** Range un objet généré par IA dans « Mes assets » et le prend en main pour le poser */
export async function addGeneratedAsset(a: { blob: Blob; name: string; tags: string[]; footprint: { w: number; h: number }; description: string; model: string }): Promise<AssetDef> {
  const def = await putUserAsset({
    id: uid('ia'),
    name: a.name,
    tags: a.tags,
    footprint: a.footprint,
    blob: a.blob,
    createdAt: Date.now(),
    origin: { kind: 'ia', description: a.description, model: a.model },
  });
  st().set({ userAssets: await loadUserAssets() });
  return def;
}
