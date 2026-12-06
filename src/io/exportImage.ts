import { Container, Rectangle, type Renderer } from 'pixi.js';
import type { Level, MapDoc } from '../model/types';
import { getAsset } from '../state/assets';
import { assetTexture } from '../render/assetTextures';
import { CELL, MapScene } from '../render/scene';
import { labelFontsReady } from '../render/labelDecor';
import { composeTerrain } from '../render/terrainCompose';
import { lightmapCanvas } from '../render/lighting';
import { collectLights, layerShown } from '../model/lights';
import { roofsShown, underRoof } from '../model/roofs';
import { ambianceCanvas, fogCanvas, glowCanvas } from '../render/ambiance';

export interface ImageExportOptions {
  /** Pixels par case : c'est la valeur à donner à Eryndral ou à la table virtuelle */
  ppc: number;
  format: 'png' | 'webp';
  /** 0–1, WebP seulement */
  quality: number;
  /** Grille dessinée sur l'image */
  grid: boolean;
  mode: 'gm' | 'player';
  /** Lavis, vignettage et grain de papier */
  ambiance: boolean;
  /**
   * Repères numérotés des notes MJ sur l'image (vue MJ : toutes les notes ;
   * vue joueur : celles marquées « visibles des joueurs »). Défaut : non.
   */
  notes?: boolean;
  /**
   * Nuit : l'image est assombrie selon la lumière ambiante du niveau, et
   * éclairée par les lumières et objets lumineux. Défaut : non (les tables
   * virtuelles gèrent elles-mêmes la nuit).
   */
  night?: boolean;
  /**
   * Toits peints sur l'image. Défaut : non (les exports pour tables
   * virtuelles livrent les toits à part, pour qu'ils puissent s'effacer).
   */
  roofs?: boolean;
}

/** Taille maximale d'image acceptée par les navigateurs (côté et surface) */
export const MAX_SIDE = 16384;
export const MAX_AREA = 16384 * 16384;

export function exportSize(doc: MapDoc, ppc: number) {
  return { width: Math.round(doc.width * ppc), height: Math.round(doc.height * ppc) };
}

export function checkExportSize(doc: MapDoc, ppc: number): string | null {
  const { width, height } = exportSize(doc, ppc);
  if (width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_AREA) {
    return `Image trop grande (${width} × ${height} px). Baisse le nombre de pixels par case.`;
  }
  return null;
}

/**
 * Rend un niveau en image. Le terrain est composé directement à la
 * résolution d'export ; le reste est rendu par Pixi en tuiles (pour dépasser
 * la taille maximale de texture de la carte graphique), puis assemblé.
 */
export async function exportLevelImage(
  renderer: Renderer,
  doc: MapDoc,
  level: Level,
  opts: ImageExportOptions,
): Promise<Blob> {
  const err = checkExportSize(doc, opts.ppc);
  if (err) throw new Error(err);
  const { width, height } = exportSize(doc, opts.ppc);

  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const ctx = out.getContext('2d')!;

  const terrainLayer = level.layers.find((l) => l.kind === 'terrain');
  const terrainVisible = !!terrainLayer && terrainLayer.visible && (opts.mode === 'gm' || terrainLayer.playerVisible);
  if (terrainVisible) {
    ctx.drawImage(composeTerrain(level.terrain, doc.width, doc.height, opts.ppc, { echo: !!doc.decor?.coastEcho }), 0, 0);
  } else {
    ctx.fillStyle = '#2a2d33';
    ctx.fillRect(0, 0, width, height);
  }

  // charge toutes les images d'objets avant le rendu
  await Promise.all(
    [...new Set(level.objects.map((o) => o.assetId))].map((id) => {
      const a = getAsset(id);
      return a ? assetTexture(a).catch(() => null) : null;
    }),
  );

  await labelFontsReady;
  const scene = new MapScene(false);
  scene.update(doc, level, {
    mode: opts.mode,
    showGrid: opts.grid,
    gridWidth: Math.max(1, (CELL / opts.ppc) * 1.2),
    editorMarkers: false,
    notes: opts.notes ? 'markers' : 'none',
    // l'ambiance est appliquée plus bas, sur l'image assemblée : ses modes de
    // fusion (produit, écran) n'ont de sens qu'au-dessus du terrain, absent
    // du rendu Pixi d'export
    ambiance: false,
    roofs: !!opts.roofs,
    roofPpc: opts.ppc,
    terrainPpc: opts.ppc,
    getAsset,
  });
  const inner = new Container();
  inner.addChild(scene.root);
  inner.scale.set(opts.ppc / CELL);
  const outer = new Container();
  outer.addChild(inner);

  const gl = (renderer as unknown as { gl?: WebGLRenderingContext }).gl;
  const maxTex = gl ? (gl.getParameter(gl.MAX_TEXTURE_SIZE) as number) : 4096;
  const tile = Math.min(4096, maxTex);
  try {
    for (let ty = 0; ty < height; ty += tile) {
      for (let tx = 0; tx < width; tx += tile) {
        const tw = Math.min(tile, width - tx);
        const th = Math.min(tile, height - ty);
        const piece = renderer.extract.canvas({
          target: outer,
          frame: new Rectangle(tx, ty, tw, th),
          resolution: 1,
          clearColor: [0, 0, 0, 0],
        }) as HTMLCanvasElement;
        ctx.drawImage(piece, tx, ty);
      }
    }
  } finally {
    inner.removeChildren();
    scene.destroy();
    outer.destroy({ children: true });
  }

  if (opts.night && level.ambientLight < 0.999) {
    const covering = opts.roofs ? roofsShown(level, opts.mode) : [];
    const spots = collectLights(level, getAsset, (id) => layerShown(level.layers, id, opts.mode), opts.mode).filter((l) => !underRoof(covering, l.position));
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(lightmapCanvas(doc.width, doc.height, level.ambientLight, spots), 0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
  }

  if (opts.ambiance) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const layer = (c: HTMLCanvasElement, op: GlobalCompositeOperation) => {
      ctx.globalCompositeOperation = op;
      ctx.drawImage(c, 0, 0, width, height);
    };
    layer(glowCanvas(doc.width, doc.height), 'screen');
    layer(ambianceCanvas(doc.width, doc.height), 'multiply');
    layer(fogCanvas(doc.width, doc.height), 'source-over');
    ctx.globalCompositeOperation = 'source-over';
  }

  const mime = opts.format === 'webp' ? 'image/webp' : 'image/png';
  return new Promise((resolve, reject) =>
    out.toBlob((b) => (b ? resolve(b) : reject(new Error("Le navigateur n'a pas pu créer l'image."))), mime, opts.quality),
  );
}
