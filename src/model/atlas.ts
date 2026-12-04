// Atlas : des cartes reliées entre elles par des liens de zoom.
// Une région contient des villes et des donjons ; chaque lieu peut ouvrir
// sa propre carte, qui garde le souvenir de sa carte « parente ».

import { pointInObject } from '../tools/hit';
import { pointInLabel } from '../render/labelDecor';
import type { GenKind } from '../gen';
import { uid } from './doc';
import type { AssetDef, Layer, Level, MapDoc, MapLink, Vec2 } from './types';

export type LinkedKind = 'object' | 'label';

export interface LinkedPlace {
  kind: LinkedKind;
  id: string;
  levelIndex: number;
  link: MapLink;
  /** Centre du lieu, en cases */
  position: Vec2;
}

/** Tous les lieux reliés d'une carte */
export function linksOf(doc: MapDoc): LinkedPlace[] {
  const out: LinkedPlace[] = [];
  doc.levels.forEach((lv, levelIndex) => {
    for (const o of lv.objects) if (o.link) out.push({ kind: 'object', id: o.id, levelIndex, link: o.link, position: o.position });
    for (const l of lv.labels) if (l.link) out.push({ kind: 'label', id: l.id, levelIndex, link: l.link, position: l.position });
  });
  return out;
}

/** Ids des cartes vers lesquelles pointe une carte */
export function linkedMapIds(doc: MapDoc): string[] {
  return [...new Set(linksOf(doc).map((l) => l.link.mapId))];
}

const visibleFor = (layers: Layer[], id: string, mode: 'gm' | 'player') => {
  const l = layers.find((x) => x.id === id);
  return !!l && l.visible && (mode === 'gm' || l.playerVisible);
};

/** Le lien est-il utilisable dans ce mode d'affichage ? */
export function linkUsable(link: MapLink | undefined, mode: 'gm' | 'player'): link is MapLink {
  return !!link && (mode === 'gm' || !link.gmOnly);
}

/**
 * Lieu relié sous le curseur (le plus haut d'abord). Les calques verrouillés
 * restent cliquables : on navigue, on ne modifie rien. En vue joueur, les
 * calques MJ et les liens réservés au MJ sont ignorés.
 */
export function linkAt(
  level: Level,
  p: Vec2,
  getAsset: (id: string) => AssetDef | undefined,
  mode: 'gm' | 'player',
): { kind: LinkedKind; id: string; link: MapLink } | null {
  const ok = (layerId: string) => visibleFor(level.layers, layerId, mode);
  for (let i = level.labels.length - 1; i >= 0; i--) {
    const l = level.labels[i];
    if (linkUsable(l.link, mode) && ok(l.layerId) && pointInLabel(l, p)) return { kind: 'label', id: l.id, link: l.link };
  }
  const order = level.layers.map((l) => l.id);
  const objects = level.objects
    .map((o, i) => ({ o, i, li: order.indexOf(o.layerId) }))
    .sort((a, b) => b.li - a.li || b.i - a.i);
  for (const { o } of objects) {
    if (linkUsable(o.link, mode) && ok(o.layerId) && pointInObject(o, getAsset(o.assetId), p)) return { kind: 'object', id: o.id, link: o.link };
  }
  return null;
}

/** Nom proposé pour la carte d'un lieu : le texte, ou le nom du symbole */
export function placeName(level: Level, kind: LinkedKind, id: string, getAsset: (id: string) => AssetDef | undefined): string {
  if (kind === 'label') return level.labels.find((l) => l.id === id)?.text.trim() || 'Lieu';
  const o = level.objects.find((x) => x.id === id);
  if (!o) return 'Lieu';
  // un nom posé tout près du symbole est le vrai nom du lieu
  const near = level.labels
    .filter((l) => l.text.trim() && Math.hypot(l.position.x - o.position.x, l.position.y - o.position.y) <= 3)
    .sort((a, b) => Math.hypot(a.position.x - o.position.x, a.position.y - o.position.y) - Math.hypot(b.position.x - o.position.x, b.position.y - o.position.y))[0];
  return near?.text.trim() || getAsset(o.assetId)?.name || 'Lieu';
}

export type LinkedMapKind = 'blank' | Exclude<GenKind, 'region'> | 'region';

/** Type de carte proposé pour un lieu, d'après le symbole (village → plan de village…) */
export function guessLinkedKind(asset: AssetDef | undefined): LinkedMapKind {
  if (!asset) return 'blank';
  const tags = new Set([asset.id, ...asset.tags]);
  const has = (...t: string[]) => t.some((x) => tags.has(x));
  if (has('grotte', 'caverne', 'antre', 'mine')) return 'cave';
  if (has('ruines', 'donjon', 'tour', 'temple', 'cimetière', 'château', 'forteresse', 'abbaye')) return 'dungeon';
  if (has('village', 'ville', 'hameau', 'cité', 'port', 'moulin', 'camp', 'oasis')) return 'village';
  return 'blank';
}

