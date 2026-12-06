import { useState } from 'react';
import { addLevel, floorBadge, floorOf, isStairAsset, levelIndexOf, linkStairs, removeLevel, STAIR_KINDS, stairsOf, unlinkStairs } from '../model/levels';
import type { MapDoc } from '../model/types';
import { getAsset } from '../state/assets';
import { useEditor } from '../state/store';
import { Icon } from './icons';
import { editorRef } from './MapView';

/** Passe à un niveau ; centre la vue sur un point si on en donne un */
export function goToLevel(index: number, focus?: { x: number; y: number }, selectId?: string) {
  if (editorRef.current) editorRef.current.goToLevel(index, focus, selectId);
  else useEditor.getState().setLevel(index);
}

/**
 * Niveaux de la carte (cave, rez-de-chaussée, étages), du plus haut au plus
 * bas comme dans un bâtiment : changer de niveau, en ajouter, le renommer.
 */
export function LevelsPanel() {
  const levels = useEditor((s) => s.doc.levels);
  const index = useEditor((s) => s.levelIndex);
  const showBelow = useEditor((s) => s.showLevelBelow);
  const viewMode = useEditor((s) => s.viewMode);
  const [copyWalls, setCopyWalls] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { editDoc, set } = useEditor.getState();
  const current = levels[index];

  const add = (dir: 1 | -1) => {
    let at = -1;
    editDoc((d) => {
      at = addLevel(d as MapDoc, dir, { copyWalls });
    });
    // l'index du niveau affiché peut avoir glissé (sous-sol ajouté en dessous)
    const s = useEditor.getState();
    const keep = dir === -1 ? index + 1 : index;
    s.set({ levelIndex: keep });
    if (at >= 0) goToLevel(at);
  };

  const remove = () => {
    const id = current.id;
    editDoc((d) => {
      removeLevel(d as MapDoc, levelIndexOf(d as MapDoc, id));
    });
    set({ levelIndex: Math.max(0, Math.min(index > 0 ? index - 1 : 0, useEditor.getState().doc.levels.length - 1)), selection: [] });
    setConfirmDelete(false);
  };

  const stairs = levels.length > 1 ? stairsOf({ levels }, index).length : 0;

  return (
    <div className="panel-section levels-panel">
      <div className="panel-title">Niveaux</div>
      <ul className="levels" aria-label="Niveaux de la carte">
        {levels
          .map((lv, i) => ({ lv, i }))
          .reverse()
          .map(({ lv, i }) => (
            <li key={lv.id}>
              <button className={`level${i === index ? ' active' : ''}`} aria-pressed={i === index} onClick={() => goToLevel(i)} title={`Afficher « ${lv.name} »`}>
                <span className="floor-badge">{floorBadge(floorOf(lv))}</span>
                <span className="grow">{lv.name || 'Sans nom'}</span>
                {stairsOf({ levels }, i).length > 0 && (
                  <span className="count" title="Escaliers reliés">
                    {stairsOf({ levels }, i).length} ⇅
                  </span>
                )}
              </button>
            </li>
          ))}
      </ul>
      {levels.length > 1 && index > 0 && (
        <label className="field" title="Les murs, portes et objets du niveau du dessous apparaissent en transparence (éditeur seulement, vue MJ)">
          <span>Voir « {levels[index - 1].name} » dessous</span>
          <input
            type="checkbox"
            aria-label="Voir le niveau du dessous"
            checked={showBelow}
            disabled={viewMode !== 'gm'}
            onChange={(e) => set({ showLevelBelow: e.target.checked })}
          />
        </label>
      )}
      <div style={{ display: 'flex', gap: 6 }}>
        <button className="secondary" style={{ flex: 1 }} onClick={() => add(1)} title="Ajouter un étage au-dessus du plus haut niveau">
          <Icon name="plus" size={13} /> Étage
        </button>
        <button className="secondary" style={{ flex: 1 }} onClick={() => add(-1)} title="Ajouter une cave ou un sous-sol sous le plus bas niveau">
          <Icon name="plus" size={13} /> Sous-sol
        </button>
      </div>
      {levels.length > 1 && (
        <p className="hint" style={{ margin: '6px 0 0' }}>
          {stairs > 0
            ? `Double-clic sur un escalier (pastille flèche) pour changer de niveau.`
            : 'Pose un escalier, une échelle ou une trappe (Donjon) : il se relie seul au niveau voisin.'}
        </p>
      )}
      <details className="level-settings">
        <summary>Réglages des niveaux</summary>
        <label className="field" title="Le nouveau niveau reprend les murs du niveau voisin (même bâtiment), avec le sol peint dans les pièces">
          <span>Nouveau niveau : reprendre les murs</span>
          <input type="checkbox" aria-label="Reprendre les murs du niveau voisin" checked={copyWalls} onChange={(e) => setCopyWalls(e.target.checked)} />
        </label>
        <label className="field">
          <span>Nom du niveau</span>
          <input
            className="input"
            type="text"
            aria-label="Nom du niveau"
            value={current.name}
            onChange={(e) =>
              useEditor.getState().edit((lv) => {
                lv.name = e.target.value;
              }, `level-name:${current.id}`)
            }
          />
        </label>
        <p className="hint" style={{ marginTop: 0 }}>Pg.préc / Pg.suiv : monter / descendre d'un niveau.</p>
        {levels.length > 1 &&
          (confirmDelete ? (
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="danger" style={{ flex: 1 }} onClick={remove}>
                Supprimer « {current.name} »
              </button>
              <button className="secondary" onClick={() => setConfirmDelete(false)}>
                Annuler
              </button>
            </div>
          ) : (
            <button className="secondary" onClick={() => setConfirmDelete(true)}>
              <Icon name="trash" size={13} /> Supprimer ce niveau…
            </button>
          ))}
      </details>
    </div>
  );
}

