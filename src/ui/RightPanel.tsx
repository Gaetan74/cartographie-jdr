import { useEffect, useRef } from 'react';
import type { Draft } from 'immer';
import type { RoofOcclusion, RoofShape, RoofStyle, CliffStyle, FrameStyle, GridSettings, LabelStyle, MapDecor, Level, OpeningKind, OpeningState, PathKind, TrapKind, WallStyle } from '../model/types';
import { TRAP_KINDS, trapKind } from '../model/traps';
import { LABEL_STYLE_NAMES } from '../render/labelDecor';
import { ROOF_SHAPES, ROOF_STYLES } from '../model/roofs';
import { getAsset } from '../state/assets';
import { collectLights, lightPresetFor } from '../model/lights';
import { BorderColors } from './LeftPanel';
import { GRID_CHOICES, NO_DECOR, gridChoiceOf, withGridChoice } from '../model/doc';
import { currentLevel, useEditor } from '../state/store';
import { deleteSelection, mirrorSelection, rotateSelection } from '../tools/tools';
import { Icon } from './icons';
import { canSavePrefab } from '../io/prefabs';
import { LinkPanel } from './LinkPanel';
import { LevelsPanel, StairPanel } from './LevelsPanel';
import { TargetPanel } from './TargetPanel';
import { NoteEditor, PlaceNotes } from './NotesPanel';

function countFor(level: Level, layerId: string, kind: string): number {
  switch (kind) {
    case 'walls':
      return level.walls.filter((w) => w.layerId === layerId).length;
    case 'objects':
    case 'floor':
    case 'terrain':
      return (
        level.objects.filter((o) => o.layerId === layerId).length +
        level.cliffs.filter((c) => c.layerId === layerId).length +
        level.paths.filter((c) => c.layerId === layerId).length
      );
    case 'labels':
      return level.labels.filter((l) => l.layerId === layerId).length;
    case 'lights':
      return level.lights.filter((l) => l.layerId === layerId).length;
    case 'roofs':
      return level.roofs.filter((r) => r.layerId === layerId).length;
    case 'notes':
      return level.notes.filter((n) => n.layerId === layerId).length;
    case 'traps':
      return (level.traps ?? []).filter((t) => t.layerId === layerId).length;
    default:
      return 0;
  }
}

