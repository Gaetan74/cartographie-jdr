/**
 * Consignes envoyées au générateur d'images : on enveloppe la description de
 * l'utilisateur (souvent en français) dans un gabarit de style constant, pour
 * que tous les objets générés aillent ensemble et avec les assets intégrés.
 */

export type AiStyle = 'objet' | 'symbole' | 'texture';

export const AI_STYLES: Record<AiStyle, { label: string; hint: string }> = {
  objet: { label: 'Objet vu de dessus', hint: 'Pour les cartes de combat : mobilier, chariot, statue, rocher…' },
  symbole: { label: 'Symbole de région', hint: 'Petit dessin façon carte ancienne : tour, ruine, volcan…' },
  texture: { label: 'Tapis / sol (remplit la case)', hint: 'Tapis, cercle rituel, mosaïque : remplit toute l’empreinte.' },
};

const STYLE_CORE =
  'Hand-inked fantasy tabletop RPG map asset, painted in watercolor: confident dark sepia ink outlines with fine hatching in the shaded parts, ' +
  'soft layered watercolor washes, slightly desaturated natural colors with cool blue-violet shadows, subtle paper grain. ';

const STYLE_BY_KIND: Record<AiStyle, string> = {
  objet:
    'Strict top-down orthographic view, seen from directly above as on a battle map (no perspective, no horizon, no side view). ' +
    'A single isolated object, centered, filling most of the frame, with a small soft contact shadow under it. ',
  symbole:
    'Small hand-drawn map symbol as on an antique fantasy world map, drawn in three-quarter view, compact silhouette, ' +
    'a single isolated symbol, centered, filling most of the frame. ',
  texture:
    'Strict top-down orthographic view, flat object lying on the ground, filling the entire frame edge to edge. ',
};

const STYLE_END = {
  transparent:
    'Fully transparent background, nothing around the object: no ground, no floor tiles, no grid, no frame, no border, no text, no letters, no watermark.',
  plain:
    'Plain flat pure white background, nothing around the object: no ground, no floor tiles, no grid, no frame, no border, no text, no letters, no watermark.',
};

export interface PromptInput {
  description: string;
  style: AiStyle;
  footprint: { w: number; h: number };
  /** 'plain' quand le modèle ne sait pas rendre la transparence : fond blanc détouré ensuite */
  background?: 'transparent' | 'plain';
}

/** Texte complet envoyé au fournisseur */
export function buildPrompt({ description, style, footprint, background = 'transparent' }: PromptInput): string {
  const d = description.trim().replace(/\s+/g, ' ');
  const shape =
    footprint.w === footprint.h
      ? 'The object fits a square footprint.'
      : footprint.w > footprint.h
        ? `The object is elongated horizontally (about ${fmt(footprint.w / footprint.h)} times wider than deep), its long side left to right.`
        : `The object is elongated vertically (about ${fmt(footprint.h / footprint.w)} times longer than wide), its long side top to bottom.`;
  return `${STYLE_CORE}${STYLE_BY_KIND[style]}${shape} Subject (the description may be in French): « ${d} ». ${STYLE_END[background]}`;
}

const fmt = (n: number) => String(Math.round(n * 10) / 10);

/**
 * Taille d'image demandée : la plus proche de la proportion de l'empreinte
 * parmi celles que tous les modèles GPT Image acceptent.
 */
export function pickImageSize(footprint: { w: number; h: number }): '1024x1024' | '1536x1024' | '1024x1536' {
  const r = footprint.w / footprint.h;
  if (r >= 1.25) return '1536x1024';
  if (r <= 0.8) return '1024x1536';
  return '1024x1024';
}

/** Nom court pour la bibliothèque, tiré de la description */
export function assetNameFrom(description: string): string {
  const d = description.trim().replace(/\s+/g, ' ');
  const n = d.length > 40 ? `${d.slice(0, 38).trimEnd()}…` : d;
  return n ? n.charAt(0).toUpperCase() + n.slice(1) : 'Objet IA';
}

/** Mots-clés de recherche */
export function tagsFrom(description: string): string[] {
  const words = description
    .toLowerCase()
    .normalize('NFC')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 2);
  return Array.from(new Set(['ia', ...words]));
}
