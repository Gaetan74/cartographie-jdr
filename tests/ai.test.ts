import { afterEach, describe, expect, it, vi } from 'vitest';
import { alphaBounds, containRect, opaqueBorderRatio, removeBorderBackground } from '../src/ai/postprocess';
import { assetNameFrom, buildPrompt, pickImageSize, tagsFrom } from '../src/ai/prompt';
import { AiError, defaultAiSettings, explainOpenAiError, loadAiSettings, openAiProvider, saveAiSettings } from '../src/ai/providers';

/** Image RGBA w×h remplie d'une couleur, avec un carré d'une autre couleur */
function image(w: number, h: number, bg: number[], sq?: { x: number; y: number; s: number; c: number[] }) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const inSq = sq && x >= sq.x && x < sq.x + sq.s && y >= sq.y && y < sq.y + sq.s;
      d.set(inSq ? sq!.c : bg, (y * w + x) * 4);
    }
  return d;
}
const alpha = (d: Uint8ClampedArray, w: number, x: number, y: number) => d[(y * w + x) * 4 + 3];

describe('consignes de style', () => {
  it('enveloppe la description dans le gabarit, vue de dessus, fond transparent', () => {
    const p = buildPrompt({ description: '  chariot   renversé ', style: 'objet', footprint: { w: 3, h: 2 } });
    expect(p).toContain('« chariot renversé »');
    expect(p).toMatch(/top-down orthographic/);
    expect(p).toMatch(/watercolor/);
    expect(p).toMatch(/transparent background/);
    expect(p).toMatch(/wider than deep/);
    expect(p).toMatch(/no text/);
  });
  it('fond blanc quand la transparence est refusée ; symbole de région', () => {
    const p = buildPrompt({ description: 'tour', style: 'symbole', footprint: { w: 1, h: 1 }, background: 'plain' });
    expect(p).toMatch(/pure white background/);
    expect(p).toMatch(/antique fantasy world map/);
    expect(p).toMatch(/square footprint/);
  });
  it('choisit la taille d’image selon la proportion de l’empreinte', () => {
    expect(pickImageSize({ w: 2, h: 2 })).toBe('1024x1024');
    expect(pickImageSize({ w: 3, h: 2 })).toBe('1536x1024');
    expect(pickImageSize({ w: 1, h: 3 })).toBe('1024x1536');
  });
  it('nom et mots-clés de bibliothèque', () => {
    expect(assetNameFrom('statue de dragon')).toBe('Statue de dragon');
    expect(assetNameFrom('x'.repeat(60))).toHaveLength(39);
    expect(tagsFrom('Statue de dragon, mousse')).toEqual(['ia', 'statue', 'dragon', 'mousse']);
  });
});

describe('nettoyage des images', () => {
  it('détoure un fond blanc uni depuis les bords, garde l’objet', () => {
    const w = 20;
    const d = image(w, w, [255, 255, 255, 255], { x: 6, y: 6, s: 8, c: [90, 60, 30, 255] });
    expect(opaqueBorderRatio(d, w, w)).toBe(1);
    removeBorderBackground(d, w, w);
    expect(alpha(d, w, 0, 0)).toBe(0);
    expect(alpha(d, w, 19, 10)).toBe(0);
    expect(alpha(d, w, 10, 10)).toBe(255);
    expect(alphaBounds(d, w, w)).toEqual({ x: 6, y: 6, w: 8, h: 8 });
  });
  it('un trou de la couleur du fond à l’intérieur de l’objet est gardé', () => {
    const w = 24;
    const d = image(w, w, [255, 255, 255, 255], { x: 4, y: 4, s: 16, c: [40, 40, 40, 255] });
    // trou blanc au centre, non relié aux bords
    for (let y = 10; y < 14; y++) for (let x = 10; x < 14; x++) d.set([255, 255, 255, 255], (y * w + x) * 4);
    removeBorderBackground(d, w, w);
    expect(alpha(d, w, 11, 11)).toBe(255);
    expect(alpha(d, w, 1, 1)).toBe(0);
  });
  it('image déjà transparente : bord transparent, boîte englobante', () => {
    const w = 10;
    const d = image(w, w, [0, 0, 0, 0], { x: 2, y: 3, s: 4, c: [10, 200, 10, 255] });
    expect(opaqueBorderRatio(d, w, w)).toBe(0);
    expect(alphaBounds(d, w, w)).toEqual({ x: 2, y: 3, w: 4, h: 4 });
    expect(alphaBounds(image(4, 4, [0, 0, 0, 0]), 4, 4)).toBeNull();
  });
  it('place l’objet dans son empreinte sans le déformer', () => {
    const r = containRect(100, 50, 512, 512, 0);
    expect(r).toEqual({ x: 0, y: 128, w: 512, h: 256 });
  });
});

