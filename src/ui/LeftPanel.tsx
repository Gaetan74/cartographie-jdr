import { useMemo, useRef, useState } from 'react';
import { BUILTIN_ASSETS, CATEGORY_LABELS, SCATTER_SETS, TERRAIN_TEXTURES } from '../assets/builtin';
import { DECOR_THEMES } from '../assets/decors';
import { LABEL_STYLE_NAMES } from '../render/labelDecor';
import { BORDER_COLORS } from '../render/pathDecor';
import type { LabelStyle, PathKind } from '../model/types';
import { deleteUserAsset } from '../io/db';
import { importImages } from '../io/actions';
import type { AssetCategory } from '../model/types';
import { terrainTile } from '../render/terrainTextures';
import { forgetAssetTexture } from '../render/assetTextures';
import { currentLevel, useEditor } from '../state/store';
import { ROOF_SHAPES, ROOF_STYLES } from '../model/roofs';
import { secretsSummary, TRAP_KINDS, trapKind } from '../model/traps';
import { getAsset } from '../state/assets';
import { roofAllBuildings, uncoveredBuildings } from '../tools/tools';
import { Icon } from './icons';
import { PrefabPanel } from './PrefabPanel';
import { NotesPanel } from './NotesPanel';

function Slider(props: { label: string; value: number; min: number; max: number; step: number; format?: (v: number) => string; onChange: (v: number) => void }) {
  return (
    <label className="field">
      <span>{props.label}</span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <input type="range" min={props.min} max={props.max} step={props.step} value={props.value} onChange={(e) => props.onChange(Number(e.target.value))} />
        <span className="kbd" style={{ width: 38, textAlign: 'right' }}>
          {props.format ? props.format(props.value) : props.value}
        </span>
      </span>
    </label>
  );
}

const tileUrls = new Map<string, string>();
function tileUrl(id: string) {
  let u = tileUrls.get(id);
  if (!u) {
    u = terrainTile(id).toDataURL('image/png');
    tileUrls.set(id, u);
  }
  return u;
}

