import { fbm, rng } from './noise';

/** Une tuile couvre 4×4 cases (128 px par case) */
export const TILE_PX = 512;
export const TILE_CELLS = 4;

type RGB = [number, number, number];

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Fond « aquarelle » : couleur modulée par des taches douces et un grain fin */
function watercolor(ctx: CanvasRenderingContext2D, light: RGB, dark: RGB, seed: number, contrast = 1) {
  const S = TILE_PX;
  const big = fbm(S, 5, 3, seed);
  const grain = fbm(S, 64, 2, seed + 7);
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let t = big(x, y);
      t = Math.max(0, Math.min(1, 0.5 + (t - 0.5) * 2.2 * contrast));
      const g = (grain(x, y) - 0.5) * 18;
      const i = (y * S + x) * 4;
      img.data[i] = light[0] + (dark[0] - light[0]) * t + g;
      img.data[i + 1] = light[1] + (dark[1] - light[1]) * t + g;
      img.data[i + 2] = light[2] + (dark[2] - light[2]) * t + g;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Trace un trait légèrement tremblé, comme à la main */
function inkLine(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, r: () => number, wobble = 1.2) {
  const n = 6;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    ctx.lineTo(x0 + (x1 - x0) * t + (r() - 0.5) * wobble, y0 + (y1 - y0) * t + (r() - 0.5) * wobble);
  }
  ctx.stroke();
}

/** Dessine en répétant sur les bords pour que la tuile se raccorde */
function wrapped(draw: (dx: number, dy: number) => void) {
  for (const dx of [-TILE_PX, 0, TILE_PX]) for (const dy of [-TILE_PX, 0, TILE_PX]) draw(dx, dy);
}

/**
 * Pierres posées (Voronoï périodique) : `n` germes par côté de tuile.
 * Chaque pierre a sa teinte, un modelé éclairé du haut à gauche, un joint
 * sombre et irrégulier.
 */
function stones(ctx: CanvasRenderingContext2D, n: number, seed: number, palette: RGB[], mortar: RGB, joint: number, jitter = 0.8) {
  const S = TILE_PX;
  const r = rng(seed);
  const cell = S / n;
  const pts: { x: number; y: number; c: RGB; v: number }[] = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const base = palette[Math.floor(r() * palette.length)];
      pts.push({
        x: (i + 0.5 + (r() - 0.5) * jitter) * cell,
        y: (j + 0.5 + (r() - 0.5) * jitter) * cell,
        c: base,
        v: (r() - 0.5) * 26,
      });
    }
  }
  const grain = fbm(S, 64, 2, seed + 3);
  const wob = fbm(S, 16, 2, seed + 5);
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      // bords des pierres légèrement ondulés
      const wx = x + (wob(x, y) - 0.5) * cell * 0.35;
      const wy = y + (wob(x + 97, y + 31) - 0.5) * cell * 0.35;
      const gi = Math.floor(wx / cell);
      const gj = Math.floor(wy / cell);
      let d1 = Infinity;
      let d2 = Infinity;
      let best = pts[0];
      let bdx = 0;
      let bdy = 0;
      for (let oj = -2; oj <= 2; oj++) {
        for (let oi = -2; oi <= 2; oi++) {
          const ii = gi + oi;
          const jj = gj + oj;
          const p = pts[(((jj % n) + n) % n) * n + (((ii % n) + n) % n)];
          const px = p.x + Math.floor(ii / n) * S;
          const py = p.y + Math.floor(jj / n) * S;
          const dx = wx - px;
          const dy = wy - py;
          const d = dx * dx + dy * dy;
          if (d < d1) {
            d2 = d1;
            d1 = d;
            best = p;
            bdx = dx;
            bdy = dy;
          } else if (d < d2) d2 = d;
        }
      }
      const edge = Math.sqrt(d2) - Math.sqrt(d1); // ≈ 2 × distance au joint
      const g = (grain(x, y) - 0.5) * 22;
      const i = (y * S + x) * 4;
      if (edge < joint) {
        const m = (grain(x * 2, y * 2) - 0.5) * 20;
        img.data[i] = mortar[0] + m;
        img.data[i + 1] = mortar[1] + m;
        img.data[i + 2] = mortar[2] + m;
      } else {
        // modelé : clair en haut à gauche, sombre en bas à droite, et près du joint
        const rad = Math.sqrt(d1) / cell;
        const lit = (-(bdx + bdy) / cell) * 18;
        const rim = Math.max(0, 1 - (edge - joint) / (joint * 2.5)) * -26;
        const v = best.v + lit + rim + g - rad * 6;
        img.data[i] = best.c[0] + v;
        img.data[i + 1] = best.c[1] + v;
        img.data[i + 2] = best.c[2] + v;
      }
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

