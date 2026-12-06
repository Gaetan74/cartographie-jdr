// Point d'entrée de la génération procédurale.
import type { MapDoc, MapTarget } from '../model/types';
import { maxCells } from '../model/target';
import type { GridChoice } from '../model/doc';
import { generateCave, generateDungeon } from './dungeon';
import { generateRegion, type RegionShape } from './region';
import { generateVillage } from './village';

export type GenKind = 'dungeon' | 'cave' | 'village' | 'region';
export type GenSize = 'small' | 'medium' | 'large';

export interface GenOptions {
  kind: GenKind;
  seed: string;
  size: GenSize;
  /** 0.5 (clairsemé) – 1.5 (foisonnant) */
  density: number;
  /** Village : une rivière traverse le village */
  river?: boolean;
  /** Région : forme des terres */
  shape?: RegionShape;
  /** Région : grille hexagonale (un terrain et un symbole par hexagone) */
  grid?: GridChoice;
  /** Table virtuelle visée : Eryndral borne la carte à 60 × 60 cases */
  target?: MapTarget;
}

export const GEN_KINDS: { id: GenKind; name: string; hint: string }[] = [
  { id: 'dungeon', name: 'Donjon', hint: 'Salles et couloirs, portes (dont secrètes), torches, mobilier selon la salle. Une case = 1,5 m.' },
  { id: 'cave', name: 'Caverne', hint: 'Galeries naturelles, flaques, éboulis, campement et trésor. Une case = 1,5 m.' },
  { id: 'village', name: 'Village', hint: 'Route, place, maisons meublées avec portes et fenêtres, taverne, arbres, rivière et pont. Une case = 1,5 m.' },
  { id: 'region', name: 'Région', hint: 'Côtes, montagnes, forêts, rivières, villes reliées par des routes, noms de lieux. Une case = 5 km.' },
];

export const GEN_SIZES: Record<GenKind, Record<GenSize, [number, number]>> = {
  dungeon: { small: [30, 22], medium: [42, 30], large: [58, 40] },
  cave: { small: [30, 22], medium: [42, 30], large: [58, 40] },
  village: { small: [40, 30], medium: [56, 40], large: [72, 52] },
  region: { small: [48, 32], medium: [64, 44], large: [84, 58] },
};

/** Taille générée (en cases), bornée par la cible de la carte */
export function genSize(kind: GenKind, size: GenSize, target?: MapTarget): [number, number] {
  const [w, h] = GEN_SIZES[kind][size];
  const m = maxCells(target);
  return [Math.min(w, m), Math.min(h, m)];
}

export function generateMap(opts: GenOptions): MapDoc {
  const [width, height] = genSize(opts.kind, opts.size, opts.target);
  const base = { seed: opts.seed, width, height, density: opts.density };
  const doc = (() => {
    switch (opts.kind) {
      case 'dungeon':
        return generateDungeon(base);
      case 'cave':
        return generateCave(base);
      case 'village':
        return generateVillage({ ...base, river: opts.river ?? true });
      case 'region':
        return generateRegion({ ...base, shape: opts.shape ?? 'continent', grid: opts.grid ?? 'square' });
    }
  })();
  return opts.target ? { ...doc, target: opts.target } : doc;
}
