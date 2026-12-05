import { useState } from 'react';
import type { GenSize } from '../gen';
import { createLinkedMap, followLink, setLink } from '../io/actions';
import { guessLinkedKind, placeName, type LinkedKind, type LinkedMapKind } from '../model/atlas';
import { getAsset } from '../state/assets';
import { currentLevel, useEditor } from '../state/store';

const KIND_NAMES: Record<LinkedMapKind, string> = {
  village: 'Plan de village généré',
  dungeon: 'Donjon généré',
  cave: 'Caverne générée',
  region: 'Région générée',
  blank: 'Carte vierge (combat, 1 case = 1,5 m)',
};

/**
 * « Carte de détail » d'un lieu sélectionné : relier un symbole ou un nom
 * à une autre carte de l'atlas, la créer (vierge ou générée) et l'ouvrir.
 */
export function LinkPanel({ kind, id }: { kind: LinkedKind; id: string }) {
  const level = useEditor(currentLevel);
  const docId = useEditor((s) => s.doc.id);
  const names = useEditor((s) => s.mapNames);
  const el = kind === 'object' ? level.objects.find((o) => o.id === id) : level.labels.find((l) => l.id === id);
  const asset = kind === 'object' && el && 'assetId' in el ? getAsset(el.assetId) : undefined;
  const [name, setName] = useState(() => placeName(level, kind, id, getAsset));
  const [mapKind, setMapKind] = useState<LinkedMapKind>(() => guessLinkedKind(asset));
  const [size, setSize] = useState<GenSize>('medium');
  const [busy, setBusy] = useState(false);
  if (!el) return null;
  const link = el.link;
  const target = { kind, id };
  const others = Object.entries(names)
    .filter(([mid]) => mid !== docId)
    .sort((a, b) => a[1].localeCompare(b[1], 'fr'));

  if (link) {
    const missing = !(link.mapId in names);
    return (
      <div className="panel-section" data-testid="link-panel">
        <div className="panel-title">Carte de détail</div>
        {missing ? (
          <p className="hint" style={{ color: 'var(--danger)' }}>
            La carte reliée n'existe plus dans ce navigateur. Retire le lien ou relie une autre carte.
          </p>
        ) : (
          <p className="hint">
            Double-clic sur le lieu pour ouvrir <b>« {names[link.mapId]} »</b>.
          </p>
        )}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {!missing && (
            <button className="primary" onClick={() => followLink(link.mapId)}>
              Ouvrir la carte
            </button>
          )}
          <button className="secondary" onClick={() => setLink(target, null)}>
            Retirer le lien
          </button>
        </div>
        <label className="field">
          <span>Réservé au MJ</span>
          <input
            type="checkbox"
            aria-label="Lien réservé au MJ"
            checked={!!link.gmOnly}
            onChange={(e) => setLink(target, { mapId: link.mapId, gmOnly: e.target.checked })}
          />
        </label>
        <p className="hint">{link.gmOnly ? 'En vue joueur, ce lieu ne mène nulle part.' : 'Les joueurs peuvent aussi entrer dans cette carte en vue joueur.'}</p>
        {missing && <RelinkSelect others={others} onPick={(mapId) => setLink(target, { mapId })} />}
      </div>
    );
  }

  const generated = mapKind !== 'blank';
  return (
    <div className="panel-section" data-testid="link-panel">
      <div className="panel-title">Carte de détail</div>
      <p className="hint">Relie ce lieu au plan d'une ville, d'un donjon… Double-clic dessus pour y entrer, fil d'Ariane pour remonter.</p>
      <label className="field">
        <span>Nom</span>
        <input type="text" aria-label="Nom de la carte reliée" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field">
        <span>Carte</span>
        <select aria-label="Type de carte reliée" value={mapKind} onChange={(e) => setMapKind(e.target.value as LinkedMapKind)}>
          {(Object.keys(KIND_NAMES) as LinkedMapKind[]).map((k) => (
            <option key={k} value={k}>
              {KIND_NAMES[k]}
            </option>
          ))}
        </select>
      </label>
      {generated && (
        <label className="field">
          <span>Taille</span>
          <select aria-label="Taille de la carte reliée" value={size} onChange={(e) => setSize(e.target.value as GenSize)}>
            <option value="small">Petite</option>
            <option value="medium">Moyenne</option>
            <option value="large">Grande</option>
          </select>
        </label>
      )}
      <button
        className="primary"
        disabled={busy || !name.trim()}
        onClick={async () => {
          setBusy(true);
          try {
            await createLinkedMap(target, { kind: mapKind, name: name.trim(), size });
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? 'Création…' : 'Créer la carte reliée'}
      </button>
      {generated && <p className="hint">Même nom = même plan : la graine vient du nom du lieu. Tout reste modifiable ensuite.</p>}
      {others.length > 0 && <RelinkSelect others={others} onPick={(mapId) => setLink(target, { mapId })} />}
    </div>
  );
}

function RelinkSelect({ others, onPick }: { others: [string, string][]; onPick: (mapId: string) => void }) {
  return (
    <label className="field">
      <span>Ou relier à</span>
      <select aria-label="Relier à une carte existante" value="" onChange={(e) => e.target.value && onPick(e.target.value)}>
        <option value="">Une carte existante…</option>
        {others.map(([id, n]) => (
          <option key={id} value={id}>
            {n || 'Sans nom'}
          </option>
        ))}
      </select>
    </label>
  );
}
