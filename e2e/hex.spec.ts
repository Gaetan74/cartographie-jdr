import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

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
const at = (page: Page, x: number, y: number) => page.evaluate(([x, y]) => window.__carto.view.cellToClient(x, y), [x, y] as const);
async function click(page: Page, x: number, y: number) {
  const p = await at(page, x, y);
  await page.mouse.click(p.x, p.y);
}
const level = (page: Page) => page.evaluate(() => window.__carto.store.getState().doc.levels[0]);
const state = (page: Page) => page.evaluate(() => window.__carto.store.getState());

/** Centre de l'hexagone (col, row) d'une grille « à plat » (même calcul que l'éditeur) */
const flatCenter = (col: number, row: number) => ({ x: col * (Math.sqrt(3) / 2) + 1 / Math.sqrt(3), y: row + 0.5 + (col % 2 ? 0.5 : 0) });

test('carte de région en hexagones : peindre, semer, poser, exporter vers Foundry', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);

  await page.getByRole('button', { name: 'Fichier' }).click();
  await page.getByRole('menuitem', { name: /Nouvelle carte/ }).click();
  await page.getByRole('button', { name: 'Carte de région' }).click();
  await page.getByLabel('Largeur (cases)').fill('20');
  await page.getByLabel('Hauteur (cases)').fill('14');
  await page.getByRole('combobox', { name: 'Grille' }).selectOption('hex-flat');
  await page.getByRole('group', { name: 'Pour quelle table virtuelle ?' }).getByRole('button', { name: /^Autre/ }).click();
  await page.getByRole('button', { name: 'Créer la carte' }).click();
  await expect(page.locator('.dialog')).toHaveCount(0, { timeout: 60_000 });
  await expect(page.getByTestId('grid-label')).toHaveText('Hexagones à plat · 1 hexagone = 5 km');
  let s = await state(page);
  expect(s.doc.grid).toMatchObject({ type: 'hex', orientation: 'flat' });
  expect(s.showGrid).toBe(true);

  // pinceau de terrain : un hexagone entier de désert
  await page.evaluate(() => {
    const st = window.__carto.store.getState();
    st.set({ brush: { ...st.brush, textureId: 'desert', radius: 0.5, strength: 1, erase: false, perHex: true } });
    st.setTool('terrain');
  });
  const c = flatCenter(4, 4);
  await click(page, c.x + 0.25, c.y - 0.2);
  let lv = await level(page);
  const desert = lv.terrain.layers.find((l: any) => l.textureId === 'desert');
  expect(desert).toBeTruthy();
  const weight = await page.evaluate(
    ([x, y]) => {
      const lv = window.__carto.store.getState().doc.levels[0];
      const layer = lv.terrain.layers.find((l: any) => l.textureId === 'desert');
      const sx = Math.floor(x * 4);
      const sy = Math.floor(y * 4);
      const chunk = layer.chunks[`${Math.floor(sx / 32)},${Math.floor(sy / 32)}`];
      return chunk ? chunk[(sy % 32) * 32 + (sx % 32)] : 0;
    },
    [c.x, c.y] as const,
  );
  expect(weight).toBe(255);

  // semis : une montagne au centre de l'hexagone
  await page.evaluate(() => {
    const st = window.__carto.store.getState();
    st.set({ scatter: { ...st.scatter, setId: 'montagnes', radius: 0.5, erase: false, perHex: true } });
    st.setTool('scatter');
  });
  const m = flatCenter(8, 3);
  await click(page, m.x - 0.3, m.y + 0.2);
  lv = await level(page);
  const mountains = lv.objects.filter((o: any) => o.assetId.startsWith('r-montagne'));
  expect(mountains).toHaveLength(1);
  expect(Math.hypot(mountains[0].position.x - m.x, mountains[0].position.y - m.y)).toBeLessThan(0.1);
  // repasser dessus ne double pas le symbole
  await click(page, m.x, m.y);
  expect((await level(page)).objects.filter((o: any) => o.assetId.startsWith('r-montagne'))).toHaveLength(1);

  // un château posé à côté du centre se recentre dans l'hexagone
  await page.evaluate(() => window.__carto.store.getState().set({ placingAssetId: 'r-chateau', tool: 'object' }));
  const k = flatCenter(12, 6);
  await click(page, k.x + 0.3, k.y + 0.25);
  lv = await level(page);
  const castle = lv.objects.find((o: any) => o.assetId === 'r-chateau');
  expect(Math.hypot(castle.position.x - k.x, castle.position.y - k.y)).toBeLessThan(0.01);

  // réglages de la carte : passer en hexagones pointe en haut
  await page.evaluate(() => window.__carto.store.getState().set({ tool: 'select', selection: [] }));
  await page.getByRole('group', { name: 'Type de grille' }).getByRole('button', { name: 'Hex pointe' }).click();
  await expect(page.getByTestId('grid-label')).toHaveText('Hexagones pointe en haut · 1 hexagone = 5 km');

  // export Foundry : la scène est en hexagones
  await page.getByRole('button', { name: 'Exporter' }).click();
  await page.getByRole('button', { name: /Scène Foundry/ }).click();
  await expect(page.getByTestId('export-summary')).toContainText('hexagones pointe en haut');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120_000 }), page.getByRole('button', { name: 'Télécharger la scène Foundry' }).click()]);
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(readFileSync(await dl.path()));
  const sceneFile = Object.keys(zip.files).find((f) => f.endsWith('.json'))!;
  const scene = JSON.parse(await zip.file(sceneFile)!.async('string'));
  expect(scene.grid).toMatchObject({ type: 2, distance: 5, units: 'km' });
  expect(await zip.file('LISEZMOI.txt')!.async('string')).toContain('Grille hexagonale');
  expect(errors).toEqual([]);
});

test('générer une région en hexagones', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await page.getByRole('button', { name: 'Générer…' }).click();
  await page.getByRole('group', { name: 'Type de carte à générer' }).getByRole('button', { name: 'Région', exact: true }).click();
  await page.getByLabel('Graine').fill('e2e-hex');
  await page.getByRole('combobox', { name: 'Grille de la région' }).selectOption('hex-pointy');
  await page.getByRole('group', { name: 'Pour quelle table virtuelle ?' }).getByRole('button', { name: /^Autre/ }).click();
  await page.getByRole('button', { name: 'Générer la carte' }).click();
  // en intégration continue (WebGL logiciel), le premier rendu de la carte générée est lent
  await expect(page.locator('.dialog')).toHaveCount(0, { timeout: 150_000 });
  const s = await state(page);
  expect(s.doc.grid).toMatchObject({ type: 'hex', orientation: 'pointy' });
  expect(s.showGrid).toBe(true);
  expect(s.doc.levels[0].objects.length).toBeGreaterThan(40);
  await expect(page.getByTestId('grid-label')).toHaveText('Hexagones pointe en haut · 1 hexagone = 5 km');
  expect(errors).toEqual([]);
});
