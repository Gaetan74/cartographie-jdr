// Semis « un groupe par hexagone » : sur une grille hexagonale, les cartes
// de région posent un symbole (montagne, colline…) ou un bosquet d'arbres
// au centre de chaque hexagone. Utilisé par l'outil Semis et par le générateur.

import { hexCenter, type HexCell, type HexOrientation } from './hex';
import type { Vec2 } from './types';

export interface HexScatterItem {
  assetId: string;
  position: Vec2;
  scale: number;
  mirror: boolean;
}

const PATTERNS: Vec2[][] = [
  [{ x: 0, y: 0.02 }],
  [
    { x: -0.19, y: -0.07 },
    { x: 0.19, y: 0.09 },
  ],
  [
    { x: 0, y: -0.17 },
    { x: -0.21, y: 0.12 },
    { x: 0.21, y: 0.12 },
  ],
  [
    { x: -0.19, y: -0.17 },
    { x: 0.19, y: -0.15 },
    { x: -0.17, y: 0.17 },
    { x: 0.2, y: 0.19 },
  ],
];

/** Nombre de symboles par hexagone : un gros symbole, ou un bosquet de petits */
export function hexScatterCount(spacing: number, density: number): number {
  const base = spacing >= 1.1 ? 1 : spacing >= 0.7 ? 2 : 3;
  return Math.max(1, Math.min(4, Math.round(base * Math.min(1.35, Math.max(0.4, density)))));
}

/**
 * Symboles d'un hexagone. `footprint` donne l'empreinte d'un asset (en cases)
 * pour l'ajuster à l'hexagone ; `scale` multiplie le tout.
 */
export function hexScatterItems(
  o: HexOrientation,
  cell: HexCell,
  set: { assets: string[]; spacing: number },
  opts: { density: number; scale: number; rand: () => number; footprint: (assetId: string) => { w: number; h: number } },
): HexScatterItem[] {
  const n = hexScatterCount(set.spacing, opts.density);
  const c = hexCenter(o, cell.col, cell.row);
  const r = opts.rand;
  const out: HexScatterItem[] = [];
  for (const off of PATTERNS[n - 1]) {
    const assetId = set.assets[Math.floor(r() * set.assets.length)];
    const fp = opts.footprint(assetId);
    const size = Math.max(fp.w, fp.h, 0.5);
    // un seul symbole remplit l'hexagone ; un bosquet, un peu plus de la moitié
    const fit = (n === 1 ? 1.15 : 0.6) / size;
    out.push({
      assetId,
      position: { x: Math.round((c.x + off.x + (r() - 0.5) * 0.08) * 100) / 100, y: Math.round((c.y + off.y + (r() - 0.5) * 0.08) * 100) / 100 },
      scale: Math.round(fit * opts.scale * (0.9 + r() * 0.2) * 100) / 100,
      mirror: r() < 0.5,
    });
  }
  // de haut en bas : les symboles vus de côté se recouvrent correctement
  return out.sort((a, b) => a.position.y - b.position.y);
}
