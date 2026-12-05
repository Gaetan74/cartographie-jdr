import { useEffect, useRef, useState } from 'react';
import { TERRAIN_TEXTURES } from '../assets/builtin';
import { flushSave, newMap, openCarteFile } from '../io/actions';
import { downloadBlob, safeFileName } from '../io/carteFile';
import { deleteMap, getMap, listMaps } from '../io/db';
import { checkExportSize, exportLevelImage, exportSize, type ImageExportOptions } from '../io/exportImage';
import { currentLevel, useEditor } from '../state/store';
import { Icon } from './icons';
import { editorRef } from './MapView';

function Dialog({ title, onClose, children, labelledBy = 'dlg-title' }: { title: string; onClose: () => void; children: React.ReactNode; labelledBy?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    ref.current?.querySelector<HTMLElement>('input, select, button.primary')?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby={labelledBy} ref={ref}>
        <div className="dialog-head">
          <h2 id={labelledBy}>{title}</h2>
          <button className="icon-btn" aria-label="Fermer" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function NewMapDialog({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('Nouvelle carte');
  const [kind, setKind] = useState<'battle' | 'region'>('battle');
  const [width, setWidth] = useState(30);
  const [height, setHeight] = useState(20);
  const [base, setBase] = useState('grass');
  const valid = width >= 4 && height >= 4 && width <= 200 && height <= 200;
  const pickKind = (k: 'battle' | 'region') => {
    setKind(k);
    if (k === 'region') {
      setWidth(60);
      setHeight(40);
      setBase('plains');
      if (name === 'Nouvelle carte') setName('Nouvelle région');
    } else {
      setWidth(30);
      setHeight(20);
      setBase('grass');
      if (name === 'Nouvelle région') setName('Nouvelle carte');
    }
  };
  return (
    <Dialog title="Nouvelle carte" onClose={onClose}>
      <div className="segmented" role="group" aria-label="Type de carte">
        <button aria-pressed={kind === 'battle'} onClick={() => pickKind('battle')} style={{ flex: 1 }}>
          Carte de combat
        </button>
        <button aria-pressed={kind === 'region'} onClick={() => pickKind('region')} style={{ flex: 1 }}>
          Carte de région
        </button>
      </div>
      <p className="hint">
        {kind === 'battle'
          ? 'Une case = 1,5 m : donjons, tavernes, villages, combats.'
          : 'Une case = 5 km : royaumes, forêts, chaînes de montagnes, fleuves. Sans grille de combat.'}
      </p>
      <label className="field">
        <span>Nom</span>
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} style={{ width: 260 }} />
      </label>
      <label className="field">
        <span>Largeur (cases)</span>
        <input type="number" min={4} max={200} value={width} onChange={(e) => setWidth(Number(e.target.value))} />
      </label>
      <label className="field">
        <span>Hauteur (cases)</span>
        <input type="number" min={4} max={200} value={height} onChange={(e) => setHeight(Number(e.target.value))} />
      </label>
      <label className="field">
        <span>Sol de départ</span>
        <select value={base} onChange={(e) => setBase(e.target.value)}>
          {TERRAIN_TEXTURES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      {!valid && <div className="callout error">La carte doit faire entre 4 et 200 cases de côté.</div>}
      <p className="hint">La carte actuelle reste enregistrée dans ton navigateur : tu la retrouves dans Fichier › Ouvrir.</p>
      <div className="dialog-actions">
        <button className="secondary" onClick={onClose}>
          Annuler
        </button>
        <button
          className="primary"
          disabled={!valid}
          onClick={async () => {
            await newMap({ name: name.trim() || 'Nouvelle carte', width, height, base, region: kind === 'region' });
            onClose();
          }}
        >
          Créer la carte
        </button>
      </div>
    </Dialog>
  );
}

export function OpenDialog({ onClose }: { onClose: () => void }) {
  const [maps, setMaps] = useState<{ id: string; name: string; updatedAt: number }[] | null>(null);
  const [error, setError] = useState('');
  const currentId = useEditor((s) => s.doc.id);
  const file = useRef<HTMLInputElement>(null);
  const refresh = () => listMaps().then(setMaps);
  useEffect(() => {
    refresh();
  }, []);
  return (
    <Dialog title="Ouvrir une carte" onClose={onClose}>
      <div className="panel-title">Cartes enregistrées dans ce navigateur</div>
      <ul className="maplist">
        {maps === null && <li>Chargement…</li>}
        {maps?.length === 0 && <li>Aucune carte pour l'instant.</li>}
        {maps?.map((m) => (
          <li key={m.id}>
            <Icon name="map" />
            <div className="grow">
              {m.name}
              <br />
              <small>Modifiée le {new Date(m.updatedAt).toLocaleString('fr-FR')}</small>
            </div>
            {m.id === currentId ? (
              <small>ouverte</small>
            ) : (
              <>
                <button
                  className="secondary"
                  onClick={async () => {
                    await flushSave();
                    const doc = await getMap(m.id);
                    if (doc) {
                      useEditor.getState().loadDoc(doc);
                      onClose();
                    }
                  }}
                >
                  Ouvrir
                </button>
                <button
                  className="icon-btn"
                  aria-label={`Supprimer ${m.name}`}
                  onClick={async () => {
                    if (!window.confirm(`Supprimer définitivement « ${m.name} » de ce navigateur ?`)) return;
                    await deleteMap(m.id);
                    refresh();
                  }}
                >
                  <Icon name="trash" />
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      <div className="callout">
        <div>
          Tu as un fichier <b>.carte</b> ? Il contient la carte et tes images importées.
          <div style={{ marginTop: 8 }}>
            <button className="secondary" onClick={() => file.current?.click()}>
              Ouvrir un fichier .carte
            </button>
          </div>
        </div>
      </div>
      <input
        ref={file}
        type="file"
        accept=".carte,application/zip"
        hidden
        data-testid="open-carte"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try {
            await openCarteFile(f);
            onClose();
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      />
      {error && <div className="callout error">{error}</div>}
    </Dialog>
  );
}

const PPC_CHOICES = [50, 70, 100, 140, 200];

export function ExportDialog({ onClose }: { onClose: () => void }) {
  const doc = useEditor((s) => s.doc);
  const level = useEditor(currentLevel);
  const [preset, setPreset] = useState<'image' | 'eryndral'>('eryndral');
  const [opts, setOpts] = useState<ImageExportOptions>({ ppc: 100, format: 'png', quality: 0.92, grid: false, mode: 'player', ambiance: useEditor.getState().ambiance });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (o: Partial<ImageExportOptions>) => setOpts((p) => ({ ...p, ...o }));
  const size = exportSize(doc, opts.ppc);
  const sizeError = checkExportSize(doc, opts.ppc);

  const run = async () => {
    const view = editorRef.current;
    if (!view) return;
    setBusy(true);
    setError('');
    try {
      const blob = await exportLevelImage(view.app.renderer, doc, level, opts);
      const suffix = opts.mode === 'gm' ? '-MJ' : '';
      downloadBlob(blob, `${safeFileName(doc.name)}${suffix}-${opts.ppc}px.${opts.format}`);
      useEditor.getState().set({ status: `Image exportée : ${size.width} × ${size.height} px, ${opts.ppc} px par case.` });
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title={`Exporter « ${doc.name} »`} onClose={onClose}>
      <div className="choice-grid">
        <button className="choice" aria-pressed={preset === 'eryndral'} onClick={() => (setPreset('eryndral'), set({ grid: false, mode: 'player' }))}>
          <b>Eryndral</b>
          <small>Image sans grille dessinée. Tu poses la grille dans Eryndral à la taille de case indiquée ci-dessous.</small>
        </button>
        <button className="choice" aria-pressed={preset === 'image'} onClick={() => setPreset('image')}>
          <b>Image PNG / WebP</b>
          <small>Pour toute table virtuelle ou pour imprimer, avec ou sans grille, vue MJ ou joueur.</small>
        </button>
        <button className="choice" disabled>
          <b>Universal VTT (.dd2vtt)</b>
          <small>Roll20 et Foundry, avec murs, portes et lumières. Arrive à l'étape 4.</small>
        </button>
        <button className="choice" disabled>
          <b>Scène Foundry v12</b>
          <small>Import natif, avec notes de journal. Arrive à l'étape 4.</small>
        </button>
      </div>
      <label className="field">
        <span>Résolution</span>
        <select value={opts.ppc} onChange={(e) => set({ ppc: Number(e.target.value) })} aria-label="Pixels par case">
          {PPC_CHOICES.map((p) => (
            <option key={p} value={p}>
              {p} px par case ({doc.width * p} × {doc.height * p} px)
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Format</span>
        <select value={opts.format} onChange={(e) => set({ format: e.target.value as 'png' | 'webp' })}>
          <option value="png">PNG (sans perte)</option>
          <option value="webp">WebP (plus léger)</option>
        </select>
      </label>
      {preset === 'image' && (
        <>
          <label className="field">
            <span>Version</span>
            <select value={opts.mode} onChange={(e) => set({ mode: e.target.value as 'gm' | 'player' })}>
              <option value="player">Vue joueur (sans notes MJ ni portes secrètes)</option>
              <option value="gm">Vue MJ</option>
            </select>
          </label>
          <label className="field">
            <span>Grille dessinée sur l'image</span>
            <input type="checkbox" checked={opts.grid} onChange={(e) => set({ grid: e.target.checked })} />
          </label>
        </>
      )}
      <label className="field">
        <span>Ambiance (lavis, vignettage, grain du papier)</span>
        <input type="checkbox" checked={opts.ambiance} onChange={(e) => set({ ambiance: e.target.checked })} />
      </label>
      <div className="callout" data-testid="export-summary">
        <span style={{ color: 'var(--ok)' }}>
          <Icon name="check" />
        </span>
        <div>
          Image de <b>{size.width} × {size.height} px</b>. Une case = <b>{opts.ppc} px</b>
          {preset === 'eryndral' ? ' : règle la grille d\'Eryndral sur cette valeur.' : '.'}
          {opts.mode === 'player' && ' Les notes MJ et les portes secrètes restent cachées.'}
        </div>
      </div>
      {(sizeError || error) && <div className="callout error">{sizeError || error}</div>}
      <div className="dialog-actions">
        <button className="secondary" onClick={onClose}>
          Annuler
        </button>
        <button className="primary" disabled={busy || !!sizeError} onClick={run}>
          {busy ? 'Création de l\'image…' : 'Télécharger l\'image'}
        </button>
      </div>
    </Dialog>
  );
}

const SHORTCUTS: [string, string][] = [
  ['V', 'Sélection'],
  ['W', 'Murs'],
  ['D', 'Portes et fenêtres'],
  ['B', 'Pinceau de terrain'],
  ['O', 'Objets'],
  ['L', 'Lumières'],
  ['N', 'Notes MJ'],
  ['H ou Espace maintenu', 'Déplacer la vue'],
  ['Molette', 'Zoomer'],
  ['Ctrl+Z / Ctrl+Maj+Z', 'Annuler / rétablir'],
  ['Ctrl+S', 'Enregistrer le fichier .carte'],
  ['Ctrl+E', 'Exporter'],
  ['R / Maj+R', 'Tourner de 90°'],
  ['Alt+R', 'Tourner de 15°'],
  ['F', 'Miroir'],
  ['Ctrl+D', 'Dupliquer'],
  ['Suppr', 'Effacer la sélection'],
  ['Flèches', 'Déplacer d\'une case (Maj : ¼ de case)'],
  ['G', 'Afficher / masquer la grille'],
  ['Maj (pendant un tracé)', 'Sans magnétisme'],
];

export function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="Raccourcis clavier" onClose={onClose}>
      <ul className="maplist">
        {SHORTCUTS.map(([k, v]) => (
          <li key={k}>
            <span className="grow">{v}</span>
            <kbd className="kbd">{k}</kbd>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
