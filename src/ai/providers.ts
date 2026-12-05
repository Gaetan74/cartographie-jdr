/**
 * Fournisseurs de génération d'images. L'appli n'a pas de serveur : le
 * navigateur appelle directement le service avec la clé de l'utilisateur.
 * Un fournisseur = une fonction qui rend des images (Blob) à partir d'une
 * demande ; en ajouter un autre ne touche pas au reste.
 */
import { buildPrompt, pickImageSize, type AiStyle } from './prompt';

export type AiQuality = 'low' | 'medium' | 'high';

export interface AiRequest {
  description: string;
  style: AiStyle;
  footprint: { w: number; h: number };
  count: number;
  quality: AiQuality;
}

export interface AiSettings {
  provider: AiProviderId;
  apiKey: string;
  model: string;
  /** Adresse de l'API (service compatible OpenAI possible) */
  baseUrl: string;
  /** Garder la clé dans ce navigateur après fermeture de l'onglet */
  rememberKey: boolean;
}

export interface AiResult {
  images: Blob[];
  prompt: string;
  /** true si le modèle a refusé la transparence et qu'on est passé au fond blanc */
  plainBackground: boolean;
}

export interface AiProvider {
  id: AiProviderId;
  label: string;
  keyHint: string;
  keyUrl: string;
  defaultModel: string;
  defaultBaseUrl: string;
  models: string[];
  generate(req: AiRequest, settings: AiSettings, signal?: AbortSignal): Promise<AiResult>;
}

export type AiProviderId = 'openai';

/** Erreur lisible pour l'utilisateur */
export class AiError extends Error {}

function b64ToBlob(b64: string, type = 'image/png'): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

/** Traduit une réponse d'erreur de l'API en message clair */
export function explainOpenAiError(status: number, body: { error?: { message?: string; code?: string | null; type?: string } } | null): string {
  const msg = body?.error?.message ?? '';
  const code = `${body?.error?.code ?? ''} ${body?.error?.type ?? ''}`;
  if (status === 401) return 'Clé refusée par OpenAI : vérifie qu’elle est complète (elle commence par « sk- ») et toujours active.';
  if (status === 403) return `Accès refusé : ce compte n’a pas le droit d’utiliser ce modèle (il faut parfois vérifier l’organisation sur platform.openai.com). ${msg}`.trim();
  if (status === 429) {
    if (/quota|billing|credit|insufficient/i.test(msg + code)) return 'Crédit épuisé : ajoute du crédit sur platform.openai.com (Billing) puis réessaie.';
    return 'Trop de demandes d’un coup : attends une minute puis réessaie.';
  }
  if (status === 404 || /model.*(not found|does not exist)|unknown model/i.test(msg)) return `Modèle inconnu pour ce compte. Choisis-en un autre dans « Réglages ». (${msg})`;
  if (/moderation|safety|content_policy|rejected/i.test(msg + code)) return 'Description refusée par le filtre du service. Reformule-la (ex. sans violence explicite).';
  if (status >= 500) return 'Le service d’images ne répond pas correctement pour l’instant. Réessaie dans un moment.';
  return msg ? `Le service a refusé la demande : ${msg}` : `Le service a refusé la demande (erreur ${status}).`;
}

async function postJson(url: string, key: string, body: unknown, signal?: AbortSignal) {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new AiError('Impossible de joindre le service d’images. Vérifie ta connexion, un éventuel bloqueur de publicités, ou l’adresse de l’API dans « Réglages ».');
  }
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* réponse vide */
  }
  return { ok: res.ok, status: res.status, json };
}

export const openAiProvider: AiProvider = {
  id: 'openai',
  label: 'OpenAI (GPT Image)',
  keyHint: 'sk-…',
  keyUrl: 'https://platform.openai.com/api-keys',
  // famille documentée pour la transparence ; le champ reste libre pour les modèles à venir
  defaultModel: 'gpt-image-2.5-flare',
  defaultBaseUrl: 'https://api.openai.com/v1',
  models: ['gpt-image-2.5-flare', 'gpt-image-2.5-sunburst', 'gpt-image-2.6-flare', 'gpt-image-2'],

  async generate(req, settings, signal) {
    if (!settings.apiKey.trim()) throw new AiError('Ajoute ta clé d’API dans « Réglages » pour générer des objets.');
    const url = `${(settings.baseUrl || this.defaultBaseUrl).replace(/\/+$/, '')}/images/generations`;
    const base = {
      model: settings.model || this.defaultModel,
      n: Math.max(1, Math.min(4, req.count)),
      size: pickImageSize(req.footprint),
      quality: req.quality,
      output_format: 'png',
    };
    const prompt = buildPrompt(req);
    let r = await postJson(url, settings.apiKey.trim(), { ...base, prompt, background: 'transparent' }, signal);
    let plainBackground = false;
    // modèle qui ne gère pas la transparence : fond blanc uni, détouré ensuite par l'appli
    if (!r.ok && r.status === 400 && /background|transparen/i.test(r.json?.error?.message ?? '')) {
      plainBackground = true;
      r = await postJson(url, settings.apiKey.trim(), { ...base, prompt: buildPrompt({ ...req, background: 'plain' }) }, signal);
    }
    if (!r.ok) throw new AiError(explainOpenAiError(r.status, r.json));
    const images = ((r.json?.data ?? []) as { b64_json?: string }[]).filter((d) => d.b64_json).map((d) => b64ToBlob(d.b64_json!));
    if (!images.length) throw new AiError('Le service n’a renvoyé aucune image. Réessaie ou reformule.');
    return { images, prompt: plainBackground ? buildPrompt({ ...req, background: 'plain' }) : prompt, plainBackground };
  },
};

export const AI_PROVIDERS: Record<AiProviderId, AiProvider> = { openai: openAiProvider };

/** Ordre de grandeur du prix d'une image carrée, en dollars (voir la page de tarifs du fournisseur) */
export const AI_QUALITY_INFO: Record<AiQuality, { label: string; approxUsd: string }> = {
  low: { label: 'Brouillon', approxUsd: '≈ 0,01 $' },
  medium: { label: 'Normale', approxUsd: '≈ 0,05 $' },
  high: { label: 'Soignée', approxUsd: '≈ 0,20 $' },
};

const STORAGE_KEY = 'carto.ia.reglages';
const KEY_KEY = 'carto.ia.cle';

export function defaultAiSettings(): AiSettings {
  return { provider: 'openai', apiKey: '', model: openAiProvider.defaultModel, baseUrl: openAiProvider.defaultBaseUrl, rememberKey: true };
}

/** Réglages gardés dans ce navigateur uniquement (jamais dans les fichiers .carte) */
export function loadAiSettings(): AiSettings {
  const d = defaultAiSettings();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const s = raw ? { ...d, ...JSON.parse(raw) } : d;
    s.apiKey = localStorage.getItem(KEY_KEY) ?? sessionStorage.getItem(KEY_KEY) ?? '';
    return s;
  } catch {
    return d;
  }
}

export function saveAiSettings(s: AiSettings) {
  const { apiKey, ...rest } = s;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(rest));
  localStorage.removeItem(KEY_KEY);
  sessionStorage.removeItem(KEY_KEY);
  if (apiKey) (s.rememberKey ? localStorage : sessionStorage).setItem(KEY_KEY, apiKey);
}

export function forgetAiKey() {
  localStorage.removeItem(KEY_KEY);
  sessionStorage.removeItem(KEY_KEY);
}
