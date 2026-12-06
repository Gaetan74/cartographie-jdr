import { useEffect, useRef, useState } from 'react';
import { saveCarteFile } from '../io/actions';
import { loadLastMap, loadUserAssets, loadUserPrefabs, saveMap } from '../io/db';
import { canSavePrefab } from '../io/prefabs';
import { isTyping } from '../render/editorView';
import { useEditor, type ToolId } from '../state/store';
import { deleteSelection, duplicateSelection } from '../tools/tools';
import { AiAssetDialog } from './AiAssetDialog';
import { NotesBookDialog } from './NotesBook';
import { ExportDialog, GenerateDialog, HelpDialog, NewMapDialog, OpenDialog, SavePrefabDialog } from './Dialogs';
import { Icon } from './icons';
import { LeftPanel } from './LeftPanel';
import { goToLevel } from './LevelsPanel';
import { editorRef, MapView } from './MapView';
import { RightPanel } from './RightPanel';

type DialogId = 'new' | 'generate' | 'open' | 'export' | 'help' | null;

const TOOLS: { id: ToolId; label: string; key: string; icon: string }[] = [
  { id: 'select', label: 'Sélection', key: 'V', icon: 'select' },
  { id: 'wall', label: 'Murs', key: 'W', icon: 'wall' },
  { id: 'door', label: 'Portes et fenêtres', key: 'D', icon: 'door' },
  { id: 'cliff', label: 'Falaises et relief', key: 'K', icon: 'cliff' },
  { id: 'path', label: 'Rivières, routes et frontières', key: 'P', icon: 'path' },
  { id: 'terrain', label: 'Pinceau de terrain', key: 'B', icon: 'terrain' },
  { id: 'scatter', label: 'Semis : forêts, montagnes…', key: 'S', icon: 'scatter' },
  { id: 'object', label: 'Objets', key: 'O', icon: 'object' },
  { id: 'prefab', label: 'Prefabs : bâtiments et groupes tout faits', key: 'M', icon: 'prefab' },
  { id: 'label', label: 'Textes et noms de lieux', key: 'T', icon: 'label' },
  { id: 'light', label: 'Lumières', key: 'L', icon: 'light' },
  { id: 'roof', label: 'Toits', key: 'U', icon: 'roof' },
  { id: 'trap', label: 'Pièges (MJ)', key: 'X', icon: 'trap' },
  { id: 'note', label: 'Notes MJ', key: 'N', icon: 'note' },
  { id: 'pan', label: 'Déplacer la vue', key: 'H', icon: 'pan' },
];

function useAutosave() {
  const revision = useEditor((s) => s.revision);
  const loaded = useRef(false);
  useEffect(() => {
    if (!loaded.current) {
      loaded.current = true;
      return;
    }
    const t = setTimeout(async () => {
      const s = useEditor.getState();
      if (s.gestureBase) return; // on attend la fin du geste
      try {
        await saveMap(s.doc);
        s.set({ lastSavedAt: Date.now() });
      } catch (e) {
        s.set({ status: `Sauvegarde automatique impossible : ${(e as Error).message}` });
      }
    }, 800);
    return () => clearTimeout(t);
  }, [revision]);
}

function SavedLabel() {
  const at = useEditor((s) => s.lastSavedAt);
  const [, tick] = useState(0);
  useEffect(() => {
    const i = setInterval(() => tick((n) => n + 1), 5000);
    return () => clearInterval(i);
  }, []);
  if (!at) return <span className="saved">· enregistrement automatique</span>;
  const s = Math.round((Date.now() - at) / 1000);
  return <span className="saved">· enregistré {s < 5 ? 'à l\'instant' : s < 60 ? `il y a ${s} s` : `il y a ${Math.round(s / 60)} min`}</span>;
}

