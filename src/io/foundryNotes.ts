// Notes du MJ vers Foundry VTT v12 : un journal (une page par note) et des
// épingles de carte reliées aux pages. Module pur, testé tel quel.
//
// Les épingles ne sont PAS mises dans le JSON de scène : une épingle dont le
// journal n'existe pas encore serait visible de tous les joueurs. Une macro
// fournie dans l'archive crée le journal (identifiants conservés) puis les
// épingles sur la scène importée.

import { markdownToHtml, noteLabel, sortedNotes } from '../model/notes';
import type { Level, MapDoc } from '../model/types';
import { foundryId } from './vttExport';

/** CONST.DOCUMENT_OWNERSHIP_LEVELS et JOURNAL_ENTRY_PAGE_FORMATS */
const OWNERSHIP = { INHERIT: -1, NONE: 0, OBSERVER: 2 } as const;
const PAGE_FORMAT_HTML = 1;
/** CONST.TEXT_ANCHOR_POINTS.BOTTOM : texte sous l'icône */
const TEXT_ANCHOR_BOTTOM = 1;

export const NOTE_ICON_GM = 'icons/svg/book.svg';
export const NOTE_ICON_PLAYER = 'icons/svg/eye.svg';

export interface FoundryNotesOptions {
  ppc: number;
  rand?: () => number;
}

export interface FoundryNotes {
  /** Journaux à créer : « Notes MJ » (caché aux joueurs) et, s'il y en a, « Notes joueurs » */
  journals: ReturnType<typeof journal>[];
  /** Épingles de la scène (documents Note), en pixels */
  notes: {
    _id: string;
    entryId: string;
    pageId: string;
    x: number;
    y: number;
    iconSize: number;
    text: string;
    fontSize: number;
    textAnchor: number;
    textColor: string;
    texture: { src: string; tint: string };
    global: boolean;
    flags: Record<string, unknown>;
  }[];
}

function journal(id: string, name: string, ownership: number, pages: unknown[]) {
  return {
    _id: id,
    name,
    pages,
    ownership: { default: ownership },
    folder: null,
    sort: 0,
    flags: { 'cartographie-jdr': { source: 'Cartographie JDR' } },
  };
}

export function buildFoundryNotes(doc: MapDoc, level: Level, opts: FoundryNotesOptions): FoundryNotes | null {
  const notes = sortedNotes(level.notes);
  if (!notes.length) return null;
  const id = () => foundryId(opts.rand);
  const suffix = doc.levels.length > 1 ? ` (${level.name})` : '';
  const groups = [
    { player: false, notes: notes.filter((n) => !n.playerVisible), name: `Notes MJ — ${doc.name}${suffix}`, ownership: OWNERSHIP.NONE },
    { player: true, notes: notes.filter((n) => n.playerVisible), name: `Notes — ${doc.name}${suffix}`, ownership: OWNERSHIP.OBSERVER },
  ].filter((g) => g.notes.length);

  const out: FoundryNotes = { journals: [], notes: [] };
  for (const g of groups) {
    const entryId = id();
    const pages = g.notes.map((n, i) => {
      const pageId = id();
      out.notes.push({
        _id: id(),
        entryId,
        pageId,
        x: Math.round(n.position.x * opts.ppc),
        y: Math.round(n.position.y * opts.ppc),
        iconSize: Math.max(32, Math.round(opts.ppc * 0.4)),
        text: noteLabel(n),
        fontSize: Math.max(16, Math.min(48, Math.round(opts.ppc * 0.22))),
        textAnchor: TEXT_ANCHOR_BOTTOM,
        textColor: '#ffffff',
        texture: { src: g.player ? NOTE_ICON_PLAYER : NOTE_ICON_GM, tint: g.player ? '#9be7a6' : '#ffffff' },
        global: false,
        flags: { 'cartographie-jdr': { noteId: n.id } },
      });
      return {
        _id: pageId,
        name: noteLabel(n),
        type: 'text',
        title: { show: true, level: 1 },
        text: { content: markdownToHtml(n.text) || '<p></p>', format: PAGE_FORMAT_HTML },
        sort: (i + 1) * 100000,
        ownership: { default: OWNERSHIP.INHERIT },
        flags: { 'cartographie-jdr': { noteId: n.id } },
      };
    });
    out.journals.push(journal(entryId, g.name, g.ownership, pages));
  }
  return out;
}

/**
 * Macro Foundry (type Script) : crée les journaux puis les épingles sur la
 * scène importée. Relancer la macro ne crée pas de doublons.
 */
export function foundryNotesMacro(doc: MapDoc, data: FoundryNotes): string {
  const payload = JSON.stringify({ docId: doc.id, sceneName: doc.name, journals: data.journals, notes: data.notes });
  return `// Cartographie JDR — notes du MJ pour « ${doc.name.replace(/[\r\n]/g, ' ')} »
// Crée le journal des notes et les épingles sur la scène importée.
// Foundry VTT v12 : crée une macro de type « Script », colle ce texte, puis exécute-la.
(async () => {
  const DATA = ${payload};
  const scene = game.scenes.find((s) => s.getFlag('cartographie-jdr', 'docId') === DATA.docId)
    ?? game.scenes.getName(DATA.sceneName) ?? canvas.scene;
  if (!scene) return ui.notifications.error('Importe d’abord la scène « ' + DATA.sceneName + ' ».');
  for (const j of DATA.journals) {
    if (!game.journal.get(j._id)) await JournalEntry.create(j, { keepId: true });
  }
  const existing = new Set(scene.notes.map((n) => n.id));
  const todo = DATA.notes.filter((n) => !existing.has(n._id));
  if (todo.length) await scene.createEmbeddedDocuments('Note', todo, { keepId: true });
  ui.notifications.info(todo.length + ' note(s) ajoutée(s) sur la scène « ' + scene.name + ' ».');
})();
`;
}