/** Graine stable tirée du nom du lieu : la même ville donne le même plan */
export function seedFromName(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'lieu'
  );
}

type GetDoc = (id: string) => Promise<MapDoc | null | undefined>;

/**
 * Chemin depuis la carte du haut jusqu'à `doc` (inclus), en suivant les
 * cartes parentes. Les boucles et les parents supprimés arrêtent la remontée.
 */
export async function ancestry(doc: MapDoc, get: GetDoc): Promise<{ id: string; name: string }[]> {
  const chain = [{ id: doc.id, name: doc.name }];
  const seen = new Set([doc.id]);
  let parentId = doc.parentId;
  while (parentId && !seen.has(parentId) && chain.length < 32) {
    const p = await get(parentId);
    if (!p) break;
    chain.unshift({ id: p.id, name: p.name });
    seen.add(p.id);
    parentId = p.parentId;
  }
  return chain;
}

/**
 * Toutes les cartes de l'atlas de `doc` : on remonte jusqu'à la carte du
 * haut, puis on suit les liens (et les cartes filles) vers le bas.
 * `doc` lui-même est pris tel quel (il peut être plus récent que la base).
 */
export async function collectAtlas(doc: MapDoc, get: GetDoc, all?: MapDoc[]): Promise<MapDoc[]> {
  const fetch = async (id: string) => (id === doc.id ? doc : await get(id));
  const chain = await ancestry(doc, get);
  const found = new Map<string, MapDoc>();
  const queue = [chain[0].id];
  // cartes rattachées par leur parent, même si le lien a été retiré
  const children = new Map<string, string[]>();
  for (const m of all ?? []) {
    if (!m.parentId) continue;
    children.set(m.parentId, [...(children.get(m.parentId) ?? []), m.id]);
  }
  while (queue.length && found.size < 500) {
    const id = queue.shift()!;
    if (found.has(id)) continue;
    const d = await fetch(id);
    if (!d) continue;
    found.set(id, d);
    for (const next of [...linkedMapIds(d), ...(children.get(id) ?? [])]) if (!found.has(next)) queue.push(next);
  }
  if (!found.has(doc.id)) found.set(doc.id, doc);
  return [...found.values()];
}

/**
 * Donne de nouveaux ids à toutes les cartes d'un atlas importé, en
 * réécrivant les liens et les parents : un atlas réimporté ne remplace
 * jamais en silence des cartes déjà présentes dans le navigateur.
 */
export function remapAtlas(docs: MapDoc[]): MapDoc[] {
  const ids = new Map(docs.map((d) => [d.id, uid('map')]));
  const re = (id: string | undefined) => (id && ids.has(id) ? ids.get(id)! : id);
  return docs.map((d) => ({
    ...d,
    id: ids.get(d.id)!,
    ...(d.parentId ? { parentId: re(d.parentId) } : {}),
    levels: d.levels.map((lv) => ({
      ...lv,
      objects: lv.objects.map((o) => (o.link ? { ...o, link: { ...o.link, mapId: re(o.link.mapId)! } } : o)),
      labels: lv.labels.map((l) => (l.link ? { ...l, link: { ...l.link, mapId: re(l.link.mapId)! } } : l)),
    })),
  }));
}

/** Cartes affichées comme un arbre : chaque carte suivie de ses cartes filles */
export function atlasTree<T extends { id: string; parentId?: string }>(maps: T[]): { map: T; depth: number }[] {
  const byId = new Set(maps.map((m) => m.id));
  const kids = new Map<string, T[]>();
  const roots: T[] = [];
  for (const m of maps) {
    if (m.parentId && byId.has(m.parentId) && m.parentId !== m.id) kids.set(m.parentId, [...(kids.get(m.parentId) ?? []), m]);
    else roots.push(m);
  }
  const out: { map: T; depth: number }[] = [];
  const seen = new Set<string>();
  const walk = (m: T, depth: number) => {
    if (seen.has(m.id)) return;
    seen.add(m.id);
    out.push({ map: m, depth });
    for (const k of kids.get(m.id) ?? []) walk(k, depth + 1);
  };
  roots.forEach((r) => walk(r, 0));
  // cartes prises dans une boucle de parents : on les montre quand même
  for (const m of maps) walk(m, 0);
  return out;
}