describe('fournisseur OpenAI', () => {
  afterEach(() => vi.unstubAllGlobals());
  const png = btoa('\x89PNG fake');
  const settings = { ...defaultAiSettings(), apiKey: 'sk-test' };
  const req = { description: 'statue', style: 'objet' as const, footprint: { w: 2, h: 2 }, count: 2, quality: 'medium' as const };

  it('envoie une demande transparente au bon modèle et décode les images', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ data: [{ b64_json: png }, { b64_json: png }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const res = await openAiProvider.generate(req, settings);
    expect(res.images).toHaveLength(2);
    expect(res.plainBackground).toBe(false);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.openai.com/v1/images/generations');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test');
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ model: 'gpt-image-2.5-flare', n: 2, size: '1024x1024', quality: 'medium', background: 'transparent', output_format: 'png' });
  });

  it('repasse en fond blanc si le modèle refuse la transparence', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: 'Transparent background is not supported for this model.' } }), { status: 400 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ b64_json: png }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const res = await openAiProvider.generate(req, { ...settings, model: 'gpt-image-2', baseUrl: 'https://exemple.test/v1/' });
    expect(res.plainBackground).toBe(true);
    const body = JSON.parse((fetch.mock.calls[1][1] as RequestInit).body as string);
    expect(body.background).toBeUndefined();
    expect(body.prompt).toMatch(/pure white/);
    expect(fetch.mock.calls[1][0]).toBe('https://exemple.test/v1/images/generations');
  });

  it('sans clé : message clair, aucun appel', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    await expect(openAiProvider.generate(req, { ...settings, apiKey: '' })).rejects.toBeInstanceOf(AiError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('erreurs traduites', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: { message: 'Incorrect API key' } }), { status: 401 })));
    await expect(openAiProvider.generate(req, settings)).rejects.toThrow(/Clé refusée/);
    expect(explainOpenAiError(429, { error: { message: 'You exceeded your current quota', code: 'insufficient_quota' } })).toMatch(/Crédit épuisé/);
    expect(explainOpenAiError(429, { error: { message: 'Rate limit reached' } })).toMatch(/attends une minute/);
    expect(explainOpenAiError(400, { error: { message: 'Your request was rejected by the safety system', code: 'moderation_blocked' } })).toMatch(/filtre/);
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    await expect(openAiProvider.generate(req, settings)).rejects.toThrow(/Impossible de joindre/);
  });
});

describe('réglages', () => {
  afterEach(() => vi.unstubAllGlobals());
  function fakeStorage() {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
  }
  it('la clé est rangée à part, en session si on ne veut pas la garder', () => {
    const local = fakeStorage();
    const session = fakeStorage();
    vi.stubGlobal('localStorage', local);
    vi.stubGlobal('sessionStorage', session);
    saveAiSettings({ ...defaultAiSettings(), apiKey: 'sk-1', model: 'gpt-image-2.6-flare' });
    expect(local.m.get('carto.ia.reglages')).not.toContain('sk-1');
    expect(loadAiSettings()).toMatchObject({ apiKey: 'sk-1', model: 'gpt-image-2.6-flare' });
    saveAiSettings({ ...loadAiSettings(), rememberKey: false });
    expect(local.m.has('carto.ia.cle')).toBe(false);
    expect(session.m.get('carto.ia.cle')).toBe('sk-1');
    expect(loadAiSettings().apiKey).toBe('sk-1');
  });
});
