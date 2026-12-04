// Textes de départ des notes MJ générées : une amorce par salle ou bâtiment,
// que le MJ complète. Tirés d'un générateur à part pour ne pas changer la
// carte produite par une graine donnée.

import { pick, type Rng } from './random';

const fill = (rng: Rng, lines: readonly (readonly string[])[]) => lines.map((choices) => pick(rng, choices)).join('\n');

const ROOM: Record<string, readonly (readonly string[])[]> = {
  entree: [
    ["*Un escalier usé descend dans l'obscurité ; l'air sent la pierre humide.*", "*Des marches couvertes de mousse s'enfoncent sous terre. Un courant d'air froid remonte.*"],
    ['- **Guet** : deux sentinelles somnolentes.', "- **Indice** : traces de pas récentes dans la poussière.", '- **Piège** : fil tendu en travers de la dernière marche (DD 12).'],
  ],
  tresor: [
    ['*Les coffres sont cerclés de fer ; un symbole gravé luit faiblement sur le sol.*', '*Des pièces débordent des coffres éventrés ; une statue veille, yeux de verre.*'],
    ['- **Trésor** : à définir selon le niveau du groupe.', '- **Trésor** : un objet magique et une bourse bien garnie.'],
    ['- **Piège** : aiguille empoisonnée sur la serrure du coffre principal.', '- **Gardien** : la statue s’anime si l’on touche à l’autel.'],
  ],
  garde: [
    ['*Une table encombrée de dés et de chopes ; des couchettes le long des murs.*', '*Odeur de sueur et de graisse ; un râtelier d’armes près de la porte.*'],
    ['- **Rencontre** : gardes du donjon (nombre selon le groupe).', '- **Rencontre** : la relève dort, un seul garde éveillé.'],
    ['- **Butin** : clé de la salle du trésor sur le chef.', '- **Butin** : quelques pièces et un plan griffonné du niveau.'],
  ],
  reserve: [
    ['*Tonneaux, caisses et sacs entassés jusqu’au plafond.*', '*Des vivres à moitié rongés ; un rat file entre les caisses.*'],
    ['- **Fouille** : provisions pour plusieurs jours, une flasque d’huile.', '- **Fouille** : une caisse contient des armes de rechange.'],
  ],
  crypte: [
    ['*Des tombeaux alignés, couvercles fendus ; la flamme des torches vacille.*', '*Un froid anormal ; des noms effacés sur les dalles funéraires.*'],
    ['- **Rencontre** : morts-vivants qui se lèvent au troisième pas.', '- **Rencontre** : un esprit gardien demande le nom du défunt.'],
    ['- **Butin** : bijoux funéraires dans le tombeau principal.', '- **Secret** : un tombeau vide cache un passage.'],
  ],
  temple: [
    ['*Un autel taché de cire ; des fresques montrent une divinité oubliée.*', '*Un cercle rituel tracé à la craie, encore frais.*'],
    ['- **Rencontre** : un prêtre et ses acolytes en pleine cérémonie.', '- **Rencontre** : l’autel est vide… pour l’instant.'],
    ['- **Indice** : les fresques racontent comment ouvrir la salle du trésor.', '- **Bénédiction** : prier ici accorde un avantage au prochain jet de sauvegarde.'],
  ],
  bibliotheque: [
    ['*Étagères ployant sous les grimoires ; une odeur de vieux papier.*', '*Des parchemins épars sur une table de lecture.*'],
    ['- **Trouvaille** : un parchemin de sort, un journal du maître des lieux.', '- **Trouvaille** : une carte des niveaux inférieurs.'],
    ['- **Danger** : un livre gardien mord celui qui l’ouvre.', '- **Danger** : moisissure toxique sur l’étagère du fond.'],
  ],
  piliers: [
    ['*Une forêt de colonnes ; l’écho trouble les sons.*', '*Des piliers sculptés de visages grimaçants.*'],
    ['- **Rencontre** : embuscade derrière les piliers.', '- **Piège** : une dalle à pression fait tomber des pierres.'],
  ],
  dortoir: [
    ['*Lits défaits, coffres personnels, linge qui sèche.*', '*Paillasses alignées ; quelqu’un a dormi ici cette nuit.*'],
    ['- **Rencontre** : occupants endormis (discrétion DD 13 pour passer).', '- **Fouille** : effets personnels, une lettre compromettante.'],
  ],
  vide: [
    ['*Une salle abandonnée ; gravats et toiles d’araignée.*', '*Pièce vide, sinon une flaque d’eau et des traces de griffes.*'],
    ['- **À compléter** : rencontre aléatoire ?', '- **Indice** : des marques sur le mur indiquent une porte secrète proche.'],
  ],
};

