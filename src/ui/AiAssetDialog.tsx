import { useEffect, useRef, useState } from 'react';
import { finishGeneratedImage } from '../ai/postprocess';
import { AI_STYLES, assetNameFrom, tagsFrom, type AiStyle } from '../ai/prompt';
import { AI_PROVIDERS, AI_QUALITY_INFO, AiError, loadAiSettings, saveAiSettings, forgetAiKey, type AiQuality, type AiSettings } from '../ai/providers';
import { addGeneratedAsset } from '../io/actions';
import { useEditor } from '../state/store';
import { Dialog } from './Dialogs';

const IDEAS: { text: string; style: AiStyle; w: number; h: number }[] = [
  { text: 'Chariot renversé, roue cassée, caisses éparpillées', style: 'objet', w: 3, h: 2 },
  { text: 'Statue de dragon en pierre moussue sur un socle', style: 'objet', w: 2, h: 2 },
  { text: 'Étal de marchand d’épices avec auvent rayé', style: 'objet', w: 2, h: 1 },
  { text: 'Cercle rituel gravé au sol, bougies', style: 'texture', w: 3, h: 3 },
  { text: 'Tour de mage en ruine', style: 'symbole', w: 1, h: 1 },
];

interface Variant {
  url: string;
  blob: Blob;
  removedBackground: boolean;
}

