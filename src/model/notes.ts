// Notes du MJ : numérotation des repères, texte enrichi (Markdown léger),
// livret imprimable. Module pur (pas de DOM) : testé tel quel.

import { trapDCs, trapKind } from './traps';
import type { Level, MapDoc, Note, NoteAnchor, Vec2 } from './types';

/**
 * Complète une note chargée d'un ancien fichier : le titre était la
 * première ligne du texte, et les notes générées commençaient par
 * « 3. Salle du trésor ».
 */
export function normalizeNote(raw: Partial<Note> & { id: string; layerId: string; position: Vec2 }): Note {
  const n: Note = {
    id: raw.id,
    layerId: raw.layerId,
    position: raw.position,
    title: typeof raw.title === 'string' ? raw.title : '',
    text: typeof raw.text === 'string' ? raw.text : '',
    playerVisible: !!raw.playerVisible,
  };
  if (typeof raw.number === 'number' && Number.isFinite(raw.number) && raw.number > 0) n.number = Math.round(raw.number);
  if (raw.anchor && (raw.anchor.kind === 'object' || raw.anchor.kind === 'label') && typeof raw.anchor.id === 'string') {
    n.anchor = { kind: raw.anchor.kind, id: raw.anchor.id };
  }
  if (typeof raw.title !== 'string') {
    const [first, ...rest] = n.text.split('\n');
    const m = /^\s*(\d{1,4})[.)]\s+(.*)$/.exec(first);
    if (m && n.number === undefined) {
      n.number = Number(m[1]);
      n.title = m[2].trim();
    } else {
      n.title = first.trim();
    }
    n.text = rest.join('\n').trim();
  }
  return n;
}

/** Prochain numéro libre */
export function nextNoteNumber(notes: readonly Pick<Note, 'number'>[]): number {
  return notes.reduce((m, n) => Math.max(m, n.number ?? 0), 0) + 1;
}

/** Libellé court : « 3. Salle du trésor » */
export function noteLabel(n: Pick<Note, 'number' | 'title'>): string {
  const title = n.title.trim() || 'Note';
  return n.number !== undefined ? `${n.number}. ${title}` : title;
}

/** Notes dans l'ordre du livret : numérotées d'abord, puis les autres par titre */
export function sortedNotes<T extends Pick<Note, 'number' | 'title'>>(notes: readonly T[]): T[] {
  return [...notes].sort((a, b) => {
    if (a.number !== undefined && b.number !== undefined) return a.number - b.number;
    if (a.number !== undefined) return -1;
    if (b.number !== undefined) return 1;
    return a.title.localeCompare(b.title, 'fr');
  });
}

/**
 * Renumérote les repères numérotés de 1 à n. « order » garde l'ordre actuel
 * (bouche les trous) ; « reading » suit le sens de lecture, de haut en bas
 * puis de gauche à droite, par bandes de 3 cases.
 */
export function renumberNotes(notes: readonly Note[], by: 'order' | 'reading'): Map<string, number> {
  const numbered = notes.filter((n) => n.number !== undefined);
  const list =
    by === 'order'
      ? sortedNotes(numbered)
      : [...numbered].sort((a, b) => {
          const ra = Math.floor(a.position.y / 3);
          const rb = Math.floor(b.position.y / 3);
          return ra !== rb ? ra - rb : a.position.x - b.position.x;
        });
  return new Map(list.map((n, i) => [n.id, i + 1]));
}

/** Nom du lieu suivi par une note, pour l'interface et le livret */
export function anchorName(level: Level, anchor: NoteAnchor | undefined, assetName: (assetId: string) => string | undefined): string | null {
  if (!anchor) return null;
  if (anchor.kind === 'label') return level.labels.find((l) => l.id === anchor.id)?.text ?? null;
  const o = level.objects.find((x) => x.id === anchor.id);
  return o ? (assetName(o.assetId) ?? 'Objet') : null;
}

// ─── Markdown léger ──────────────────────────────────────────────────────

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function inline(s: string): string {
  return escapeHtml(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*(?!\s)(.+?)\*(?!\w)/g, '$1<em>$2</em>')
    .replace(/(^|[^_\w])_(?!\s)(.+?)_(?!\w)/g, '$1<em>$2</em>');
}

/**
 * Markdown léger -> HTML sûr (tout le texte est échappé) : paragraphes,
 * retours à la ligne, **gras**, *italique*, listes « - » ou « 1. »,
 * titres « # », séparateur « --- ».
 */
