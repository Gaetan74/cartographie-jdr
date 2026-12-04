import { describe, expect, it } from 'vitest';
import { BUILTIN_ASSETS } from '../src/assets/builtin';
import { generateMap } from '../src/gen';
import { buildFoundryNotes, foundryNotesMacro, NOTE_ICON_GM, NOTE_ICON_PLAYER } from '../src/io/foundryNotes';
import { createDoc, layerOfKind, normalizeDoc } from '../src/model/doc';
import {
  anchorName,
  countBookNotes,
  markdownToHtml,
  nextNoteNumber,
  normalizeNote,
  noteLabel,
  notesToHtml,
  notesToMarkdown,
  plainText,
  renumberNotes,
  sortedNotes,
} from '../src/model/notes';
import { placePrefab, prefabFromLevel } from '../src/model/prefab';
import type { Note } from '../src/model/types';

const assets = new Map(BUILTIN_ASSETS.map((a) => [a.id, a]));
const getAsset = (id: string) => assets.get(id);

function sample() {
  const doc = createDoc({ name: 'Crypte <oubliée>', width: 12, height: 10 });
  const lv = doc.levels[0];
  const notes = layerOfKind(lv, 'notes').id;
  const objects = layerOfKind(lv, 'objects').id;
  lv.objects.push({ id: 'o1', layerId: objects, assetId: 'coffre', position: { x: 6, y: 6 }, rotation: 0, scale: 1, mirror: false, blocksSight: false });
  lv.notes.push(
    { id: 'a', layerId: notes, position: { x: 8, y: 1 }, title: 'Corps de garde', text: '- **Rencontre** : 4 gobelins', number: 2, playerVisible: false },
    { id: 'b', layerId: notes, position: { x: 1, y: 1 }, title: 'Entrée', text: '*Un escalier.*', number: 1, playerVisible: false },
    { id: 'c', layerId: notes, position: { x: 6, y: 6 }, title: 'Coffre', text: 'Piège <script>', number: 5, anchor: { kind: 'object', id: 'o1' }, playerVisible: false },
    { id: 'd', layerId: notes, position: { x: 3, y: 8 }, title: 'Panneau', text: 'Bienvenue', playerVisible: true },
  );
  return doc;
}