/** Amorce d'une salle de donjon ; `used` évite deux salles au texte identique */
export function roomNoteText(rng: Rng, role: string, used?: Set<string>): string {
  let text = fill(rng, ROOM[role] ?? ROOM.vide);
  for (let i = 0; used?.has(text) && i < 6; i++) text = fill(rng, ROOM[role] ?? ROOM.vide);
  used?.add(text);
  return text;
}

const CAVE: Record<'camp' | 'loot' | 'lair', readonly (readonly string[])[]> = {
  camp: [
    ['*Un feu encore tiède, des peaux et des sacs.*', '*Un bivouac de fortune ; quelqu’un compte revenir.*'],
    ['- **Rencontre** : bandits ou gobelins au repos.', '- **Indice** : une carte grossière de la caverne.'],
  ],
  loot: [
    ['*Un coffre calé entre deux rochers.*', '*Sous un tas de cailloux, un coffre moisi.*'],
    ['- **Trésor** : à définir.', '- **Piège** : le coffre est relié à un éboulement.'],
  ],
  lair: [
    ['*Racines, feuilles mâchées et os rongés.*', '*Une odeur musquée ; des griffures sur la roche.*'],
    ['- **Rencontre** : la bête qui hante la caverne.', '- **Rencontre** : une portée de petits, la mère n’est pas loin.'],
  ],
};

export function caveNoteText(rng: Rng, kind: 'camp' | 'loot' | 'lair'): string {
  return fill(rng, CAVE[kind]);
}

const BUILDING: Record<string, readonly (readonly string[])[]> = {
  taverne: [
    ['- **Tenancier** : bourru mais honnête.', '- **Tenancière** : connaît toutes les rumeurs du coin.'],
    ['- **Rumeur** : des lumières dans les ruines au nord.', '- **Rumeur** : le meunier a disparu depuis trois jours.'],
    ['- **Chambre** : 5 pa la nuit, repas compris.'],
  ],
  forge: [
    ['- **Forgeron** : vend armes et armures courantes.', '- **Forgeronne** : répare l’équipement en une journée.'],
    ['- **Commande** : cherche du minerai rare.', '- **Secret** : forge des lames pour les brigands.'],
  ],
  chapelle: [
    ['- **Prêtre** : soigne contre une offrande.', '- **Prêtresse** : inquiète de présages funestes.'],
    ['- **Reliquaire** : un objet sacré gardé sous l’autel.'],
  ],
  echoppe: [
    ['- **Marchand** : objets courants, prix un peu élevés.', '- **Marchande** : rachète le butin à moitié prix.'],
    ['- **Article rare** : une potion de soins cachée sous le comptoir.'],
  ],
  grange: [['- **Contenu** : foin, outils, une charrette.', '- **Secret** : une trappe mène à une cave à contrebande.']],
  maison: [
    ['- **Habitants** : une famille de paysans.', '- **Habitant** : un vieil érudit solitaire.', '- **Habitants** : un couple d’artisans.'],
    ['- **Accroche** : demande de l’aide pour retrouver un proche.', '- **Accroche** : a vu quelque chose d’étrange la nuit dernière.'],
  ],
};

export function buildingNoteText(rng: Rng, kind: string): string {
  return fill(rng, BUILDING[kind] ?? BUILDING.maison);
}
