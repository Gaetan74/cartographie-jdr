import { expect, test, type Page } from '@playwright/test';

/*
 * Le service d'images est simulé : on intercepte l'appel à l'API et on renvoie
 * des images fabriquées dans la page à partir d'assets intégrés (une sur fond
 * transparent, une sur fond blanc pour vérifier le détourage).
 */

const SHOTS = process.env.SHOTS_DIR;

async function open(page: Page) {
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__carto);
}

/** PNG en base64 d'un asset intégré, sur fond transparent ou blanc */
function fakeImages(page: Page, ids: [string, boolean][]) {
  return page.evaluate(async (ids) => {
    const out: string[] = [];
    for (const [id, white] of ids) {
      const img = document.querySelector<HTMLImageElement>(`[data-asset="${id}"] img`)!;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = 1024;
      c.height = 1024;
      const ctx = c.getContext('2d')!;
      if (white) {
        ctx.fillStyle = '#fdfdfb';
        ctx.fillRect(0, 0, 1024, 1024);
      }
      ctx.drawImage(img, 212, 212, 600, 600);
      out.push(c.toDataURL('image/png').split(',')[1]);
    }
    return out;
  }, ids);
}

test('créer un objet avec l’IA (service simulé), le ranger et le poser', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  const images = await fakeImages(page, [
    ['statue', false],
    ['fontaine', true],
  ]);
  const bodies: any[] = [];
  const auth: string[] = [];
  await page.route('https://api.openai.com/v1/images/generations', async (route) => {
    bodies.push(route.request().postDataJSON());
    auth.push((await route.request().allHeaders())['authorization']);
    await new Promise((r) => setTimeout(r, 400));
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ data: images.map((b64_json) => ({ b64_json })) }),
    });
  });

  await page.getByTestId('open-ai-asset').click();
  const dlg = page.getByRole('dialog', { name: 'Créer un objet avec l’IA' });
  await expect(dlg).toBeVisible();
  // pas encore de clé : les réglages sont ouverts
  await expect(dlg.getByTestId('ai-settings')).toBeVisible();
  await dlg.getByLabel('Clé d’API').fill('sk-essai-1234');
  await dlg.getByTestId('ai-description').fill('Statue de dragon en pierre moussue sur un socle');
  await dlg.getByLabel('Largeur en cases').fill('2');
  await dlg.getByLabel('Hauteur en cases').fill('2');
  if (SHOTS) await dlg.screenshot({ path: `${SHOTS}/ia-dialogue.png` });
  await dlg.getByRole('button', { name: 'Générer' }).click();
  await expect(dlg.getByRole('status')).toBeVisible();
  await expect(dlg.getByTestId('ai-variant')).toHaveCount(2, { timeout: 60_000 });

  expect(bodies).toHaveLength(1);
  expect(auth[0]).toBe('Bearer sk-essai-1234');
  expect(bodies[0]).toMatchObject({ model: 'gpt-image-2.5-flare', n: 2, size: '1024x1024', background: 'transparent', output_format: 'png' });
  expect(bodies[0].prompt).toContain('Statue de dragon');

  // la seconde avait un fond blanc : l'appli l'a détourée et le signale
  await expect(dlg.getByText('l’appli l’a détouré')).toBeVisible();
  const corner = await dlg.getByTestId('ai-variant').nth(1).locator('img').evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    return { a: ctx.getImageData(2, 2, 1, 1).data[3], w: c.width, h: c.height };
  });
  expect(corner).toEqual({ a: 0, w: 512, h: 512 });

  await dlg.getByTestId('ai-variant').nth(1).click();
  await expect(dlg.getByTestId('ai-add')).toHaveText(/les 2/);
  if (SHOTS) await dlg.screenshot({ path: `${SHOTS}/ia-variantes.png` });
  await dlg.getByTestId('ai-add').click();
  await expect(dlg).toBeHidden();

  const st = await page.evaluate(() => {
    const s = (window as any).__carto.store.getState();
    return { assets: s.userAssets.map((a: any) => ({ id: a.id, name: a.name, fp: a.footprint, tags: a.tags })), placing: s.placingAssetId, tool: s.tool };
  });
  expect(st.assets).toHaveLength(2);
  expect(st.assets[0]).toMatchObject({ name: 'Statue de dragon en pierre moussue sur… 1', fp: { w: 2, h: 2 } });
  expect(st.assets[0].tags).toEqual(expect.arrayContaining(['ia', 'dragon']));
  expect(st.tool).toBe('object');
  expect(st.placing).toBe(st.assets[0].id);

  // poser l'objet sur la carte
  const p = await page.evaluate(() => (window as any).__carto.view.cellToClient(12, 8));
  await page.mouse.click(p.x, p.y);
  const objs = await page.evaluate(() => (window as any).__carto.store.getState().doc.levels[0].objects.map((o: any) => o.assetId));
  expect(objs).toContain(st.assets[0].id);
  await expect(page.locator(`[data-asset="${st.assets[0].id}"]`)).toBeVisible();
  if (SHOTS) {
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${SHOTS}/ia-posee.png` });
  }

  // après rechargement : clé et objets toujours là, rien d'envoyé dans le fichier .carte
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__carto);
  await expect(page.locator(`[data-asset="${st.assets[1].id}"]`)).toBeVisible();
  await page.getByTestId('open-ai-asset').click();
  await expect(page.getByText('· clé enregistrée')).toBeVisible();
  expect(errors).toEqual([]);
});

test('clé refusée et crédit épuisé : messages clairs', async ({ page }) => {
  await open(page);
  let status = 401;
  await page.route('https://api.openai.com/v1/images/generations', (route) =>
    route.fulfill({
      status,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ error: status === 401 ? { message: 'Incorrect API key provided' } : { message: 'You exceeded your current quota', code: 'insufficient_quota' } }),
    }),
  );
  await page.getByTestId('open-ai-asset').click();
  const dlg = page.getByRole('dialog');
  await dlg.getByTestId('ai-description').fill('Puits');
  await dlg.getByRole('button', { name: 'Générer' }).click();
  await expect(dlg.getByRole('alert')).toHaveText(/clé d’API/);
  await dlg.getByLabel('Clé d’API').fill('sk-fausse');
  await dlg.getByRole('button', { name: 'Générer' }).click();
  await expect(dlg.getByRole('alert')).toHaveText(/Clé refusée/);
  status = 429;
  await dlg.getByRole('button', { name: 'Générer' }).click();
  await expect(dlg.getByRole('alert')).toHaveText(/Crédit épuisé/);
  if (SHOTS) await dlg.screenshot({ path: `${SHOTS}/ia-erreur.png` });
});
