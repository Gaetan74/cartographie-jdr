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
async function drag(page: Page, a: [number, number], b: [number, number], steps = 10) {
  const p = await at(page, ...a);
  const q = await at(page, ...b);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(q.x, q.y, { steps });
  await page.mouse.up();
}
const level = (page: Page) => page.evaluate(() => window.__carto.store.getState().doc.levels[0]);

test('poser la taverne fournie, tournée, puis annuler', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await page.keyboard.press('m');
  await expect(page.locator('[data-prefab="builtin:taverne"] img')).toBeVisible();
  await page.locator('[data-prefab="builtin:taverne"]').click();
  await click(page, 15, 10);
  let lv = await level(page);
  expect(lv.walls).toHaveLength(2);
  expect(lv.openings).toHaveLength(7);
  expect(lv.objects.length).toBeGreaterThan(30);
  expect(lv.terrain.layers.map((l: any) => l.textureId)).toEqual(expect.arrayContaining(['planks', 'flagstone', 'dirt']));
  // tout ce qui a été posé est sélectionné
  const sel = await page.evaluate(() => window.__carto.store.getState().selection.length);
  expect(sel).toBe(lv.walls.length + lv.objects.length + lv.notes.length);
  // aimanté : les murs tombent sur la grille
  for (const p of lv.walls[0].points) expect([p.x % 1, p.y % 1]).toEqual([0, 0]);
  const before = lv.walls[0].points;
  const w = before[1].x - before[0].x;

  // un quart de tour : la façade longue devient verticale
  await page.keyboard.press('Control+z');
  expect((await level(page)).walls).toHaveLength(0);
  await page.keyboard.press('r');
  await expect(page.getByTestId('prefab-orientation')).toHaveText('90°');
  await click(page, 15, 10);
  lv = await level(page);
  const pts = lv.walls[0].points;
  expect(Math.abs(pts[1].y - pts[0].y)).toBe(w);
  expect(pts[1].x).toBe(pts[0].x);
  expect(errors).toEqual([]);
});

test('créer un prefab depuis la sélection, le reposer, l\'exporter et le retrouver après rechargement', async ({ page }) => {
  await open(page);
  // une petite pièce avec une porte et un coffre
  await page.keyboard.press('w');
  await drag(page, [2, 2], [6, 5]);
  await page.keyboard.press('d');
  await click(page, 3.5, 5.05);
  await page.locator('[data-asset="coffre"]').click();
  await click(page, 4.5, 3.5);
  await page.keyboard.press('v');
  await drag(page, [1.4, 1.4], [6.6, 5.6]);
  await page.getByRole('button', { name: 'Enregistrer comme prefab…' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('Réserve');
  await page.getByRole('button', { name: 'Enregistrer le prefab' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // l'outil Prefab est prêt avec le nouveau prefab
  const st = await page.evaluate(() => {
    const s = window.__carto.store.getState();
    return { tool: s.tool, placing: s.placingPrefabId, n: s.userPrefabs.length, w: s.userPrefabs[0].width, h: s.userPrefabs[0].height };
  });
  expect(st).toMatchObject({ tool: 'prefab', n: 1, w: 4, h: 3 });
  await expect(page.locator(`[data-prefab="${st.placing}"]`)).toContainText('Réserve');
  await click(page, 20, 12);
  let lv = await level(page);
  expect(lv.walls).toHaveLength(2);
  expect(lv.openings).toHaveLength(2);
  expect(lv.openings[1].wallId).toBe(lv.walls[1].id);
  expect(lv.objects.filter((o: any) => o.assetId === 'coffre')).toHaveLength(2);
  expect(lv.walls[1].points[0]).toEqual({ x: 18, y: 11 });

  // export
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exporter mes prefabs' }).click()]);
  expect(dl.suggestedFilename()).toBe('mes-prefabs.prefabs.json');
  const file = JSON.parse(readFileSync(await dl.path(), 'utf8'));
  expect(file.format).toBe('cartographie-prefabs');
  expect(file.prefabs[0].name).toBe('Réserve');

  // la bibliothèque est gardée dans le navigateur
  await page.reload();
  await page.waitForFunction(() => !!window.__carto && window.__carto.store.getState().userPrefabs.length === 1);
  await page.keyboard.press('m');
  await page.getByRole('button', { name: 'Mes prefabs', exact: true }).click();
  await expect(page.locator('.prefab-card')).toHaveCount(1);

  // supprimer puis réimporter le fichier
  await page.locator('.prefab-card').hover();
  await page.getByRole('button', { name: 'Supprimer Réserve' }).click();
  await expect(page.locator('.prefab-card')).toHaveCount(0);
  await page.getByTestId('import-prefabs').setInputFiles(await dl.path());
  await expect(page.locator('.prefab-card')).toHaveCount(1);
  const n = (await level(page)).walls.length;
  await click(page, 10, 15);
  expect((await level(page)).walls).toHaveLength(n + 1);
});