function Layers() {
  const level = useEditor(currentLevel);
  const active = useEditor((s) => s.activeLayerId);
  const edit = useEditor.getState().edit;
  const patch = (id: string, fn: (l: Draft<Level>['layers'][number]) => void) =>
    edit((lv) => {
      const l = lv.layers.find((x) => x.id === id);
      if (l) fn(l);
    });
  return (
    <div className="panel-section">
      <div className="panel-title">Calques</div>
      <ul className="layers">
        {[...level.layers].reverse().map((l) => (
          <li key={l.id} className={`layer${active === l.id ? ' active' : ''}`}>
            <button
              className={`icon-btn${l.visible ? '' : ' off'}`}
              aria-label={l.visible ? `Masquer ${l.name}` : `Afficher ${l.name}`}
              aria-pressed={!l.visible}
              onClick={() => patch(l.id, (x) => void (x.visible = !x.visible))}
            >
              <Icon name={l.visible ? 'eye' : 'eyeOff'} size={15} />
            </button>
            <button
              className={`icon-btn${l.locked ? '' : ' off'}`}
              aria-label={l.locked ? `Déverrouiller ${l.name}` : `Verrouiller ${l.name}`}
              aria-pressed={l.locked}
              onClick={() => patch(l.id, (x) => void (x.locked = !x.locked))}
            >
              <Icon name={l.locked ? 'lock' : 'unlock'} size={15} />
            </button>
            <button className="name" onClick={() => useEditor.getState().set({ activeLayerId: active === l.id ? null : l.id })}>
              {l.name}
            </button>
            {!l.playerVisible && <span className="count" title="Caché aux joueurs">MJ</span>}
            {l.kind !== 'terrain' && <span className="count">{countFor(level, l.id, l.kind)}</span>}
          </li>
        ))}
      </ul>
    </div>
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

function Properties() {
  const selection = useEditor((s) => s.selection);
  const level = useEditor(currentLevel);
  const edit = useEditor.getState().edit;
  if (!selection.length) {
    return (
      <>
        <div className="panel-section">
          <div className="panel-title">Propriétés</div>
          <p className="hint">Sélectionne un élément (outil Sélection, V) pour le régler ici.</p>
        </div>
        <TargetPanel />
        <GridPanel />
        <LightingPanel />
        <DecorPanel />
      </>
    );
  }
  if (selection.length > 1) {
    return (
      <div className="panel-section">
        <div className="panel-title">{selection.length} éléments sélectionnés</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button className="secondary" onClick={() => rotateSelection(90)}>Tourner</button>
          <button className="secondary" onClick={() => mirrorSelection()}>Miroir</button>
          <button className="secondary" onClick={() => deleteSelection()}>Supprimer</button>
        </div>
      </div>
    );
  }
  const sel = selection[0];
  const remove = (
    <button className="secondary" onClick={() => deleteSelection()} style={{ alignSelf: 'flex-start' }}>
      Supprimer
    </button>
  );

  if (sel.kind === 'opening') {
    const o = level.openings.find((x) => x.id === sel.id);
    if (!o) return null;
    const up = (fn: (x: Draft<Level>['openings'][number]) => void) =>
      edit((lv) => {
        const x = lv.openings.find((y) => y.id === sel.id);
        if (x) fn(x);
      }, `prop:${sel.id}`);
    const labels: Record<OpeningKind, string> = { door: 'Porte', secret: 'Secrète', window: 'Fenêtre' };
    return (
      <div className="panel-section">
        <div className="panel-title">{labels[o.kind]} sélectionnée</div>
        <div className="segmented" role="group" aria-label="Type d'ouverture">
          {(Object.keys(labels) as OpeningKind[]).map((k) => (
            <button key={k} aria-pressed={o.kind === k} onClick={() => up((x) => void (x.kind = k))} style={{ flex: 1 }}>
              {labels[k]}
            </button>
          ))}
        </div>
        <Field label="Largeur">
          <select value={o.width} onChange={(e) => up((x) => void (x.width = Number(e.target.value)))}>
            {[0.5, 1, 2, 3].map((w) => (
              <option key={w} value={w}>
                {w === 0.5 ? '½ case' : `${w} case${w > 1 ? 's' : ''}`}
              </option>
            ))}
          </select>
        </Field>
        {o.kind !== 'window' && (
          <Field label="État au départ">
            <select value={o.state} onChange={(e) => up((x) => void (x.state = e.target.value as OpeningState))}>
              <option value="closed">Fermée</option>
              <option value="open">Ouverte</option>
              <option value="locked">Verrouillée</option>
            </select>
          </Field>
        )}
        {remove}
      </div>
    );
  }

  if (sel.kind === 'wall') {
    const w = level.walls.find((x) => x.id === sel.id);
    if (!w) return null;
    const up = (fn: (x: Draft<Level>['walls'][number]) => void) =>
      edit((lv) => {
        const x = lv.walls.find((y) => y.id === sel.id);
        if (x) fn(x);
      }, `prop:${sel.id}`);
    return (
      <div className="panel-section">
        <div className="panel-title">Mur sélectionné</div>
        <Field label="Style">
          <select value={w.style} onChange={(e) => up((x) => void (x.style = e.target.value as WallStyle))}>
            <option value="stone">Pierre</option>
            <option value="wood">Bois</option>
            <option value="cave">Grotte</option>
          </select>
        </Field>
        <Field label="Épaisseur">
          <input type="number" min={0.05} max={1} step={0.05} value={w.thickness} onChange={(e) => up((x) => void (x.thickness = Math.max(0.05, Number(e.target.value) || 0.25)))} />
        </Field>
        <Field label="Bloque la vue">
          <input type="checkbox" checked={w.blocksSight} onChange={(e) => up((x) => void (x.blocksSight = e.target.checked))} />
        </Field>
        <Field label="Bloque le passage">
          <input type="checkbox" checked={w.blocksMovement} onChange={(e) => up((x) => void (x.blocksMovement = e.target.checked))} />
        </Field>
        <p className="hint">{w.points.length} points · {level.openings.filter((o) => o.wallId === w.id).length} ouverture(s)</p>
        {remove}
      </div>
    );
  }

  if (sel.kind === 'trap') {
    const t = level.traps.find((x) => x.id === sel.id);
    if (!t) return null;
    const up = (fn: (x: Draft<Level>['traps'][number]) => void) =>
      edit((lv) => {
        const x = lv.traps.find((y) => y.id === sel.id);
        if (x) fn(x);
      }, `prop:${sel.id}`);
    const dcField = (label: string, key: 'detectDC' | 'disarmDC') => (
      <Field label={label}>
        <input
          type="number"
          aria-label={label}
          min={1}
          max={40}
          step={1}
          value={t[key] ?? ''}
          placeholder="—"
          onChange={(e) =>
            up((x) => {
              const v = Math.round(Number(e.target.value));
              if (e.target.value === '' || !(v > 0)) delete x[key];
              else x[key] = Math.min(40, v);
            })
          }
        />
      </Field>
    );
    return (
      <div className="panel-section">
        <div className="panel-title">Piège</div>
        <input className="input" type="text" aria-label="Nom du piège" value={t.name} onChange={(e) => up((x) => void (x.name = e.target.value))} />
        <Field label="Type">
          <select
            aria-label="Type de piège"
            value={t.kind}
            onChange={(e) =>
              up((x) => {
                const prev = trapKind(x.kind);
                const next = trapKind(e.target.value as TrapKind);
                x.kind = next.id;
                // le texte et le nom proposés suivent le type, sauf s'ils ont été retouchés
                if (x.name === prev.name) x.name = next.name;
                if (x.text === prev.text || !x.text.trim()) x.text = next.text;
              })
            }
          >
            {TRAP_KINDS.map((k) => (
              <option key={k.id} value={k.id}>{k.label}</option>
            ))}
          </select>
        </Field>
        {dcField('DD pour repérer', 'detectDC')}
        {dcField('DD pour désamorcer', 'disarmDC')}
        <textarea
          className="input"
          aria-label="Effet du piège"
          rows={5}
          value={t.text}
          placeholder="Déclencheur, effet, dégâts…"
          onChange={(e) => up((x) => void (x.text = e.target.value))}
        />
        <Field label="Largeur (cases)">
          <input type="number" min={0.25} max={60} step={0.5} value={t.w} onChange={(e) => up((x) => void (x.w = Math.max(0.25, Number(e.target.value) || 1)))} />
        </Field>
        <Field label="Hauteur (cases)">
          <input type="number" min={0.25} max={60} step={0.5} value={t.h} onChange={(e) => up((x) => void (x.h = Math.max(0.25, Number(e.target.value) || 1)))} />
        </Field>
        <Field label="Découvert">
          <input type="checkbox" aria-label="Piège découvert par les joueurs" checked={t.revealed} onChange={(e) => up((x) => void (x.revealed = e.target.checked))} />
        </Field>
        <Field label="Pause dans Foundry">
          <input type="checkbox" aria-label="Pause dans Foundry" checked={t.pauseOnEnter} onChange={(e) => up((x) => void (x.pauseOnEnter = e.target.checked))} />
        </Field>
        <p className="hint">
          {t.revealed ? 'Découvert : les joueurs le voient (en orange) dans la vue joueur et sur les images.' : 'Caché aux joueurs : seul le MJ le voit.'} Dans Foundry,
          zone rouge visible du MJ seul{t.pauseOnEnter ? ', qui met la partie en pause quand un personnage y entre' : ''} ; le détail va dans le journal du MJ.
        </p>
        {remove}
      </div>
    );
  }

  if (sel.kind === 'roof') {
    const r = level.roofs.find((x) => x.id === sel.id);
    if (!r) return null;
    const up = (fn: (x: Draft<Level>['roofs'][number]) => void) =>
      edit((lv) => {
        const x = lv.roofs.find((y) => y.id === sel.id);
        if (x) fn(x);
      }, `prop:${sel.id}`);
    return (
      <div className="panel-section">
        <div className="panel-title">Toit sélectionné</div>
        <Field label="Couverture">
          <select aria-label="Couverture" value={r.style} onChange={(e) => up((x) => void (x.style = e.target.value as RoofStyle))}>
            {ROOF_STYLES.map((o) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Forme">
          <select aria-label="Forme" value={r.shape} onChange={(e) => up((x) => void (x.shape = e.target.value as RoofShape))}>
            {ROOF_SHAPES.map((o) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Cheminée">
          <input type="checkbox" checked={r.chimney} disabled={r.style === 'thatch'} onChange={(e) => up((x) => void (x.chimney = e.target.checked))} />
        </Field>
        <Field label="Dans Foundry">
          <select aria-label="Effacement dans Foundry" value={r.occlusion} onChange={(e) => up((x) => void (x.occlusion = e.target.value as RoofOcclusion))}>
            <option value="fade">S'efface quand on entre</option>
            <option value="vision">S'efface là où le personnage voit</option>
          </select>
        </Field>
        <p className="hint">Décoche « Toits » en bas de la carte pour voir et modifier l'intérieur. Dans Foundry, ce toit devient une tuile en surplomb.</p>
        {remove}
      </div>
    );
  }

  if (sel.kind === 'cliff') {
    const c = level.cliffs.find((x) => x.id === sel.id);
    if (!c) return null;
    const up = (fn: (x: Draft<Level>['cliffs'][number]) => void) =>
      edit((lv) => {
        const x = lv.cliffs.find((y) => y.id === sel.id);
        if (x) fn(x);
      }, `prop:${sel.id}`);
    return (
      <div className="panel-section">
        <div className="panel-title">Falaise sélectionnée</div>
        <Field label="Style">
          <select value={c.style} onChange={(e) => up((x) => void (x.style = e.target.value as CliffStyle))}>
            <option value="earth">Terre</option>
            <option value="rock">Roche</option>
          </select>
        </Field>
        <Field label="Hauteur">
          <input type="number" min={0.2} max={3} step={0.1} value={c.height} onChange={(e) => up((x) => void (x.height = Math.min(3, Math.max(0.2, Number(e.target.value) || 0.6))))} />
        </Field>
        <Field label="Côté bas inversé">
          <input type="checkbox" checked={c.flip} onChange={(e) => up((x) => void (x.flip = e.target.checked))} />
        </Field>
        <p className="hint">{c.closed ? 'Boucle fermée' : 'Tracé ouvert'} · F inverse le côté bas</p>
        {remove}
      </div>
    );
  }

  if (sel.kind === 'path') {
    const c = level.paths.find((x) => x.id === sel.id);
    if (!c) return null;
    const up = (fn: (x: Draft<Level>['paths'][number]) => void) =>
      edit((lv) => {
        const x = lv.paths.find((y) => y.id === sel.id);
        if (x) fn(x);
      }, `prop:${sel.id}`);
    return (
      <div className="panel-section">
        <div className="panel-title">Tracé sélectionné</div>
        <Field label="Type">
          <select value={c.kind} onChange={(e) => up((x) => void (x.kind = e.target.value as PathKind))}>
            <option value="river">Rivière</option>
            <option value="royal">Route royale</option>
            <option value="road">Route</option>
            <option value="trail">Chemin</option>
            <option value="searoute">Route maritime</option>
            <option value="border">Frontière</option>
          </select>
        </Field>
        {c.kind === 'border' && <BorderColors value={c.color ?? '#b03a2e'} onChange={(col) => up((x) => void (x.color = col))} />}
        <Field label="Largeur">
          <input type="number" min={0.04} max={6} step={0.1} value={c.width} onChange={(e) => up((x) => void (x.width = Math.min(6, Math.max(0.04, Number(e.target.value) || 0.5))))} />
        </Field>
        {c.kind === 'river' && <p className="hint">Le point marque la source. F inverse le sens du courant.</p>}
        {remove}
      </div>
    );
  }

  if (sel.kind === 'label') {
    const l = level.labels.find((x) => x.id === sel.id);
    if (!l) return null;
    const up = (fn: (x: Draft<Level>['labels'][number]) => void) =>
      edit((lv) => {
        const x = lv.labels.find((y) => y.id === sel.id);
        if (x) fn(x);
      }, `prop:${sel.id}`);
    return (
      <>
      <div className="panel-section">
        <div className="panel-title">Texte</div>
        <input
          className="input"
          type="text"
          data-label-input
          aria-label="Texte affiché"
          value={l.text}
          onChange={(e) => up((x) => void (x.text = e.target.value))}
        />
        <Field label="Style">
          <select value={l.style} onChange={(e) => up((x) => void (x.style = e.target.value as LabelStyle))}>
            {(Object.keys(LABEL_STYLE_NAMES) as LabelStyle[]).map((k) => (
              <option key={k} value={k}>
                {LABEL_STYLE_NAMES[k]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Taille">
          <input type="number" min={0.1} max={10} step={0.1} value={l.size} onChange={(e) => up((x) => void (x.size = Math.min(10, Math.max(0.1, Number(e.target.value) || 0.7))))} />
        </Field>
        <Field label="Rotation">
          <input type="range" min={-90} max={90} step={1} value={l.rotation} onChange={(e) => up((x) => void (x.rotation = Number(e.target.value)))} />
        </Field>
        <Field label="Courbure">
          <input type="range" min={-1} max={1} step={0.05} value={l.curve} onChange={(e) => up((x) => void (x.curve = Number(e.target.value)))} />
        </Field>
        {remove}
      </div>
      <LinkPanel key={sel.id} kind="label" id={sel.id} />
      <PlaceNotes kind="label" id={sel.id} />
      </>
    );
  }

  if (sel.kind === 'object') {
    const o = level.objects.find((x) => x.id === sel.id);
    if (!o) return null;
    const asset = getAsset(o.assetId);
    const up = (fn: (x: Draft<Level>['objects'][number]) => void) =>
      edit((lv) => {
        const x = lv.objects.find((y) => y.id === sel.id);
        if (x) fn(x);
      }, `prop:${sel.id}`);
    const objectLayers = level.layers.filter((l) => l.kind === 'objects' || l.kind === 'floor');
    return (
      <>
      <div className="panel-section">
        <div className="panel-title">{asset?.name ?? 'Objet'}</div>
        <Field label="Rotation">
          <input type="number" step={15} value={Math.round(o.rotation)} onChange={(e) => up((x) => void (x.rotation = ((Number(e.target.value) % 360) + 360) % 360))} />
        </Field>
        <Field label="Échelle">
          <input type="number" min={0.1} max={10} step={0.1} value={o.scale} onChange={(e) => up((x) => void (x.scale = Math.max(0.1, Number(e.target.value) || 1)))} />
        </Field>
        <Field label="Miroir">
          <input type="checkbox" checked={o.mirror} onChange={(e) => up((x) => void (x.mirror = e.target.checked))} />
        </Field>
        <Field label="Bloque la vue">
          <input type="checkbox" checked={o.blocksSight} onChange={(e) => up((x) => void (x.blocksSight = e.target.checked))} />
        </Field>
        {lightPresetFor(asset) && (
          <Field label="Allumé">
            <input
              type="checkbox"
              aria-label="Objet allumé"
              checked={!o.lightOff}
              onChange={(e) =>
                up((x) => {
                  if (e.target.checked) delete x.lightOff;
                  else x.lightOff = true;
                })
              }
            />
          </Field>
        )}
        <Field label="Caché aux joueurs">
          <input
            type="checkbox"
            aria-label="Objet caché aux joueurs"
            checked={!!o.hidden}
            onChange={(e) =>
              up((x) => {
                if (e.target.checked) x.hidden = true;
                else delete x.hidden;
              })
            }
          />
        </Field>
        {o.hidden && <p className="hint">Objet caché : seul le MJ le voit. Absent de la vue joueur et des images ; dans Foundry, tuile cachée à révéler quand les joueurs le trouvent.</p>}
        <Field label="Calque">
          <select value={o.layerId} onChange={(e) => up((x) => void (x.layerId = e.target.value))}>
            {objectLayers.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button className="secondary" onClick={() => rotateSelection(90)} aria-label="Tourner de 90°">
            <Icon name="rotate" size={14} /> 90°
          </button>
          <button
            className="secondary"
            onClick={() =>
              edit((lv) => {
                const i = lv.objects.findIndex((x) => x.id === sel.id);
                if (i >= 0) lv.objects.push(lv.objects.splice(i, 1)[0]);
              })
            }
          >
            Premier plan
          </button>
          <button
            className="secondary"
            onClick={() =>
              edit((lv) => {
                const i = lv.objects.findIndex((x) => x.id === sel.id);
                if (i >= 0) lv.objects.unshift(lv.objects.splice(i, 1)[0]);
              })
            }
          >
            Arrière-plan
          </button>
        </div>
        {remove}
      </div>
      <StairPanel id={sel.id} />
      <LinkPanel key={sel.id} kind="object" id={sel.id} />
      <PlaceNotes kind="object" id={sel.id} />
      </>
    );
  }

  if (sel.kind === 'light') {
    const l = level.lights.find((x) => x.id === sel.id);
    if (!l) return null;
    const up = (fn: (x: Draft<Level>['lights'][number]) => void) =>
      edit((lv) => {
        const x = lv.lights.find((y) => y.id === sel.id);
        if (x) fn(x);
      }, `prop:${sel.id}`);
    return (
      <div className="panel-section">
        <div className="panel-title">Lumière</div>
        <Field label="Rayon vif (cases)">
          <input type="number" min={0} max={60} step={0.5} value={l.brightRadius} onChange={(e) => up((x) => void (x.brightRadius = Math.max(0, Number(e.target.value) || 0)))} />
        </Field>
        <Field label="Rayon faible (cases)">
          <input type="number" min={0} max={60} step={0.5} value={l.dimRadius} onChange={(e) => up((x) => void (x.dimRadius = Math.max(0, Number(e.target.value) || 0)))} />
        </Field>
        <Field label="Couleur">
          <input type="color" value={l.color} onChange={(e) => up((x) => void (x.color = e.target.value))} />
        </Field>
        <Field label="Intensité">
          <input type="range" min={0} max={1} step={0.05} value={l.intensity} onChange={(e) => up((x) => void (x.intensity = Number(e.target.value)))} />
        </Field>
        {remove}
      </div>
    );
  }

  return <NoteEditor key={sel.id} id={sel.id} />;
}

const UNITS: [GridSettings['unit'], string][] = [
  ['m', 'mètres'],
  ['ft', 'pieds'],
  ['km', 'kilomètres'],
  ['mi', 'milles'],
];

/** Grille de la carte : carrée ou hexagonale, distance d'une case */
function GridPanel() {
  const grid = useEditor((s) => s.doc.grid);
  const editDoc = useEditor.getState().editDoc;
  const choice = gridChoiceOf(grid);
  const hex = grid.type === 'hex';
  return (
    <div className="panel-section">
      <div className="panel-title">Grille</div>
      <div className="segmented" role="group" aria-label="Type de grille">
        {GRID_CHOICES.map((c) => (
          <button
            key={c.id}
            aria-pressed={choice === c.id}
            title={c.name}
            style={{ flex: 1 }}
            onClick={() => {
              if (c.id === choice) return;
              editDoc((d) => void (d.grid = withGridChoice(d.grid, c.id)));
              useEditor.getState().set({ showGrid: true, status: `Grille : ${c.name.toLowerCase()}.` });
            }}
          >
            {c.short}
          </button>
        ))}
      </div>
      <Field label={hex ? 'Un hexagone' : 'Une case'}>
        <span style={{ display: 'flex', gap: 6 }}>
          <input
            type="number"
            aria-label="Distance d'une case"
            min={0.1}
            step={0.5}
            value={grid.cellDistance}
            style={{ width: 64 }}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (v > 0) editDoc((d) => void (d.grid.cellDistance = v), 'grid:distance');
            }}
          />
          <select aria-label="Unité" value={grid.unit} onChange={(e) => editDoc((d) => void (d.grid.unit = e.target.value as GridSettings['unit']))}>
            {UNITS.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </span>
      </Field>
      {hex && <p className="hint">Un hexagone mesure une case d'un côté à l'autre. Pinceau de terrain et semis remplissent des hexagones entiers ; objets et prefabs se centrent dans l'hexagone.</p>}
    </div>
  );
}

const FRAME_NAMES: [FrameStyle, string][] = [
  ['none', 'Aucun'],
  ['simple', 'Simple'],
  ['ornate', 'Orné'],
];

/** Habillage de la carte : cadre, parchemin, échelle, légende, côtes */
/** Lumière ambiante du niveau (jour ↔ nuit) et aperçu de nuit */
function LightingPanel() {
  const level = useEditor(currentLevel);
  const night = useEditor((s) => s.nightPreview);
  const edit = useEditor.getState().edit;
  const set = useEditor.getState().set;
  const asset = (id: string) => getAsset(id);
  const glowing = level.objects.filter((o) => !o.lightOff && lightPresetFor(asset(o.assetId))).length;
  const pct = Math.round(level.ambientLight * 100);
  return (
    <div className="panel-section">
      <div className="panel-title">Éclairage</div>
      <Field label={`Lumière ambiante (${pct} %)`}>
        <input
          type="range"
          aria-label="Lumière ambiante"
          min={0}
          max={1}
          step={0.05}
          value={level.ambientLight}
          onChange={(e) => {
            const v = Number(e.target.value);
            edit((lv) => void (lv.ambientLight = v), 'level:ambient');
            if (v < 1 && !night) set({ nightPreview: true });
          }}
        />
      </Field>
      <Field label="Aperçu de nuit">
        <input type="checkbox" checked={night} onChange={(e) => set({ nightPreview: e.target.checked })} />
      </Field>
      <p className="hint">
        {pct >= 100 ? 'Plein jour.' : pct <= 10 ? 'Nuit noire.' : pct < 50 ? 'Nuit ou crépuscule.' : 'Pénombre.'} {level.lights.length} lumière(s) posée(s), {glowing} objet(s) lumineux allumé(s). La lumière ambiante est reprise par l'export Foundry et Universal VTT.
      </p>
    </div>
  );
}

function DecorPanel() {
  const decor = useEditor((s) => s.doc.decor) ?? NO_DECOR;
  const editDoc = useEditor.getState().editDoc;
  const up = (patch: Partial<MapDecor>, key?: string) => editDoc((d) => void (d.decor = { ...(d.decor ?? NO_DECOR), ...patch }), key);
  return (
    <div className="panel-section">
      <div className="panel-title">Habillage de la carte</div>
      <div className="segmented" role="group" aria-label="Cadre">
        {FRAME_NAMES.map(([id, label]) => (
          <button key={id} aria-pressed={decor.frame === id} onClick={() => up({ frame: id })} style={{ flex: 1 }}>
            {label}
          </button>
        ))}
      </div>
      <Field label={`Parchemin vieilli ${Math.round(decor.aging * 100)} %`}>
        <input type="range" aria-label="Parchemin vieilli" min={0} max={1} step={0.05} value={decor.aging} onChange={(e) => up({ aging: Number(e.target.value) }, 'decor:aging')} />
      </Field>
      <Field label="Échelle graphique">
        <input type="checkbox" checked={decor.scaleBar} onChange={(e) => up({ scaleBar: e.target.checked })} />
      </Field>
      <Field label="Légende des lieux">
        <input type="checkbox" checked={decor.legend} onChange={(e) => up({ legend: e.target.checked })} />
      </Field>
      <Field label="Lignes de côte">
        <input type="checkbox" checked={decor.coastEcho} onChange={(e) => up({ coastEcho: e.target.checked })} />
      </Field>
      <p className="hint">La légende liste les villes, châteaux et autres lieux posés sur la carte. L'échelle suit la distance d'une case.</p>
    </div>
  );
}

function Readiness() {
  const level = useEditor(currentLevel);
  const segs = level.walls.reduce((s, w) => s + Math.max(0, w.points.length - 1) + (w.closed ? 1 : 0), 0);
  const doors = level.openings.filter((o) => o.kind !== 'window').length;
  const windows = level.openings.filter((o) => o.kind === 'window').length;
  const lights = collectLights(level, getAsset, () => true).length;
  return (
    <div className="panel-section">
      <div className="readiness">
        <span style={{ color: 'var(--ok)' }}>
          <Icon name="check" />
        </span>
        <div className="hint" style={{ color: '#c4c8cf' }}>
          <b style={{ color: 'var(--text)' }}>Données prêtes pour les exports VTT</b>
          {segs} segment(s) de mur, {doors} porte(s), {windows} fenêtre(s), {lights} lumière(s). Export Foundry et Universal VTT (Roll20) dans « Exporter ».
        </div>
      </div>
    </div>
  );
}

function SaveAsPrefab() {
  const selection = useEditor((s) => s.selection);
  if (!selection.length || !canSavePrefab()) return null;
  return (
    <div className="panel-section">
      <button className="secondary" onClick={() => useEditor.getState().set({ savePrefabOpen: true })} title="Garder ce groupe pour le reposer d'un clic, sur cette carte ou une autre">
        <Icon name="prefab" size={14} /> Enregistrer comme prefab…
      </button>
    </div>
  );
}

export function RightPanel() {
  // un élément choisi sur la carte : ses propriétés remontent en vue si le panneau défile
  const props = useRef<HTMLDivElement>(null);
  const selKey = useEditor((s) => s.selection.map((x) => x.id).join(','));
  useEffect(() => {
    if (selKey) props.current?.scrollIntoView?.({ block: 'nearest' });
  }, [selKey]);
  return (
    <aside className="sidepanel right" aria-label="Calques et propriétés">
      <LevelsPanel />
      <Layers />
      <div className="panel-section grow" style={{ padding: 0 }} ref={props}>
        <Properties />
        <SaveAsPrefab />
      </div>
      <Readiness />
    </aside>
  );
}
