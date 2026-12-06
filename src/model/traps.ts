// Pièges et objets cachés : ce que le MJ voit et que les joueurs ne voient pas
// (tant qu'ils ne l'ont pas découvert). Module pur, testé tel quel.

import type { Layer, Level, PlacedObject, Trap, TrapKind, Vec2 } from './types';

export interface TrapKindDef {
  id: TrapKind;
  /** Nom dans l'interface */
  label: string;
  /** Nom proposé pour un nouveau piège */
  name: string;
  detectDC: number;
  disarmDC: number;
  /** Texte proposé (effet, dégâts) : à adapter au système de jeu */
  text: string;
  /** Lettre ou signe dessiné au centre de la zone */
  glyph: string;
}

export const TRAP_KINDS: TrapKindDef[] = [
  { id: 'pit', label: 'Fosse', name: 'Fosse cachée', detectDC: 15, disarmDC: 15, glyph: '▼', text: 'Le sol cède : chute de 3 m (1d6 contondants).\nSauvegarde de Dextérité DD 15 pour se rattraper au bord.' },
  { id: 'darts', label: 'Fléchettes', name: 'Fléchettes empoisonnées', detectDC: 15, disarmDC: 15, glyph: '⇶', text: 'Une dalle déclenche une volée de fléchettes : +8 au toucher, 1d4 perforants et 2d10 poison (Constitution DD 15, moitié).' },
  { id: 'blade', label: 'Lame', name: 'Lame balancier', detectDC: 15, disarmDC: 15, glyph: '⚔', text: 'Une lame jaillit du plafond : +8 au toucher, 2d10 tranchants.' },
  { id: 'net', label: 'Filet', name: 'Filet', detectDC: 10, disarmDC: 15, glyph: '#', text: 'Un filet tombe sur la zone : entravé jusqu’à se libérer (Force DD 10, ou 5 dégâts tranchants au filet).' },
  { id: 'rune', label: 'Glyphe', name: 'Glyphe de garde', detectDC: 15, disarmDC: 15, glyph: '✶', text: 'Le glyphe explose : 5d8 dégâts de feu dans un rayon de 6 m (Dextérité DD 15, moitié).' },
  { id: 'gas', label: 'Gaz', name: 'Gaz soporifique', detectDC: 15, disarmDC: 15, glyph: '≈', text: 'Un gaz envahit la salle : Constitution DD 13 ou inconscient 10 minutes.' },
  { id: 'rocks', label: 'Éboulement', name: 'Éboulement', detectDC: 15, disarmDC: 15, glyph: '◆', text: 'Le plafond s’effondre : 4d10 contondants (Dextérité DD 15, moitié), terrain difficile ensuite.' },
  { id: 'plate', label: 'Dalle', name: 'Dalle piégée', detectDC: 12, disarmDC: 12, glyph: '■', text: 'Une dalle déclenche un mécanisme (à préciser).' },
];

export const trapKind = (k: TrapKind): TrapKindDef => TRAP_KINDS.find((t) => t.id === k) ?? TRAP_KINDS[TRAP_KINDS.length - 1];

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const dc = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : undefined);

/** Vérifie et complète un piège lu dans un fichier */
export function normalizeTrap(raw: Partial<Trap>): Trap {
  const kind = TRAP_KINDS.some((k) => k.id === raw.kind) ? (raw.kind as TrapKind) : 'plate';
  const detectDC = dc(raw.detectDC);
  const disarmDC = dc(raw.disarmDC);
  return {
    id: String(raw.id ?? ''),
    layerId: String(raw.layerId ?? ''),
    x: num(raw.x, 0),
    y: num(raw.y, 0),
    w: Math.max(0.25, num(raw.w, 1)),
    h: Math.max(0.25, num(raw.h, 1)),
    kind,
    name: typeof raw.name === 'string' ? raw.name : trapKind(kind).name,
    ...(detectDC !== undefined ? { detectDC } : {}),
    ...(disarmDC !== undefined ? { disarmDC } : {}),
    text: typeof raw.text === 'string' ? raw.text : '',
    revealed: !!raw.revealed,
    pauseOnEnter: raw.pauseOnEnter !== false,
  };
}

/** Nouveau piège d'un type donné, avec ses valeurs proposées */
export function newTrap(id: string, layerId: string, kind: TrapKind, rect: { x: number; y: number; w: number; h: number }): Trap {
  const def = trapKind(kind);
  return { id, layerId, ...rect, kind, name: def.name, detectDC: def.detectDC, disarmDC: def.disarmDC, text: def.text, revealed: false, pauseOnEnter: true };
}

function layerOk(layers: Layer[], layerId: string): Layer | undefined {
  const l = layers.find((x) => x.id === layerId);
  return l && l.visible ? l : undefined;
}

/**
 * Pièges affichés. Vue MJ : tous ceux des calques visibles. Vue joueur :
 * seulement ceux que les joueurs ont découverts (c'est le piège qui décide,
 * le calque « Pièges » étant caché aux joueurs).
 */
export function trapsShown(level: Level, mode: 'gm' | 'player'): Trap[] {
  return (level.traps ?? []).filter((t) => {
    const l = layerOk(level.layers, t.layerId);
    if (!l) return false;
    return mode === 'gm' || t.revealed;
  });
}

/** Un objet est-il montré dans ce mode ? (un objet caché n'apparaît qu'au MJ) */
export function objectShown(o: PlacedObject, mode: 'gm' | 'player'): boolean {
  return mode === 'gm' || !o.hidden;
}

export function pointInTrap(t: Trap, p: Vec2): boolean {
  return p.x >= t.x && p.x <= t.x + t.w && p.y >= t.y && p.y <= t.y + t.h;
}

/** Piège le plus haut sous le point */
export function trapAt(traps: Trap[], p: Vec2): Trap | null {
  for (let i = traps.length - 1; i >= 0; i--) if (pointInTrap(traps[i], p)) return traps[i];
  return null;
}

/** Nom affiché du piège (son type, s'il n'a pas de nom) */
export function trapTitle(t: Trap): string {
  const name = t.name.trim() || trapKind(t.kind).label;
  return name;
}

/** « Repérer DD 15 · Désamorcer DD 15 » ; vide si rien n'est précisé */
export function trapDCs(t: Trap): string {
  return [t.detectDC ? `Repérer DD ${t.detectDC}` : '', t.disarmDC ? `Désamorcer DD ${t.disarmDC}` : ''].filter(Boolean).join(' · ');
}

/** Résumé d'un niveau : pièges, portes secrètes, objets cachés */
export function secretsSummary(level: Level) {
  return {
    traps: (level.traps ?? []).length,
    revealedTraps: (level.traps ?? []).filter((t) => t.revealed).length,
    secretDoors: level.openings.filter((o) => o.kind === 'secret').length,
    hiddenObjects: level.objects.filter((o) => o.hidden).length,
  };
}
