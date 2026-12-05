import { useEffect, useRef, useState } from 'react';
import { TERRAIN_TEXTURES } from '../assets/builtin';
import { EditorView } from '../render/editorView';
import { terrainTile } from '../render/terrainTextures';
import { currentLevel, useEditor } from '../state/store';
import { gridFor } from '../model/geometry';
import { gridLabel } from '../model/doc';
import { Icon } from './icons';

/** Instance unique de la vue d'édition, partagée avec le reste de l'interface */
export const editorRef: { current: EditorView | null } = { current: null };

const HINTS: Record<string, [string, string]> = {
  select: ['Sélection', 'Clic pour choisir · glisser pour déplacer · R tourner · F miroir · Suppr effacer · Ctrl+D dupliquer'],
  wall: ['Murs', 'Glisse pour une pièce · clics successifs pour un mur libre (Entrée pour finir) · Maj = sans aimant'],
  path: ['Rivières, routes et frontières', 'Glisse pour tracer · une rivière part de sa source et s\'élargit vers l\'aval · un pont se pose seul au croisement d\'une route · F (sélection) inverse le sens'],
  scatter: ['Semis', 'Peins une forêt, une chaîne de montagnes… · coche Gomme pour en retirer'],
  label: ['Textes', 'Clique pour poser un nom de lieu, puis tape-le dans le panneau de droite'],
  cliff: ['Falaises et relief', 'Glisse pour tracer le bord du haut : la paroi tombe à droite du sens de tracé · boucle = plateau · F inverse le côté bas'],
  door: ['Portes et fenêtres', 'Clique sur un mur : l\'ouverture le coupe toute seule'],
  terrain: ['Pinceau de terrain', 'Peins en glissant · les textures se fondent entre elles'],
  object: ['Objets', 'Clique pour poser l\'objet choisi · R tourner · F miroir · Maj = sans aimant'],
  light: ['Lumières', 'Clique pour poser une source de lumière'],
  note: ['Notes MJ', 'Clique pour poser une note, cachée aux joueurs'],
  pan: ['Main', 'Glisse pour déplacer la vue · molette pour zoomer'],
};

export function MapView() {
  const host = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const tool = useEditor((s) => s.tool);
  const snap = useEditor((s) => s.snap);
  const showGrid = useEditor((s) => s.showGrid);
  const ambiance = useEditor((s) => s.ambiance);
  const doc = useEditor((s) => s.doc);
  const status = useEditor((s) => s.status);
  const levelName = useEditor((s) => currentLevel(s).name);

  useEffect(() => {
    const view = new EditorView();
    let alive = true;
    view.onCursor = (p) => setCursor(p ? { x: p.x, y: p.y } : null);
    view.onZoom = (z) => setZoom(z);
    view.mount(host.current!).then(() => {
      if (!alive) return;
      editorRef.current = view;
      view.updateCursor();
      // accès pour les tests automatisés du navigateur
      (window as unknown as { __carto?: unknown }).__carto = { view, store: useEditor };
      // prépare les textures de terrain pendant que l'utilisateur ne fait rien
      const ids = TERRAIN_TEXTURES.map((t) => t.id);
      const warm = () => {
        const id = ids.shift();
        if (!id || !alive) return;
        terrainTile(id);
        setTimeout(warm, 50);
      };
      setTimeout(warm, 300);
    });
    return () => {
      alive = false;
      editorRef.current = null;
      view.destroy();
    };
  }, []);

  useEffect(() => {
    editorRef.current?.resetTools();
    editorRef.current?.updateCursor();
  }, [tool]);

  // efface le message d'état après quelques secondes
  useEffect(() => {
    if (!status) return;
    const t = setTimeout(() => useEditor.getState().set({ status: '' }), 6000);
    return () => clearTimeout(t);
  }, [status]);

  const [title, hint] = HINTS[tool] ?? ['', ''];
  const set = useEditor.getState().set;
  const inside = cursor && cursor.x >= 0 && cursor.y >= 0 && cursor.x < doc.width && cursor.y < doc.height;
  const cell = cursor ? gridFor(doc.grid).cellAt(cursor) : null;
  const hex = doc.grid.type === 'hex';

  return (
    <main className="mapwrap" aria-label="Carte">
      <div className="canvas-host" ref={host} data-testid="canvas-host">
        <div className="toolhint">
          <b>{title}</b>
          <span>{hint}</span>
        </div>
        <div className="zoom-ctl">
          <button className="icon-btn" aria-label="Dézoomer" onClick={() => editorRef.current?.zoomBy(1 / 1.25)}>
            <Icon name="minus" />
          </button>
          <button className="icon-btn" aria-label="Cadrer la carte" onClick={() => editorRef.current?.fit()}>
            <Icon name="fit" />
          </button>
          <button className="icon-btn" aria-label="Zoomer" onClick={() => editorRef.current?.zoomBy(1.25)}>
            <Icon name="plus" />
          </button>
        </div>
      </div>
      <div className="statusbar">
        <span>{inside && cell ? `${hex ? 'Hexagone' : 'Case'} ${cell.col + 1}, ${cell.row + 1}` : 'Hors carte'}</span>
        <span data-testid="grid-label">{gridLabel(doc.grid)}</span>
        <label>
          <input type="checkbox" checked={snap} onChange={(e) => set({ snap: e.target.checked })} />
          Magnétisme
        </label>
        <label>
          <input type="checkbox" checked={showGrid} onChange={(e) => set({ showGrid: e.target.checked })} />
          Grille visible
        </label>
        <label>
          <input type="checkbox" checked={ambiance} onChange={(e) => set({ ambiance: e.target.checked })} />
          Ambiance
        </label>
        <span>Zoom {Math.round(zoom * 100)} %</span>
        <span>
          {levelName} · {doc.width} × {doc.height} cases
        </span>
        {status && <span className="msg" role="status">{status}</span>}
      </div>
    </main>
  );
}
