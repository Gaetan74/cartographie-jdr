// Prefabs fournis avec l'éditeur : dessinés à la main (pas au hasard) avec les
// mêmes briques que la génération procédurale, puis capturés comme n'importe
// quel prefab. Tout reste modifiable une fois posé.
import { BUILTIN_ASSETS } from '../assets/builtin';
import { LevelBuilder, distanceToPolyline, paintWhere, soft } from '../gen/common';
import { TORCH_TO } from '../gen/furnish';
import { createLevel } from '../model/doc';
import { prefabFromLevel, type Prefab, type PrefabCategory } from '../model/prefab';
import type { Level, Vec2, WallStyle } from '../model/types';

const assets = new Map(BUILTIN_ASSETS.map((a) => [a.id, a]));
const getAsset = (id: string) => assets.get(id);

/** Taille de la carte de travail (assez grande pour tous les prefabs fournis) */
const MW = 24;
const MH = 20;

const inRect = (x: number, y: number, r: { x: number; y: number; w: number; h: number }, pad = 0.1) =>
  x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad;

function pointInPoly(p: Vec2, poly: Vec2[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

class Sketch {
  level: Level = createLevel('Prefab');
  b = new LevelBuilder(this.level);

  /** Pièce rectangulaire fermée ; segments : 0 haut (→), 1 droite (↓), 2 bas (←), 3 gauche (↑) */
  room(x: number, y: number, w: number, h: number, style: WallStyle, floor: string, thickness = 0.25) {
    const wall = this.b.wall(
      [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ],
      true,
      style,
      thickness,
    );
    this.paintRect(floor, { x, y, w, h });
    return wall;
  }
  paintRect(tex: string, r: { x: number; y: number; w: number; h: number }) {
    paintWhere(this.level, MW, MH, tex, (x, y) => (inRect(x, y, r) ? 1 : 0), { x0: r.x - 1, y0: r.y - 1, x1: r.x + r.w + 1, y1: r.y + r.h + 1 });
  }
  paintDisc(tex: string, c: Vec2, radius: number, edge = 0.8, strength = 1) {
    paintWhere(this.level, MW, MH, tex, (x, y) => strength * soft(Math.hypot(x - c.x, y - c.y), radius, edge), {
      x0: c.x - radius - edge - 1,
      y0: c.y - radius - edge - 1,
      x1: c.x + radius + edge + 1,
      y1: c.y + radius + edge + 1,
    });
  }
  paintLine(tex: string, pts: Vec2[], half: number, edge = 0.6, strength = 1, mask?: (x: number, y: number) => boolean) {
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    paintWhere(
      this.level,
      MW,
      MH,
      tex,
      (x, y) => (mask && !mask(x, y) ? 0 : strength * soft(distanceToPolyline(pts, { x, y }), half, edge)),
      { x0: Math.min(...xs) - half - edge - 1, y0: Math.min(...ys) - half - edge - 1, x1: Math.max(...xs) + half + edge + 1, y1: Math.max(...ys) + half + edge + 1 },
    );
  }
  o(assetId: string, x: number, y: number, rotation = 0, opts: { scale?: number; mirror?: boolean; floor?: boolean } = {}) {
    return this.b.object(assetId, { x, y }, { rotation, blocksSight: !!getAsset(assetId)?.blocksSight, ...opts });
  }
  torch(x: number, y: number, side: keyof typeof TORCH_TO) {
    this.o('torche', x, y, TORCH_TO[side], { scale: 0.8 });
  }
  done(id: string, name: string, category: PrefabCategory, tags: string[]): Prefab {
    const p = prefabFromLevel(this.level, { name, category, tags, includeTerrain: true, mapWidth: MW, mapHeight: MH, getAsset });
    return { ...p, id: `builtin:${id}`, builtin: true, createdAt: 0 };
  }
}

function taverne(): Prefab {
  const s = new Sketch();
  // grande salle (planches) et cuisine (dalles) séparées par une cloison
  const w = s.room(1, 1, 13, 9, 'stone', 'planks');
  s.paintRect('flagstone', { x: 10, y: 1, w: 4, h: 9 });
  s.b.opening(w, 2, 8.5, 1, 'door'); // porte d'entrée (x = 5,5)
  s.b.opening(w, 2, 1.5, 1, 'door'); // porte de service de la cuisine
  s.b.opening(w, 0, 3.5, 1, 'window');
  s.b.opening(w, 0, 7.5, 1, 'window');
  s.b.opening(w, 3, 4.5, 1, 'window');
  s.b.opening(w, 1, 4.5, 1, 'window');
  const inner = s.b.wall([{ x: 10, y: 1 }, { x: 10, y: 10 }], false, 'wood', 0.2);
  s.b.opening(inner, 0, 2.5, 1, 'door');
  // salle commune
  s.o('cheminee', 1.5, 3, 270);
  s.o('comptoir', 9.5, 6.5, 90);
  for (const y of [5.5, 6.5, 7.5]) s.o('tabouret', 8.2, y, 0, { scale: 0.8 });
  s.o('tonneau', 1.5, 1.5);
  s.o('tonneau', 9.5, 1.5, 40);
  s.o('tonneau', 9.5, 9.5, 15);
  s.o('table-ronde', 4, 4);
  for (const [x, y] of [[4, 2.5], [5.5, 4], [4, 5.5], [2.6, 4]]) s.o('tabouret', x, y, 0, { scale: 0.8 });
  s.o('table-ronde', 7.3, 3.2);
  for (const [x, y] of [[7.3, 1.7], [8.6, 3.6], [6.6, 4.6]]) s.o('tabouret', x, y, 0, { scale: 0.8 });
  s.o('table-longue', 3.5, 7.5);
  s.o('banc', 3.5, 6.5, 0, { scale: 0.9 });
  s.o('banc', 3.5, 8.5, 180, { scale: 0.9 });
  s.o('chandelier', 7.2, 8.6);
  s.o('peau-ours', 6.6, 6.2, 10, { scale: 0.8, floor: true });
  // cuisine
  s.o('etagere', 12, 1.5);
  s.o('jarres', 10.6, 1.5);
  s.o('poele', 13.5, 3.5, 90);
  s.o('chaudron', 12.2, 3.6);
  s.o('table-carree', 12, 6);
  s.o('vaisselle', 12, 6, 0, { scale: 0.6 });
  s.o('evier', 13.5, 7.5, 90);
  s.o('sacs', 10.6, 8.5);
  s.o('caisse', 10.6, 9.5, 8);
  // abords
  s.o('lanterne', 6.8, 10.7, 0, { scale: 0.7 });
  s.o('tonneau', 13.4, 10.75, 0, { scale: 0.9 });
  s.paintLine('dirt', [{ x: 5.5, y: 10.2 }, { x: 5.5, y: 11.6 }], 0.55, 0.6, 0.9, (_x, y) => y > 10.05);
  s.paintLine('dirt', [{ x: 12.5, y: 10.2 }, { x: 12.5, y: 11.4 }], 0.4, 0.5, 0.8, (_x, y) => y > 10.05);
  s.b.note({ x: 1.7, y: 1.7 }, 'Taverne : salle commune à l\'ouest, cuisine à l\'est (porte de service au sud).');
  return s.done('taverne', 'Taverne meublée', 'batiments', ['taverne', 'auberge', 'village', 'bâtiment']);
}

function ferme(): Prefab {
  const s = new Sketch();
  // cour en terre battue
  paintWhere(s.level, MW, MH, 'dirt', (x, y) => (y < 6 || y > 12.8 || x < 0.7 || x > 17.6 ? 0 : 0.75 * soft(Math.abs(y - 9.4), 2.6, 1.2)), { x0: 0, y0: 4, x1: 19, y1: 14 });
  // maison
  const h = s.room(1, 1, 7, 5, 'wood', 'planks');
  s.b.opening(h, 2, 3.5, 1, 'door');
  s.b.opening(h, 0, 3.5, 1, 'window');
  s.b.opening(h, 3, 2.5, 1, 'window');
  s.b.opening(h, 1, 2.5, 1, 'window');
  s.o('lit', 1.5, 2);
  s.o('coffre', 2.5, 1.5);
  s.o('cheminee', 7.5, 3, 90);
  s.o('table-carree', 4.5, 3);
  s.o('chaise', 3.5, 3, 270, { scale: 0.9 });
  s.o('chaise', 5.5, 3, 90, { scale: 0.9 });
  s.o('tonneau', 1.5, 5.5);
  s.o('panier-legumes', 6.6, 5.4);
  // grange
  const g = s.room(10, 1, 7, 6, 'wood', 'dirt');
  s.b.opening(g, 2, 4, 2, 'door');
  s.o('foin', 11, 1.5);
  s.o('foin', 13, 1.5, 0, { mirror: true });
  s.o('foin', 16.5, 3, 90);
  s.o('echelle', 10.5, 4);
  s.o('sacs', 16.5, 6.4);
  s.o('caisse', 15.5, 6.4, 12);
  // cour
  s.o('puits', 9, 10, 0, { scale: 1.1 });
  s.o('tas-bois', 2.2, 6.75);
  s.o('fagot', 6.6, 6.7, 30);
  s.o('panier-legumes', 12, 9.2);
  s.o('caisse', 13.2, 9.6, 20);
  s.o('tonneau', 13.9, 8.7);
  for (const x of [2.5, 5.5, 12.5, 15.5]) s.o('barriere-cassee', x, 13, 0, { mirror: x > 10 });
  s.o('barriere-cassee', 0.5, 9.5, 90);
  s.o('barriere-cassee', 17.5, 9.5, 90, { mirror: true });
  s.o('arbre', 16.6, 11.2, 30, { scale: 0.9 });
  s.o('buisson', 1.6, 11.8);
  s.o('herbes-hautes', 7.4, 12.2, 60);
  s.b.note({ x: 1.7, y: 1.7 }, 'Ferme : maison, grange et cour avec puits.');
  return s.done('ferme', 'Ferme et grange', 'batiments', ['ferme', 'grange', 'village', 'campagne', 'bâtiment']);
}

function tour(): Prefab {
  const s = new Sketch();
  const oct: Vec2[] = [
    { x: 3, y: 1 }, { x: 6, y: 1 }, { x: 8, y: 3 }, { x: 8, y: 6 },
    { x: 6, y: 8 }, { x: 3, y: 8 }, { x: 1, y: 6 }, { x: 1, y: 3 },
  ];
  const w = s.b.wall(oct, true, 'stone', 0.4);
  paintWhere(s.level, MW, MH, 'flagstone', (x, y) => (pointInPoly({ x, y }, oct) ? 1 : 0), { x0: 0, y0: 0, x1: 9, y1: 9 });
  s.b.opening(w, 4, 1.5, 1, 'door'); // sud
  s.b.opening(w, 0, 1.5, 1, 'window');
  s.b.opening(w, 2, 1.5, 1, 'window');
  s.b.opening(w, 6, 1.5, 1, 'window');
  s.o('escalier-colimacon', 4.5, 3);
  s.o('brasero', 2.6, 5.2);
  s.o('coffre', 6.5, 5.2, 90);
  s.o('caisse', 6.3, 6.6, 15);
  s.o('tonneau', 2.6, 6.6);
  s.torch(7.6, 4.5, 'right');
  s.torch(1.4, 4.5, 'left');
  // abords
  s.paintLine('dirt', [{ x: 4.5, y: 8.1 }, { x: 4.6, y: 9.6 }, { x: 5.4, y: 11 }], 0.45, 0.6, 0.85, (x, y) => !pointInPoly({ x, y }, oct));
  s.o('tas-bois', 7.2, 9.2, 90, { scale: 0.9 });
  s.o('rocher', 0.9, 9.4, 25, { scale: 0.7 });
  s.o('herbes-hautes', 2.5, 9.6, 40);
  s.o('buisson', 8.6, 7.4);
  s.b.note({ x: 4.5, y: 4.6 }, 'Tour de guet : l\'escalier mène au chemin de ronde.');
  return s.done('tour', 'Tour de guet', 'batiments', ['tour', 'guet', 'garde', 'fort', 'bâtiment']);
}

function sanctuaire(): Prefab {
  const s = new Sketch();
  const w = s.room(1, 1, 6, 8, 'stone', 'flagstone', 0.3);
  s.b.opening(w, 2, 3, 2, 'door');
  s.b.opening(w, 3, 2.5, 1, 'window');
  s.b.opening(w, 3, 5.5, 1, 'window');
  s.b.opening(w, 1, 2.5, 1, 'window');
  s.b.opening(w, 1, 5.5, 1, 'window');
  s.o('autel', 4, 1.6);
  s.o('statue', 1.6, 1.6);
  s.o('statue', 6.4, 1.6, 0, { mirror: true });
  s.o('chandelier', 2.6, 2.6);
  s.o('chandelier', 5.4, 2.6);
  s.o('tapis', 4, 5.4, 0, { floor: true });
  for (const y of [4.4, 6.4]) {
    s.o('banc', 2.1, y, 0, { scale: 0.85 });
    s.o('banc', 5.9, y, 0, { scale: 0.85 });
  }
  // parvis
  s.paintRect('cobble', { x: 2, y: 9, w: 4, h: 2 });
  s.o('marches-rondes', 4, 9.5, 180);
  s.o('arbuste-fleuri', 1.2, 10, 0);
  s.o('arbuste-fleuri', 6.8, 10, 140, { mirror: true });
  s.b.note({ x: 4, y: 3.2 }, 'Sanctuaire : l\'autel cache une petite niche (offrandes).');
  return s.done('sanctuaire', 'Petit sanctuaire', 'batiments', ['sanctuaire', 'chapelle', 'temple', 'autel', 'bâtiment']);
}

function salleDeGarde(): Prefab {
  const s = new Sketch();
  const w = s.room(1, 1, 8, 6, 'stone', 'flagstone', 0.3);
  s.b.opening(w, 3, 3, 1, 'door');
  s.b.opening(w, 1, 1.5, 1, 'secret');
  s.o('table-longue', 4.5, 4);
  s.o('banc', 4.5, 3, 0, { scale: 0.9 });
  s.o('banc', 4.5, 5, 180, { scale: 0.9 });
  s.o('etagere', 4, 1.5);
  s.o('coffre', 8.5, 6.5, 90);
  s.o('caisse', 8.5, 5.4, 10);
  s.o('tonneau', 1.5, 1.5);
  s.o('brasero', 7.5, 3.6);
  s.o('livres', 5.1, 4, 20, { scale: 0.6 });
  s.torch(1.5, 5.8, 'left');
  s.torch(6.5, 1.35, 'top');
  s.b.note({ x: 2, y: 6.2 }, 'Salle de garde : passage secret derrière la paroi est.');
  return s.done('garde', 'Salle de garde', 'donjon', ['garde', 'donjon', 'caserne', 'salle']);
}

function campement(): Prefab {
  const s = new Sketch();
  const c = { x: 6, y: 6 };
  s.paintDisc('dirt', c, 3.6, 1.2, 0.85);
  s.o('feu-camp', c.x, c.y);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    s.o('buche', c.x + Math.cos(a) * 1.7, c.y + Math.sin(a) * 1.7, Math.round((a * 180) / Math.PI + 90), { scale: 0.75 });
  }
  s.o('peau-ours', 3, 3.6, 30, { floor: true, scale: 0.9 });
  s.o('peau-ours', 9, 3.2, -25, { floor: true, scale: 0.9, mirror: true });
  s.o('tas-bois', 2.6, 8.4, 70);
  s.o('caisse', 9.2, 8.2, 12);
  s.o('coffre', 9.9, 9.1, -20);
  s.o('tonneau', 10.2, 7.3);
  s.o('sacs', 8.3, 9.2);
  // palissade en arc, ouverte au sud
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * (0.78 + (i / 5) * 1.44);
    s.o('palissade', c.x + Math.cos(a) * 5.1, c.y + Math.sin(a) * 5.1, Math.round((a * 180) / Math.PI + 90));
  }
  s.o('sapin', 0.9, 10.6, 20, { scale: 0.9 });
  s.o('buisson', 11.2, 10.8);
  s.b.note({ x: 6, y: 4.6 }, 'Campement de bandits : 4 à 6 brigands, butin dans le coffre.');
  return s.done('campement', 'Campement de bandits', 'exterieur', ['camp', 'bandits', 'feu', 'forêt', 'extérieur']);
}

