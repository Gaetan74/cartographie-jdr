import { normalizeDoc } from '../model/doc';
import Dexie, { type EntityTable } from 'dexie';
import type { Prefab } from '../model/prefab';
import type { AssetDef, MapDoc } from '../model/types';

export interface StoredMap {
  id: string;
  name: string;
  updatedAt: number;
  doc: MapDoc;
}

/** Image importée par l'utilisateur, gardée dans le navigateur */
export interface StoredAsset {
  id: string;
  name: string;
  tags: string[];
  footprint: { w: number; h: number };
  blob: Blob;
  createdAt: number;
  /** Objet créé par IA : description et modèle, pour le retrouver ou le refaire */
  origin?: { kind: 'ia'; description: string; model: string };
}

class CartoDB extends Dexie {
  maps!: EntityTable<StoredMap, 'id'>;
  assets!: EntityTable<StoredAsset, 'id'>;
  meta!: EntityTable<{ key: string; value: string }, 'key'>;
  prefabs!: EntityTable<Prefab, 'id'>;

  constructor() {
    super('cartographie-jdr');
    this.version(1).stores({
      maps: 'id, updatedAt',
      assets: 'id, createdAt',
      meta: 'key',
    });
    // v2 : bibliothèque de prefabs
    this.version(2).stores({
      maps: 'id, updatedAt',
      assets: 'id, createdAt',
      meta: 'key',
      prefabs: 'id, createdAt',
    });
  }
}

export const db = new CartoDB();

export async function saveMap(doc: MapDoc): Promise<void> {
  await db.maps.put({ id: doc.id, name: doc.name, updatedAt: doc.updatedAt, doc });
  await db.meta.put({ key: 'lastMapId', value: doc.id });
}

/**
 * Complète une carte enregistrée par une version plus ancienne de l'éditeur
 * (calques et listes ajoutés depuis, comme les toits). Sans cela, l'outil
 * qui lit la nouvelle liste plante sur une carte d'avant.
 */
export function upgradeStored(doc: MapDoc): MapDoc {
  try {
    return normalizeDoc(doc);
  } catch {
    return doc;
  }
}

export async function loadLastMap(): Promise<MapDoc | null> {
  const last = await db.meta.get('lastMapId');
  if (last) {
    const m = await db.maps.get(last.value);
    if (m) return upgradeStored(m.doc);
  }
  const newest = await db.maps.orderBy('updatedAt').last();
  return newest ? upgradeStored(newest.doc) : null;
}

export interface MapSummary {
  id: string;
  name: string;
  updatedAt: number;
  /** Carte « au-dessus » dans l'atlas */
  parentId?: string;
  /** Nombre de lieux reliés à une autre carte */
  links: number;
}

export async function listMaps(): Promise<MapSummary[]> {
  const all = await db.maps.orderBy('updatedAt').reverse().toArray();
  return all.map(({ id, name, updatedAt, doc }) => ({
    id,
    name,
    updatedAt,
    parentId: doc.parentId,
    links: doc.levels.reduce((n, lv) => n + lv.objects.filter((o) => o.link).length + lv.labels.filter((l) => l.link).length, 0),
  }));
}

export async function getAllMaps(): Promise<MapDoc[]> {
  return (await db.maps.toArray()).map((m) => upgradeStored(m.doc));
}

export async function getMap(id: string): Promise<MapDoc | null> {
  const m = await db.maps.get(id);
  return m ? upgradeStored(m.doc) : null;
}

export async function deleteMap(id: string): Promise<void> {
  await db.maps.delete(id);
}

const urlCache = new Map<string, string>();

export function storedAssetToDef(a: StoredAsset): AssetDef {
  let url = urlCache.get(a.id);
  if (!url) {
    url = URL.createObjectURL(a.blob);
    urlCache.set(a.id, url);
  }
  return { id: a.id, name: a.name, category: 'perso', tags: a.tags, footprint: a.footprint, url, builtin: false };
}

export async function loadUserAssets(): Promise<AssetDef[]> {
  const all = await db.assets.orderBy('createdAt').toArray();
  return all.map(storedAssetToDef);
}

export async function putUserAsset(a: StoredAsset): Promise<AssetDef> {
  await db.assets.put(a);
  return storedAssetToDef(a);
}

export async function getUserAssetBlob(id: string): Promise<StoredAsset | undefined> {
  return db.assets.get(id);
}

export async function deleteUserAsset(id: string): Promise<void> {
  await db.assets.delete(id);
  const url = urlCache.get(id);
  if (url) URL.revokeObjectURL(url);
  urlCache.delete(id);
}

export async function loadUserPrefabs(): Promise<Prefab[]> {
  return db.prefabs.orderBy('createdAt').toArray();
}

export async function putUserPrefab(p: Prefab): Promise<void> {
  await db.prefabs.put(p);
}

export async function deleteUserPrefab(id: string): Promise<void> {
  await db.prefabs.delete(id);
}
