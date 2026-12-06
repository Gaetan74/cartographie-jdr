import { secretsSummary } from '../model/traps';
import { useEffect, useRef, useState } from 'react';
import { TERRAIN_TEXTURES } from '../assets/builtin';
import { GEN_KINDS, genSize, type GenKind, type GenOptions, type GenSize } from '../gen';
import { randomSeedText } from '../gen/random';
import { REGION_SHAPES, type RegionShape } from '../gen/region';
import { GRID_CHOICES, type GridChoice } from '../model/doc';
import { generateNewMap, newMap, openCarteFile, openMapById } from '../io/actions';
import { atlasTree } from '../model/atlas';
import { downloadBlob, safeFileName } from '../io/carteFile';
import { deleteMap, listMaps, type MapSummary } from '../io/db';
import { checkExportSize, exportLevelImage, exportSize, type ImageExportOptions } from '../io/exportImage';
import { exportDd2vtt, exportDd2vttLevels, exportFoundry, exportFoundryLevels, exportImageLevels, exportRoofOverlay, exportRoofPack } from '../io/exportVtt';
import { stairsOf } from '../model/levels';
import { collectVttData, vttSummary } from '../io/vttExport';
import { getAsset } from '../state/assets';
import { currentLevel, useEditor } from '../state/store';
import { Icon } from './icons';
import { savePrefabFromSelection } from '../io/prefabs';
import { PREFAB_CATEGORY_LABELS, type PrefabCategory } from '../model/prefab';
import { editorRef } from './MapView';
import { ERYNDRAL_MAX_CELLS, MAP_MAX_CELLS, MAP_MIN_CELLS, TARGET_CHOICES, fitsTarget, maxCells, targetOf } from '../model/target';
import type { MapTarget } from '../model/types';

/** « Pour quelle table virtuelle ? » : demandé à chaque nouvelle carte */
export function TargetChoice({ value, onChange }: { value: MapTarget | null; onChange: (t: MapTarget) => void }) {
  const hint = TARGET_CHOICES.find((t) => t.id === value)?.hint;
  return (
    <div className="target-choice">
      <div className="field-label" id="target-label">
        Pour quelle table virtuelle ?
      </div>
      <div className="segmented" role="group" aria-labelledby="target-label">
        {TARGET_CHOICES.map((t) => (
          <button key={t.id} aria-pressed={value === t.id} onClick={() => onChange(t.id)} style={{ flex: 1 }}>
            {t.name}
          </button>
        ))}
      </div>
      <p className="hint">{hint ?? 'Choisis d’abord la table virtuelle : Eryndral limite la carte à 60 × 60 cases.'}</p>
    </div>
  );
}

export function Dialog({ title, onClose, children, labelledBy = 'dlg-title' }: { title: string; onClose: () => void; children: React.ReactNode; labelledBy?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    ref.current?.querySelector<HTMLElement>('input, textarea, select, button.primary')?.focus();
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
  const [grid, setGrid] = useState<GridChoice>('square');
  const [target, setTarget] = useState<MapTarget | null>(null);
  const max = maxCells(target ?? 'other');
  const valid = !!target && width >= MAP_MIN_CELLS && height >= MAP_MIN_CELLS && width <= max && height <= max;
  const pickTarget = (t: MapTarget) => {
    setTarget(t);
    const m = maxCells(t);
    setWidth((w) => Math.min(w, m));
    setHeight((h) => Math.min(h, m));
  };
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
      <TargetChoice value={target} onChange={pickTarget} />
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
          : 'Une case = 5 km : royaumes, forêts, chaînes de montagnes, fleuves. Grille masquée, sauf en hexagones.'}
      </p>
      <label className="field">
        <span>Nom</span>
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} style={{ width: 260 }} />
      </label>
      <label className="field">
        <span>Largeur (cases)</span>
        <input type="number" aria-label="Largeur (cases)" min={MAP_MIN_CELLS} max={max} value={width} onChange={(e) => setWidth(Number(e.target.value))} />
      </label>
      <label className="field">
        <span>Hauteur (cases)</span>
        <input type="number" aria-label="Hauteur (cases)" min={MAP_MIN_CELLS} max={max} value={height} onChange={(e) => setHeight(Number(e.target.value))} />
      </label>
      <label className="field">
        <span>Grille</span>
        <select aria-label="Grille" value={grid} onChange={(e) => setGrid(e.target.value as GridChoice)}>
          {GRID_CHOICES.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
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
      {target && !valid && (
        <div className="callout error">
          {target === 'eryndral'
            ? `Pour Eryndral, la carte fait entre ${MAP_MIN_CELLS} et ${ERYNDRAL_MAX_CELLS} cases de côté.`
            : `La carte doit faire entre ${MAP_MIN_CELLS} et ${MAP_MAX_CELLS} cases de côté.`}
        </div>
      )}
      <p className="hint">La carte actuelle reste enregistrée dans ton navigateur : tu la retrouves dans Fichier › Ouvrir.</p>
      <div className="dialog-actions">
        <button className="secondary" onClick={onClose}>
          Annuler
        </button>
        <button
          className="primary"
          disabled={!valid}
          onClick={async () => {
            if (!target) return;
            await newMap({ name: name.trim() || 'Nouvelle carte', width, height, base, region: kind === 'region', grid, target });
            onClose();
          }}
        >
          Créer la carte
        </button>
      </div>
    </Dialog>
  );
}