/** Propriétés d'un escalier sélectionné : où il mène */
export function StairPanel({ id }: { id: string }) {
  const doc = useEditor((s) => s.doc);
  const index = useEditor((s) => s.levelIndex);
  const level = doc.levels[index];
  const o = level.objects.find((x) => x.id === id);
  if (!o) return null;
  if (!o.stairs && !isStairAsset(o.assetId)) return null;
  const { editDoc } = useEditor.getState();
  const to = o.stairs ? levelIndexOf(doc, o.stairs.levelId) : -1;
  const twin = to >= 0 && o.stairs?.objectId ? doc.levels[to].objects.find((x) => x.id === o.stairs!.objectId) : undefined;
  const others = doc.levels.map((lv, i) => ({ lv, i })).filter(({ i }) => i !== index);
  const kind = STAIR_KINDS[o.assetId];
  return (
    <div className="panel-section">
      <div className="panel-title">Escalier vers un autre niveau</div>
      {doc.levels.length < 2 ? (
        <p className="hint" style={{ marginTop: 0 }}>
          Cette carte n'a qu'un niveau. Ajoute un étage ou un sous-sol dans « Niveaux » (en haut à droite) : l'escalier s'y reliera.
        </p>
      ) : (
        <>
          <label className="field">
            <span>Mène à</span>
            <select
              aria-label="Niveau d'arrivée de l'escalier"
              value={to >= 0 ? String(to) : ''}
              onChange={(e) => {
                const v = e.target.value;
                editDoc((d) => {
                  if (v === '') unlinkStairs(d as MapDoc, index, id);
                  else linkStairs(d as MapDoc, index, id, Number(v));
                });
              }}
            >
              <option value="">Nulle part (simple décor)</option>
              {others.map(({ lv, i }) => (
                <option key={lv.id} value={i}>
                  {lv.name} ({floorBadge(floorOf(lv))})
                </option>
              ))}
            </select>
          </label>
          {to >= 0 && (
            <>
              <p className="hint" style={{ marginTop: 0 }}>
                {twin ? `Arrivée : ${getAsset(twin.assetId)?.name ?? 'escalier'} sur « ${doc.levels[to].name} ».` : `Arrivée au même endroit sur « ${doc.levels[to].name} ».`}{' '}
                Dans Foundry, un personnage qui marche dessus passe sur la scène de ce niveau.
              </p>
              <button className="secondary" onClick={() => goToLevel(to, twin?.position ?? o.position, twin?.id)}>
                {to > index ? '▲' : '▼'} Aller à « {doc.levels[to].name} »
              </button>
            </>
          )}
          {to < 0 && kind && <p className="hint">Choisis le niveau d'arrivée : son escalier (ou sa trappe, son échelle) y est posé au même endroit.</p>}
        </>
      )}
    </div>
  );
}