function placeDuPuits(): Prefab {
  const s = new Sketch();
  const c = { x: 5, y: 5 };
  s.paintDisc('cobble', c, 3.6, 0.9);
  s.o('puits', c.x, c.y, 0, { scale: 1.2 });
  s.o('banc-pierre', c.x - 2.6, c.y, 90);
  s.o('banc-pierre', c.x + 2.6, c.y, 270);
  s.o('lanterne', c.x + 2.4, c.y - 2.4, 0, { scale: 0.8 });
  s.o('lanterne', c.x - 2.4, c.y + 2.4, 0, { scale: 0.8 });
  s.o('caisse', c.x - 1.4, c.y - 2.9, 10);
  s.o('tonneau', c.x - 0.4, c.y - 3.1);
  s.o('panier-legumes', c.x + 0.6, c.y - 2.8);
  s.o('arbre', c.x + 3.6, c.y + 3.6, 0, { scale: 0.85 });
  s.o('fleurs', c.x - 3.3, c.y - 3.2, 30);
  return s.done('place', 'Place du puits', 'exterieur', ['place', 'puits', 'village', 'marché', 'extérieur']);
}

function pontSurRiviere(): Prefab {
  const s = new Sketch();
  const river = [{ x: 4.3, y: 0 }, { x: 5, y: 3 }, { x: 5.2, y: 5 }, { x: 4.8, y: 7 }, { x: 5.6, y: 10 }];
  s.paintLine('dirt', river, 2, 0.8, 0.55);
  s.paintLine('water', river, 1.4, 0.5);
  s.paintLine('dirt', [{ x: 0, y: 5.3 }, { x: 3, y: 5 }, { x: 7, y: 5 }, { x: 10, y: 4.6 }], 0.9, 0.7, 0.95);
  s.o('pont-bois', 5.1, 5, 90, { scale: 1.2 });
  s.o('herbes-hautes', 2.9, 1.6, 20);
  s.o('herbes-hautes', 6.6, 8.6, 80);
  s.o('cailloux', 7, 2.2, 10, { scale: 0.8 });
  s.o('mousse', 3.2, 8.4, 0, { scale: 0.8 });
  s.o('buisson', 0.7, 0.7);
  s.o('buisson', 9.3, 9.3, 0, { mirror: true });
  return s.done('pont', 'Pont sur la rivière', 'exterieur', ['pont', 'rivière', 'gué', 'route', 'extérieur']);
}