function TerrainOptions() {
  const brush = useEditor((s) => s.brush);
  const base = useEditor((s) => s.doc.levels[s.levelIndex].terrain.baseTextureId);
  const hex = useEditor((s) => s.doc.grid.type === 'hex');
  const setBrush = (b: Partial<typeof brush>) => useEditor.getState().set({ brush: { ...brush, ...b } });
  return (
    <div className="panel-section">
      <div className="panel-title">Pinceau de terrain</div>
      <div className="swatches" role="group" aria-label="Texture">
        {TERRAIN_TEXTURES.map((t) => (
          <button
            key={t.id}
            className="swatch"
            aria-pressed={!brush.erase && brush.textureId === t.id}
            style={{ backgroundImage: `url(${tileUrl(t.id)})` }}
            onClick={() => setBrush({ textureId: t.id, erase: false })}
            title={t.name}
          >
            <span>{t.name}</span>
          </button>
        ))}
      </div>
      <label className="field">
        <span>Gomme</span>
        <input type="checkbox" checked={brush.erase} onChange={(e) => setBrush({ erase: e.target.checked })} />
      </label>
      {hex && (
        <label className="field" title="Chaque coup de pinceau remplit des hexagones entiers">
          <span>Par hexagone</span>
          <input type="checkbox" aria-label="Peindre par hexagone" checked={brush.perHex !== false} onChange={(e) => setBrush({ perHex: e.target.checked })} />
        </label>
      )}
      <Slider label="Taille" min={0.25} max={6} step={0.25} value={brush.radius} format={(v) => `${v}`} onChange={(radius) => setBrush({ radius })} />
      <Slider label="Force" min={0.05} max={1} step={0.05} value={brush.strength} format={(v) => `${Math.round(v * 100)} %`} onChange={(strength) => setBrush({ strength })} />
      <Slider label="Douceur" min={0} max={1} step={0.05} value={brush.softness} format={(v) => `${Math.round(v * 100)} %`} onChange={(softness) => setBrush({ softness })} />
      <label className="field">
        <span>Fond de carte</span>
        <select
          value={base}
          onChange={(e) =>
            useEditor.getState().edit((lv) => {
              lv.terrain.baseTextureId = e.target.value;
            })
          }
        >
          {TERRAIN_TEXTURES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function WallOptions() {
  const style = useEditor((s) => s.wallStyle);
  const thickness = useEditor((s) => s.wallThickness);
  const set = useEditor.getState().set;
  return (
    <div className="panel-section">
      <div className="panel-title">Murs</div>
      <div className="segmented" role="group" aria-label="Style de mur">
        {(
          [
            ['stone', 'Pierre'],
            ['wood', 'Bois'],
            ['cave', 'Grotte'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} aria-pressed={style === id} onClick={() => set({ wallStyle: id })} style={{ flex: 1 }}>
            {label}
          </button>
        ))}
      </div>
      <Slider label="Épaisseur" min={0.1} max={0.6} step={0.05} value={thickness} format={(v) => `${v.toFixed(2)}`} onChange={(wallThickness) => set({ wallThickness })} />
      <p className="hint">Glisse d'un coin à l'autre pour une pièce fermée. Les murs qui se touchent se raccordent tout seuls.</p>
    </div>
  );
}

function CliffOptions() {
  const style = useEditor((s) => s.cliffStyle);
  const height = useEditor((s) => s.cliffHeight);
  const set = useEditor.getState().set;
  return (
    <div className="panel-section">
      <div className="panel-title">Falaises et relief</div>
      <div className="segmented" role="group" aria-label="Style de falaise">
        {(
          [
            ['earth', 'Terre'],
            ['rock', 'Roche'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} aria-pressed={style === id} onClick={() => set({ cliffStyle: id })} style={{ flex: 1 }}>
            {label}
          </button>
        ))}
      </div>
      <Slider label="Hauteur" min={0.2} max={2} step={0.1} value={height} format={(v) => `${v.toFixed(1)}`} onChange={(cliffHeight) => set({ cliffHeight })} />
      <p className="hint">Glisse pour tracer le bord du haut. La paroi tombe à droite du sens de tracé ; inverse-la avec F une fois la falaise sélectionnée. Reviens au point de départ pour fermer la boucle : un plateau (F en fait un trou).</p>
    </div>
  );
}

function RoofOptions() {
  const style = useEditor((s) => s.roofStyle);
  const shape = useEditor((s) => s.roofShape);
  const showRoofs = useEditor((s) => s.showRoofs);
  const uncovered = useEditor((s) => uncoveredBuildings(currentLevel(s)).length);
  const set = useEditor.getState().set;
  return (
    <div className="panel-section">
      <div className="panel-title">Toits</div>
      <div className="segmented" role="group" aria-label="Couverture du toit" style={{ flexWrap: 'wrap' }}>
        {ROOF_STYLES.map(({ id, name }) => (
          <button key={id} aria-pressed={style === id} onClick={() => set({ roofStyle: id })} style={{ flex: '1 1 45%' }}>
            {name}
          </button>
        ))}
      </div>
      <div className="segmented" role="group" aria-label="Forme du toit" style={{ marginTop: 6 }}>
        {ROOF_SHAPES.map(({ id, name }) => (
          <button key={id} aria-pressed={shape === id} onClick={() => set({ roofShape: id })} style={{ flex: 1 }}>
            {name}
          </button>
        ))}
      </div>
      <label className="field">
        <span>Afficher les toits</span>
        <input type="checkbox" checked={showRoofs} onChange={(e) => set({ showRoofs: e.target.checked, selection: [] })} />
      </label>
      <button
        style={{ marginTop: 8, width: '100%' }}
        disabled={!uncovered}
        onClick={() => {
          const n = roofAllBuildings();
          set({ status: n ? `${n} bâtiment(s) couvert(s).` : 'Tous les bâtiments ont déjà un toit.' });
        }}
      >
        Couvrir tous les bâtiments{uncovered ? ` (${uncovered})` : ''}
      </button>
      <p className="hint">Clique dans un bâtiment fermé : le toit épouse ses murs, avec un petit débord. Ou glisse pour un toit rectangulaire. Dans Foundry, chaque toit s'efface quand un personnage entre.</p>
    </div>
  );
}

const PATH_NAMES: [PathKind, string][] = [
  ['river', 'Rivière'],
  ['royal', 'Route royale'],
  ['road', 'Route'],
  ['trail', 'Chemin'],
  ['searoute', 'Route maritime'],
  ['border', 'Frontière'],
];

const PATH_HINTS: Record<PathKind, string> = {
  river: 'Trace depuis la source : la rivière s\'élargit en descendant. Finis-la dans un lac ou la mer peints au pinceau « Eau ».',
  royal: 'Grande route pavée bordée d\'encre, avec ses bornes. Un pont se pose tout seul là où elle croise une rivière.',
  road: 'Route de terre avec ses ornières. Un pont se pose tout seul là où elle croise une rivière.',
  trail: 'Chemin ou sentier en pointillés, comme sur les cartes anciennes. Il franchit les rivières sur une passerelle de bois.',
  searoute: 'Route de navigation en tirets sur la mer ; les chevrons indiquent le sens du tracé.',
  border: 'Frontière entre deux royaumes : liseré coloré et trait en tirets-points.',
};

function PathOptions() {
  const kind = useEditor((s) => s.pathKind);
  const widths = useEditor((s) => s.pathWidth);
  const borderColor = useEditor((s) => s.borderColor);
  const set = useEditor.getState().set;
  const thin = kind === 'trail' || kind === 'searoute';
  const max = thin ? 0.4 : 4;
  const min = thin ? 0.03 : 0.15;
  return (
    <div className="panel-section">
      <div className="panel-title">Rivières, routes et frontières</div>
      <div className="segmented" role="group" aria-label="Type de tracé" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr' }}>
        {PATH_NAMES.map(([id, label]) => (
          <button key={id} aria-pressed={kind === id} onClick={() => set({ pathKind: id })}>
            {label}
          </button>
        ))}
      </div>
      <Slider
        label={kind === 'river' ? 'Largeur à l\'embouchure' : 'Largeur'}
        min={min}
        max={max}
        step={thin ? 0.01 : 0.05}
        value={widths[kind]}
        format={(v) => v.toFixed(2)}
        onChange={(v) => set({ pathWidth: { ...widths, [kind]: v } })}
      />
      {kind === 'border' && <BorderColors value={borderColor} onChange={(borderColor) => set({ borderColor })} />}
      <p className="hint">{PATH_HINTS[kind]}</p>
    </div>
  );
}

export function BorderColors({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }} role="group" aria-label="Couleur de la frontière">
      {BORDER_COLORS.map(([c, name]) => (
        <button
          key={c}
          title={name}
          aria-label={name}
          aria-pressed={value === c}
          onClick={() => onChange(c)}
          style={{ width: 26, height: 26, padding: 0, borderRadius: 13, background: c, outline: value === c ? '2px solid var(--accent, #e0a458)' : 'none', outlineOffset: 2 }}
        />
      ))}
    </div>
  );
}

function ScatterOptions() {
  const sc = useEditor((s) => s.scatter);
  const setSc = (p: Partial<typeof sc>) => useEditor.getState().set({ scatter: { ...sc, ...p } });
  const thumb = (id: string) => BUILTIN_ASSETS.find((a) => a.id === id)?.url;
  const hex = useEditor((s) => s.doc.grid.type === 'hex');
  return (
    <div className="panel-section">
      <div className="panel-title">Semis</div>
      <div className="swatches" role="group" aria-label="Que semer ?">
        {SCATTER_SETS.map((set) => (
          <button
            key={set.id}
            className="swatch"
            aria-pressed={!sc.erase && sc.setId === set.id}
            onClick={() => setSc({ setId: set.id, erase: false })}
            title={set.name}
            style={{ background: '#e9dfc6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <img src={thumb(set.assets[0])} alt="" style={{ width: '70%', height: '70%', objectFit: 'contain', pointerEvents: 'none' }} />
            <span>{set.name}</span>
          </button>
        ))}
      </div>
      <label className="field">
        <span>Gomme</span>
        <input type="checkbox" checked={sc.erase} onChange={(e) => setSc({ erase: e.target.checked })} />
      </label>
      {hex && (
        <label className="field" title="Un symbole, ou un bosquet, au centre de chaque hexagone">
          <span>Un par hexagone</span>
          <input type="checkbox" aria-label="Semer par hexagone" checked={sc.perHex !== false} onChange={(e) => setSc({ perHex: e.target.checked })} />
        </label>
      )}
      <Slider label="Taille du pinceau" min={0.5} max={8} step={0.5} value={sc.radius} format={(v) => `${v}`} onChange={(radius) => setSc({ radius })} />
      <Slider label="Densité" min={0.2} max={1.6} step={0.1} value={sc.density} format={(v) => `${Math.round(v * 100)} %`} onChange={(density) => setSc({ density })} />
      <Slider label="Taille des objets" min={0.5} max={2} step={0.1} value={sc.scale} format={(v) => `×${v.toFixed(1)}`} onChange={(scale) => setSc({ scale })} />
      <p className="hint">Chaque coup de pinceau sème des objets variés (taille, sens). Les montagnes se rangent toutes seules : celles du bas passent devant.</p>
    </div>
  );
}

function LabelOptions() {
  const style = useEditor((s) => s.labelStyle);
  const size = useEditor((s) => s.labelSize);
  const set = useEditor.getState().set;
  return (
    <div className="panel-section">
      <div className="panel-title">Textes</div>
      <div className="segmented" role="group" aria-label="Style de texte" style={{ flexDirection: 'column' }}>
        {(Object.keys(LABEL_STYLE_NAMES) as LabelStyle[]).map((id) => (
          <button key={id} aria-pressed={style === id} onClick={() => set({ labelStyle: id })}>
            {LABEL_STYLE_NAMES[id]}
          </button>
        ))}
      </div>
      <Slider label="Taille" min={0.2} max={4} step={0.1} value={size} format={(v) => v.toFixed(1)} onChange={(labelSize) => set({ labelSize })} />
      <p className="hint">Clique sur la carte pour poser un texte. Tu peux ensuite le tourner et le courber le long d'une côte ou d'une rivière.</p>
    </div>
  );
}

function TrapOptions() {
  const kind = useEditor((s) => s.trapKind);
  const lv = useEditor((s) => s.doc.levels[s.levelIndex]);
  const selection = useEditor((s) => s.selection);
  const set = useEditor.getState().set;
  const sum = secretsSummary(lv);
  const hidden = lv.objects.filter((o) => o.hidden);
  const select = useEditor.getState().select;
  return (
    <div className="panel-section">
      <div className="panel-title">Piège à poser</div>
      <div className="segmented" role="group" aria-label="Type de piège" style={{ flexWrap: 'wrap' }}>
        {TRAP_KINDS.map((k) => (
          <button key={k.id} aria-pressed={kind === k.id} onClick={() => set({ trapKind: k.id })} style={{ flex: '1 1 30%' }}>
            {k.label}
          </button>
        ))}
      </div>
      <p className="hint">
        Clique sur une case pour y poser le piège, ou glisse pour couvrir une zone. Les joueurs ne le voient pas tant que tu ne coches pas
        « Découvert ».
      </p>
      <div className="panel-title" style={{ marginTop: 10 }}>Secrets de ce niveau</div>
      <p className="hint" style={{ marginTop: 0 }}>
        {sum.traps} piège{sum.traps > 1 ? 's' : ''} · {sum.secretDoors} porte{sum.secretDoors > 1 ? 's' : ''} secrète{sum.secretDoors > 1 ? 's' : ''} ·{' '}
        {sum.hiddenObjects} objet{sum.hiddenObjects > 1 ? 's' : ''} caché{sum.hiddenObjects > 1 ? 's' : ''}
      </p>
      {(lv.traps.length > 0 || hidden.length > 0) && (
        <ul className="secret-list" aria-label="Pièges et objets cachés">
          {lv.traps.map((t) => (
            <li key={t.id}>
              <button
                aria-pressed={selection.some((s) => s.kind === 'trap' && s.id === t.id)}
                onClick={() => {
                  set({ tool: 'select' });
                  select([{ kind: 'trap', id: t.id }]);
                }}
              >
                <span className={`secret-dot${t.revealed ? ' revealed' : ''}`} />
                {t.name.trim() || trapKind(t.kind).label}
                {t.revealed ? ' (découvert)' : ''}
              </button>
            </li>
          ))}
          {hidden.map((o) => (
            <li key={o.id}>
              <button
                aria-pressed={selection.some((s) => s.kind === 'object' && s.id === o.id)}
                onClick={() => {
                  set({ tool: 'select' });
                  select([{ kind: 'object', id: o.id }]);
                }}
              >
                <span className="secret-dot hidden-obj" />
                {getAsset(o.assetId)?.name ?? 'Objet'} (caché)
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="hint">
        Objet caché (trésor, levier, passage) : pose l'objet, sélectionne-le, puis coche « Caché aux joueurs ». Porte secrète : outil Portes (D),
        type « Secrète ».
      </p>
    </div>
  );
}

function DoorOptions() {
  const kind = useEditor((s) => s.openingKind);
  const width = useEditor((s) => s.openingWidth);
  const set = useEditor.getState().set;
  return (
    <div className="panel-section">
      <div className="panel-title">Ouverture à poser</div>
      <div className="segmented" role="group" aria-label="Type d'ouverture">
        {(
          [
            ['door', 'Porte'],
            ['secret', 'Secrète'],
            ['window', 'Fenêtre'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} aria-pressed={kind === id} onClick={() => set({ openingKind: id })} style={{ flex: 1 }}>
            {label}
          </button>
        ))}
      </div>
      <label className="field">
        <span>Largeur</span>
        <select value={width} onChange={(e) => set({ openingWidth: Number(e.target.value) })}>
          <option value={0.5}>½ case</option>
          <option value={1}>1 case</option>
          <option value={2}>2 cases</option>
          <option value={3}>3 cases</option>
        </select>
      </label>
      <p className="hint">La porte secrète reste un mur plein pour les joueurs ; seul le MJ la voit.</p>
    </div>
  );
}

const CATEGORIES: (AssetCategory | 'all')[] = ['all', 'region', 'mobilier', 'paysage', 'ponts', 'batiments', 'donjon', 'lumieres', 'perso'];

function Library() {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<AssetCategory | 'all'>('all');
  const [theme, setTheme] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const userAssets = useEditor((s) => s.userAssets);
  const placing = useEditor((s) => s.placingAssetId);
  const fileInput = useRef<HTMLInputElement>(null);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const tag = DECOR_THEMES.find((t) => t.id === theme)?.tag;
    return [...BUILTIN_ASSETS, ...userAssets].filter(
      (a) =>
        (cat === 'all' || a.category === cat) &&
        (!tag || a.tags.includes(tag)) &&
        (!q || a.name.toLowerCase().includes(q) || a.tags.some((t) => t.includes(q))),
    );
  }, [query, cat, theme, userAssets]);

  const choose = (id: string) => useEditor.getState().set({ placingAssetId: id, tool: 'object' });

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const added = await importImages(files);
    if (added.length) {
      setCat('perso');
      setTheme(null);
      choose(added[0].id);
    }
  };

  return (
    <div className="panel-section grow" aria-label="Bibliothèque">
      <div className="panel-title">Bibliothèque</div>
      <label>
        <span className="sr-only" style={{ position: 'absolute', left: -9999 }}>
          Rechercher un asset
        </span>
        <input className="search" type="search" placeholder="table, arbre, pont…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <div className="chips" role="group" aria-label="Catégories">
        {CATEGORIES.map((c) => (
          <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>
            {c === 'all' ? 'Tout' : CATEGORY_LABELS[c]}
          </button>
        ))}
      </div>
      <div className="chips themes" role="group" aria-label="Thèmes">
        {DECOR_THEMES.map((t) => (
          <button
            key={t.id}
            className="chip"
            aria-pressed={theme === t.id}
            data-theme={t.id}
            title={`Tout pour un décor : ${t.label.toLowerCase()}`}
            onClick={() => setTheme(theme === t.id ? null : t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="asset-grid">
        {list.map((a) => (
          <div
            key={a.id}
            className="asset"
            role="button"
            tabIndex={0}
            aria-pressed={placing === a.id}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('application/x-carte-asset', a.id);
              e.dataTransfer.effectAllowed = 'copy';
            }}
            onClick={() => choose(a.id)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && choose(a.id)}
            title={`${a.name} · ${a.footprint.w} × ${a.footprint.h} cases`}
            data-asset={a.id}
          >
            <img src={a.url} alt="" />
            {a.name}
            {!a.builtin && (
              <button
                className="del"
                aria-label={`Retirer ${a.name} de mes assets`}
                onClick={async (e) => {
                  e.stopPropagation();
                  await deleteUserAsset(a.id);
                  forgetAssetTexture(a.id);
                  useEditor.getState().set({ userAssets: useEditor.getState().userAssets.filter((x) => x.id !== a.id) });
                }}
              >
                <Icon name="close" size={12} />
              </button>
            )}
          </div>
        ))}
        {!list.length && <p className="hint" style={{ gridColumn: '1 / -1' }}>Aucun asset ne correspond.</p>}
      </div>
      <div
        className={`dropzone${over ? ' over' : ''}`}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) {
            e.preventDefault();
            setOver(true);
          }
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          onFiles(e.dataTransfer.files);
        }}
      >
        Dépose tes PNG / WebP ici
        <br />
        <div style={{ display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap', marginTop: 8 }}>
          <button className="secondary" onClick={() => fileInput.current?.click()}>
            Importer mes images
          </button>
          <button className="secondary" data-testid="open-ai-asset" title="Décris un objet, l'IA le dessine dans le style de la carte" onClick={() => useEditor.getState().set({ aiAssetOpen: true })}>
            ✨ Créer avec l’IA
          </button>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="image/png,image/webp,image/jpeg,image/svg+xml"
          multiple
          hidden
          data-testid="import-images"
          onChange={(e) => {
            onFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
    </div>
  );
}

export function LeftPanel() {
  const tool = useEditor((s) => s.tool);
  return (
    <aside className="sidepanel" aria-label="Options et bibliothèque">
      {tool === 'terrain' && <TerrainOptions />}
      {tool === 'wall' && <WallOptions />}
      {tool === 'door' && <DoorOptions />}
      {tool === 'cliff' && <CliffOptions />}
      {tool === 'path' && <PathOptions />}
      {tool === 'scatter' && <ScatterOptions />}
      {tool === 'label' && <LabelOptions />}
      {tool === 'roof' && <RoofOptions />}
      {tool === 'trap' && <TrapOptions />}
      {tool === 'prefab' ? <PrefabPanel /> : tool === 'note' ? <NotesPanel /> : <Library />}
    </aside>
  );
}
