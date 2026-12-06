import { generateMap, type GenOptions } from '../gen';
import { collectAtlas, remapAtlas, seedFromName, type LinkedKind, type LinkedMapKind } from '../model/atlas';
import { REGION_DECOR, createDoc, uid, withGridChoice, type GridChoice } from '../model/doc';
import type { AssetDef, MapDoc, MapTarget } from '../model/types';
import { clampSize } from '../model/target';
import { useEditor } from '../state/store';
import { downloadBlob, packCarte, safeFileName, unpackCarte, usedAssetIds, type PackedAsset } from './carteFile';
import { db, getAllMaps, getMap, getUserAssetBlob, loadUserAssets, putUserAsset, saveMap } from './db';

const st = () => useEditor.getState();

interface BlankOptions {
  name: string;
  width: number;
  height: number;
  base: string;
  region?: boolean;
  grid?: GridChoice;
  target?: MapTarget;
}

function blankDoc(opts: BlankOptions): MapDoc {
  const [width, height] = clampSize(opts.width, opts.height, opts.target);
  const doc = createDoc({ name: opts.name, width, height, target: opts.target });
  doc.levels[0].terrain.baseTextureId = opts.base;
  if (opts.region) {
    // carte de région : une case = 5 km, pas de grille de combat, outils de région en tête
    doc.grid = { type: 'square', cellDistance: 5, unit: 'km' };
    doc.levels[0].name = 'Région';
    doc.decor = { ...REGION_DECOR };
  }
  if (opts.grid) doc.grid = withGridChoice(doc.grid, opts.grid);
  return doc;
}

/** Réglages de l'éditeur adaptés à la carte qu'on vient d'ouvrir */
function viewFor(doc: MapDoc) {
  const region = doc.grid.unit === 'km' || doc.grid.unit === 'mi';
  return { showGrid: !region || doc.grid.type === 'hex' };
}

export async function newMap(opts: BlankOptions) {
  await flushSave();
  const doc = blankDoc(opts);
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

// ─── Atlas : cartes reliées en zoom ───

/** Ouvre une carte de l'atlas (lien de zoom ou fil d'Ariane) */
export async function openMapById(id: string, opts: { from?: string } = {}): Promise<boolean> {
  const cur = st().doc;
  if (id === cur.id) return true;
  await flushSave();
  const doc = await getMap(id);
  if (!doc) {
    st().set({ status: 'Cette carte n\'existe plus dans ce navigateur. Choisis-en une autre ou retire le lien.' });
    return false;
  }
  // première visite par un lien : la carte se range sous celle d'où l'on vient
  const next = opts.from && !doc.parentId && opts.from !== doc.id ? { ...doc, parentId: opts.from } : doc;
  st().loadDoc(next);
  st().set({ ...viewFor(next), tool: st().tool === 'pan' ? 'pan' : 'select' });
  await saveMap(next);
  st().set({ lastSavedAt: Date.now() });
  return true;
}

/** Suit un lien de zoom depuis la carte ouverte */
export function followLink(mapId: string) {
  return openMapById(mapId, { from: st().doc.id });
}

export interface LinkedMapOptions {
  kind: LinkedMapKind;
  name: string;
  size?: GenOptions['size'];
  seed?: string;
}

/**
 * Crée la carte d'un lieu (vierge ou générée), relie le lieu à cette carte
 * puis l'ouvre. Le fil d'Ariane permet ensuite de remonter.
 */
export async function createLinkedMap(target: { kind: LinkedKind; id: string }, opts: LinkedMapOptions): Promise<MapDoc> {
  const parent = st().doc;
  let child: MapDoc;
  if (opts.kind === 'blank') {
    // une carte de détail vise la même table virtuelle que sa carte parente
    child = blankDoc({ name: opts.name, width: 30, height: 20, base: 'grass', target: parent.target });
  } else {
    child = generateMap({ kind: opts.kind, seed: opts.seed || seedFromName(opts.name), size: opts.size ?? 'medium', density: 1, target: parent.target, grid: parent.grid.type === 'hex' && opts.kind === 'region' ? (parent.grid.orientation === 'pointy' ? 'hex-pointy' : 'hex-flat') : undefined });
    child = { ...child, name: opts.name };
  }
  child = { ...child, parentId: parent.id };
  setLink(target, { mapId: child.id });
  await flushSave();
  await saveMap(child);
  await openMapById(child.id);
  st().set({ status: `Carte « ${child.name} » créée et reliée. Le fil d'Ariane en haut permet de remonter.` });
  return child;
}

/** Pose, change ou retire (null) le lien d'un lieu de la carte ouverte */
export function setLink(target: { kind: LinkedKind; id: string }, link: { mapId: string; gmOnly?: boolean } | null) {
  st().editDoc((d) => {
    for (const lv of d.levels) {
      const el = target.kind === 'object' ? lv.objects.find((o) => o.id === target.id) : lv.labels.find((l) => l.id === target.id);
      if (!el) continue;
      if (link) el.link = link.gmOnly ? { mapId: link.mapId, gmOnly: true } : { mapId: link.mapId };
      else delete el.link;
    }
  });
}

/** L'atlas de la carte ouverte : la carte du haut et toutes celles qui en descendent */
export async function currentAtlas(): Promise<MapDoc[]> {
  return collectAtlas(st().doc, getMap, await getAllMaps());
}

export async function saveCarteFile() {
  const { doc } = st();
  await flushSave();
  const atlas = await currentAtlas();
  const ids = usedAssetIds(atlas);
  const packed: PackedAsset[] = [];
  for (const id of ids) {
    const stored = await getUserAssetBlob(id);
    if (stored) packed.push({ id, name: stored.name, tags: stored.tags, footprint: stored.footprint, blob: stored.blob });
  }
  const blob = await packCarte(doc, packed, atlas);
  downloadBlob(blob, `${safeFileName(doc.name)}.carte`);
  const others = atlas.length - 1;
  st().set({ status: `Fichier « ${safeFileName(doc.name)}.carte » enregistré${others > 0 ? ` avec ${others} carte${others > 1 ? 's' : ''} reliée${others > 1 ? 's' : ''}` : ''}.` });
}

export async function openCarteFile(file: File) {
  const unpacked = await unpackCarte(await file.arrayBuffer());
  for (const a of unpacked.assets) {
    if (!(await getUserAssetBlob(a.id))) await putUserAsset({ ...a, createdAt: Date.now() });
  }
  st().set({ userAssets: await loadUserAssets() });
  await flushSave();
  let maps = [unpacked.doc, ...unpacked.atlas.filter((m) => m.id !== unpacked.doc.id)];
  // une carte du même id existe déjà : on importe une copie plutôt que de l'écraser
  const clash = (await db.maps.bulkGet(maps.map((m) => m.id))).some(Boolean);
  if (clash) maps = remapAtlas(maps);
  // la carte ouverte en dernier sera celle du fichier
  for (const m of maps.slice(1)) await saveMap(m);
  const doc = maps[0];
  st().loadDoc(doc);
  st().set(viewFor(doc));
  await saveMap(doc);
  const others = maps.length - 1;
  st().set({ status: `Carte « ${doc.name} » ouverte${others > 0 ? ` avec ${others} carte${others > 1 ? 's' : ''} reliée${others > 1 ? 's' : ''}` : ''}${clash ? ' (copie : elle existait déjà dans ce navigateur)' : ''}.` });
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
