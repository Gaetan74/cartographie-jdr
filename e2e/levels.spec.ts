import { expect, test, type Page } from '@playwright/test';
import JSZip from 'jszip';
import { readFileSync } from 'node:fs';

async function open(page: Page) {
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__carto);
  await page.waitForSelector('.app[aria-busy=false]');
}
const at = (page: Page, x: number, y: number) => page.evaluate(([x, y]) => (window as any).__carto.view.cellToClient(x, y), [x, y] as const);
async function drag(page: Page, a: [number, number], b: [number, number]) {
  const p = await at(page, ...a);
  const q = await at(page, ...b);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(q.x, q.y, { steps: 10 });
  await page.mouse.up();
}
async function click(page: Page, x: number, y: number) {
  const p = await at(page, x, y);
  await page.mouse.click(p.x, p.y);
}
const state = (page: Page) =>
  page.evaluate(() => {
    const s = (window as any).__carto.store.getState();
    return {
      index: s.levelIndex,
      levels: s.doc.levels.map((l: any) => ({ id: l.id, name: l.name, floor: l.floor, walls: l.walls.length, objects: l.objects.map((o: any) => ({ id: o.id, assetId: o.assetId, position: o.position, stairs: o.stairs })) })),
    };
  });

test('étages et cave : ajout, escaliers reliés, double-clic pour changer de niveau, export Foundry', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  // une maison
  await page.keyboard.press('w');
  await drag(page, [2, 2], [12, 9]);

  // un étage (murs repris), puis une cave
  await page.getByRole('button', { name: 'Étage', exact: true }).click();
  let s = await state(page);
  expect(s.levels.map((l) => [l.name, l.floor, l.walls])).toEqual([
    ['Rez-de-chaussée', 0, 1],
    ['1er étage', 1, 1],
  ]);
  expect(s.index).toBe(1);
  await expect(page.getByTestId('level-name')).toHaveText('1er étage');
  await page.getByRole('button', { name: 'Sous-sol', exact: true }).click();
  s = await state(page);
  expect(s.levels.map((l) => l.floor)).toEqual([-1, 0, 1]);
  expect(s.index).toBe(0);

  // Pg.préc : on monte au rez-de-chaussée
  await page.locator('canvas').first().focus();
  await page.keyboard.press('PageUp');
  await expect(page.getByTestId('level-name')).toHaveText('Rez-de-chaussée');

  // un escalier posé au rez-de-chaussée se relie seul à l'étage
  await page.evaluate(() => (window as any).__carto.store.getState().set({ tool: 'object', placingAssetId: 'escalier' }));
  await click(page, 10, 4);
  s = await state(page);
  const stair = s.levels[1].objects.find((o: any) => o.assetId === 'escalier')!;
  expect(stair.stairs.levelId).toBe(s.levels[2].id);
  const twin = s.levels[2].objects.find((o: any) => o.id === stair.stairs.objectId)!;
  expect(twin.assetId).toBe('escalier-descendant');
  expect(twin.position).toEqual(stair.position);

  // une trappe descend à la cave, où une échelle apparaît
  await page.evaluate(() => (window as any).__carto.store.getState().set({ placingAssetId: 'trappe' }));
  await click(page, 4.5, 4.5);
  s = await state(page);
  const trap = s.levels[1].objects.find((o: any) => o.assetId === 'trappe')!;
  expect(trap.stairs.levelId).toBe(s.levels[0].id);
  expect(s.levels[0].objects.find((o: any) => o.id === trap.stairs.objectId)!.assetId).toBe('echelle');

  // double-clic sur l'escalier (outil Sélection) : on monte à l'étage
  await page.keyboard.press('v');
  const p = await at(page, stair.position.x, stair.position.y);
  await page.mouse.move(p.x, p.y);
  await expect(page.getByTestId('stair-hint')).toContainText('monter à « 1er étage »');
  await page.mouse.dblclick(p.x, p.y);
  await expect(page.getByTestId('level-name')).toHaveText('1er étage');
  expect((await state(page)).index).toBe(2);

  // le panneau de l'escalier sélectionné : « Mène à »
  await page.getByRole('button', { name: /Rez-de-chaussée/ }).first().click();
  await click(page, stair.position.x, stair.position.y);
  await expect(page.getByLabel("Niveau d'arrivée de l'escalier")).toHaveValue('2');

  // export Foundry : une scène par niveau, escaliers reliés
  await page.getByRole('button', { name: 'Exporter' }).click();
  await page.getByRole('button', { name: /Scène Foundry/ }).click();
  await page.getByLabel('Pixels par case').selectOption('50');
  await expect(page.getByTestId('levels-summary')).toContainText('3 niveaux');
  const dl = page.waitForEvent('download', { timeout: 300_000 });
  await page.getByRole('button', { name: /Télécharger les 3 niveaux/ }).click();
  const file = await (await dl).path();
  const zip = await JSZip.loadAsync(readFileSync(file!));
  const names = Object.keys(zip.files);
  expect(names.filter((n) => n.startsWith('fvtt-Scene-'))).toHaveLength(3);
  expect(names.filter((n) => /cartographie-jdr\/.*\.webp$/.test(n))).toHaveLength(3);
  const macro = await zip.file(/^macro-creer-niveaux-.*\.js$/)[0].async('string');
  const data = JSON.parse(macro.match(/const DATA = (.*);\n/)![1]);
  expect(data.scenes).toHaveLength(3);
  const teleports = data.scenes.flatMap((sc: any) => sc.regions.flatMap((r: any) => r.behaviors.filter((b: any) => b.type === 'teleportToken')));
  expect(teleports).toHaveLength(4);
  const sceneIds = new Set(data.scenes.map((sc: any) => sc._id));
  for (const t of teleports) expect(sceneIds.has(t.system.destination.split('.')[1])).toBe(true);
  expect(errors).toEqual([]);
});

test('ancienne carte à un niveau : pas de sélecteur de niveau, export inchangé', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('level-name')).toHaveCount(0);
  await page.getByRole('button', { name: 'Exporter' }).click();
  await expect(page.getByLabel('Niveaux à exporter')).toHaveCount(0);
  await expect(page.getByRole('button', { name: "Télécharger l'image" })).toBeVisible();
});