export function markdownToHtml(md: string): string {
  const out: string[] = [];
  let para: string[] = [];
  let list: { tag: 'ul' | 'ol'; items: string[] } | null = null;
  const flushPara = () => {
    if (para.length) out.push(`<p>${para.map(inline).join('<br>')}</p>`);
    para = [];
  };
  const flushList = () => {
    if (list) out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.tag}>`);
    list = null;
  };
  for (const raw of md.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd();
    let m: RegExpExecArray | null;
    if (!line.trim()) {
      flushPara();
      flushList();
    } else if ((m = /^\s*(#{1,3})\s+(.*)$/.exec(line))) {
      flushPara();
      flushList();
      const level = Math.min(6, m[1].length + 3);
      out.push(`<h${level}>${inline(m[2])}</h${level}>`);
    } else if (/^\s*(---+|\*\*\*+)\s*$/.test(line)) {
      flushPara();
      flushList();
      out.push('<hr>');
    } else if ((m = /^\s*[-*•]\s+(.*)$/.exec(line))) {
      flushPara();
      if (list?.tag !== 'ul') flushList();
      list ??= { tag: 'ul', items: [] };
      list.items.push(m[1]);
    } else if ((m = /^\s*\d+[.)]\s+(.*)$/.exec(line))) {
      flushPara();
      if (list?.tag !== 'ol') flushList();
      list ??= { tag: 'ol', items: [] };
      list.items.push(m[1]);
    } else {
      flushList();
      para.push(line.trim());
    }
  }
  flushPara();
  flushList();
  return out.join('\n');
}

/** Texte brut sans balises Markdown (aperçus d'une ligne) */
export function plainText(md: string): string {
  return md
    .replace(/^\s*#{1,3}\s+/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '• ')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/_(.+?)_/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

// ─── Livret du MJ ────────────────────────────────────────────────────────

export interface NotesBookMap {
  doc: MapDoc;
  /** Plan de chaque niveau avec les repères (data: URL), par id de niveau */
  images?: Record<string, string>;
  /** Lieu suivi par chaque note */
  anchorNames?: Record<string, string>;
}

export interface NotesBookOptions {
  /** Inclure les notes visibles des joueurs (marquées comme telles) */
  includePlayerNotes: boolean;
}

function bookNotes(doc: MapDoc, opts: NotesBookOptions) {
  return doc.levels.map((lv) => ({
    level: lv,
    notes: sortedNotes(lv.notes.filter((n) => opts.includePlayerNotes || !n.playerVisible)),
    traps: lv.traps ?? [],
  }));
}

/** Nombre de notes que contiendrait le livret */
export function countBookNotes(maps: NotesBookMap[], opts: NotesBookOptions): number {
  return maps.reduce((s, m) => s + bookNotes(m.doc, opts).reduce((t, l) => t + l.notes.length, 0), 0);
}

/** Livret en Markdown (à coller dans Obsidian, Notion, un traitement de texte…) */
export function notesToMarkdown(maps: NotesBookMap[], opts: NotesBookOptions): string {
  const out: string[] = [];
  for (const m of maps) {
    const levels = bookNotes(m.doc, opts).filter((l) => l.notes.length || l.traps.length);
    if (!levels.length) continue;
    out.push(`# ${m.doc.name}`, '');
    for (const { level, notes, traps } of levels) {
      if (m.doc.levels.length > 1) out.push(`## ${level.name}`, '');
      for (const n of notes) {
        const tags = [n.playerVisible ? 'visible des joueurs' : '', m.anchorNames?.[n.id] ? `sur : ${m.anchorNames[n.id]}` : ''].filter(Boolean);
        out.push(`${m.doc.levels.length > 1 ? '###' : '##'} ${noteLabel(n)}`);
        if (tags.length) out.push(`*${tags.join(' · ')}*`);
        out.push('');
        if (n.text.trim()) out.push(n.text.trim(), '');
      }
      if (traps.length) {
        out.push(`${m.doc.levels.length > 1 ? '###' : '##'} Pièges`, '');
        for (const t of traps) {
          const dcs = trapDCs(t);
          out.push(`- **${t.name.trim() || trapKind(t.kind).label}** (${trapKind(t.kind).label}${t.revealed ? ', découvert' : ''})${dcs ? ` — ${dcs}` : ''}`);
          if (t.text.trim()) out.push(...t.text.trim().split('\n').map((l) => `  ${l}`));
        }
        out.push('');
      }
    }
  }
  return out.join('\n').trim() + '\n';
}

