import { useEffect, useMemo, useRef, useState } from 'react';
import { builtinPrefabs } from '../prefabs/builtin';
import { exportPrefabs, importPrefabFile, removePrefab } from '../io/prefabs';
import { PREFAB_CATEGORY_LABELS, prefabCount, type Prefab, type PrefabCategory } from '../model/prefab';
import { prefabThumb } from '../render/prefabThumb';
import { useEditor } from '../state/store';
import { mirrorPlacingPrefab, rotatePlacingPrefab } from '../tools/tools';
import { Icon } from './icons';

function Thumb({ prefab }: { prefab: Prefab }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let alive = true;
    prefabThumb(prefab).then((u) => alive && setUrl(u));
    return () => {
      alive = false;
    };
  }, [prefab]);
  return <div className="thumb">{url ? <img src={url} alt="" /> : null}</div>;
}

type Filter = 'all' | 'mine' | PrefabCategory;

export function PrefabPanel() {
  const userPrefabs = useEditor((s) => s.userPrefabs);
  const placing = useEditor((s) => s.placingPrefabId);
  const rotation = useEditor((s) => s.prefabRotation);
  const mirror = useEditor((s) => s.prefabMirror);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const fileInput = useRef<HTMLInputElement>(null);

  const all = useMemo(() => [...builtinPrefabs(), ...userPrefabs], [userPrefabs]);
  const cats = useMemo(() => (Object.keys(PREFAB_CATEGORY_LABELS) as PrefabCategory[]).filter((c) => all.some((p) => p.category === c)), [all]);
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter(
      (p) =>
        (filter === 'all' || (filter === 'mine' ? !p.builtin : p.category === filter)) &&
        (!q || p.name.toLowerCase().includes(q) || p.tags.some((t) => t.includes(q))),
    );
  }, [all, query, filter]);

  const choose = (id: string) => useEditor.getState().set({ placingPrefabId: id, tool: 'prefab' });

  const onImport = async (files: FileList | null) => {
    if (!files?.length) return;
    try {
      let last: Prefab | undefined;
      for (const f of Array.from(files)) {
        const added = await importPrefabFile(f);
        last = added[added.length - 1] ?? last;
      }
      if (last) {
        setFilter('mine');
        choose(last.id);
      }
    } catch (e) {
      useEditor.getState().set({ status: (e as Error).message });
    }
  };

  return (
    <div className="panel-section grow" aria-label="Prefabs">
      <div className="panel-title">Prefabs</div>
      <div className="prefab-orient">
        <button className="secondary" onClick={() => rotatePlacingPrefab(90)} title="Tourner d'un quart de tour (R)">
          <Icon name="rotate" size={14} /> Tourner
        </button>
        <button className="secondary" aria-pressed={mirror} onClick={() => mirrorPlacingPrefab()} title="Miroir gauche-droite (F)">
          <Icon name="mirror" size={14} /> Miroir
        </button>
        <span className="kbd" data-testid="prefab-orientation">
          {rotation}°{mirror ? ' ⇋' : ''}
        </span>
      </div>
      <label>
        <span className="sr-only" style={{ position: 'absolute', left: -9999 }}>
          Rechercher un prefab
        </span>
        <input className="search" type="search" placeholder="taverne, ferme, camp…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <div className="chips" role="group" aria-label="Catégories de prefabs">
        <button className="chip" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
          Tout
        </button>
        <button className="chip" aria-pressed={filter === 'mine'} onClick={() => setFilter('mine')}>
          Mes prefabs
        </button>
        {cats.map((c) => (
          <button key={c} className="chip" aria-pressed={filter === c} onClick={() => setFilter(c)}>
            {PREFAB_CATEGORY_LABELS[c]}
          </button>
        ))}
      </div>
      <div className="prefab-grid">
        {list.map((p) => (
          <div
            key={p.id}
            className="prefab-card"
            role="button"
            tabIndex={0}
            aria-pressed={placing === p.id}
            data-prefab={p.id}
            aria-label={`${p.name}, ${p.width} × ${p.height} cases`}
            onClick={() => choose(p.id)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && choose(p.id)}
            title={`${p.name} · ${p.width} × ${p.height} cases · ${prefabCount(p)} éléments`}
          >
            <Thumb prefab={p} />
            <span>{p.name}</span>
            <span className="size">
              {p.width} × {p.height} cases{p.builtin ? '' : ' · à moi'}
            </span>
            <span className="actions">
              <button
                aria-label={`Exporter ${p.name}`}
                title="Exporter dans un fichier"
                onClick={(e) => {
                  e.stopPropagation();
                  exportPrefabs([p]);
                }}
              >
                <Icon name="download" size={12} />
              </button>
              {!p.builtin && (
                <button
                  aria-label={`Supprimer ${p.name}`}
                  title="Supprimer de ma bibliothèque"
                  onClick={(e) => {
                    e.stopPropagation();
                    removePrefab(p.id);
                  }}
                >
                  <Icon name="trash" size={12} />
                </button>
              )}
            </span>
          </div>
        ))}
        {!list.length && (
          <p className="hint" style={{ gridColumn: '1 / -1' }}>
            {filter === 'mine' && !query ? 'Pas encore de prefab à toi : sélectionne des éléments sur la carte, puis « Enregistrer comme prefab ».' : 'Aucun prefab ne correspond.'}
          </p>
        )}
      </div>
      <p className="hint">
        Clique sur la carte pour poser le prefab : il se cale sur la grille (Maj : placement libre). R tourne, F retourne. Tout ce qui est posé reste modifiable.
      </p>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button className="secondary" onClick={() => fileInput.current?.click()}>
          Importer…
        </button>
        <button className="secondary" disabled={!userPrefabs.length} onClick={() => exportPrefabs(userPrefabs, 'mes-prefabs')}>
          Exporter mes prefabs
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          multiple
          hidden
          data-testid="import-prefabs"
          onChange={(e) => {
            onImport(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
    </div>
  );
}
