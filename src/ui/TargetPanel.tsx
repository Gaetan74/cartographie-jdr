import { useEffect, useRef, useState } from 'react';
import { exportLevelImage } from '../io/exportImage';
import { ERYNDRAL_MAX_CELLS, TARGET_CHOICES, clampArea, cropDoc, defaultCropArea, fitsTarget, targetOf, type CellArea } from '../model/target';
import type { MapTarget } from '../model/types';
import { currentLevel, useEditor } from '../state/store';
import { editorRef } from './MapView';

const PREVIEW = 236;

/**
 * Table virtuelle visée par la carte. Eryndral borne la carte à 60 × 60
 * cases ; une carte plus grande se recadre sur la zone choisie.
 */
export function TargetPanel() {
  const doc = useEditor((s) => s.doc);
  const target = targetOf(doc);
  const [area, setArea] = useState<CellArea | null>(null);

  const choose = (t: MapTarget) => {
    if (t === 'eryndral' && !fitsTarget(doc, 'eryndral')) {
      setArea(defaultCropArea(doc));
      return;
    }
    setArea(null);
    if (t === target && doc.target) return;
    useEditor.getState().editDoc((d) => void (d.target = t));
    useEditor.getState().set({ status: t === 'eryndral' ? `Carte pour Eryndral : ${ERYNDRAL_MAX_CELLS} × ${ERYNDRAL_MAX_CELLS} cases au plus.` : 'Carte pour Foundry, Roll20 et les autres tables virtuelles.' });
  };

  const crop = () => {
    if (!area) return;
    const a = clampArea(doc, area);
    useEditor.getState().editDoc((d) => {
      cropDoc(d, a);
      d.target = 'eryndral';
    });
    useEditor.getState().set({ selection: [], status: `Carte recadrée sur ${a.width} × ${a.height} cases (à partir de la case ${a.x + 1}, ${a.y + 1}) et réservée à Eryndral. Ctrl+Z pour revenir.` });
    setArea(null);
    requestAnimationFrame(() => editorRef.current?.fit());
  };

  return (
    <div className="panel-section" data-testid="target-panel">
      <div className="panel-title">Table virtuelle</div>
      <div className="segmented" role="group" aria-label="Table virtuelle visée">
        {TARGET_CHOICES.map((t) => (
          <button key={t.id} aria-pressed={area ? t.id === 'eryndral' : target === t.id} style={{ flex: 1 }} onClick={() => choose(t.id)}>
            {t.id === 'other' ? 'Autre' : t.name}
          </button>
        ))}
      </div>
      {!area && (
        <p className="hint">
          Carte de {doc.width} × {doc.height} cases.{' '}
          {target === 'eryndral'
            ? `Eryndral : ${ERYNDRAL_MAX_CELLS} × ${ERYNDRAL_MAX_CELLS} cases au plus, tous les exports compris (Foundry et Universal VTT aussi).`
            : 'Foundry, Roll20 et autres : jusqu’à 200 × 200 cases.'}
        </p>
      )}
      {area && <CropPicker area={area} onChange={setArea} onCancel={() => setArea(null)} onConfirm={crop} />}
    </div>
  );
}