// ─── Décors à thème ───

function temple(): Prefab {
  const s = new Sketch();
  const w = s.room(1, 1, 13, 14, 'stone', 'flagstone', 0.35);
  s.b.opening(w, 2, 5.5, 2, 'door'); // grand portail au sud (x 6,5 → 8,5)
  for (const k of [4, 8, 11]) {
    s.b.opening(w, 3, 14 - k, 1, 'window');
    s.b.opening(w, 1, k - 1, 1, 'window');
  }
  // chœur
  s.o('grande-statue', 7.5, 2.5);
  s.o('autel', 7.5, 4.4);
  s.o('porte-cierges', 3.4, 1.65);
  s.o('porte-cierges', 11.6, 1.65);
  s.o('brule-encens', 5, 3.2);
  s.o('brule-encens', 10, 3.2);
  s.o('reliquaire', 13.4, 4, 270, { scale: 0.8 });
  s.o('lutrin', 5.3, 5, 20);
  // nef : colonnes, bancs, tapis, lumière des vitraux
  s.o('tapis-nef', 7.5, 8, 0, { floor: true });
  s.o('tapis-nef', 7.5, 12, 0, { floor: true });
  s.o('vitrail-sol', 3.6, 8, 90, { floor: true });
  s.o('vitrail-sol', 11.4, 11, 270, { floor: true, mirror: true });
  for (const y of [6.5, 9.5, 12.5]) {
    s.o('colonne', 2.6, y);
    s.o('colonne', 12.4, y);
  }
  for (const y of [7, 8.4, 9.8, 11.2]) {
    s.o('banc-eglise', 5, y, 0, { scale: 0.85 });
    s.o('banc-eglise', 10, y, 0, { scale: 0.85, mirror: true });
  }
  s.o('benitier', 5.3, 13.8, 0, { scale: 0.8 });
  s.o('benitier', 9.7, 13.8, 0, { scale: 0.8 });
  // parvis
  s.paintRect('cobble', { x: 5, y: 15, w: 5, h: 2 });
  s.o('marches-rondes', 7.5, 15.5, 180, { scale: 1.2 });
  s.o('lanterne-pierre', 4.4, 16, 0, { scale: 0.8 });
  s.o('lanterne-pierre', 10.6, 16, 0, { scale: 0.8 });
  s.b.note({ x: 7.5, y: 3.4 }, 'Temple : sous l\'autel, une dalle descellée mène à la crypte.');
  return s.done('temple', 'Grand temple', 'batiments', ['temple', 'église', 'cathédrale', 'sanctuaire', 'bâtiment']);
}

