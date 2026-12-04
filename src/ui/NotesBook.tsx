import { useEffect, useState } from 'react';
import { currentAtlas } from '../io/actions';
import { downloadBlob, safeFileName } from '../io/carteFile';
import { exportLevelImage } from '../io/exportImage';
import { anchorName, countBookNotes, notesToHtml, notesToMarkdown, type NotesBookMap } from '../model/notes';
import type { MapDoc } from '../model/types';
import { getAsset } from '../state/assets';
import { useEditor } from '../state/store';
import { Dialog } from './Dialogs';
import { editorRef } from './MapView';

/** Largeur visée du plan dans le livret, en pixels */
const PLAN_WIDTH = 1600;

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error('Lecture du plan impossible'));
    r.readAsDataURL(blob);
  });
}

function anchorNames(doc: MapDoc): Record<string, string> {
  const out: Record<string, string> = {};
  for (const lv of doc.levels) {
    for (const n of lv.notes) {
      const name = anchorName(lv, n.anchor, (id) => getAsset(id)?.name);
      if (name) out[n.id] = name;
    }
  }
  return out;
}

/**
 * Livret du MJ : toutes les notes de la carte (ou de l'atlas) avec le plan
 * numéroté, à imprimer, enregistrer en PDF ou copier en Markdown.
 */
export function NotesBookDialog({ onClose }: { onClose: () => void }) {
  const doc = useEditor((s) => s.doc);
  const [scope, setScope] = useState<'map' | 'atlas'>('map');
  const [atlas, setAtlas] = useState<MapDoc[] | null>(null);
  const [withPlan, setWithPlan] = useState(true);
  const [withPlayer, setWithPlayer] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    currentAtlas()
      .then((maps) => setAtlas(maps.map((m) => (m.id === doc.id ? doc : m))))
      .catch(() => setAtlas(null));
  }, [doc]);

  const docs = scope === 'atlas' && atlas ? atlas : [doc];
  const opts = { includePlayerNotes: withPlayer };
  const count = countBookNotes(
    docs.map((d) => ({ doc: d })),
    opts,
  );
  const title = scope === 'atlas' && atlas && atlas.length > 1 ? `Livret du MJ — atlas de ${atlas[0].name}` : `Livret du MJ — ${doc.name}`;

  const build = async (withImages: boolean): Promise<NotesBookMap[]> => {
    const renderer = editorRef.current?.app.renderer;
    const out: NotesBookMap[] = [];
    for (const d of docs) {
      const m: NotesBookMap = { doc: d, anchorNames: anchorNames(d) };
      if (withImages && renderer) {
        m.images = {};
        for (const lv of d.levels) {
          if (!lv.notes.some((n) => withPlayer || !n.playerVisible)) continue;
          setBusy(`Plan de « ${d.name} »…`);
          const ppc = Math.max(16, Math.min(80, Math.floor(PLAN_WIDTH / Math.max(d.width, d.height * 0.75))));
          const blob = await exportLevelImage(renderer, d, lv, { ppc, format: 'webp', quality: 0.82, grid: false, mode: 'gm', ambiance: true, notes: true });
          m.images[lv.id] = await blobToDataUrl(blob);
        }
      }
      out.push(m);
    }
    return out;
  };

  const run = async (kind: 'print' | 'html' | 'md') => {
    setError('');
    // la fenêtre d'impression doit s'ouvrir tout de suite (sinon le navigateur la bloque)
    const win = kind === 'print' ? window.open('', '_blank') : null;
    try {
      const maps = await build(kind !== 'md' && withPlan);
      const base = safeFileName(scope === 'atlas' && atlas && atlas.length > 1 ? `${atlas[0].name}-atlas` : doc.name);
      if (kind === 'md') {
        downloadBlob(new Blob([notesToMarkdown(maps, opts)], { type: 'text/markdown;charset=utf-8' }), `${base}-notes-MJ.md`);
      } else {
        const html = notesToHtml(title, maps, { ...opts, printButton: kind === 'print' });
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        if (kind === 'html' || !win) downloadBlob(blob, `${base}-notes-MJ.html`);
        else win.location.href = URL.createObjectURL(blob);
      }
      useEditor.getState().set({ status: `Livret du MJ : ${count} note(s).` });
      onClose();
    } catch (e) {
      win?.close();
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  return (
    <Dialog title="Livret du MJ" onClose={onClose}>
      <p className="hint" style={{ margin: 0 }}>
        Toutes les notes, dans l'ordre des repères, avec le plan numéroté : à imprimer ou enregistrer en PDF pour la table, ou à copier en Markdown (Obsidian, Notion…).
      </p>
      {atlas && atlas.length > 1 && (
        <div className="segmented" role="group" aria-label="Étendue du livret">
          <button aria-pressed={scope === 'map'} onClick={() => setScope('map')} style={{ flex: 1 }}>
            Cette carte
          </button>
          <button aria-pressed={scope === 'atlas'} onClick={() => setScope('atlas')} style={{ flex: 1 }}>
            Tout l'atlas ({atlas.length} cartes)
          </button>
        </div>
      )}
      <label className="field">
        <span>Plan numéroté de chaque carte</span>
        <input type="checkbox" checked={withPlan} onChange={(e) => setWithPlan(e.target.checked)} />
      </label>
      <label className="field">
        <span>Inclure les notes visibles des joueurs</span>
        <input type="checkbox" checked={withPlayer} onChange={(e) => setWithPlayer(e.target.checked)} />
      </label>
      <div className="callout" data-testid="book-summary">
        {count > 0 ? (
          <div>
            <b>{count}</b> note{count > 1 ? 's' : ''} sur {docs.length > 1 ? `${docs.length} cartes` : `« ${doc.name} »`}.
          </div>
        ) : (
          <div>Aucune note à mettre dans le livret. Pose des repères avec l'outil Notes (N).</div>
        )}
      </div>
      {error && <div className="callout error">{error}</div>}
      <div className="dialog-actions" style={{ flexWrap: 'wrap' }}>
        <button className="secondary" disabled={!!busy || !count} onClick={() => run('md')}>
          Markdown (.md)
        </button>
        <button className="secondary" disabled={!!busy || !count} onClick={() => run('html')}>
          Page HTML
        </button>
        <button className="primary" disabled={!!busy || !count} onClick={() => run('print')}>
          {busy || 'Imprimer / PDF'}
        </button>
      </div>
    </Dialog>
  );
}