function CropPicker({ area, onChange, onCancel, onConfirm }: { area: CellArea; onChange: (a: CellArea) => void; onCancel: () => void; onConfirm: () => void }) {
  const doc = useEditor((s) => s.doc);
  const level = useEditor(currentLevel);
  const hex = doc.grid.type === 'hex';
  const scale = PREVIEW / Math.max(doc.width, doc.height);
  const w = Math.round(doc.width * scale);
  const h = Math.round(doc.height * scale);
  const [thumb, setThumb] = useState<string | null>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  // aperçu de toute la carte, petit et sans ambiance
  useEffect(() => {
    const renderer = editorRef.current?.app.renderer;
    if (!renderer) return;
    let url: string | null = null;
    let alive = true;
    const ppc = Math.max(2, Math.ceil(scale * 2));
    exportLevelImage(renderer, doc, level, { ppc, format: 'png', quality: 1, grid: false, mode: 'gm', ambiance: false, roofs: true })
      .then((b) => {
        if (!alive) return;
        url = URL.createObjectURL(b);
        setThumb(url);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
    // une seule fois à l'ouverture : la carte ne change pas pendant le choix
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (patch: Partial<CellArea>) => onChange(clampArea(doc, { ...area, ...patch }));
  const cellAt = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * doc.width, y: ((e.clientY - r.top) / r.height) * doc.height };
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <p className="hint" style={{ margin: 0 }}>
        Cette carte fait {doc.width} × {doc.height} cases ; Eryndral en prend {ERYNDRAL_MAX_CELLS} × {ERYNDRAL_MAX_CELLS} au plus.{' '}
        {hex ? 'Choisis la taille à garder (en hexagones, on garde le coin haut-gauche).' : 'Fais glisser le cadre sur la partie à garder.'} Le reste de la carte est retiré (Ctrl+Z pour revenir).
      </p>
      <svg
        className="crop-preview"
        data-testid="crop-preview"
        width={w}
        height={h}
        viewBox={`0 0 ${doc.width} ${doc.height}`}
        onPointerDown={(e) => {
          if (hex) return;
          const p = cellAt(e);
          e.currentTarget.setPointerCapture(e.pointerId);
          const inside = p.x >= area.x && p.y >= area.y && p.x <= area.x + area.width && p.y <= area.y + area.height;
          drag.current = inside ? { dx: p.x - area.x, dy: p.y - area.y } : { dx: area.width / 2, dy: area.height / 2 };
          set({ x: p.x - drag.current.dx, y: p.y - drag.current.dy });
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const p = cellAt(e);
          set({ x: p.x - drag.current.dx, y: p.y - drag.current.dy });
        }}
        onPointerUp={() => (drag.current = null)}
      >
        {thumb ? <image href={thumb} x={0} y={0} width={doc.width} height={doc.height} preserveAspectRatio="none" /> : <rect width={doc.width} height={doc.height} fill="#2a2d33" />}
        <path
          d={`M0 0H${doc.width}V${doc.height}H0Z M${area.x} ${area.y}V${area.y + area.height}H${area.x + area.width}V${area.y}Z`}
          fill="rgba(10,12,16,0.62)"
          fillRule="evenodd"
        />
        <rect x={area.x} y={area.y} width={area.width} height={area.height} fill="none" stroke="#f2c14e" strokeWidth={Math.max(0.4, 1.6 / scale)} />
      </svg>
      {!hex && (
        <label className="field">
          <span>Coin haut-gauche (case)</span>
          <span style={{ display: 'flex', gap: 4 }}>
            <input type="number" aria-label="Colonne de départ" style={{ width: 56 }} min={1} max={doc.width - area.width + 1} value={area.x + 1} onChange={(e) => set({ x: Number(e.target.value) - 1 })} />
            <input type="number" aria-label="Ligne de départ" style={{ width: 56 }} min={1} max={doc.height - area.height + 1} value={area.y + 1} onChange={(e) => set({ y: Number(e.target.value) - 1 })} />
          </span>
        </label>
      )}
      <label className="field">
        <span>Taille gardée (cases)</span>
        <span style={{ display: 'flex', gap: 4 }}>
          <input type="number" aria-label="Largeur gardée" style={{ width: 56 }} min={4} max={Math.min(ERYNDRAL_MAX_CELLS, doc.width)} value={area.width} onChange={(e) => set({ width: Number(e.target.value) })} />
          <input type="number" aria-label="Hauteur gardée" style={{ width: 56 }} min={4} max={Math.min(ERYNDRAL_MAX_CELLS, doc.height)} value={area.height} onChange={(e) => set({ height: Number(e.target.value) })} />
        </span>
      </label>
      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
        <button className="secondary" onClick={onCancel}>
          Annuler
        </button>
        <button className="primary" onClick={onConfirm}>
          Recadrer pour Eryndral
        </button>
      </div>
    </div>
  );
}
