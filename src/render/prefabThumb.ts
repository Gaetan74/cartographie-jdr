// Vignette d'un prefab pour la bibliothèque : dessinée en 2D (sols, tracés,
// objets avec leurs vraies images, murs à l'encre, portes et fenêtres).
import { openingGeometry, wallSegments } from '../model/geometry';
import { decodeWeights, type Prefab } from '../model/prefab';
import { TERRAIN_SUBDIV } from '../model/types';
import { getAsset } from '../state/assets';
import { terrainTile, TILE_CELLS, TILE_PX } from './terrainTextures';

const cache = new Map<string, Promise<string>>();
const images = new Map<string, Promise<HTMLImageElement | null>>();

function loadImage(url: string): Promise<HTMLImageElement | null> {
  let p = images.get(url);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
    images.set(url, p);
  }
  return p;
}

const PATH_COLORS: Record<string, string> = { river: '#6f9fbf', royal: '#8a6a48', road: '#a98a5f', trail: '#7a5f3f', searoute: '#4d6f8a', border: '#b03a2e' };

async function draw(p: Prefab, maxW: number, maxH: number): Promise<string> {
  const dpr = 2;
  const scale = Math.min(maxW / p.width, maxH / p.height);
  const cw = Math.round(p.width * scale * dpr);
  const ch = Math.round(p.height * scale * dpr);
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d')!;
  const k = scale * dpr; // pixels par case
  ctx.fillStyle = '#e8dcbf';
  ctx.fillRect(0, 0, cw, ch);

  // sols : motif de la texture, masqué par les poids
  const S = TERRAIN_SUBDIV;
  for (const t of p.terrain) {
    const w = decodeWeights(t.weights);
    const mw = p.width * S;
    const mh = p.height * S;
    const mask = document.createElement('canvas');
    mask.width = mw;
    mask.height = mh;
    const mctx = mask.getContext('2d')!;
    const data = mctx.createImageData(mw, mh);
    for (let i = 0; i < w.length; i++) data.data[i * 4 + 3] = w[i];
    mctx.putImageData(data, 0, 0);
    const layer = document.createElement('canvas');
    layer.width = cw;
    layer.height = ch;
    const lctx = layer.getContext('2d')!;
    lctx.imageSmoothingEnabled = true;
    lctx.drawImage(mask, 0, 0, cw, ch);
    lctx.globalCompositeOperation = 'source-in';
    const pattern = lctx.createPattern(terrainTile(t.textureId), 'repeat');
    if (pattern) {
      const s = (k * TILE_CELLS) / TILE_PX;
      pattern.setTransform(new DOMMatrix([s, 0, 0, s, 0, 0]));
      lctx.fillStyle = pattern;
    } else lctx.fillStyle = '#999';
    lctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(layer, 0, 0);
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const path of p.paths) {
    if (path.points.length < 2) continue;
    ctx.beginPath();
    path.points.forEach((q, i) => (i ? ctx.lineTo(q.x * k, q.y * k) : ctx.moveTo(q.x * k, q.y * k)));
    ctx.strokeStyle = PATH_COLORS[path.kind] ?? '#777';
    ctx.lineWidth = Math.max(1.5, path.width * k);
    ctx.stroke();
  }
  for (const c of p.cliffs) {
    if (c.points.length < 2) continue;
    ctx.beginPath();
    c.points.forEach((q, i) => (i ? ctx.lineTo(q.x * k, q.y * k) : ctx.moveTo(q.x * k, q.y * k)));
    if (c.closed) ctx.closePath();
    ctx.strokeStyle = '#6b5236';
    ctx.lineWidth = Math.max(2, c.height * k * 0.6);
    ctx.stroke();
  }

  // objets du sol puis les autres
  const objs = [...p.objects].sort((a, b) => (a.layer === 'floor' ? 0 : 1) - (b.layer === 'floor' ? 0 : 1));
  const imgs = await Promise.all(objs.map((o) => {
    const a = getAsset(o.assetId);
    return a ? loadImage(a.url) : Promise.resolve(null);
  }));
  objs.forEach((o, i) => {
    const asset = getAsset(o.assetId);
    const img = imgs[i];
    const w = (asset?.footprint.w ?? 1) * o.scale * k;
    const h = (asset?.footprint.h ?? 1) * o.scale * k;
    ctx.save();
    ctx.translate(o.position.x * k, o.position.y * k);
    ctx.rotate((o.rotation * Math.PI) / 180);
    if (o.mirror) ctx.scale(-1, 1);
    if (img) ctx.drawImage(img, -w / 2, -h / 2, w, h);
    else {
      ctx.fillStyle = 'rgba(120,90,60,.5)';
      ctx.fillRect(-w / 2, -h / 2, w, h);
    }
    ctx.restore();
  });

  for (const wall of p.walls) {
    const wl = { ...wall, layerId: '' };
    ctx.beginPath();
    for (const [a, b] of wallSegments(wl)) {
      ctx.moveTo(a.x * k, a.y * k);
      ctx.lineTo(b.x * k, b.y * k);
    }
    ctx.strokeStyle = wall.style === 'wood' ? '#4a3322' : '#2b2118';
    ctx.lineWidth = Math.max(2, wall.thickness * k);
    ctx.lineCap = 'square';
    ctx.stroke();
    for (const op of p.openings.filter((o) => o.wallId === wall.id)) {
      const g = openingGeometry(wl, op);
      if (!g) continue;
      ctx.beginPath();
      ctx.moveTo(g.a.x * k, g.a.y * k);
      ctx.lineTo(g.b.x * k, g.b.y * k);
      ctx.lineCap = 'butt';
      ctx.strokeStyle = op.kind === 'window' ? '#cfe6f2' : op.kind === 'secret' ? '#2b2118' : '#a8743f';
      ctx.lineWidth = Math.max(2, wall.thickness * k * (op.kind === 'window' ? 0.5 : 1.1));
      ctx.stroke();
    }
  }
  return canvas.toDataURL('image/png');
}

/** Image (data: URL) de la vignette d'un prefab, mise en cache */
export function prefabThumb(p: Prefab, maxW = 150, maxH = 104): Promise<string> {
  const key = `${p.id}|${p.createdAt}|${maxW}x${maxH}`;
  let t = cache.get(key);
  if (!t) {
    t = draw(p, maxW, maxH).catch(() => '');
    cache.set(key, t);
  }
  return t;
}