const BOOK_CSS = `
@page { margin: 16mm 14mm; }
* { box-sizing: border-box; }
body { margin: 0; background: #efe6d2; color: #2b2116; font: 11.5pt/1.5 Georgia, 'Times New Roman', serif; }
main { max-width: 820px; margin: 0 auto; padding: 32px 36px 60px; background: #f7f0e1; min-height: 100vh; }
h1 { font-size: 26pt; margin: 0 0 4px; letter-spacing: .01em; }
.sub { color: #7a6a52; margin: 0 0 22px; font-style: italic; }
h2.map { font-size: 19pt; border-bottom: 2px solid #8a2a1a; padding-bottom: 4px; margin: 34px 0 14px; break-after: avoid; }
h3.level { font-size: 13pt; text-transform: uppercase; letter-spacing: .08em; color: #8a2a1a; margin: 22px 0 8px; }
figure { margin: 0 0 18px; break-inside: avoid; }
figure img { width: 100%; border: 1px solid #b8a682; }
.note { break-inside: avoid; margin: 0 0 14px; padding: 10px 14px 4px 56px; position: relative; border-left: 3px solid #c9b48a; background: #fbf6ea; }
.note .num { position: absolute; left: 12px; top: 9px; width: 32px; height: 32px; border-radius: 50%; background: #8a2a1a; color: #fff; font: bold 13pt/32px Georgia, serif; text-align: center; }
.note .num.pin { background: #5b4a32; font-size: 11pt; }
.note h4 { margin: 0 0 2px; font-size: 13pt; }
.note .tags { font-size: 9.5pt; color: #7a6a52; margin: 0 0 6px; font-style: italic; }
.note .tags .pv { color: #2f6b3a; font-style: normal; font-weight: bold; }
.note p, .note ul, .note ol { margin: 0 0 8px; }
.note h4 + .body h4, .note .body h4, .note .body h5, .note .body h6 { font-size: 11pt; margin: 8px 0 4px; }
.note .num.trap { background: #b3261e; }
h4.traps { font-size: 12pt; text-transform: uppercase; letter-spacing: .08em; color: #b3261e; margin: 18px 0 8px; }
.empty { color: #7a6a52; font-style: italic; }
@media print { body { background: none; } main { padding: 0; max-width: none; background: none; } .noprint { display: none; } }
.noprint { position: fixed; top: 12px; right: 12px; }
.noprint button { font: 11pt system-ui, sans-serif; padding: 8px 14px; border-radius: 6px; border: 1px solid #8a2a1a; background: #8a2a1a; color: #fff; cursor: pointer; }
`;

/** Livret imprimable (HTML autonome) : une page par carte, repères et textes */
export function notesToHtml(title: string, maps: NotesBookMap[], opts: NotesBookOptions & { printButton?: boolean }): string {
  const parts: string[] = [];
  const total = countBookNotes(maps, opts);
  for (const m of maps) {
    const levels = bookNotes(m.doc, opts).filter((l) => l.notes.length || l.traps.length);
    if (!levels.length) continue;
    parts.push(`<section class="map"><h2 class="map">${escapeHtml(m.doc.name)}</h2>`);
    for (const { level, notes, traps } of levels) {
      if (m.doc.levels.length > 1) parts.push(`<h3 class="level">${escapeHtml(level.name)}</h3>`);
      const image = m.images?.[level.id];
      if (image) parts.push(`<figure><img src="${escapeHtml(image)}" alt="Plan de ${escapeHtml(m.doc.name)} avec les repères des notes"></figure>`);
      for (const n of notes) {
        const tags: string[] = [];
        if (n.playerVisible) tags.push('<span class="pv">Visible des joueurs</span>');
        if (m.anchorNames?.[n.id]) tags.push(`sur : ${escapeHtml(m.anchorNames[n.id])}`);
        parts.push(
          `<article class="note">` +
            `<span class="num${n.number === undefined ? ' pin' : ''}">${n.number ?? '•'}</span>` +
            `<h4>${escapeHtml(n.title.trim() || 'Note')}</h4>` +
            (tags.length ? `<p class="tags">${tags.join(' · ')}</p>` : '') +
            (n.text.trim() ? `<div class="body">${markdownToHtml(n.text)}</div>` : '') +
            `</article>`,
        );
      }
      if (traps.length) {
        parts.push(`<h4 class="traps">Pièges</h4>`);
        for (const t of traps) {
          const dcs = trapDCs(t);
          parts.push(
            `<article class="note trap">` +
              `<span class="num trap">!</span>` +
              `<h4>${escapeHtml(t.name.trim() || trapKind(t.kind).label)}</h4>` +
              `<p class="tags">${escapeHtml(trapKind(t.kind).label)}${t.revealed ? ' · <span class="pv">Découvert</span>' : ''}${dcs ? ` · <b>${escapeHtml(dcs)}</b>` : ''}</p>` +
              (t.text.trim() ? `<div class="body">${markdownToHtml(t.text)}</div>` : '') +
              `</article>`,
          );
        }
      }
    }
    parts.push('</section>');
  }
  const body = parts.length ? parts.join('\n') : '<p class="empty">Aucune note pour le moment.</p>';
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>${BOOK_CSS}</style>
</head>
<body>
${opts.printButton ? '<div class="noprint"><button onclick="window.print()">Imprimer ou enregistrer en PDF</button></div>' : ''}
<main>
<h1>${escapeHtml(title)}</h1>
<p class="sub">${total} note${total > 1 ? 's' : ''} · ne pas montrer aux joueurs</p>
${body}
</main>
</body>
</html>
`;
}