describe('notes du MJ', () => {
  it('reprend les notes des anciennes cartes : « 3. Salle » devient numéro + titre', () => {
    const old = normalizeNote({ id: 'x', layerId: 'L', position: { x: 1, y: 2 }, text: '3. Salle du trésor\nDeux coffres', playerVisible: false } as never);
    expect(old).toMatchObject({ number: 3, title: 'Salle du trésor', text: 'Deux coffres' });
    const plain = normalizeNote({ id: 'y', layerId: 'L', position: { x: 0, y: 0 }, text: 'Campement', playerVisible: false } as never);
    expect(plain.number).toBeUndefined();
    expect(plain.title).toBe('Campement');
    expect(plain.text).toBe('');
    // une note récente ne bouge pas
    const fresh: Note = { id: 'z', layerId: 'L', position: { x: 0, y: 0 }, title: '1. pas un numéro', text: 'x', playerVisible: true };
    expect(normalizeNote(fresh)).toEqual(fresh);

    // via le chargement d'une carte
    const raw = JSON.parse(JSON.stringify(createDoc()));
    raw.levels[0].notes = [{ id: 'n', layerId: raw.levels[0].layers[6].id, position: { x: 1, y: 1 }, text: '12. Antre', playerVisible: false }];
    const doc = normalizeDoc(raw);
    expect(doc.levels[0].notes[0]).toMatchObject({ number: 12, title: 'Antre' });
  });

  it('numérotation : prochain numéro, ordre du livret, renumérotation', () => {
    const lv = sample().levels[0];
    expect(nextNoteNumber(lv.notes)).toBe(6);
    expect(nextNoteNumber([])).toBe(1);
    expect(sortedNotes(lv.notes).map((n) => n.id)).toEqual(['b', 'a', 'c', 'd']);
    expect(noteLabel(lv.notes[0])).toBe('2. Corps de garde');
    expect(noteLabel(lv.notes[3])).toBe('Panneau');
    const order = renumberNotes(lv.notes, 'order');
    expect(Object.fromEntries(order)).toEqual({ b: 1, a: 2, c: 3 });
    const reading = renumberNotes(lv.notes, 'reading');
    // même bande du haut : de gauche à droite
    expect(Object.fromEntries(reading)).toEqual({ b: 1, a: 2, c: 3 });
  });

  it('lieu suivi : nom de l’objet ou du texte', () => {
    const lv = sample().levels[0];
    expect(anchorName(lv, { kind: 'object', id: 'o1' }, (id) => getAsset(id)?.name)).toBe(getAsset('coffre')!.name);
    expect(anchorName(lv, { kind: 'object', id: 'absent' }, () => 'x')).toBeNull();
    expect(anchorName(lv, undefined, () => 'x')).toBeNull();
  });

  it('Markdown léger : gras, italique, listes, titres, et tout est échappé', () => {
    const html = markdownToHtml('# Rencontre\n**4 gobelins** et *un chef*\n- arc\n- dague\n\n1. un\n2. deux\n---\n<img src=x onerror=alert(1)>');
    expect(html).toContain('<h4>Rencontre</h4>');
    expect(html).toContain('<strong>4 gobelins</strong>');
    expect(html).toContain('<em>un chef</em>');
    expect(html).toContain('<ul><li>arc</li><li>dague</li></ul>');
    expect(html).toContain('<ol><li>un</li><li>deux</li></ol>');
    expect(html).toContain('<hr>');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
    expect(markdownToHtml('ligne 1\nligne 2')).toBe('<p>ligne 1<br>ligne 2</p>');
    expect(markdownToHtml('3 * 4 * 5')).not.toContain('<em>');
    expect(plainText('- **Rencontre** : *4* gobelins')).toBe('• Rencontre : 4 gobelins');
  });

  it('livret : Markdown et HTML imprimable, notes joueurs en option', () => {
    const doc = sample();
    const maps = [{ doc, anchorNames: { c: 'Coffre en bois' }, images: { [doc.levels[0].id]: 'data:image/webp;base64,AAAA' } }];
    expect(countBookNotes(maps, { includePlayerNotes: true })).toBe(4);
    expect(countBookNotes(maps, { includePlayerNotes: false })).toBe(3);
    const md = notesToMarkdown(maps, { includePlayerNotes: false });
    expect(md).toMatch(/^# Crypte <oubliée>/);
    expect(md.indexOf('## 1. Entrée')).toBeLessThan(md.indexOf('## 2. Corps de garde'));
    expect(md).toContain('*sur : Coffre en bois*');
    expect(md).not.toContain('Panneau');
    const html = notesToHtml('Livret', maps, { includePlayerNotes: true, printButton: true });
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('Crypte &lt;oubliée&gt;');
    expect(html).not.toContain('<script>');
    expect(html).toContain('Piège &lt;script&gt;');
    expect(html).toContain('<img src="data:image/webp;base64,AAAA"');
    expect(html).toContain('Visible des joueurs');
    expect(html).toContain('window.print()');
    expect(html.match(/class="note"/g)).toHaveLength(4);
  });

  it('Foundry v12 : journal caché, journal joueurs, épingles reliées aux pages', () => {
    const doc = sample();
    let i = 0;
    const out = buildFoundryNotes(doc, doc.levels[0], { ppc: 100, rand: () => ((i++ * 0.137) % 1) })!;
    expect(out.journals).toHaveLength(2);
    const [gm, pl] = out.journals;
    expect(gm.ownership.default).toBe(0);
    expect(pl.ownership.default).toBe(2);
    expect(gm.pages.map((p) => (p as { name: string }).name)).toEqual(['1. Entrée', '2. Corps de garde', '5. Coffre']);
    const page = gm.pages[1] as { text: { content: string; format: number }; type: string; _id: string };
    expect(page.type).toBe('text');
    expect(page.text.format).toBe(1);
    expect(page.text.content).toContain('<strong>Rencontre</strong>');
    expect(out.notes).toHaveLength(4);
    const pin = out.notes.find((n) => n.text === '2. Corps de garde')!;
    expect(pin).toMatchObject({ x: 800, y: 100, entryId: gm._id, pageId: page._id, global: false });
    expect(pin.texture.src).toBe(NOTE_ICON_GM);
    expect(out.notes.find((n) => n.text === 'Panneau')!.texture.src).toBe(NOTE_ICON_PLAYER);
    for (const n of out.notes) expect(n._id).toMatch(/^[A-Za-z0-9]{16}$/);
    expect(new Set([...out.notes.map((n) => n._id), ...out.journals.map((j) => j._id)]).size).toBe(6);

    const macro = foundryNotesMacro(doc, out);
    expect(macro).toContain('JournalEntry.create(j, { keepId: true })');
    expect(macro).toContain("createEmbeddedDocuments('Note'");
    // la macro embarque des données JSON valides
    const json = /const DATA = (\{.*\});\n/.exec(macro)![1];
    expect(JSON.parse(json).notes).toHaveLength(4);
    expect(() => new Function(macro)).not.toThrow();

    expect(buildFoundryNotes(createDoc(), createDoc().levels[0], { ppc: 100 })).toBeNull();
  });

  it('génération : salles numérotées avec une amorce de texte, carte inchangée', () => {
    const doc = generateMap({ kind: 'dungeon', seed: 'notes', size: 'medium', density: 1 });
    const notes = doc.levels[0].notes;
    const numbers = notes.map((n) => n.number).filter((n): n is number => n !== undefined);
    expect(numbers.length).toBe(notes.length);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(notes.every((n) => n.title && !/^\d/.test(n.title) && n.text.includes('**'))).toBe(true);
    // même graine, même donjon
    const again = generateMap({ kind: 'dungeon', seed: 'notes', size: 'medium', density: 1 });
    expect(again.levels[0].notes.map((n) => [n.title, n.text, n.number])).toEqual(notes.map((n) => [n.title, n.text, n.number]));

    const cave = generateMap({ kind: 'cave', seed: 'notes', size: 'medium', density: 1 }).levels[0].notes;
    expect(cave.map((n) => n.number)).toEqual(cave.map((_, i) => i + 1));
    const village = generateMap({ kind: 'village', seed: 'notes', size: 'medium', density: 1 }).levels[0].notes;
    expect(village.some((n) => n.number === undefined && n.title.startsWith('Place'))).toBe(true);
  });

  it('prefab : la note garde son lieu, avec les nouveaux identifiants', () => {
    const doc = sample();
    const lv = doc.levels[0];
    const p = prefabFromLevel(lv, { name: 'Salle', mapWidth: 12, mapHeight: 10, getAsset });
    const target = createDoc({ width: 30, height: 30 }).levels[0];
    const out = placePrefab(target, 30, 30, p, { x: 10, y: 10 }, (kind) => layerOfKind(target, kind).id);
    const placed = target.notes.find((n) => n.title === 'Coffre')!;
    expect(placed.anchor?.id).toBe(out.objects[0]);
    expect(placed.number).toBe(5);
    expect(target.notes.filter((n) => n.anchor)).toHaveLength(1);
  });
});
