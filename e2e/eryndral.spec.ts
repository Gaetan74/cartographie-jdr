import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    __carto: {
      view: { cellToClient(x: number, y: number): { x: number; y: number } };
      store: { getState(): any };
    };
  }
}

async function open(page: Page) {
  await page.goto('/');
  await page.waitForFunction(() => !!window.__carto);
}
const doc = (page: Page) => page.evaluate(() => window.__carto.store.getState().doc);
const target = (page: Page) => page.getByRole('group', { name: 'Pour quelle table virtuelle ?' });

test('nouvelle carte : la table virtuelle est demandée, Eryndral borne à 60 × 60 cases', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await page.getByRole('button', { name: 'Fichier' }).click();
  await page.getByRole('menuitem', { name: /Nouvelle carte/ }).click();
  const create = page.getByRole('button', { name: 'Créer la carte' });
  // rien n'est choisi d'avance
  await expect(create).toBeDisabled();
  await target(page).getByRole('button', { name: 'Eryndral' }).click();
  await page.getByLabel('Largeur (cases)').fill('90');
  await expect(page.locator('.dialog .callout.error')).toContainText('entre 4 et 60 cases');
  await expect(create).toBeDisabled();
  await page.getByLabel('Largeur (cases)').fill('60');
  await page.getByLabel('Hauteur (cases)').fill('45');
  await create.click();
  await expect(page.locator('.dialog')).toHaveCount(0, { timeout: 60_000 });
  const d = await doc(page);
  expect([d.width, d.height, d.target]).toEqual([60, 45, 'eryndral']);
  await expect(page.getByTestId('target-badge')).toContainText('Eryndral');
  await expect(page.getByTestId('target-panel').getByRole('button', { name: 'Eryndral' })).toHaveAttribute('aria-pressed', 'true');

  // générer : la taille proposée est bornée aussi
  await page.getByRole('button', { name: 'Générer…' }).click();
  await expect(page.getByRole('button', { name: 'Générer la carte' })).toBeDisabled();
  await page.getByRole('group', { name: 'Type de carte à générer' }).getByRole('button', { name: 'Village', exact: true }).click();
  await target(page).getByRole('button', { name: 'Eryndral' }).click();
  await expect(page.locator('.dialog select').first()).toContainText('Grande — 60 × 52 cases');
  await target(page).getByRole('button', { name: /^Autre/ }).click();
  await expect(page.locator('.dialog select').first()).toContainText('Grande — 72 × 52 cases');
  await page.locator('.dialog').getByRole('button', { name: 'Annuler', exact: true }).click();
  expect(errors).toEqual([]);
});

test('ancienne carte trop grande : export Eryndral bloqué, puis recadrage sur 60 × 60', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  // une carte de 100 × 80 cases d'avant le réglage (sans cible)
  await page.evaluate(() => {
    const s = window.__carto.store.getState();
    const { target: _t, ...d } = s.doc;
    s.loadDoc({ ...d, id: 'grande', width: 100, height: 80 });
  });
  await expect(page.getByTestId('target-panel').getByRole('button', { name: 'Autre' })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: 'Exporter' }).click();
  await expect(page.locator('.dialog .callout.error')).toContainText('60 × 60 cases au plus');
  await expect(page.getByRole('button', { name: /Télécharger/ })).toBeDisabled();
  await page.getByRole('button', { name: /Scène Foundry/ }).click();
  await expect(page.locator('.dialog .callout.error')).toHaveCount(0);
  await page.locator('.dialog').getByRole('button', { name: 'Annuler', exact: true }).click();

  await page.getByTestId('target-panel').getByRole('button', { name: 'Eryndral' }).click();
  await expect(page.getByTestId('crop-preview')).toBeVisible();
  await page.getByLabel('Colonne de départ').fill('5');
  await page.getByLabel('Ligne de départ').fill('3');
  await page.getByRole('button', { name: 'Recadrer pour Eryndral' }).click();
  let d = await doc(page);
  expect([d.width, d.height, d.target]).toEqual([60, 60, 'eryndral']);
  await expect(page.getByTestId('target-badge')).toContainText('60 × 60');

  // annuler rend la grande carte
  await page.keyboard.press('Control+z');
  d = await doc(page);
  expect([d.width, d.height, d.target]).toEqual([100, 80, undefined]);
  expect(errors).toEqual([]);
});