const generators: Record<string, (ctx: CanvasRenderingContext2D) => void> = {
  cobble(ctx) {
    // pavés : ~4 par case
    stones(ctx, 10, 101, [hex('#a49a8c'), hex('#978d80'), hex('#b0a596'), hex('#8c8378'), hex('#a89c88')], hex('#5d5246'), 4);
  },
  flagstone(ctx) {
    // pierres plates irrégulières : un peu plus d'une par case
    stones(ctx, 6, 113, [hex('#b9b1a5'), hex('#aca395'), hex('#c2b8a8'), hex('#a39b90')], hex('#6a6152'), 4.5, 0.95);
  },
  grass(ctx) {
    watercolor(ctx, hex('#b3c565'), hex('#6f9440'), 11);
    const r = rng(5);
    ctx.lineCap = 'round';
    for (let i = 0; i < 560; i++) {
      const x = r() * TILE_PX;
      const y = r() * TILE_PX;
      const len = 3 + r() * 5;
      const a = -Math.PI / 2 + (r() - 0.5) * 1.2;
      ctx.strokeStyle = r() > 0.5 ? 'rgba(70,100,40,0.45)' : 'rgba(210,225,140,0.5)';
      ctx.lineWidth = 1.2;
      wrapped((dx, dy) => {
        ctx.beginPath();
        ctx.moveTo(x + dx, y + dy);
        ctx.lineTo(x + dx + Math.cos(a) * len, y + dy + Math.sin(a) * len);
        ctx.stroke();
      });
    }

    // petits gribouillis ondulés, comme le crayon qui « remplit » l'herbe
    const q = rng(91);
    ctx.strokeStyle = 'rgba(48,60,26,0.5)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 110; i++) {
      const x = q() * TILE_PX;
      const y = q() * TILE_PX;
      const len = 8 + q() * 10;
      const amp = 1.6 + q() * 1.4;
      const ang = (q() - 0.5) * 0.8;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      wrapped((dx, dy) => {
        ctx.beginPath();
        for (let k = 0; k <= 8; k++) {
          const t = k / 8;
          const lx = t * len;
          const ly = Math.sin(t * Math.PI * 3) * amp;
          const px = x + dx + lx * ca - ly * sa;
          const py = y + dy + lx * sa + ly * ca;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      });
    }
    // touffes d'herbe à l'encre, éparses, comme dessinées à la plume
    const t = rng(77);
    ctx.strokeStyle = 'rgba(52,66,28,0.62)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 90; i++) {
      const x = t() * TILE_PX;
      const y = t() * TILE_PX;
      const s = 3 + t() * 3;
      const blades = 2 + Math.floor(t() * 3);
      const lean = (t() - 0.5) * 0.6;
      wrapped((dx, dy) => {
        ctx.beginPath();
        for (let b = 0; b < blades; b++) {
          const bx = x + dx + (b - (blades - 1) / 2) * s * 0.7;
          const a = -Math.PI / 2 + lean + (b - (blades - 1) / 2) * 0.45;
          ctx.moveTo(bx, y + dy);
          ctx.quadraticCurveTo(bx + Math.cos(a) * s * 0.4, y + dy + Math.sin(a) * s * 0.6, bx + Math.cos(a) * s * 1.4, y + dy + Math.sin(a) * s * 1.4);
        }
        ctx.stroke();
      });
    }
  },
  dirt(ctx) {
    watercolor(ctx, hex('#cdb48f'), hex('#9c7f5c'), 21);
    const r = rng(9);
    for (let i = 0; i < 160; i++) {
      const x = r() * TILE_PX;
      const y = r() * TILE_PX;
      const s = 1.5 + r() * 3;
      ctx.fillStyle = 'rgba(120,96,70,0.55)';
      ctx.strokeStyle = 'rgba(60,45,30,0.5)';
      ctx.lineWidth = 0.8;
      wrapped((dx, dy) => {
        ctx.beginPath();
        ctx.ellipse(x + dx, y + dy, s, s * 0.7, r() * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    }
  },
  stone(ctx) {
    watercolor(ctx, hex('#bdb6ad'), hex('#8d867f'), 31, 0.8);
    const r = rng(13);
    const cell = TILE_PX / TILE_CELLS;
    // une dalle par case, teinte légèrement variable
    for (let cy = 0; cy < TILE_CELLS; cy++) {
      for (let cx = 0; cx < TILE_CELLS; cx++) {
        ctx.fillStyle = `rgba(${r() > 0.5 ? '255,250,240' : '60,50,70'},${0.06 + r() * 0.08})`;
        ctx.fillRect(cx * cell + 3, cy * cell + 3, cell - 6, cell - 6);
      }
    }
    ctx.strokeStyle = 'rgba(50,44,52,0.7)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= TILE_CELLS; i++) {
      inkLine(ctx, 0, i * cell, TILE_PX, i * cell, r);
      inkLine(ctx, i * cell, 0, i * cell, TILE_PX, r);
    }
    ctx.strokeStyle = 'rgba(50,44,52,0.25)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 40; i++) {
      const x = r() * TILE_PX;
      const y = r() * TILE_PX;
      inkLine(ctx, x, y, x + (r() - 0.5) * 24, y + (r() - 0.5) * 24, r, 2);
    }
  },
  planks(ctx) {
    watercolor(ctx, hex('#c39363'), hex('#8e6238'), 41, 0.7);
    const r = rng(17);
    const rows = 16; // 4 planches par case
    const h = TILE_PX / rows;
    ctx.strokeStyle = 'rgba(60,38,20,0.75)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i <= rows; i++) inkLine(ctx, 0, i * h, TILE_PX, i * h, r, 0.8);
    for (let i = 0; i < rows; i++) {
      const off = r() * TILE_PX;
      for (const x of [off, (off + TILE_PX / 2) % TILE_PX]) inkLine(ctx, x, i * h, x, (i + 1) * h, r, 0.5);
      ctx.fillStyle = `rgba(${r() > 0.5 ? '255,230,200' : '70,40,20'},${0.05 + r() * 0.08})`;
      ctx.fillRect(0, i * h + 1, TILE_PX, h - 2);
    }
    ctx.strokeStyle = 'rgba(90,58,30,0.3)';
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 120; i++) {
      const y = r() * TILE_PX;
      const x = r() * TILE_PX;
      inkLine(ctx, x, y, x + 20 + r() * 30, y + (r() - 0.5) * 2, r, 0.6);
    }
  },
  sand(ctx) {
    watercolor(ctx, hex('#ead7a4'), hex('#c9ad74'), 51, 0.7);
    const r = rng(23);
    ctx.fillStyle = 'rgba(140,110,60,0.35)';
    for (let i = 0; i < 1040; i++) ctx.fillRect(r() * TILE_PX, r() * TILE_PX, 1.2, 1.2);
  },
  water(ctx) {
    watercolor(ctx, hex('#8fcac6'), hex('#4b8ea3'), 61, 1.0);
    const r = rng(29);
    ctx.strokeStyle = 'rgba(230,245,255,0.45)';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    for (let i = 0; i < 72; i++) {
      const x = r() * TILE_PX;
      const y = r() * TILE_PX;
      const w = 10 + r() * 18;
      wrapped((dx, dy) => {
        ctx.beginPath();
        ctx.moveTo(x + dx, y + dy);
        ctx.quadraticCurveTo(x + dx + w / 2, y + dy - 4, x + dx + w, y + dy);
        ctx.stroke();
      });
    }
  },
  ocean(ctx) {
    watercolor(ctx, hex('#5f9fb4'), hex('#2a5f80'), 63, 0.9);
    // vaguelettes à la plume, comme sur les cartes marines anciennes
    const r = rng(37);
    ctx.strokeStyle = 'rgba(225,242,248,0.55)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const x = r() * TILE_PX;
      const y = r() * TILE_PX;
      const w = 9 + r() * 7;
      wrapped((dx, dy) => {
        ctx.beginPath();
        ctx.moveTo(x + dx, y + dy);
        ctx.quadraticCurveTo(x + dx + w * 0.5, y + dy - w * 0.45, x + dx + w, y + dy);
        ctx.quadraticCurveTo(x + dx + w * 1.5, y + dy - w * 0.45, x + dx + w * 2, y + dy);
        ctx.stroke();
      });
    }
  },
  marsh(ctx) {
    watercolor(ctx, hex('#9aa766'), hex('#5f6f3f'), 67, 1);
    const r = rng(41);
    // flaques d'eau trouble
    for (let i = 0; i < 26; i++) {
      const x = r() * TILE_PX;
      const y = r() * TILE_PX;
      const w = 10 + r() * 22;
      const h = 4 + r() * 7;
      wrapped((dx, dy) => {
        ctx.beginPath();
        ctx.ellipse(x + dx, y + dy, w, h, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(90,130,135,0.55)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(40,50,30,0.5)';
        ctx.lineWidth = 1;
        ctx.stroke();
      });
    }
    // touffes de joncs
    ctx.strokeStyle = 'rgba(45,58,26,0.7)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 120; i++) {
      const x = r() * TILE_PX;
      const y = r() * TILE_PX;
      const s = 4 + r() * 5;
      wrapped((dx, dy) => {
        ctx.beginPath();
        for (const a of [-0.35, 0, 0.35]) {
          ctx.moveTo(x + dx, y + dy);
          ctx.lineTo(x + dx + Math.sin(a) * s, y + dy - Math.cos(a) * s * 1.6);
        }
        ctx.stroke();
      });
    }
  },
  desert(ctx) {
    watercolor(ctx, hex('#eed6a0'), hex('#cfa565'), 73, 0.8);
    // crêtes de dunes : arcs fins, ombre d'un côté
    const r = rng(43);
    ctx.lineCap = 'round';
    for (let i = 0; i < 40; i++) {
      const x = r() * TILE_PX;
      const y = r() * TILE_PX;
      const w = 30 + r() * 40;
      wrapped((dx, dy) => {
        ctx.beginPath();
        ctx.moveTo(x + dx - w / 2, y + dy);
        ctx.quadraticCurveTo(x + dx, y + dy - w * 0.28, x + dx + w / 2, y + dy);
        ctx.strokeStyle = 'rgba(120,82,40,0.45)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + dx - w / 2 + 4, y + dy + 3);
        ctx.quadraticCurveTo(x + dx, y + dy - w * 0.2, x + dx + w / 2 - 4, y + dy + 3);
        ctx.strokeStyle = 'rgba(255,240,205,0.5)';
        ctx.lineWidth = 2;
        ctx.stroke();
      });
    }
  },
  plains(ctx) {
    watercolor(ctx, hex('#d2d48c'), hex('#a3ab5c'), 77, 0.8);
    const r = rng(47);
    ctx.strokeStyle = 'rgba(90,100,40,0.4)';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 160; i++) {
      const x = r() * TILE_PX;
      const y = r() * TILE_PX;
      wrapped((dx, dy) => {
        ctx.beginPath();
        ctx.moveTo(x + dx - 2, y + dy);
        ctx.lineTo(x + dx, y + dy - 4);
        ctx.lineTo(x + dx + 2, y + dy);
        ctx.stroke();
      });
    }
  },
  parchment(ctx) {
    watercolor(ctx, hex('#f1e5c6'), hex('#d8c294'), 79, 0.7);
    const r = rng(53);
    // fibres et petites taches du papier
    ctx.strokeStyle = 'rgba(120,90,50,0.12)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 140; i++) {
      const x = r() * TILE_PX;
      const y = r() * TILE_PX;
      inkLine(ctx, x, y, x + (r() - 0.5) * 30, y + (r() - 0.5) * 10, r, 2);
    }
    for (let i = 0; i < 8; i++) {
      const x = r() * TILE_PX;
      const y = r() * TILE_PX;
      const rad = 6 + r() * 18;
      ctx.fillStyle = 'rgba(150,110,60,0.07)';
      wrapped((dx, dy) => {
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, rad, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  },
  snow(ctx) {
    watercolor(ctx, hex('#f6f8fa'), hex('#cdd8e4'), 71, 0.6);
  },
  /** Autour d'un étage : rien, un fond sombre à peine nuancé */
  void(ctx) {
    watercolor(ctx, hex('#26272d'), hex('#15161a'), 83, 0.5);
  },
  cave(ctx) {
    watercolor(ctx, hex('#857d76'), hex('#4f4843'), 81, 1);
    const r = rng(31);
    ctx.strokeStyle = 'rgba(35,30,28,0.4)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 64; i++) {
      const x = r() * TILE_PX;
      const y = r() * TILE_PX;
      inkLine(ctx, x, y, x + (r() - 0.5) * 30, y + (r() - 0.5) * 30, r, 3);
    }
  },
};

const cache = new Map<string, HTMLCanvasElement>();

/** Tuile de texture (générée une seule fois) */
export function terrainTile(id: string): HTMLCanvasElement {
  let c = cache.get(id);
  if (!c) {
    c = makeCanvas(TILE_PX, TILE_PX);
    const ctx = c.getContext('2d')!;
    (generators[id] ?? generators.grass)(ctx);
    cache.set(id, c);
  }
  return c;
}