function forge(): Prefab {
  const s = new Sketch();
  const w = s.room(1, 1, 9, 7, 'stone', 'flagstone', 0.3);
  s.paintRect('dirt', { x: 1, y: 1, w: 5, h: 5 });
  s.b.opening(w, 2, 2, 2, 'door');
  s.b.opening(w, 1, 2.5, 1, 'window');
  s.b.opening(w, 0, 6.5, 1, 'window');
  s.o('foyer-forge', 2.2, 2.2);
  s.o('soufflet', 4.3, 1.6, 0, { scale: 0.9 });
  s.o('enclume', 4.2, 4.2, 15);
  s.o('cuve-trempe', 2, 4.4);
  s.o('tas-charbon', 1.7, 6.2);
  s.o('ratelier-outils', 7.5, 1.6);
  s.o('etabli', 9.45, 4, 90);
  s.o('caisse-minerai', 9.3, 6.3);
  s.o('meule', 6.2, 3.6, 0, { scale: 0.9 });
  s.o('tonneau', 7.4, 6.5);
  s.o('sacs', 6.4, 6.6, 20);
  // devant la boutique
  s.paintRect('cobble', { x: 5, y: 8, w: 5, h: 2 });
  s.o('tonneau', 4.2, 8.6);
  s.o('caisse', 10.6, 8.5, 12);
  s.o('enseigne-lumineuse', 9.6, 8.4, 0, { scale: 0.8 });
  s.b.note({ x: 4.4, y: 5.2 }, 'Forge : le forgeron vend armes et outils (et répare les armures).');
  return s.done('forge', 'Forge', 'batiments', ['forge', 'forgeron', 'atelier', 'village', 'bâtiment']);
}

