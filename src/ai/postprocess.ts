/**
 * Nettoyage des images générées, avant de les ranger dans « Mes assets » :
 * - si le fournisseur a rendu un fond plein (ça arrive), on le détoure en
 *   partant des bords (un même ton à l'intérieur de l'objet est gardé) ;
 * - on recadre au plus près de l'objet ;
 * - on le pose dans une image à la proportion de son empreinte en cases.
 * Les fonctions pures travaillent sur des pixels RGBA, testables sans navigateur.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Part des pixels du bord qui sont opaques (0..1) */
export function opaqueBorderRatio(data: Uint8ClampedArray, w: number, h: number): number {
  let n = 0;
  let opaque = 0;
  const visit = (x: number, y: number) => {
    n++;
    if (data[(y * w + x) * 4 + 3] > 240) opaque++;
  };
  for (let x = 0; x < w; x++) {
    visit(x, 0);
    visit(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    visit(0, y);
    visit(w - 1, y);
  }
  return n ? opaque / n : 0;
}

/** Couleur de fond probable : médiane des pixels du bord */
export function borderColor(data: Uint8ClampedArray, w: number, h: number): [number, number, number] {
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  const add = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    rs.push(data[i]);
    gs.push(data[i + 1]);
    bs.push(data[i + 2]);
  };
  const step = Math.max(1, Math.floor(Math.max(w, h) / 256));
  for (let x = 0; x < w; x += step) {
    add(x, 0);
    add(x, h - 1);
  }
  for (let y = 0; y < h; y += step) {
    add(0, y);
    add(w - 1, y);
  }
  const med = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1];
  return [med(rs), med(gs), med(bs)];
}

/**
 * Détoure le fond connecté aux bords. Les pixels proches de la couleur de
 * fond deviennent transparents, avec un fondu entre `low` et `high` pour
 * garder des bords doux. Modifie `data` ; renvoie le nombre de pixels touchés.
 */
export function removeBorderBackground(data: Uint8ClampedArray, w: number, h: number, low = 26, high = 60): number {
  const [br, bg, bb] = borderColor(data, w, h);
  const dist = (p: number) => {
    const i = p * 4;
    const dr = data[i] - br;
    const dg = data[i + 1] - bg;
    const db = data[i + 2] - bb;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (p: number) => {
    if (seen[p]) return;
    seen[p] = 1;
    if (data[p * 4 + 3] < 8 || dist(p) < high) stack.push(p);
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + w - 1);
  }
  let touched = 0;
  while (stack.length) {
    const p = stack.pop()!;
    const d = dist(p);
    const a = d <= low ? 0 : Math.round(((d - low) / (high - low)) * 255);
    const i = p * 4 + 3;
    if (a < data[i]) {
      data[i] = a;
      touched++;
    }
    // le fondu ne se propage pas au-delà du premier pixel « presque objet »
    if (d > (low + high) / 2) continue;
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) push(p - 1);
    if (x < w - 1) push(p + 1);
    if (y > 0) push(p - w);
    if (y < h - 1) push(p + w);
  }
  return touched;
}

/** Boîte englobante des pixels visibles, ou null si l'image est vide */
export function alphaBounds(data: Uint8ClampedArray, w: number, h: number, threshold = 12): Rect | null {
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > threshold) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Place un contenu (w×h) dans une cible en gardant sa proportion, centré, avec une marge */
export function containRect(cw: number, ch: number, tw: number, th: number, margin = 0.04): Rect {
  const aw = tw * (1 - 2 * margin);
  const ah = th * (1 - 2 * margin);
  const k = Math.min(aw / cw, ah / ch);
  const w = cw * k;
  const h = ch * k;
  return { x: (tw - w) / 2, y: (th - h) / 2, w, h };
}

/** Pixels par case des images rangées (comme les textures des assets) */
export const AI_ASSET_PPC = 256;
const MAX_SIDE = 2048;

export interface FinishResult {
  blob: Blob;
  /** true si le fond plein a dû être détouré */
  removedBackground: boolean;
  /** true si l'image ne contenait rien de visible */
  empty: boolean;
}

/** Version navigateur : nettoie une image générée et la met au format de l'empreinte */
export async function finishGeneratedImage(src: Blob, footprint: { w: number; h: number }, fill: boolean): Promise<FinishResult> {
  const bmp = await createImageBitmap(src);
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0);
  bmp.close?.();
  const img = ctx.getImageData(0, 0, c.width, c.height);
  let removedBackground = false;
  if (!fill && opaqueBorderRatio(img.data, c.width, c.height) > 0.6) {
    removeBorderBackground(img.data, c.width, c.height);
    ctx.putImageData(img, 0, 0);
    removedBackground = true;
  }
  const box = fill ? { x: 0, y: 0, w: c.width, h: c.height } : alphaBounds(img.data, c.width, c.height);
  let tw = footprint.w * AI_ASSET_PPC;
  let th = footprint.h * AI_ASSET_PPC;
  const k = Math.min(1, MAX_SIDE / Math.max(tw, th));
  tw = Math.round(tw * k);
  th = Math.round(th * k);
  const out = document.createElement('canvas');
  out.width = tw;
  out.height = th;
  const octx = out.getContext('2d')!;
  octx.imageSmoothingQuality = 'high';
  if (box) {
    const r = fill ? { x: 0, y: 0, w: tw, h: th } : containRect(box.w, box.h, tw, th);
    octx.drawImage(c, box.x, box.y, box.w, box.h, r.x, r.y, r.w, r.h);
  }
  const blob = await new Promise<Blob>((resolve, reject) => out.toBlob((b) => (b ? resolve(b) : reject(new Error('Image impossible à encoder'))), 'image/png'));
  return { blob, removedBackground, empty: !box };
}
