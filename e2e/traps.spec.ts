import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

async function open(page: Page) {
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__carto);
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
const level = (page: Page) => page.evaluate(() => (window as any).__carto.store.getState().doc.levels[0]);
const selection = (page: Page) => page.evaluate(() => (window as any).__carto.store.getState().selection);

/** Pièce, un piège d'une case, une fosse de 3×2 et un coffre caché */
async function room(page: Page) {
  await open(page);
  await page.keyboard.press('w');
  await drag(page, [2, 2], [12, 8]);
  // piège : outil X, clic sur une case
  await page.keyboard.press('x');
  await page.getByRole('button', { name: 'Fléchettes', exact: true }).click();
  await click(page, 4.5, 4.5);
  // une zone plus grande : on glisse
  await page.getByRole('button', { name: 'Fosse', exact: true }).click();
  await drag(page, [7, 3], [10, 5]);
  // coffre posé puis caché
  await page.evaluate(() => {
    const s = (window as any).__carto.store.getState();
    s.edit((lv: any) => {
      const layer = lv.layers.find((l: any) => l.kind === 'objects');
      lv.objects.push({ id: 'coffre-cache', layerId: layer.id, assetId: 'coffre', position: { x: 10.5, y: 7.5 }, rotation: 0, scale: 1, mirror: false, blocksSight: false });
    });
  });
  await page.keyboard.press('v');
  await click(page, 10.5, 7.5);
  await page.getByLabel('Objet caché aux joueurs').check();
}

test('pièges et objets cachés : visibles du MJ seul, révélables', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await room(page);
  let lv = await level(page);
  expect(lv.traps).toHaveLength(2);
  expect(lv.traps[0]).toMatchObject({ kind: 'darts', x: 4, y: 4, w: 1, h: 1, revealed: false });
  expect(lv.traps[1]).toMatchObject({ kind: 'pit', x: 7, y: 3, w: 3, h: 2 });
  expect(lv.objects.find((o: any) => o.id === 'coffre-cache').hidden).toBe(true);

  // un clic sur la fosse la sélectionne ; on règle son DD et on la marque découverte
  await click(page, 8.5, 4);
  expect(await selection(page)).toEqual([{ kind: 'trap', id: lv.traps[1].id }]);
  await page.getByLabel('DD pour repérer').fill('18');
  await page.getByLabel('Piège découvert par les joueurs').check();
  lv = await level(page);
  expect(lv.traps[1]).toMatchObject({ detectDC: 18, revealed: true });

  // vue joueur : ni le piège caché, ni le coffre ne se sélectionnent
  await page.getByRole('button', { name: 'Vue joueur' }).click();
  await click(page, 4.5, 4.5);
  await click(page, 10.5, 7.5);
  expect(await selection(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('export Foundry : régions de pièges et tuile cachée', async ({ page }) => {
  await room(page);
  await page.getByRole('button', { name: 'Exporter' }).click();
  await page.getByRole('button', { name: /Scène Foundry/ }).click();
  await page.getByLabel('Pixels par case').selectOption('50');
  await expect(page.getByLabel('Pièges et objets cachés dans Foundry')).toBeChecked();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Télécharger la scène Foundry' }).click()]);
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(readFileSync(await dl.path()));
  const scene = JSON.parse(await zip.file('fvtt-Scene-nouvelle-carte.json')!.async('string'));
  expect(scene.regions).toHaveLength(2);
  expect(scene.regions[1].shapes[0]).toMatchObject({ type: 'rectangle', x: 350, y: 150, width: 150, height: 100 });
  expect(scene.regions[1].behaviors[0].type).toBe('pauseGame');
  const tile = scene.tiles.find((t: any) => t.hidden);
  expect(tile).toBeTruthy();
  expect(zip.file(tile.texture.src)).not.toBeNull();
  // les pièges sont aussi dans le journal du MJ (macro)
  const macro = Object.keys(zip.files).find((f) => f.startsWith('macro-notes-mj'));
  expect(macro).toBeTruthy();
  expect(await zip.file('LISEZMOI.txt')!.async('string')).toContain('Pièges (2)');
});