function bibliotheque(): Prefab {
  const s = new Sketch();
  const w = s.room(1, 1, 12, 9, 'stone', 'planks', 0.3);
  s.b.opening(w, 2, 5.5, 1, 'door');
  s.b.opening(w, 3, 1.5, 1, 'secret');
  s.o('bibliotheque-haute', 3, 1.55);
  s.o('bibliotheque-haute', 6, 1.55);
  s.o('bibliotheque-haute', 9, 1.55);
  s.o('casier-parchemins', 12, 1.55);
  s.o('bibliotheque-haute', 1.55, 5.5, 270);
  s.o('bibliotheque-haute', 12.45, 5.5, 90);
  s.o('table-etude', 7, 4.2);
  s.o('chaise', 5.1, 4.2, 270);
  s.o('chaise', 8.9, 4.2, 90);
  s.o('livres', 6.2, 5.6, 30, { scale: 0.6 });
  // deux rayonnages au milieu, une allée vers la porte
  s.o('bibliotheque-haute', 4, 7.2);
  s.o('bibliotheque-haute', 10, 7.2, 180);
  s.o('tapis', 7, 8.6, 90, { floor: true });
  s.o('fauteuil', 3.8, 9, 200);
  s.o('globe', 2.6, 9);
  s.o('pupitre', 11.4, 9);
  s.o('livres', 10.2, 9.2, 30, { scale: 0.7 });
  s.o('parchemins', 5, 9.1, 0, { floor: true });
  s.o('candelabre', 3.2, 3.4);
  s.o('candelabre', 10.8, 3.4);
  s.b.note({ x: 2.2, y: 2.2 }, 'Bibliothèque : un livre mal rangé ouvre la porte secrète à l\'ouest.');
  return s.done('bibliotheque', 'Bibliothèque', 'interieurs', ['bibliothèque', 'livres', 'mage', 'archives', 'intérieur']);
}

