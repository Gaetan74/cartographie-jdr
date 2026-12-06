// Notes du MJ vers Foundry VTT v12 : un journal (une page par note) et des
// épingles de carte reliées aux pages. Module pur, testé tel quel.
//
// Les épingles ne sont PAS mises dans le JSON de scène : une épingle dont le
// journal n'existe pas encore serait visible de tous les joueurs. Une macro
// fournie dans l'archive crée le journal (identifiants conservés) puis les
// épingles sur la scène importée.

import { escapeHtml, markdownToHtml, noteLabel, sortedNotes } from '../model/notes';
import { trapDCs, trapKind } from '../model/traps';
import type { Level, MapDoc, Note, Trap } from '../model/types';
import { foundryId } from './vttExport';

/** CONST.DOCUMENT_OWNERSHIP_LEVELS et JOURNAL_ENTRY_PAGE_FORMATS */
const OWNERSHIP = { INHERIT: -1, NONE: 0, OBSERVER: 2 } as const;
const PAGE_FORMAT_HTML = 1;
/** CONST.TEXT_ANCHOR_POINTS.BOTTOM : texte sous l'icône */
const TEXT_ANCHOR_BOTTOM = 1;

export const NOTE_ICON_GM = 'icons/svg/book.svg';
export const NOTE_ICON_PLAYER = 'icons/svg/eye.svg';
/** Épingle des pièges : tête de mort (icône du cœur de Foundry) */
export const NOTE_ICON_TRAP = 'icons/svg/skull.svg';

export interface FoundryNotesOptions {
  ppc: number;
  rand?: () => number;
  /** Pièges dans le journal du MJ (une page et une épingle chacun). Défaut : oui */
  withTraps?: boolean;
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

/** Entrée du journal : une note du MJ ou un piège */
interface Entry {
  key: string;
  x: number;
  y: number;
  label: string;
  html: string;
  icon: string;
  tint: string;
  flags: Record<string, unknown>;
}

function trapHtml(t: Trap): string {
  const dcs = trapDCs(t);
  const head = `<p><em>Piège — ${escapeHtml(trapKind(t.kind).label)}${t.revealed ? ' (découvert par les joueurs)' : ''}</em></p>`;
  return head + (dcs ? `<p><strong>${escapeHtml(dcs)}</strong></p>` : '') + (markdownToHtml(t.text) || '');
}

export function buildFoundryNotes(doc: MapDoc, level: Level, opts: FoundryNotesOptions): FoundryNotes | null {
  const notes = sortedNotes(level.notes);
  const traps = opts.withTraps === false ? [] : (level.traps ?? []);
  if (!notes.length && !traps.length) return null;
  const id = () => foundryId(opts.rand);
  const suffix = doc.levels.length > 1 ? ` (${level.name})` : '';
  const ppc = opts.ppc;
  const noteEntry = (n: Note, player: boolean): Entry => ({
    key: n.id,
    x: Math.round(n.position.x * ppc),
    y: Math.round(n.position.y * ppc),
    label: noteLabel(n),
    html: markdownToHtml(n.text) || '<p></p>',
    icon: player ? NOTE_ICON_PLAYER : NOTE_ICON_GM,
    tint: player ? '#9be7a6' : '#ffffff',
    flags: { noteId: n.id },
  });
  const trapEntry = (t: Trap): Entry => ({
    key: t.id,
    x: Math.round((t.x + t.w / 2) * ppc),
    y: Math.round((t.y + t.h / 2) * ppc),
    label: `Piège : ${t.name.trim() || trapKind(t.kind).label}`,
    html: trapHtml(t),
    icon: NOTE_ICON_TRAP,
    tint: '#ff8a7a',
    flags: { trapId: t.id },
  });
  const groups = [
    {
      player: false,
      entries: [...notes.filter((n) => !n.playerVisible).map((n) => noteEntry(n, false)), ...traps.map(trapEntry)],
      name: `Notes MJ — ${doc.name}${suffix}`,
      ownership: OWNERSHIP.NONE,
    },
    { player: true, entries: notes.filter((n) => n.playerVisible).map((n) => noteEntry(n, true)), name: `Notes — ${doc.name}${suffix}`, ownership: OWNERSHIP.OBSERVER },
  ].filter((g) => g.entries.length);

  const out: FoundryNotes = { journals: [], notes: [] };
  for (const g of groups) {
    const entryId = id();
    const pages = g.entries.map((e, i) => {
      const pageId = id();
      out.notes.push({
        _id: id(),
        entryId,
        pageId,
        x: e.x,
        y: e.y,
        iconSize: Math.max(32, Math.round(ppc * 0.4)),
        text: e.label,
        fontSize: Math.max(16, Math.min(48, Math.round(ppc * 0.22))),
        textAnchor: TEXT_ANCHOR_BOTTOM,
        textColor: '#ffffff',
        texture: { src: e.icon, tint: e.tint },
        global: false,
        flags: { 'cartographie-jdr': e.flags },
      });
      return {
        _id: pageId,
        name: e.label,
        type: 'text',
        title: { show: true, level: 1 },
        text: { content: e.html, format: PAGE_FORMAT_HTML },
        sort: (i + 1) * 100000,
        ownership: { default: OWNERSHIP.INHERIT },
        flags: { 'cartographie-jdr': e.flags },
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
