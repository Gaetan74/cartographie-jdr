import JSZip from 'jszip';
import { normalizeDoc } from '../model/doc';
import type { MapDoc } from '../model/types';

/**
 * Fichier projet .carte : une archive zip contenant
 *  - map.json      : le document
 *  - assets.json   : la description des images importées utilisées
 *  - assets/<id>   : ces images
 *  - atlas/<id>.json : les autres cartes de l'atlas (cartes reliées en zoom)
 */
export interface PackedAsset {
  id: string;
  name: string;
  tags: string[];
  footprint: { w: number; h: number };
  blob: Blob;
}

export const CARTE_MIME = 'application/x-carte+zip';

export async function packCarte(doc: MapDoc, assets: PackedAsset[], atlas: MapDoc[] = []): Promise<Blob> {
  const zip = new JSZip();
  zip.file('map.json', JSON.stringify(doc));
  for (const m of atlas) if (m.id !== doc.id) zip.file(`atlas/${m.id}.json`, JSON.stringify(m));
  zip.file(
    'assets.json',
    JSON.stringify(assets.map(({ id, name, tags, footprint, blob }) => ({ id, name, tags, footprint, type: blob.type }))),
  );
  for (const a of assets) zip.file(`assets/${a.id}`, a.blob);
  return zip.generateAsync({ type: 'blob', mimeType: CARTE_MIME, compression: 'DEFLATE' });
}

export async function unpackCarte(data: Blob | ArrayBuffer | Uint8Array): Promise<{ doc: MapDoc; assets: PackedAsset[]; atlas: MapDoc[] }> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new Error("Ce fichier n'est pas un fichier .carte valide.");
  }
  const mapFile = zip.file('map.json');
  if (!mapFile) throw new Error('Le fichier .carte ne contient pas de carte (map.json manquant).');
  const doc = normalizeDoc(JSON.parse(await mapFile.async('string')));
  const assets: PackedAsset[] = [];
  const index = zip.file('assets.json');
  if (index) {
    const list = JSON.parse(await index.async('string')) as (Omit<PackedAsset, 'blob'> & { type: string })[];
    for (const a of list) {
      const f = zip.file(`assets/${a.id}`);
      if (!f) continue;
      const bytes = await f.async('uint8array');
      assets.push({ id: a.id, name: a.name, tags: a.tags ?? [], footprint: a.footprint, blob: new Blob([bytes as BlobPart], { type: a.type || 'image/png' }) });
    }
  }
  const atlas: MapDoc[] = [];
  for (const f of zip.file(/^atlas\/[^/]+\.json$/)) {
    try {
      atlas.push(normalizeDoc(JSON.parse(await f.async('string'))));
    } catch {
      // une carte abîmée ne doit pas empêcher d'ouvrir les autres
    }
  }
  return { doc, assets, atlas };
}

/** Ids des assets importés utilisés par la carte (ou par toutes les cartes données) */
export function usedAssetIds(doc: MapDoc | MapDoc[]): Set<string> {
  const ids = new Set<string>();
  for (const d of Array.isArray(doc) ? doc : [doc]) for (const lv of d.levels) for (const o of lv.objects) ids.add(o.assetId);
  return ids;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function safeFileName(name: string): string {
  return (name.trim() || 'carte').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80);
}