function Menu({ label, items }: { label: string; items: ({ label: string; kbd?: string; run: () => void; disabled?: boolean } | 'sep')[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);
  return (
    <div className="menu" ref={ref}>
      <button aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        {label}
      </button>
      {open && (
        <div className="menu-list" role="menu">
          {items.map((it, i) =>
            it === 'sep' ? (
              <div key={i} className="menu-sep" />
            ) : (
              <button
                key={it.label}
                role="menuitem"
                disabled={it.disabled}
                onClick={() => {
                  setOpen(false);
                  it.run();
                }}
              >
                <span>{it.label}</span>
                {it.kbd && <kbd>{it.kbd}</kbd>}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}

export function App() {
  const [dialog, setDialog] = useState<DialogId>(null);
  const [ready, setReady] = useState(false);
  const tool = useEditor((s) => s.tool);
  const name = useEditor((s) => s.doc.name);
  const viewMode = useEditor((s) => s.viewMode);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const hasSelection = useEditor((s) => s.selection.length > 0);
  const savePrefabOpen = useEditor((s) => s.savePrefabOpen);
  const aiAssetOpen = useEditor((s) => s.aiAssetOpen);
  const notesBookOpen = useEditor((s) => s.notesBookOpen);
  const { set, undo, redo } = useEditor.getState();
  useAutosave();

  // reprise de la dernière carte et des images importées
  useEffect(() => {
    (async () => {
      try {
        const [doc, assets, prefabs] = await Promise.all([loadLastMap(), loadUserAssets(), loadUserPrefabs()]);
        set({ userAssets: assets, userPrefabs: prefabs });
        if (doc) useEditor.getState().loadDoc(doc);
        else await saveMap(useEditor.getState().doc);
      } catch (e) {
        set({ status: `Stockage du navigateur indisponible : ${(e as Error).message}` });
      }
      setReady(true);
    })();
  }, [set]);

  // raccourcis clavier
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (dialog || useEditor.getState().savePrefabOpen || useEditor.getState().aiAssetOpen || useEditor.getState().notesBookOpen) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      // Enregistrer et exporter marchent même pendant une saisie
      if (ctrl && k === 's') {
        e.preventDefault();
        saveCarteFile();
        return;
      }
      if (ctrl && k === 'e') {
        e.preventDefault();
        setDialog('export');
        return;
      }
      if (isTyping(e)) return;
      if (ctrl && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (ctrl && k === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (editorRef.current?.handleKey(e)) {
        e.preventDefault();
        return;
      }
      if (ctrl || e.altKey) return;
      // changer de niveau (cave, étages)
      if (k === 'pageup' || k === 'pagedown') {
        e.preventDefault();
        const s = useEditor.getState();
        goToLevel(s.levelIndex + (k === 'pageup' ? 1 : -1));
        return;
      }
      if (k === 'delete' || k === 'backspace') {
        deleteSelection();
        return;
      }
      if (k === 'g') {
        set({ showGrid: !useEditor.getState().showGrid });
        return;
      }
      if (k === '?') {
        setDialog('help');
        return;
      }
      const t = TOOLS.find((x) => x.key.toLowerCase() === k);
      if (t && !e.shiftKey) set({ tool: t.id });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog, set, undo, redo]);

  return (
    <div className="app" aria-busy={!ready}>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">
            <Icon name="map" size={16} />
          </span>
          Cartographe
        </div>
        <nav style={{ display: 'flex', gap: 2 }} aria-label="Menu principal">
          <Menu
            label="Fichier"
            items={[
              { label: 'Nouvelle carte…', run: () => setDialog('new') },
              { label: 'Générer une carte…', run: () => setDialog('generate') },
              { label: 'Ouvrir…', run: () => setDialog('open') },
              { label: 'Créer un objet avec l\'IA…', run: () => set({ aiAssetOpen: true }) },
              'sep',
              { label: 'Enregistrer le fichier .carte', kbd: 'Ctrl+S', run: () => saveCarteFile() },
              { label: 'Exporter l\'image…', kbd: 'Ctrl+E', run: () => setDialog('export') },
              { label: 'Livret du MJ (notes)…', run: () => set({ notesBookOpen: true }) },
            ]}
          />
          <Menu
            label="Édition"
            items={[
              { label: 'Annuler', kbd: 'Ctrl+Z', run: undo, disabled: !canUndo },
              { label: 'Rétablir', kbd: 'Ctrl+Maj+Z', run: redo, disabled: !canRedo },
              'sep',
              { label: 'Dupliquer', kbd: 'Ctrl+D', run: duplicateSelection, disabled: !hasSelection },
              { label: 'Supprimer', kbd: 'Suppr', run: deleteSelection, disabled: !hasSelection },
              'sep',
              { label: 'Enregistrer la sélection comme prefab…', run: () => set({ savePrefabOpen: true }), disabled: !hasSelection || !canSavePrefab() },
            ]}
          />
          <Menu
            label="Vue"
            items={[
              { label: 'Cadrer la carte', run: () => editorRef.current?.fit() },
              { label: 'Afficher / masquer la grille', kbd: 'G', run: () => set({ showGrid: !useEditor.getState().showGrid }) },
              { label: "Afficher / masquer l'ambiance", run: () => set({ ambiance: !useEditor.getState().ambiance }) },
              { label: 'Magnétisme', run: () => set({ snap: !useEditor.getState().snap }) },
            ]}
          />
          <Menu label="Aide" items={[{ label: 'Raccourcis clavier', kbd: '?', run: () => setDialog('help') }]} />
        </nav>
        <div className="doc-title">
          <input
            aria-label="Nom de la carte"
            value={name}
            onChange={(e) =>
              useEditor.getState().editDoc((d) => {
                d.name = e.target.value;
              }, 'doc-name')
            }
          />
          <SavedLabel />
        </div>
        <div className="spacer" />
        <button className="icon-btn" aria-label="Annuler (Ctrl+Z)" title="Annuler (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
          <Icon name="undo" />
        </button>
        <button className="icon-btn" aria-label="Rétablir (Ctrl+Maj+Z)" title="Rétablir (Ctrl+Maj+Z)" disabled={!canRedo} onClick={redo}>
          <Icon name="redo" />
        </button>
        <div className="segmented" role="group" aria-label="Mode d'affichage">
          <button aria-pressed={viewMode === 'gm'} onClick={() => set({ viewMode: 'gm' })}>
            Vue MJ
          </button>
          <button aria-pressed={viewMode === 'player'} onClick={() => set({ viewMode: 'player', selection: [] })}>
            Vue joueur
          </button>
        </div>
        <button className="secondary" onClick={() => setDialog('generate')} title="Créer un donjon, une caverne, un village ou une région de départ">
          Générer…
        </button>
        <button className="primary" onClick={() => setDialog('export')}>
          Exporter
        </button>
      </header>
      <div className="workspace">
        <div className="toolrail" role="toolbar" aria-label="Outils" aria-orientation="vertical">
          {TOOLS.map((t, i) => (
            <span key={t.id} style={{ display: 'contents' }}>
              {i === TOOLS.length - 1 && <div className="sep" />}
              <button aria-label={`${t.label} (${t.key})`} title={`${t.label} (${t.key})`} aria-pressed={tool === t.id} onClick={() => set({ tool: t.id })}>
                <Icon name={t.icon} size={20} />
              </button>
            </span>
          ))}
        </div>
        <LeftPanel />
        <MapView />
        <RightPanel />
      </div>
      {dialog === 'new' && <NewMapDialog onClose={() => setDialog(null)} />}
      {dialog === 'generate' && <GenerateDialog onClose={() => setDialog(null)} />}
      {dialog === 'open' && <OpenDialog onClose={() => setDialog(null)} />}
      {dialog === 'export' && <ExportDialog onClose={() => setDialog(null)} />}
      {dialog === 'help' && <HelpDialog onClose={() => setDialog(null)} />}
      {savePrefabOpen && <SavePrefabDialog onClose={() => set({ savePrefabOpen: false })} />}
      {aiAssetOpen && <AiAssetDialog onClose={() => set({ aiAssetOpen: false })} />}
      {notesBookOpen && <NotesBookDialog onClose={() => set({ notesBookOpen: false })} />}
    </div>
  );
}
