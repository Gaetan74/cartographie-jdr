// Bibliothèque de prefabs : prefabs fournis + prefabs de l'utilisateur
// (gardés dans le navigateur), création depuis la sélection, fichiers d'échange.
import { uid } from '../model/doc';
import {
  buildPrefabFile,
  capturePrefab,
  parsePrefabFile,
  prefabAssetIds,
  type Prefab,
  type PrefabCategory,
  type PrefabFileAsset,
} from '../model/prefab';
import { builtinPrefabs } from '../prefabs/builtin';
import { getAsset } from '../state/assets';
import { currentLevel, useEditor } from '../state/store';
import { downloadBlob, safeFileName } from './carteFile';
import { deleteUserPrefab, getUserAssetBlob, loadUserAssets, putUserAsset, putUserPrefab } from './db';

const st = () => useEditor.getState();

export const PREFAB_EXT = '.prefabs.json';

export function allPrefabs(): Prefab[] {
  return [...builtinPrefabs(), ...st().userPrefabs];
}

export function getPrefab(id: string | null): Prefab | undefined {
  if (!id) return undefined;
  return builtinPrefabs().find((p) => p.id === id) ?? st().userPrefabs.find((p) => p.id === id);
}

/** Ce que la sélection courante emporterait dans un prefab */
export function selectionForPrefab() {
  const sel = st().selection;
  const of = (k: string) => sel.filter((s) => s.kind === k).map((s) => s.id);
  return {
    objects: of('object'),
    walls: of('wall'),
    lights: of('light'),
    notes: of('note'),
    labels: of('label'),
    cliffs: of('cliff'),
    paths: of('path'),
  };
}

export function canSavePrefab(): boolean {
  return Object.values(selectionForPrefab()).some((a) => a.length > 0);
}

/** Enregistre la sélection comme prefab et le prépare pour la pose */
export async function savePrefabFromSelection(opts: { name: string; category: PrefabCategory; includeTerrain: boolean }): Promise<Prefab> {
  const s = st();
  const p = capturePrefab(currentLevel(s), selectionForPrefab(), {
    name: opts.name,
    category: opts.category,
    includeTerrain: opts.includeTerrain,
    tags: opts.name.toLowerCase().split(/\s+/).filter(Boolean),
    mapWidth: s.doc.width,
    mapHeight: s.doc.height,
    getAsset,
  });
  await putUserPrefab(p);
  st().set({
    userPrefabs: [...st().userPrefabs, p],
    placingPrefabId: p.id,
    prefabRotation: 0,
    prefabMirror: false,
    status: `Prefab « ${p.name} » enregistré (${p.width} × ${p.height} cases). Outil Prefab (M) : clique sur la carte pour le reposer.`,
  });
  return p;
}

export async function removePrefab(id: string) {
  await deleteUserPrefab(id);
  st().set({
    userPrefabs: st().userPrefabs.filter((p) => p.id !== id),
    placingPrefabId: st().placingPrefabId === id ? null : st().placingPrefabId,
  });
}

export async function renamePrefab(id: string, name: string) {
  const p = st().userPrefabs.find((x) => x.id === id);
  if (!p || !name.trim()) return;
  const next = { ...p, name: name.trim() };
  await putUserPrefab(next);
  st().set({ userPrefabs: st().userPrefabs.map((x) => (x.id === id ? next : x)) });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(data: string): Promise<Blob> {
  return (await fetch(data)).blob();
}

/** Télécharge des prefabs dans un fichier, avec les images importées qu'ils utilisent */
export async function exportPrefabs(prefabs: Prefab[], fileName?: string) {
  if (!prefabs.length) return;
  const assets: PrefabFileAsset[] = [];
  for (const id of prefabAssetIds(prefabs)) {
    const a = await getUserAssetBlob(id);
    if (a) assets.push({ id, name: a.name, tags: a.tags, footprint: a.footprint, data: await blobToDataUrl(a.blob) });
  }
  const file = buildPrefabFile(prefabs, assets);
  const name = safeFileName(fileName ?? (prefabs.length === 1 ? prefabs[0].name : 'mes-prefabs'));
  downloadBlob(new Blob([JSON.stringify(file)], { type: 'application/json' }), `${name}${PREFAB_EXT}`);
  st().set({ status: `${prefabs.length} prefab(s) exporté(s) dans « ${name}${PREFAB_EXT} ».` });
}

/** Ajoute à la bibliothèque les prefabs d'un fichier (et leurs images) */
export async function importPrefabFile(file: File): Promise<Prefab[]> {
  const { prefabs, assets } = parsePrefabFile(await file.text());
  for (const a of assets) {
    if (!a?.id || typeof a.data !== 'string' || (await getUserAssetBlob(a.id))) continue;
    await putUserAsset({ id: a.id, name: a.name, tags: a.tags ?? [], footprint: a.footprint, blob: await dataUrlToBlob(a.data), createdAt: Date.now() });
  }
  if (assets.length) st().set({ userAssets: await loadUserAssets() });
  const added: Prefab[] = [];
  const known = new Set(allPrefabs().map((p) => p.id));
  for (const raw of prefabs) {
    // un prefab fourni exporté puis réimporté devient une copie personnelle
    const p: Prefab = { ...raw, builtin: undefined, id: raw.id.startsWith('builtin:') ? uid('pf') : raw.id, createdAt: Date.now() + added.length };
    await putUserPrefab(p);
    added.push(p);
    known.add(p.id);
  }
  const ids = new Set(added.map((p) => p.id));
  st().set({
    userPrefabs: [...st().userPrefabs.filter((p) => !ids.has(p.id)), ...added],
    status: `${added.length} prefab(s) importé(s).`,
  });
  return added;
}
