import { CanvasTextMetrics, Container, Text, TextStyle, type TextStyleOptions } from 'pixi.js';
import type { LabelStyle, MapLabel, Vec2 } from '../model/types';

/**
 * Textes de carte : noms de royaumes (petites capitales espacées), de lieux
 * et d'étendues d'eau (italique bleue). Police « IM Fell », dessinée d'après
 * des caractères d'imprimerie du XVIIᵉ siècle.
 */

const FONT = "'IM Fell English', Georgia, 'Times New Roman', serif";
const FONT_SC = "'IM Fell English SC', 'IM Fell English', Georgia, serif";

/** Résolu quand les polices sont prêtes (les textes sont redessinés ensuite) */
export const labelFontsReady: Promise<void> =
  typeof document !== 'undefined' && document.fonts
    ? Promise.all([
        document.fonts.load(`40px 'IM Fell English'`),
        document.fonts.load(`italic 40px 'IM Fell English'`),
        document.fonts.load(`40px 'IM Fell English SC'`),
      ])
        .then(() => undefined)
        .catch(() => undefined)
    : Promise.resolve();

interface Look {
  family: string;
  italic: boolean;
  fill: number;
  halo: number;
  /** espacement des lettres, en fraction de la hauteur */
  spacing: number;
  upper: boolean;
}

const LOOKS: Record<LabelStyle, Look> = {
  realm: { family: FONT_SC, italic: false, fill: 0x4a2a1c, halo: 0xf4ead2, spacing: 0.32, upper: true },
  place: { family: FONT, italic: false, fill: 0x2b2620, halo: 0xf4ead2, spacing: 0.03, upper: false },
  water: { family: FONT, italic: true, fill: 0x24536e, halo: 0xe3f1ee, spacing: 0.18, upper: false },
};

export const LABEL_STYLE_NAMES: Record<LabelStyle, string> = {
  realm: 'Royaume, région',
  place: 'Ville, lieu',
  water: 'Mer, lac, rivière',
};

function textStyle(look: Look, px: number): TextStyleOptions {
  return {
    fontFamily: look.family,
    fontStyle: look.italic ? 'italic' : 'normal',
    fontSize: px,
    fill: look.fill,
    stroke: { color: look.halo, width: px * 0.16, join: 'round' },
    padding: px * 0.2,
  };
}

/** Largeur approximative en cases (sélection, avant rendu) */
export function labelExtent(label: MapLabel): { w: number; h: number } {
  const look = LOOKS[label.style] ?? LOOKS.place;
  const n = Math.max(1, label.text.length);
  return { w: n * label.size * (0.52 + look.spacing), h: label.size * 1.2 };
}

/** Le point est-il sur le texte ? (boîte tournée, courbure ignorée) */
export function pointInLabel(label: MapLabel, p: Vec2): boolean {
  const { w, h } = labelExtent(label);
  const a = (-label.rotation * Math.PI) / 180;
  const dx = p.x - label.position.x;
  const dy = p.y - label.position.y;
  const lx = dx * Math.cos(a) - dy * Math.sin(a);
  const ly = dx * Math.sin(a) + dy * Math.cos(a);
  const bend = Math.abs(label.curve) * w * 0.25;
  return Math.abs(lx) <= w / 2 + 0.1 && Math.abs(ly) <= h / 2 + bend + 0.1;
}

/** Construit le texte, centré sur (0,0), en unités du monde */
export function buildLabel(label: MapLabel, C: number): Container {
  const look = LOOKS[label.style] ?? LOOKS.place;
  const px = Math.max(4, label.size * C);
  const box = new Container();
  box.position.set(label.position.x * C, label.position.y * C);
  box.rotation = (label.rotation * Math.PI) / 180;
  const raw = label.text.trim() || '…';
  const text = look.upper ? raw.toLocaleUpperCase('fr') : raw;
  const style = textStyle(look, px);
  const spacing = look.spacing * px;

  // lettre par lettre : espacement maîtrisé et texte courbe possible
  const chars = [...text].map((ch) => {
    const t = new Text({ text: ch, style });
    t.anchor.set(0.5, 0.5);
    return t;
  });
  // avance de chaque lettre, sans le liseré ni la marge du Text
  const bare = new TextStyle({ ...style, stroke: undefined, padding: 0 });
  const widths = [...text].map((ch) => (ch === ' ' ? px * 0.3 : CanvasTextMetrics.measureText(ch, bare).width));
  const total = widths.reduce((a, b) => a + b, 0) + spacing * Math.max(0, chars.length - 1);
  const curve = Math.max(-1, Math.min(1, label.curve || 0));
  // angle total de l'arc : jusqu'à ~110° pour une courbure de 1
  const sweep = curve * 1.9;
  const R = Math.abs(sweep) > 1e-3 ? total / Math.abs(sweep) : Infinity;
  let u = -total / 2;
  chars.forEach((t, i) => {
    const mid = u + widths[i] / 2;
    if (R === Infinity) {
      t.position.set(mid, 0);
    } else {
      const phi = mid / R;
      const s = Math.sign(curve);
      t.position.set(R * Math.sin(phi), s * R * (1 - Math.cos(phi)) - s * R * (1 - Math.cos(total / 2 / R)) / 2);
      t.rotation = s * phi;
    }
    u += widths[i] + spacing;
    box.addChild(t);
  });
  return box;
}
