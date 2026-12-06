import { useEffect, useRef, useState } from 'react';
import { TERRAIN_TEXTURES } from '../assets/builtin';
import { EditorView } from '../render/editorView';
import { terrainTile } from '../render/terrainTextures';
import { currentLevel, useEditor } from '../state/store';
import { gridFor } from '../model/geometry';
import { gridLabel } from '../model/doc';
import { ancestry, linkAt, linksOf } from '../model/atlas';
import { getMap, listMaps } from '../io/db';
import { followLink, openMapById } from '../io/actions';
import { getAsset } from '../state/assets';
import { floorBadge, floorOf, stairAt, stairDestination } from '../model/levels';
import { goToLevel } from './LevelsPanel';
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
  roof: ['Toits', 'Clique dans un bâtiment pour le couvrir · glisse pour un toit rectangulaire · décoche « Toits » en bas pour voir l\'intérieur'],
  trap: ['Pièges', 'Clique sur une case pour y poser un piège · glisse pour une zone plus grande · caché aux joueurs tant qu\'il n\'est pas découvert'],
  note: ['Notes MJ', 'Clique pour poser un repère numéroté · sur un objet ou un nom de lieu, la note le suit · cachée aux joueurs'],
  pan: ['Main', 'Glisse pour déplacer la vue · molette pour zoomer'],
};

/**
 * Fil d'Ariane de l'atlas : de la carte du haut jusqu'à la carte ouverte,
 * plus un raccourci vers les cartes reliées depuis celle-ci.
 */
function AtlasBar() {
  const doc = useEditor((s) => s.doc);
  const names = useEditor((s) => s.mapNames);
  const mode = useEditor((s) => s.viewMode);
  const [chain, setChain] = useState<{ id: string; name: string }[]>([]);
  const childKey = linksOf(doc)
    .filter((l) => mode === 'gm' || !l.link.gmOnly)
    .map((l) => l.link.mapId)
    .join(',');
  // noms de toutes les cartes enregistrées, pour les liens et les pastilles
  useEffect(() => {
    let alive = true;
    listMaps().then((maps) => {
      if (!alive) return;
      const next: Record<string, string> = {};
      for (const m of maps) next[m.id] = m.name;
      next[useEditor.getState().doc.id] = useEditor.getState().doc.name;
      useEditor.getState().set({ mapNames: next });
    });
    return () => void (alive = false);
  }, [doc.id, childKey]);
  useEffect(() => {
    let alive = true;
    ancestry(doc, getMap).then((c) => alive && setChain(c));
    return () => void (alive = false);
  }, [doc.id, doc.parentId, doc.name]);
  const children = [...new Set(childKey ? childKey.split(',') : [])];
  if (chain.length < 2 && !children.length) return null;
  const parent = chain.length >= 2 ? chain[chain.length - 2] : null;
  return (
    <nav className="atlasbar" aria-label="Atlas : cartes reliées">
      <Icon name="map" size={14} />
      <ol>
        {chain.map((c, i) => (
          <li key={c.id}>
            {i < chain.length - 1 ? (
              <button className="crumb" onClick={() => openMapById(c.id)}>
                {c.name || 'Sans nom'}
              </button>
            ) : (
              <span className="crumb current" aria-current="page">
                {doc.name || 'Sans nom'}
              </span>
            )}
          </li>
        ))}
      </ol>
      {parent && (
        <button className="secondary small" onClick={() => openMapById(parent.id)} title={`Revenir à « ${parent.name} »`}>
          ↑ Remonter
        </button>
      )}
      {children.length > 0 && (
        <select
          aria-label="Descendre vers une carte reliée"
          value=""
          onChange={(e) => e.target.value && followLink(e.target.value)}
        >
          <option value="">Cartes reliées ({children.length})…</option>
          {children.map((id) => (
            <option key={id} value={id} disabled={!(id in names)}>
              {names[id] ?? 'Carte introuvable'}
            </option>
          ))}
        </select>
      )}
    </nav>
  );
}

export function MapView() {
  const host = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const tool = useEditor((s) => s.tool);
  const snap = useEditor((s) => s.snap);
  const showGrid = useEditor((s) => s.showGrid);
  const ambiance = useEditor((s) => s.ambiance);
  const nightPreview = useEditor((s) => s.nightPreview);
  const showRoofs = useEditor((s) => s.showRoofs);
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
  const mapNames = useEditor((s) => s.mapNames);
  const viewMode = useEditor((s) => s.viewMode);
  const canFollow = tool === 'select' || tool === 'pan' || viewMode === 'player';
  const stairHover = cursor && canFollow ? stairAt(currentLevel(useEditor.getState()), cursor, getAsset, viewMode) : null;
  const stairDest = stairHover ? stairDestination(doc, stairHover) : null;
  const hover = cursor && canFollow && !stairDest ? linkAt(currentLevel(useEditor.getState()), cursor, getAsset, viewMode) : null;
  const levelIndex = useEditor((s) => s.levelIndex);

  return (
    <main className="mapwrap" aria-label="Carte">
      <AtlasBar />
      <div className={`canvas-host${hover || stairDest ? ' linkhover' : ''}`} ref={host} data-testid="canvas-host">
        <div className="toolhint">
          <b>{title}</b>
          <span>{hint}</span>
        </div>
        {doc.levels.length > 1 && (
          <div className="level-switch" role="group" aria-label="Changer de niveau">
            <button className="icon-btn" aria-label="Niveau du dessous" title="Descendre (Pg.suiv)" disabled={levelIndex === 0} onClick={() => goToLevel(levelIndex - 1)}>
              ▼
            </button>
            <span className="floor-badge">{floorBadge(floorOf(doc.levels[levelIndex]))}</span>
            <span className="name" data-testid="level-name">{doc.levels[levelIndex].name}</span>
            <button className="icon-btn" aria-label="Niveau du dessus" title="Monter (Pg.préc)" disabled={levelIndex === doc.levels.length - 1} onClick={() => goToLevel(levelIndex + 1)}>
              ▲
            </button>
          </div>
        )}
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
        {doc.target === 'eryndral' && (
          <span className="target-badge" data-testid="target-badge" title="Carte pour Eryndral : 60 × 60 cases au plus, exports compris">
            Eryndral · {doc.width} × {doc.height} / 60 × 60
          </span>
        )}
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
        <label title="Assombrit la carte selon la lumière ambiante du niveau : seules les lumières et les objets lumineux l'éclairent">
          <input type="checkbox" aria-label="Aperçu de nuit" checked={nightPreview} onChange={(e) => set({ nightPreview: e.target.checked })} />
          Nuit
        </label>
        <label title="Affiche ou masque les toits pendant l'édition (masqués : on voit et on modifie l'intérieur des maisons)">
          <input type="checkbox" aria-label="Afficher les toits" checked={showRoofs} onChange={(e) => set({ showRoofs: e.target.checked, selection: [] })} />
          Toits
        </label>
        <span>Zoom {Math.round(zoom * 100)} %</span>
        <span>
          {levelName} · {doc.width} × {doc.height} cases
        </span>
        {stairDest && (
          <span className="msg" data-testid="stair-hint">
            Double-clic : {stairDest.levelIndex > levelIndex ? 'monter' : 'descendre'} à « {doc.levels[stairDest.levelIndex].name} »
          </span>
        )}
        {hover && (
          <span className="msg" data-testid="link-hint">
            Double-clic : ouvrir « {mapNames[hover.link.mapId] ?? 'carte introuvable'} »
          </span>
        )}
        {status && <span className="msg" role="status">{status}</span>}
      </div>
    </main>
  );
}