function port(): Prefab {
  const s = new Sketch();
  s.paintRect('cobble', { x: 0, y: 0, w: 24, h: 6.5 });
  s.paintRect('water', { x: 0, y: 7, w: 24, h: 6 });
  for (const x of [2, 6, 10, 14, 18, 22]) s.o('bord-quai', x, 6.5);
  // navire amarré, passerelle et canot
  s.o('navire', 7, 9, 90);
  s.o('passerelle', 7, 6.9, 0, { scale: 0.9 });
  s.o('ponton', 16, 9);
  s.o('barque', 17.6, 9.6, 12);
  s.o('voilier', 20.6, 10.4, 80, { scale: 0.7 });
  // sur le quai
  s.o('grue-port', 11.6, 4.6);
  s.o('pile-caisses', 3, 3.8, 0);
  s.o('pile-caisses', 13.8, 4.6, 90, { mirror: true });
  s.o('bitte-amarrage', 4.2, 5.6, 0, { scale: 0.8 });
  s.o('bitte-amarrage', 9.8, 5.6, 0, { scale: 0.8 });
  s.o('cordage', 15.3, 5.6, 0, { scale: 0.8 });
  s.o('filet-peche', 18.6, 4.2, 10, { floor: true });
  s.o('ancre', 20.6, 3, 90);
  s.o('tonneau', 6.2, 1.6);
  s.o('tonneau', 7.1, 1.4, 40);
  s.o('sacs', 8.2, 1.7, 15);
  s.o('lampadaire', 1, 5.6, 0, { scale: 0.8 });
  s.o('lampadaire', 16.6, 1.2, 0, { scale: 0.8 });
  s.b.note({ x: 7, y: 9 }, 'Port : « La Mouette grise », navire marchand en partance au lever du jour.');
  return s.done('port', 'Quai et navire', 'exterieur', ['port', 'quai', 'navire', 'bateau', 'mer', 'extérieur']);
}

