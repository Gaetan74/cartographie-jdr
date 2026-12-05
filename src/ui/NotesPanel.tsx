import { useRef, useState } from 'react';
import type { Draft } from 'immer';
import { uid } from '../model/doc';
import { anchorName, markdownToHtml, nextNoteNumber, noteLabel, plainText, renumberNotes, sortedNotes } from '../model/notes';
import type { Level, Note } from '../model/types';
import { getAsset } from '../state/assets';
import { currentLevel, useEditor } from '../state/store';
import { deleteSelection } from '../tools/tools';
import { editorRef } from './MapView';

const assetName = (id: string) => getAsset(id)?.name;

/** Sélectionne une note et centre la vue dessus */
export function focusNote(n: Note) {
  useEditor.getState().select([{ kind: 'note', id: n.id }]);
  editorRef.current?.centerOn(n.position);
}

/**
 * Panneau de l'outil Notes : liste des notes du niveau (numéros, titres,
 * lieux suivis), renumérotation, livret du MJ.
 */
export function NotesPanel() {
  const level = useEditor(currentLevel);
  const auto = useEditor((s) => s.noteAutoNumber);
  const selection = useEditor((s) => s.selection);
  const [filter, setFilter] = useState('');
  const { set, edit } = useEditor.getState();
  const q = filter.trim().toLowerCase();
  const notes = sortedNotes(level.notes).filter((n) => !q || `${noteLabel(n)} ${n.text}`.toLowerCase().includes(q));
  const renumber = (by: 'order' | 'reading') => {
    const next = renumberNotes(level.notes, by);
    edit((lv) => {
      for (const n of lv.notes) if (next.has(n.id)) n.number = next.get(n.id);
    });
  };
  return (
    <>
      <div className="panel-section">
        <div className="panel-title">Notes du MJ</div>
        <p className="hint">
          Clique sur la carte pour poser un repère. Sur un objet ou un nom de lieu, la note s'y rattache et le suit. Cachées aux joueurs et absentes des exports, sauf choix contraire.
        </p>
        <label className="field">
          <span>Numéroter les repères</span>
          <input type="checkbox" checked={auto} onChange={(e) => set({ noteAutoNumber: e.target.checked })} />
        </label>
      </div>
      <div className="panel-section grow" aria-label="Liste des notes" style={{ overflow: 'auto' }}>
        <div className="panel-title">
          <span>
            {level.notes.length} note{level.notes.length > 1 ? 's' : ''}
          </span>
        </div>
        {level.notes.length > 4 && <input className="search" placeholder="Chercher dans les notes…" aria-label="Chercher dans les notes" value={filter} onChange={(e) => setFilter(e.target.value)} />}
        {level.notes.length === 0 ? (
          <p className="hint">Aucune note sur ce niveau. Les donjons, cavernes et villages générés en ont déjà une par salle ou bâtiment.</p>
        ) : (
          <ul className="notelist">
            {notes.map((n) => {
              const place = anchorName(level, n.anchor, assetName);
              const active = selection.some((s) => s.kind === 'note' && s.id === n.id);
              return (
                <li key={n.id}>
                  <button className={`noteitem${active ? ' active' : ''}`} onClick={() => focusNote(n)} title={plainText(n.text) || undefined}>
                    <span className={`noteseal${n.number === undefined ? ' pin' : ''}${n.playerVisible ? ' pv' : ''}`}>{n.number ?? '•'}</span>
                    <span className="notebody">
                      <b>{n.title.trim() || 'Note'}</b>
                      {(place || n.text.trim()) && <small>{place ? `sur ${place}` : plainText(n.text)}</small>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className="panel-section">
        {level.notes.some((n) => n.number !== undefined) && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button className="secondary" onClick={() => renumber('order')} title="Garde l'ordre actuel et bouche les trous : 1, 2, 3…">
              Renuméroter
            </button>
            <button className="secondary" onClick={() => renumber('reading')} title="Numérote de haut en bas puis de gauche à droite">
              Dans l'ordre de lecture
            </button>
          </div>
        )}
        <button className="primary" onClick={() => set({ notesBookOpen: true })}>
          Livret du MJ…
        </button>
      </div>
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

/** Propriétés d'une note sélectionnée : numéro, titre, texte enrichi, lieu suivi */
export function NoteEditor({ id }: { id: string }) {
  const level = useEditor(currentLevel);
  const edit = useEditor.getState().edit;
  const [preview, setPreview] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const n = level.notes.find((x) => x.id === id);
  if (!n) return null;
  const up = (fn: (x: Draft<Level>['notes'][number]) => void, key = `prop:${id}`) =>
    edit((lv) => {
      const x = lv.notes.find((y) => y.id === id);
      if (x) fn(x);
    }, key);
  const place = anchorName(level, n.anchor, assetName);
  const others = level.notes.filter((o) => o.id !== id && o.number !== undefined && o.number === n.number);

  /** Entoure la sélection du texte (gras, italique) ou préfixe les lignes (liste) */
  const format = (kind: 'bold' | 'italic' | 'list' | 'title') => {
    const ta = area.current;
    const text = n.text;
    const a = ta?.selectionStart ?? text.length;
    const b = ta?.selectionEnd ?? text.length;
    let next: string;
    let caret: [number, number];
    if (kind === 'bold' || kind === 'italic') {
      const mark = kind === 'bold' ? '**' : '*';
      const inner = text.slice(a, b) || (kind === 'bold' ? 'gras' : 'italique');
      next = text.slice(0, a) + mark + inner + mark + text.slice(b);
      caret = [a + mark.length, a + mark.length + inner.length];
    } else {
      const start = text.lastIndexOf('\n', a - 1) + 1;
      const prefix = kind === 'list' ? '- ' : '# ';
      const block = text.slice(start, b) || '';
      const lines = block.split('\n').map((l) => (l.startsWith(prefix) ? l : prefix + l));
      const out = lines.join('\n');
      next = text.slice(0, start) + out + text.slice(b);
      caret = [start + out.length, start + out.length];
    }
    up((x) => void (x.text = next));
    requestAnimationFrame(() => {
      ta?.focus();
      ta?.setSelectionRange(caret[0], caret[1]);
    });
  };

  return (
    <div className="panel-section" data-testid="note-editor">
      <div className="panel-title">
        <span>Note du MJ</span>
        <button className="linkish" onClick={() => editorRef.current?.centerOn(n.position)}>
          Voir sur la carte
        </button>
      </div>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <input
          className="input"
          style={{ width: 58, flex: '0 0 auto' }}
          type="number"
          min={1}
          aria-label="Numéro du repère"
          placeholder="—"
          title="Numéro du repère (vide = simple épingle)"
          value={n.number ?? ''}
          onChange={(e) => {
            const v = Math.round(Number(e.target.value));
            up((x) => {
              if (e.target.value === '' || !(v > 0)) delete x.number;
              else x.number = v;
            });
          }}
        />
        <input className="input" style={{ flex: 1, minWidth: 0 }} aria-label="Titre de la note" placeholder="Titre (ex. Salle du trésor)" value={n.title} onChange={(e) => up((x) => void (x.title = e.target.value))} />
      </div>
      {others.length > 0 && <p className="hint" style={{ color: 'var(--danger)', margin: 0 }}>Le numéro {n.number} est déjà pris par « {others[0].title} ».</p>}
      <div className="notetools" role="toolbar" aria-label="Mise en forme">
        <button className="icon-btn" title="Gras" aria-label="Gras" onClick={() => format('bold')} disabled={preview}>
          <b>G</b>
        </button>
        <button className="icon-btn" title="Italique" aria-label="Italique" onClick={() => format('italic')} disabled={preview}>
          <i>I</i>
        </button>
        <button className="icon-btn" title="Liste à puces" aria-label="Liste" onClick={() => format('list')} disabled={preview}>
          •
        </button>
        <button className="icon-btn" title="Intertitre" aria-label="Intertitre" onClick={() => format('title')} disabled={preview}>
          H
        </button>
        <span className="spacer" />
        <button className="linkish" aria-pressed={preview} onClick={() => setPreview(!preview)}>
          {preview ? 'Modifier' : 'Aperçu'}
        </button>
      </div>
      {preview ? (
        <div className="notepreview" data-testid="note-preview" dangerouslySetInnerHTML={{ __html: markdownToHtml(n.text) || '<p class="hint">Texte vide.</p>' }} />
      ) : (
        <textarea
          ref={area}
          className="input notetext"
          aria-label="Texte de la note"
          placeholder={'Description, rencontres, trésor, secrets…\n**gras**, *italique*, - liste'}
          value={n.text}
          onChange={(e) => up((x) => void (x.text = e.target.value))}
        />
      )}
      {place ? (
        <div className="field">
          <span className="hint" style={{ margin: 0 }}>
            Suit <b style={{ color: 'var(--text)' }}>{place}</b>
          </span>
          <button className="linkish" onClick={() => up((x) => void delete x.anchor, undefined)}>
            Détacher
          </button>
        </div>
      ) : (
        <p className="hint" style={{ margin: 0 }}>Astuce : avec l'outil Notes (N), clique sur un objet ou un nom de lieu pour y rattacher la note.</p>
      )}
      <Field label="Visible des joueurs">
        <input type="checkbox" checked={n.playerVisible} onChange={(e) => up((x) => void (x.playerVisible = e.target.checked))} />
      </Field>
      <button className="secondary" onClick={() => deleteSelection()} style={{ alignSelf: 'flex-start' }}>
        Supprimer
      </button>
    </div>
  );
}

/** Notes rattachées à l'objet ou au nom de lieu sélectionné, et ajout d'une note */
export function PlaceNotes({ kind, id }: { kind: 'object' | 'label'; id: string }) {
  const level = useEditor(currentLevel);
  const notes = sortedNotes(level.notes.filter((n) => n.anchor?.kind === kind && n.anchor.id === id));
  const add = () => {
    const st = useEditor.getState();
    const lv = currentLevel(st);
    const el = kind === 'object' ? lv.objects.find((o) => o.id === id) : lv.labels.find((l) => l.id === id);
    const layer = lv.layers.find((l) => l.kind === 'notes');
    if (!el || !layer) return;
    const number = st.noteAutoNumber ? nextNoteNumber(lv.notes) : undefined;
    const nid = uid('n');
    st.edit((l) => {
      l.notes.push({
        id: nid,
        layerId: layer.id,
        position: { x: el.position.x, y: el.position.y },
        title: anchorName(lv, { kind, id }, assetName) ?? 'Lieu',
        text: '',
        ...(number !== undefined ? { number } : {}),
        anchor: { kind, id },
        playerVisible: false,
      });
    });
    st.select([{ kind: 'note', id: nid }]);
  };
  return (
    <div className="panel-section" data-testid="place-notes">
      <div className="panel-title">Notes du MJ</div>
      {notes.length > 0 && (
        <ul className="notelist">
          {notes.map((n) => (
            <li key={n.id}>
              <button className="noteitem" onClick={() => focusNote(n)}>
                <span className={`noteseal${n.number === undefined ? ' pin' : ''}${n.playerVisible ? ' pv' : ''}`}>{n.number ?? '•'}</span>
                <span className="notebody">
                  <b>{n.title.trim() || 'Note'}</b>
                  {n.text.trim() && <small>{plainText(n.text)}</small>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button className="secondary" style={{ alignSelf: 'flex-start' }} onClick={add}>
        {notes.length ? 'Ajouter une autre note' : 'Ajouter une note MJ ici'}
      </button>
    </div>
  );
}
