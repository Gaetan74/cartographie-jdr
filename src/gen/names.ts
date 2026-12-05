// Noms de lieux à la française, pour les cartes générées.
import { type Rng, pick } from './random';

const START = ['Bel', 'Mont', 'Val', 'Roche', 'Brume', 'Clair', 'Fonte', 'Haut', 'Lune', 'Pierre', 'Saule', 'Gris', 'Noir', 'Ver', 'Aube', 'Cor', 'Gal', 'Mar', 'Ros', 'Thal', 'Ombre', 'Chêne', 'Givre', 'Or', 'Sombre', 'Blanc', 'Fer', 'Aigue', 'Bruy', 'Cendre'];
const END = ['mont', 'val', 'fort', 'court', 'lieu', 'bourg', 'ville', 'lande', 'mer', 'brune', 'combe', 'aine', 'ac', 'ange', 'eve', 'aire', 'roc', 'bois', 'fond', 'mare', 'garde', 'rive', 'pré', 'noue'];
const SOFT = ['Ar', 'El', 'Is', 'Or', 'Al', 'Ys', 'Eld', 'Ser', 'Kal', 'Vel', 'Dor', 'Mir', 'Tal', 'Lor'];
const SOFT_END = ['andre', 'oria', 'enne', 'alis', 'ombre', 'ance', 'ys', 'ador', 'ithe', 'eval', 'aune', 'ernes'];

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Nom composé : Brumeval, Rochefort, Clairmont… */
export function placeName(rng: Rng): string {
  const a = pick(rng, START);
  let b = pick(rng, END);
  if (a.toLowerCase().endsWith(b.charAt(0))) b = pick(rng, END);
  return cap(a + b);
}

/** Nom plus ancien, pour royaumes et mers : Eldoria, Valenne… */
export function realmName(rng: Rng): string {
  return pick(rng, SOFT) + pick(rng, SOFT_END);
}

/** Évite les doublons dans une même carte */
export function uniqueNames(rng: Rng, make: (r: Rng) => string) {
  const used = new Set<string>();
  return () => {
    for (let i = 0; i < 20; i++) {
      const n = make(rng);
      if (!used.has(n)) {
        used.add(n);
        return n;
      }
    }
    return make(rng);
  };
}

const de = (name: string) => (/^[AEIOUYÉÈ]/i.test(name) ? `d'${name}` : `de ${name}`);
export const ofName = de;

export function dungeonName(rng: Rng, cave = false): string {
  const n = placeName(rng);
  if (cave) return `${pick(rng, ['Grottes', 'Caverne', 'Antre', 'Gouffre'])} ${de(n)}`;
  return `${pick(rng, ['Crypte', 'Donjon', 'Catacombes', 'Forteresse oubliée', 'Souterrains'])} ${de(n)}`;
}

export function villageName(rng: Rng): string {
  return `Village ${de(placeName(rng))}`;
}