function egouts(): Prefab {
  const s = new Sketch();
  const w = s.room(1, 1, 12, 10, 'stone', 'stone', 0.4);
  s.b.opening(w, 3, 2, 1, 'door');
  s.b.opening(w, 1, 7, 1, 'door');
  // canaux en croix et grille d'arrivée
  s.o('canal-egout', 3, 6, 90, { floor: true });
  s.o('canal-egout', 11, 6, 90, { floor: true });
  s.o('canal-egout', 7, 3, 0, { floor: true });
  s.o('canal-egout', 7, 7, 0, { floor: true });
  s.o('canal-egout', 7, 9.5, 0, { floor: true, scale: 0.75 });
  s.o('deversoir', 7, 2);
  s.o('grille-egout', 3, 2.6);
  s.o('flaque', 10.5, 3, 30);
  s.o('flaque', 4, 9.4, 200, { scale: 0.8 });
  s.o('toile-araignee', 12, 2, 90);
  s.o('ossements', 10.8, 9.3, 40);
  s.o('tonneau', 1.6, 9.4, 25);
  s.o('caisse', 2.6, 9.6, -10, { scale: 0.8 });
  s.o('grille-egout', 11, 7.6, 0, { scale: 0.8 });
  s.torch(1.4, 4.5, 'left');
  s.torch(12.6, 4.5, 'right');
  s.b.note({ x: 7, y: 6 }, 'Égouts : les rats-garous ont leur repaire derrière la grille nord.');
  return s.done('egouts', 'Carrefour des égouts', 'donjon', ['égout', 'souterrain', 'canal', 'ville', 'donjon']);
}