// les réglages restent d'une ouverture à l'autre
let lastGen: GenOptions = { kind: 'dungeon', seed: randomSeedText(), size: 'medium', density: 1, river: true, shape: 'continent' };

export function GenerateDialog({ onClose }: { onClose: () => void }) {
  const [o, setO] = useState<GenOptions>({ ...lastGen, target: undefined });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const up = (patch: Partial<GenOptions>) => setO((cur) => ({ ...cur, ...patch }));
  const kind = GEN_KINDS.find((k) => k.id === o.kind)!;
  const unit = o.kind === 'region' ? 'km' : 'm';
  const cell = o.kind === 'region' ? 5 : 1.5;
  const sizeLabel = (s: GenSize) => {
    const [w, h] = genSize(o.kind, s, o.target);
    const name = s === 'small' ? 'Petite' : s === 'medium' ? 'Moyenne' : 'Grande';
    return `${name} — ${w} × ${h} cases (${Math.round(w * cell)} × ${Math.round(h * cell)} ${unit})`;
  };
  const run = async () => {
    setBusy(true);
    setError(null);
    lastGen = o;
    // laisse le temps d'afficher « Génération… »
    await new Promise((r) => setTimeout(r, 30));
    try {
      await generateNewMap({ ...o, seed: o.seed.trim() || randomSeedText() });
      lastGen = { ...o, seed: randomSeedText() };
      onClose();
    } catch (e) {
      // sans ce message, la fenêtre restait ouverte sans rien dire
      console.error(e);
      setError(`La génération a échoué : ${e instanceof Error ? e.message : String(e)}. Essaie une autre graine ou une autre taille.`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog title="Générer une carte" onClose={onClose}>
      <TargetChoice value={o.target ?? null} onChange={(t) => up({ target: t })} />
      <div className="segmented" role="group" aria-label="Type de carte à générer">
        {GEN_KINDS.map((k) => (
          <button key={k.id} aria-pressed={o.kind === k.id} onClick={() => up({ kind: k.id as GenKind })} style={{ flex: 1 }}>
            {k.name}
          </button>
        ))}
      </div>
      <p className="hint">{kind.hint}</p>
      <label className="field">
        <span>Graine</span>
        <span style={{ display: 'flex', gap: 6 }}>
          <input type="text" aria-label="Graine" value={o.seed} onChange={(e) => up({ seed: e.target.value })} style={{ width: 160 }} />
          <button className="secondary" title="Nouvelle graine au hasard" onClick={() => up({ seed: randomSeedText() })}>
            Au hasard
          </button>
        </span>
      </label>
      <label className="field">
        <span>Taille</span>
        <select value={o.size} onChange={(e) => up({ size: e.target.value as GenSize })}>
          {(['small', 'medium', 'large'] as GenSize[]).map((s) => (
            <option key={s} value={s}>
              {sizeLabel(s)}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Densité</span>
        <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <small>clairsemé</small>
          <input type="range" aria-label="Densité" min={0.5} max={1.5} step={0.1} value={o.density} onChange={(e) => up({ density: Number(e.target.value) })} />
          <small>foisonnant</small>
        </span>
      </label>
      {o.kind === 'village' && (
        <label className="field">
          <span>Rivière et pont</span>
          <input type="checkbox" checked={o.river ?? true} onChange={(e) => up({ river: e.target.checked })} />
        </label>
      )}
      {o.kind === 'region' && (
        <label className="field">
          <span>Forme des terres</span>
          <select value={o.shape} onChange={(e) => up({ shape: e.target.value as RegionShape })}>
            {REGION_SHAPES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {o.kind === 'region' && (
        <label className="field">
          <span>Grille</span>
          <select aria-label="Grille de la région" value={o.grid ?? 'square'} onChange={(e) => up({ grid: e.target.value as GridChoice })}>
            {GRID_CHOICES.map((g) => (
              <option key={g.id} value={g.id}>
                {g.id === 'square' ? 'Aucune (relief libre)' : `${g.name} (un terrain par hexagone)`}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="hint">
        La même graine redonne toujours la même carte. Le résultat est une carte normale : déplace les murs, change les portes, repeins le sol, ajoute ou retire des objets.
        La carte actuelle reste enregistrée (Fichier › Ouvrir).
      </p>
      {error && (
        <p className="hint" role="alert" style={{ color: '#b3261e' }}>
          {error}
        </p>
      )}
      <div className="dialog-actions">
        <button className="secondary" onClick={onClose}>
          Annuler
        </button>
        <button className="primary" disabled={busy || !o.target} onClick={run}>
          {busy ? 'Génération…' : 'Générer la carte'}
        </button>
      </div>
    </Dialog>
  );
}

export function OpenDialog({ onClose }: { onClose: () => void }) {
  const [maps, setMaps] = useState<MapSummary[] | null>(null);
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
        {maps &&
          atlasTree(maps).map(({ map: m, depth }) => (
          <li key={m.id} style={depth ? { marginLeft: Math.min(depth, 4) * 22 } : undefined} data-depth={depth}>
            {depth > 0 ? <span aria-hidden style={{ color: 'var(--text-faint)' }}>↳</span> : <Icon name="map" />}
            <div className="grow">
              {m.name}
              <br />
              <small>
                Modifiée le {new Date(m.updatedAt).toLocaleString('fr-FR')}
                {m.links > 0 && ` · ${m.links} lieu${m.links > 1 ? 'x' : ''} relié${m.links > 1 ? 's' : ''}`}
              </small>
            </div>
            {m.id === currentId ? (
              <small>ouverte</small>
            ) : (
              <>
                <button
                  className="secondary"
                  onClick={async () => {
                    if (await openMapById(m.id)) onClose();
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
          Tu as un fichier <b>.carte</b> ? Il contient la carte, tes images importées et toutes les cartes reliées en zoom (l'atlas).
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

type ExportPreset = 'eryndral' | 'image' | 'dd2vtt' | 'foundry';

export function ExportDialog({ onClose }: { onClose: () => void }) {
  const doc = useEditor((s) => s.doc);
  const level = useEditor(currentLevel);
  const [preset, setPreset] = useState<ExportPreset>('eryndral');
  const [opts, setOpts] = useState<ImageExportOptions>({ ppc: 100, format: 'png', quality: 0.92, grid: false, mode: 'player', ambiance: useEditor.getState().ambiance, notes: false, night: false });
  const [foundryNotes, setFoundryNotes] = useState(true);
  const multi = doc.levels.length > 1;
  /** Carte à plusieurs niveaux : tous (un fichier par niveau) ou celui affiché */
  const [scope, setScope] = useState<'all' | 'current'>('all');
  const all = multi && scope === 'all';
  const inScope = all ? doc.levels : [level];
  const stairCount = all ? doc.levels.reduce((n, _, i) => n + stairsOf(doc, i).length, 0) : 0;
  const roofCount = inScope.reduce((n, lv) => n + lv.roofs.length, 0);
  /** Eryndral / image : toits peints, absents, ou livrés à part (ZIP) */
  const [roofMode, setRoofMode] = useState<'with' | 'without' | 'separate'>('separate');
  const [foundryRoofs, setFoundryRoofs] = useState(true);
  const [roofOverlay, setRoofOverlay] = useState(false);
  const noteCount = inScope.reduce((n, lv) => n + lv.notes.length, 0);
  const secrets = inScope.map(secretsSummary).reduce((a, b) => ({
    traps: a.traps + b.traps,
    revealedTraps: a.revealedTraps + b.revealedTraps,
    secretDoors: a.secretDoors + b.secretDoors,
    hiddenObjects: a.hiddenObjects + b.hiddenObjects,
  }));
  const [foundrySecrets, setFoundrySecrets] = useState(true);
  const playerNoteCount = inScope.reduce((n, lv) => n + lv.notes.filter((x) => x.playerVisible).length, 0);
  const [progress, setProgress] = useState('');
  const onProgress = (i: number, n: number) => setProgress(`niveau ${i + 1} / ${n}`);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (o: Partial<ImageExportOptions>) => setOpts((p) => ({ ...p, ...o }));
  const size = exportSize(doc, opts.ppc);
  const eryndralError =
    (preset === 'eryndral' || targetOf(doc) === 'eryndral') && !fitsTarget(doc, 'eryndral')
      ? `Eryndral prend ${ERYNDRAL_MAX_CELLS} × ${ERYNDRAL_MAX_CELLS} cases au plus, et cette carte en fait ${doc.width} × ${doc.height}. Dans le panneau de droite (rien de sélectionné), « Table virtuelle » › Eryndral permet de la recadrer.`
      : null;
  const sizeError = eryndralError ?? checkExportSize(doc, opts.ppc);
  const vtt = preset === 'dd2vtt' || preset === 'foundry';
  const docGrid = useEditor((s) => s.doc.grid);
  const hexName = docGrid.type === 'hex' ? (docGrid.orientation === 'pointy' ? 'hexagones pointe en haut' : 'hexagones à plat') : null;
  const summary = vtt
    ? inScope
        .map((lv) => vttSummary(collectVttData(lv, getAsset, { mode: 'player' })))
        .reduce((a, b) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v + b[k as keyof typeof b]])) as typeof a)
    : null;

  const choose = (p: ExportPreset) => {
    setPreset(p);
    if (p === 'eryndral') set({ grid: false, mode: 'player' });
    if (p === 'eryndral') setRoofMode('separate');
    if (p === 'image') setRoofMode('with');
    if (p === 'dd2vtt') set({ grid: false, mode: 'player', format: 'png' });
    if (p === 'foundry') set({ grid: false, mode: 'player', format: 'webp' });
  };

  const run = async () => {
    const view = editorRef.current;
    if (!view) return;
    setBusy(true);
    setError('');
    try {
      const renderer = view.app.renderer;
      if (all) {
        if (preset === 'foundry') {
          const out = await exportFoundryLevels(renderer, doc, { ...opts, withNotes: foundryNotes, withRoofs: foundryRoofs, withSecrets: foundrySecrets }, onProgress);
          downloadBlob(out.blob, out.filename);
          useEditor.getState().set({ status: `Export Foundry : ${out.levels} scènes (une par niveau), ${out.stairs} escalier(s) reliés d'une scène à l'autre.` });
        } else if (preset === 'dd2vtt') {
          const out = await exportDd2vttLevels(renderer, doc, opts, onProgress);
          downloadBlob(out.blob, out.filename);
          useEditor.getState().set({ status: `Export Universal VTT : ${doc.levels.length} fichiers .dd2vtt (un par niveau).` });
        } else {
          const out = await exportImageLevels(renderer, doc, opts, roofCount ? roofMode : 'with', onProgress);
          downloadBlob(out.blob, out.filename);
          useEditor.getState().set({ status: `${doc.levels.length} images exportées (une par niveau, ${size.width} × ${size.height} px), avec niveaux.json.` });
        }
      } else if (vtt) {
        const out = preset === 'dd2vtt' ? await exportDd2vtt(renderer, doc, level, opts) : await exportFoundry(renderer, doc, level, { ...opts, withNotes: foundryNotes, withRoofs: foundryRoofs, withSecrets: foundrySecrets });
        downloadBlob(out.blob, out.filename);
        if (preset === 'dd2vtt' && roofCount && roofOverlay) {
          const ov = await exportRoofOverlay(doc, level, opts.ppc);
          downloadBlob(ov.blob, ov.filename);
        }
        const s = vttSummary(out.data);
        const n = 'notes' in out && out.notes ? `, ${out.notes} note(s) MJ` : '';
        const r = 'roofs' in out && out.roofs ? `, ${out.roofs} toit(s)` : '';
        const tr = 'traps' in out && out.traps ? `, ${out.traps} piège(s)` : '';
        const hi = 'hidden' in out && out.hidden ? `, ${out.hidden} objet(s) caché(s)` : '';
        useEditor.getState().set({
          status: `Export ${preset === 'dd2vtt' ? 'Universal VTT' : 'Foundry'} : ${s.wallSegments + s.objectSegments} murs, ${s.doors + s.secretDoors} porte(s), ${s.windows} fenêtre(s), ${s.lights} lumière(s)${n}${r}${tr}${hi}.`,
        });
      } else if (roofCount && roofMode === 'separate') {
        const out = await exportRoofPack(renderer, doc, level, opts);
        downloadBlob(out.blob, out.filename);
        useEditor.getState().set({ status: `Carte (${size.width} × ${size.height} px) et ${out.count} toit(s) séparés exportés.` });
      } else {
        const blob = await exportLevelImage(renderer, doc, level, { ...opts, roofs: roofMode === 'with' });
        const suffix = opts.mode === 'gm' ? '-MJ' : '';
        downloadBlob(blob, `${safeFileName(doc.name)}${suffix}-${opts.ppc}px.${opts.format}`);
        useEditor.getState().set({ status: `Image exportée : ${size.width} × ${size.height} px, ${opts.ppc} px par case.` });
      }
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  return (
    <Dialog title={`Exporter « ${doc.name} »`} onClose={onClose}>
      <div className="choice-grid">
        <button className="choice" aria-pressed={preset === 'eryndral'} onClick={() => choose('eryndral')}>
          <b>Eryndral</b>
          <small>Image sans grille dessinée. Tu poses la grille dans Eryndral à la taille de case indiquée ci-dessous.</small>
        </button>
        <button className="choice" aria-pressed={preset === 'image'} onClick={() => choose('image')}>
          <b>Image PNG / WebP</b>
          <small>Pour toute table virtuelle ou pour imprimer, avec ou sans grille, vue MJ ou joueur.</small>
        </button>
        <button className="choice" aria-pressed={preset === 'dd2vtt'} onClick={() => choose('dd2vtt')}>
          <b>Universal VTT (.dd2vtt)</b>
          <small>Roll20 (script « UniversalVTTImporter »), Foundry (module « Universal Battlemap Importer ») et autres : image, murs, portes, lumières.</small>
        </button>
        <button className="choice" aria-pressed={preset === 'foundry'} onClick={() => choose('foundry')}>
          <b>Scène Foundry v12</b>
          <small>Archive ZIP : image + scène à importer sans module, avec grille, murs, portes, portes secrètes et lumières.</small>
        </button>
      </div>
      {multi && (
        <label className="field">
          <span>Niveaux</span>
          <select aria-label="Niveaux à exporter" value={scope} onChange={(e) => setScope(e.target.value as typeof scope)}>
            <option value="all">Tous les niveaux ({doc.levels.length}) : un fichier par niveau</option>
            <option value="current">Seulement « {level.name} »</option>
          </select>
        </label>
      )}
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
      {preset !== 'dd2vtt' && (
        <label className="field">
          <span>Format</span>
          <select value={opts.format} onChange={(e) => set({ format: e.target.value as 'png' | 'webp' })} aria-label="Format">
            <option value="png">PNG (sans perte)</option>
            <option value="webp">WebP (plus léger)</option>
          </select>
        </label>
      )}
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
          {(opts.mode === 'gm' ? noteCount : playerNoteCount) > 0 && (
            <label className="field">
              <span>{opts.mode === 'gm' ? `Repères numérotés des notes MJ (${noteCount})` : `Repères des notes visibles des joueurs (${playerNoteCount})`}</span>
              <input type="checkbox" aria-label="Repères des notes sur l'image" checked={!!opts.notes} onChange={(e) => set({ notes: e.target.checked })} />
            </label>
          )}
        </>
      )}
      {preset === 'foundry' && noteCount > 0 && (
        <label className="field">
          <span>Notes MJ ({noteCount}) : journal et épingles (macro fournie)</span>
          <input type="checkbox" aria-label="Notes MJ dans la scène Foundry" checked={foundryNotes} onChange={(e) => setFoundryNotes(e.target.checked)} />
        </label>
      )}
      {roofCount > 0 && !vtt && (
        <label className="field">
          <span>Toits ({roofCount})</span>
          <select aria-label="Toits à l’export" value={roofMode} onChange={(e) => setRoofMode(e.target.value as typeof roofMode)}>
            <option value="with">Sur l'image</option>
            <option value="without">Sans les toits (intérieurs visibles)</option>
            <option value="separate">Carte sans toits + toits séparés (ZIP)</option>
          </select>
        </label>
      )}
      {roofCount > 0 && preset === 'foundry' && (
        <label className="field">
          <span>Toits ({roofCount}) : tuiles qui s'effacent quand un personnage entre</span>
          <input type="checkbox" aria-label="Toits dans la scène Foundry" checked={foundryRoofs} onChange={(e) => setFoundryRoofs(e.target.checked)} />
        </label>
      )}
      {preset === 'foundry' && secrets.traps + secrets.hiddenObjects > 0 && (
        <label className="field">
          <span>
            Pièges ({secrets.traps}) et objets cachés ({secrets.hiddenObjects}) pour le MJ : régions qui mettent en pause, tuiles cachées
          </span>
          <input type="checkbox" aria-label="Pièges et objets cachés dans Foundry" checked={foundrySecrets} onChange={(e) => setFoundrySecrets(e.target.checked)} />
        </label>
      )}
      {roofCount > 0 && preset === 'dd2vtt' && (
        <label className="field">
          <span>Télécharger aussi les toits ({roofCount}) en image transparente</span>
          <input type="checkbox" aria-label="Image des toits à part" checked={roofOverlay} onChange={(e) => setRoofOverlay(e.target.checked)} />
        </label>
      )}
      {preset !== 'foundry' && preset !== 'dd2vtt' && level.ambientLight < 0.999 && (
        <label className="field">
          <span>Nuit : assombrir selon la lumière ambiante ({Math.round(level.ambientLight * 100)} %), éclairée par les lumières</span>
          <input type="checkbox" aria-label="Image de nuit" checked={!!opts.night} onChange={(e) => set({ night: e.target.checked })} />
        </label>
      )}
      <label className="field">
        <span>Ambiance (lavis, vignettage, grain du papier)</span>
        <input type="checkbox" checked={opts.ambiance} onChange={(e) => set({ ambiance: e.target.checked })} />
      </label>
      <div className="callout" data-testid="export-summary">
        <span style={{ color: 'var(--ok)' }}>
          <Icon name="check" />
        </span>
        {summary ? (
          <div>
            Image de <b>{size.width} × {size.height} px</b>, {hexName ? 'un hexagone' : 'une case'} = <b>{opts.ppc} px</b>, grille posée par la table virtuelle.
            {hexName && preset === 'foundry' && <> Grille de la scène : {hexName}.</>}
            {hexName && preset === 'dd2vtt' && <> Le format Universal VTT ne décrit pas les hexagones : après l'import, choisis une grille hexagonale ({hexName}) de {opts.ppc} px dans la table virtuelle.</>}
            <br />
            Déduit de la carte : <b>{summary.wallSegments}</b> segment(s) de mur, <b>{summary.doors}</b> porte(s)
            {summary.secretDoors > 0 && <>, <b>{summary.secretDoors}</b> porte(s) secrète(s)</>}, <b>{summary.windows}</b> fenêtre(s),{' '}
            <b>{summary.objectSegments}</b> bord(s) d'obstacles (arbres, rochers…), <b>{summary.lights}</b> lumière(s)
            {summary.autoLights > 0 && <> dont {summary.autoLights} venant des torches, feux et lanternes</>}.
            {preset === 'dd2vtt' && summary.secretDoors > 0 && ' Les portes secrètes deviennent des murs (le format ne les connaît pas).'}
            {preset === 'dd2vtt' && secrets.traps + secrets.hiddenObjects > 0 && ' Le format ne connaît ni pièges ni objets cachés : ils restent hors de la carte (sauf les pièges découverts).'}
            {preset === 'dd2vtt' && roofCount > 0 && ' Le format ne connaît pas les toits : la carte part sans toits, intérieurs visibles.'}
            {preset === 'foundry' && roofCount > 0 && foundryRoofs && ' La carte part sans toits ; chaque toit devient une tuile en surplomb qui s’efface quand un personnage entre.'}
          </div>
        ) : (
          <div>
            Image de <b>{size.width} × {size.height} px</b>. {hexName ? 'Un hexagone' : 'Une case'} = <b>{opts.ppc} px</b>
            {hexName ? ` d'un côté à l'autre (${hexName})` : ''}
            {preset === 'eryndral' ? " : règle la grille d'Eryndral sur cette valeur." : '.'}
            {opts.mode === 'player' && ' Les notes MJ, les portes secrètes, les pièges non découverts et les objets cachés restent cachés.'}
            {opts.mode === 'gm' && secrets.traps + secrets.hiddenObjects > 0 && ' Plan du MJ : pièges et objets cachés sont sur l’image.'}
            {opts.mode === 'gm' && noteCount > 0 && !opts.notes && ' Les notes MJ ne sont pas sur l’image (coche « Repères numérotés » pour un plan du MJ).'}
            {roofCount > 0 && roofMode === 'separate' && ' Archive ZIP : la carte sans toits, un PNG par toit et toits.json (place et contour de chaque toit, décrits dans LISEZMOI.txt).'}
          </div>
        )}
      </div>
      {all && (
        <div className="callout" data-testid="levels-summary">
          <span style={{ color: 'var(--ok)' }}>
            <Icon name="check" />
          </span>
          <div>
            <b>{doc.levels.length} niveaux</b> ({[...doc.levels].reverse().map((lv) => lv.name).join(', ')}), {stairCount} escalier(s) relié(s).{' '}
            {preset === 'foundry'
              ? 'Archive ZIP : une scène par niveau et une macro qui les crée toutes ; dans Foundry, un jeton qui entre sur un escalier passe sur la scène de l’autre niveau.'
              : preset === 'dd2vtt'
                ? 'Archive ZIP : un fichier .dd2vtt par niveau, à importer comme autant de cartes.'
                : 'Archive ZIP : une image par niveau, même taille et même grille, et niveaux.json (où mène chaque escalier, en pixels).'}
          </div>
        </div>
      )}
      {(sizeError || error) && <div className="callout error">{sizeError || error}</div>}
      <div className="dialog-actions">
        <button className="secondary" onClick={onClose}>
          Annuler
        </button>
        <button className="primary" disabled={busy || !!sizeError} onClick={run}>
          {busy ? `Création…${progress ? ` (${progress})` : ''}` : all ? `Télécharger les ${doc.levels.length} niveaux (ZIP)` : preset === 'dd2vtt' ? 'Télécharger le .dd2vtt' : preset === 'foundry' ? 'Télécharger la scène Foundry' : roofCount > 0 && roofMode === 'separate' ? 'Télécharger le ZIP' : "Télécharger l'image"}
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
  ['M', 'Prefabs (R tourne, F retourne avant de poser)'],
  ['L', 'Lumières'],
  ['U', 'Toits (clic dans un bâtiment)'],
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
  ['Double-clic', 'Sur un lieu relié (pastille loupe) : ouvrir sa carte de détail'],
  ['Double-clic sur un escalier', 'Passer au niveau où il mène (pastille flèche)'],
  ['Pg.préc / Pg.suiv', 'Monter / descendre d\'un niveau'],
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

export function SavePrefabDialog({ onClose }: { onClose: () => void }) {
  const count = useEditor((s) => s.selection.length);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<PrefabCategory>('batiments');
  const [terrain, setTerrain] = useState(true);
  const [error, setError] = useState('');
  const save = async () => {
    try {
      await savePrefabFromSelection({ name: name.trim() || 'Mon prefab', category, includeTerrain: terrain });
      useEditor.getState().set({ tool: 'prefab' });
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Dialog title="Enregistrer comme prefab" onClose={onClose}>
      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <p className="hint" style={{ marginTop: 0 }}>
          {count} élément(s) sélectionné(s). Les portes et fenêtres suivent leurs murs. Le prefab est gardé dans ce navigateur ; exporte-le pour le partager.
        </p>
        <label className="field">
          <span>Nom</span>
          <input autoFocus value={name} style={{ width: 260 }} placeholder="Ex. Échoppe d'herboriste" onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          <span>Catégorie</span>
          <select value={category} onChange={(e) => setCategory(e.target.value as PrefabCategory)}>
            {(Object.keys(PREFAB_CATEGORY_LABELS) as PrefabCategory[]).map((c) => (
              <option key={c} value={c}>
                {PREFAB_CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Emporter les sols peints dessous</span>
          <input type="checkbox" checked={terrain} onChange={(e) => setTerrain(e.target.checked)} />
        </label>
        {error && <div className="callout error">{error}</div>}
        <div className="dialog-actions">
          <button type="button" className="secondary" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="primary">
            Enregistrer le prefab
          </button>
        </div>
      </form>
    </Dialog>
  );
}