function Settings({ value, onChange }: { value: AiSettings; onChange: (s: AiSettings) => void }) {
  const p = AI_PROVIDERS[value.provider];
  const [show, setShow] = useState(false);
  return (
    <div className="ai-settings" data-testid="ai-settings">
      <label className="field">
        <span>Service</span>
        <select value={value.provider} onChange={(e) => onChange({ ...value, provider: e.target.value as AiSettings['provider'] })}>
          {Object.values(AI_PROVIDERS).map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Clé d’API</span>
        <span style={{ display: 'flex', gap: 6 }}>
          <input
            type={show ? 'text' : 'password'}
            autoComplete="off"
            spellCheck={false}
            placeholder={p.keyHint}
            value={value.apiKey}
            style={{ width: 220 }}
            aria-label="Clé d’API"
            onChange={(e) => onChange({ ...value, apiKey: e.target.value.trim() })}
          />
          <button type="button" className="secondary" onClick={() => setShow(!show)}>
            {show ? 'Masquer' : 'Voir'}
          </button>
        </span>
      </label>
      <p className="hint" style={{ margin: 0 }}>
        Crée une clé sur{' '}
        <a href={p.keyUrl} target="_blank" rel="noreferrer">
          {p.keyUrl.replace('https://', '')}
        </a>{' '}
        (compte avec un peu de crédit). Elle reste dans ce navigateur et n’est envoyée qu’à ce service, jamais dans tes fichiers .carte.
      </p>
      <label className="field">
        <span>Garder la clé après fermeture</span>
        <input type="checkbox" checked={value.rememberKey} onChange={(e) => onChange({ ...value, rememberKey: e.target.checked })} />
      </label>
      <label className="field">
        <span>Modèle</span>
        <input type="text" list="ai-models" value={value.model} style={{ width: 220 }} onChange={(e) => onChange({ ...value, model: e.target.value.trim() })} />
        <datalist id="ai-models">
          {p.models.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
      </label>
      <label className="field">
        <span>Adresse de l’API</span>
        <input type="text" value={value.baseUrl} style={{ width: 260 }} onChange={(e) => onChange({ ...value, baseUrl: e.target.value.trim() })} />
      </label>
      {value.apiKey && (
        <button
          type="button"
          className="secondary"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => {
            forgetAiKey();
            onChange({ ...value, apiKey: '' });
          }}
        >
          Oublier la clé
        </button>
      )}
    </div>
  );
}

export function AiAssetDialog({ onClose }: { onClose: () => void }) {
  const [settings, setSettings] = useState<AiSettings>(() => loadAiSettings());
  const [showSettings, setShowSettings] = useState(() => !loadAiSettings().apiKey);
  const [description, setDescription] = useState('');
  const [style, setStyle] = useState<AiStyle>('objet');
  const [w, setW] = useState(2);
  const [h, setH] = useState(2);
  const [count, setCount] = useState(2);
  const [quality, setQuality] = useState<AiQuality>('medium');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [variants, setVariants] = useState<Variant[]>([]);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const abort = useRef<AbortController | null>(null);

  // libère les aperçus à la fermeture
  const urls = useRef<string[]>([]);
  useEffect(() => () => {
    abort.current?.abort();
    urls.current.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const updateSettings = (s: AiSettings) => {
    setSettings(s);
    saveAiSettings(s);
  };

  const footprint = { w: clampCells(w), h: clampCells(h) };

  const generate = async () => {
    if (!description.trim()) {
      setError('Décris l’objet à dessiner.');
      return;
    }
    if (!settings.apiKey) {
      setShowSettings(true);
      setError('Ajoute d’abord ta clé d’API.');
      return;
    }
    setError('');
    setNote('');
    setBusy(true);
    abort.current = new AbortController();
    try {
      const provider = AI_PROVIDERS[settings.provider];
      const res = await provider.generate({ description, style, footprint, count, quality }, settings, abort.current.signal);
      const out: Variant[] = [];
      for (const img of res.images) {
        const f = await finishGeneratedImage(img, footprint, style === 'texture');
        if (f.empty) continue;
        const url = URL.createObjectURL(f.blob);
        urls.current.push(url);
        out.push({ url, blob: f.blob, removedBackground: f.removedBackground });
      }
      if (!out.length) throw new AiError('Les images reçues étaient vides. Réessaie ou reformule.');
      setVariants(out);
      setShowSettings(false);
      setPicked(new Set([0]));
      if (res.plainBackground || out.some((v) => v.removedBackground))
        setNote('Ce modèle a rendu un fond uni : l’appli l’a détouré. Vérifie les bords, ou choisis un modèle « gpt-image-2.5 » dans Réglages.');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError(e instanceof AiError ? e.message : `Erreur inattendue : ${(e as Error).message}`);
    } finally {
      setBusy(false);
      abort.current = null;
    }
  };

  const add = async () => {
    const chosen = variants.filter((_, i) => picked.has(i));
    if (!chosen.length) return;
    const name = assetNameFrom(description);
    const tags = tagsFrom(description);
    const defs = [];
    for (let i = 0; i < chosen.length; i++) {
      defs.push(
        await addGeneratedAsset({
          blob: chosen[i].blob,
          name: chosen.length > 1 ? `${name} ${i + 1}` : name,
          tags,
          footprint,
          description: description.trim(),
          model: settings.model,
        }),
      );
    }
    useEditor.getState().set({
      placingAssetId: defs[0].id,
      tool: 'object',
      status: `${defs.length} objet(s) ajouté(s) à « Mes assets » (catégorie Perso). Clique sur la carte pour poser « ${defs[0].name} ».`,
    });
    onClose();
  };

  const q = AI_QUALITY_INFO[quality];

  return (
    <Dialog title="Créer un objet avec l’IA" onClose={onClose}>
      <form
        className="ai-dialog"
        onSubmit={(e) => {
          e.preventDefault();
          generate();
        }}
      >
        <label className="ai-desc">
          <span>Décris l’objet</span>
          <textarea
            className="input"
            autoFocus
            maxLength={600}
            placeholder="Ex. chariot renversé, roue cassée, caisses éparpillées"
            value={description}
            data-testid="ai-description"
            onChange={(e) => setDescription(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) generate();
            }}
          />
        </label>
        <div className="chips" aria-label="Idées">
          {IDEAS.map((i) => (
            <button
              type="button"
              key={i.text}
              className="chip"
              onClick={() => {
                setDescription(i.text);
                setStyle(i.style);
                setW(i.w);
                setH(i.h);
              }}
            >
              {i.text.split(',')[0]}
            </button>
          ))}
        </div>
        <label className="field">
          <span>Style</span>
          <select value={style} onChange={(e) => setStyle(e.target.value as AiStyle)} title={AI_STYLES[style].hint}>
            {(Object.keys(AI_STYLES) as AiStyle[]).map((k) => (
              <option key={k} value={k}>
                {AI_STYLES[k].label}
              </option>
            ))}
          </select>
        </label>
        <div className="field">
          <span>Taille sur la carte</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input type="number" aria-label="Largeur en cases" min={0.5} max={8} step={0.5} value={w} onChange={(e) => setW(+e.target.value)} />×
            <input type="number" aria-label="Hauteur en cases" min={0.5} max={8} step={0.5} value={h} onChange={(e) => setH(+e.target.value)} />
            cases
          </span>
        </div>
        <label className="field">
          <span>Variantes à proposer</span>
          <select value={count} onChange={(e) => setCount(+e.target.value)}>
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Qualité</span>
          <select value={quality} onChange={(e) => setQuality(e.target.value as AiQuality)}>
            {(Object.keys(AI_QUALITY_INFO) as AiQuality[]).map((k) => (
              <option key={k} value={k}>
                {AI_QUALITY_INFO[k].label} ({AI_QUALITY_INFO[k].approxUsd} / image)
              </option>
            ))}
          </select>
        </label>
        <p className="hint" style={{ margin: 0 }}>
          Coût estimé : {count} × {q.approxUsd}, facturé par ton compte {AI_PROVIDERS[settings.provider].label.split(' ')[0]} (ordre de grandeur ; le prix exact dépend du modèle).
        </p>

        <details open={showSettings} onToggle={(e) => setShowSettings((e.target as HTMLDetailsElement).open)}>
          <summary>
            Réglages du service {settings.apiKey ? '· clé enregistrée' : '· aucune clé'}
          </summary>
          <Settings value={settings} onChange={updateSettings} />
        </details>

        {error && (
          <div className="callout error" role="alert">
            {error}
          </div>
        )}

        {busy && (
          <div className="callout" role="status">
            Dessin en cours… (souvent 20 à 60 secondes)
          </div>
        )}

        {!!variants.length && !busy && (
          <>
            <div className="ai-variants" role="group" aria-label="Variantes générées">
              {variants.map((v, i) => (
                <button
                  type="button"
                  key={v.url}
                  className="ai-variant"
                  aria-pressed={picked.has(i)}
                  aria-label={`Variante ${i + 1}`}
                  data-testid="ai-variant"
                  style={{ aspectRatio: `${footprint.w} / ${footprint.h}` }}
                  onClick={() => {
                    const s = new Set(picked);
                    if (s.has(i)) s.delete(i);
                    else s.add(i);
                    setPicked(s);
                  }}
                >
                  <img src={v.url} alt="" />
                </button>
              ))}
            </div>
            {note && <p className="hint" style={{ margin: 0 }}>{note}</p>}
            <p className="hint" style={{ margin: 0 }}>Clique les variantes à garder. Elles iront dans « Mes assets », à {footprint.w} × {footprint.h} cases.</p>
          </>
        )}

        <div className="dialog-actions">
          {busy ? (
            <button type="button" className="secondary" onClick={() => abort.current?.abort()}>
              Arrêter
            </button>
          ) : (
            <button type="button" className="secondary" onClick={onClose}>
              Fermer
            </button>
          )}
          <button type="submit" className={variants.length ? 'secondary' : 'primary'} disabled={busy}>
            {variants.length ? 'Regénérer' : 'Générer'}
          </button>
          {!!variants.length && (
            <button type="button" className="primary" disabled={busy || !picked.size} onClick={add} data-testid="ai-add">
              Ajouter {picked.size > 1 ? `les ${picked.size}` : ''} à mes assets
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}

function clampCells(n: number) {
  if (!Number.isFinite(n)) return 1;
  return Math.min(8, Math.max(0.5, Math.round(n * 2) / 2));
}