function ruines(): Prefab {
  const s = new Sketch();
  s.paintRect('flagstone', { x: 3, y: 3, w: 10, h: 8 });
  s.paintDisc('grass', { x: 11, y: 9 }, 2.4, 1.2, 0.8);
  s.paintDisc('grass', { x: 4, y: 4 }, 1.6, 1, 0.6);
  for (const [x, y, r] of [[5, 6, 0], [9, 5, 90], [7, 9, 180]] as const) s.o('dalles-brisees', x, y, r, { floor: true });
  // ce qu'il reste de l'enceinte
  s.o('mur-effondre', 4.5, 2.5);
  s.o('mur-effondre', 11.5, 2.5, 180, { mirror: true });
  s.o('mur-effondre', 2.5, 7.5, 90);
  s.o('arche-ruinee', 8, 11.5);
  s.o('lierre', 3, 4.6, 90, { floor: true });
  s.o('lierre', 12.2, 3.6, 0, { floor: true, mirror: true });
  // colonnade
  for (const [x, y, broken] of [[5, 4.5, false], [11, 4.5, true], [5, 9, true], [11, 9, false]] as const) s.o(broken ? 'colonne-tronquee' : 'colonne', x, y, 0);
  s.o('pilier-brise', 13.4, 7, 70);
  s.o('statue-renversee', 8, 6.8, 20);
  s.o('tas-gravats', 12.3, 10.4, -10);
  s.o('eboulis', 3.6, 10.6, 30, { scale: 0.8 });
  s.o('arbre', 14.5, 2, 0, { scale: 0.8 });
  s.o('herbes-hautes', 9.6, 3.6, 40);
  s.o('herbes-hautes', 6.4, 10.2, 200);
  s.o('buisson', 1.2, 12.2);
  s.b.note({ x: 8, y: 6 }, 'Ruines : la statue renversée cache l\'entrée d\'un caveau.');
  return s.done('ruines', 'Ruines de temple', 'exterieur', ['ruines', 'vestiges', 'temple', 'colonnes', 'extérieur']);
}

let cache: Prefab[] | null = null;

/** Prefabs fournis (calculés à la première demande) */
export function builtinPrefabs(): Prefab[] {
  if (!cache) cache = [taverne(), ferme(), tour(), sanctuaire(), salleDeGarde(), campement(), placeDuPuits(), pontSurRiviere(), temple(), forge(), bibliotheque(), port(), egouts(), ruines()];
  return cache;
}
