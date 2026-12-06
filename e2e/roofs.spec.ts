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
const state = (page: Page) => page.evaluate(() => {
  const s = (window as any).__carto.store.getState();
  return { showRoofs: s.showRoofs, selection: s.selection };
});

/** Maison 6×4 couverte d'un toit (outil Toit, clic dedans) */
async function houseWithRoof(page: Page) {
  await open(page);
  await page.keyboard.press('w');
  await drag(page, [2, 2], [8, 6]);
  await page.keyboard.press('u');
  await page.getByRole('button', { name: 'Chaume' }).click();
  await click(page, 5, 4);
  const lv = await level(page);
  expect(lv.roofs).toHaveLength(1);
  expect(lv.roofs[0]).toMatchObject({ style: 'thatch', occlusion: 'fade' });
  // le toit déborde un peu des murs
  expect(lv.roofs[0].points[0].x).toBeCloseTo(1.725);
}

test("toit posé sur une maison, masqué pour éditer l'intérieur", async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await houseWithRoof(page);

  // toits affichés : un clic dans la maison sélectionne le toit
  await page.keyboard.press('v');
  await click(page, 5, 4);
  expect((await state(page)).selection).toEqual([{ kind: 'roof', id: (await level(page)).roofs[0].id }]);
  await page.getByLabel('Forme').selectOption('hip');
  expect((await level(page)).roofs[0].shape).toBe('hip');

  // toits masqués : le clic atteint le mur, plus le toit
  await page.getByLabel('Afficher les toits').uncheck();
  expect((await state(page)).showRoofs).toBe(false);
  await click(page, 2, 4);
  expect((await state(page)).selection[0]?.kind).toBe('wall');

  // pas de second toit sur une maison déjà couverte
  await page.keyboard.press('u');
  await expect(page.getByRole('button', { name: 'Couvrir tous les bâtiments' })).toBeDisabled();
  expect(errors).toEqual([]);
});

test('export Foundry : carte sans toits + une tuile qui s’efface par toit', async ({ page }) => {
  await houseWithRoof(page);
  await page.getByRole('button', { name: 'Exporter' }).click();
  await page.getByRole('button', { name: /Scène Foundry/ }).click();
  // 50 px par case : images quatre fois plus légères (l'intégration continue rend en WebGL logiciel)
  await page.getByLabel('Pixels par case').selectOption('50');
  await expect(page.getByTestId('export-summary')).toContainText('tuile en surplomb');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Télécharger la scène Foundry' }).click()]);
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(readFileSync(await dl.path()));
  expect(zip.file('cartographie-jdr/nouvelle-carte-toits/toit-01.png')).not.toBeNull();
  const scene = JSON.parse(await zip.file('fvtt-Scene-nouvelle-carte.json')!.async('string'));
  expect(scene.tiles).toHaveLength(1);
  expect(scene.tiles[0]).toMatchObject({ x: 64, y: 64, width: 373, height: 273, occlusion: { mode: 1, alpha: 0 } });
  expect(scene.tiles[0].texture.src).toBe('cartographie-jdr/nouvelle-carte-toits/toit-01.png');
  expect(scene.tiles[0].elevation).toBeGreaterThanOrEqual(scene.foregroundElevation);
  const png = Buffer.from(await zip.file('cartographie-jdr/nouvelle-carte-toits/toit-01.png')!.async('uint8array'));
  expect(png.readUInt32BE(16)).toBe(373);
  expect(await zip.file('LISEZMOI.txt')!.async('string')).toContain("s'efface");
});

test('export Eryndral : carte sans toits + toits séparés et toits.json', async ({ page }) => {
  await houseWithRoof(page);
  await page.getByRole('button', { name: 'Exporter' }).click();
  await expect(page.getByLabel('Toits à l’export')).toHaveValue('separate');
  await page.getByLabel('Pixels par case').selectOption('50');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Télécharger le ZIP' }).click()]);
  expect(dl.suggestedFilename()).toBe('nouvelle-carte-toits-separes.zip');
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(readFileSync(await dl.path()));
  expect(Object.keys(zip.files).filter((f) => !f.endsWith('/')).sort()).toEqual(['LISEZMOI.txt', 'carte.png', 'toits.json', 'toits.png', 'toits/toit-01.png']);
  const m = JSON.parse(await zip.file('toits.json')!.async('string'));
  expect(m).toMatchObject({ format: 'cartographie-jdr/toits', version: 1, map: { image: 'carte.png', width: 1500, height: 1000, pixelsPerCell: 50 } });
  expect(m.roofs[0]).toMatchObject({ image: 'toits/toit-01.png', x: 64, y: 64, width: 373, height: 273, material: 'thatch', hide: 'fade' });
  expect(m.roofs[0].outline).toHaveLength(4);
  const overlay = Buffer.from(await zip.file('toits.png')!.async('uint8array'));
  expect(overlay.readUInt32BE(16)).toBe(1500);
});

test("une carte enregistrée avant les toits s'ouvre et reçoit l'outil Toit", async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  // attendre la fin du démarrage (qui enregistre la carte neuve) : sinon cet
  // enregistrement peut passer après notre écriture et redevenir la « dernière carte »
  await expect(page.locator('.app')).toHaveAttribute('aria-busy', 'false', { timeout: 60_000 });
  // carte d'avant les toits, écrite telle quelle dans la base du navigateur
  await page.evaluate(async () => {
    const doc = JSON.parse(JSON.stringify((window as any).__carto.store.getState().doc));
    doc.id = 'ancienne-carte';
    doc.name = 'Ancienne carte';
    doc.updatedAt = Date.now() + 60_000;
    const lv = doc.levels[0];
    delete lv.roofs;
    lv.layers = lv.layers.filter((l: any) => l.kind !== 'roofs');
    const wallsLayer = lv.layers.find((l: any) => l.kind === 'walls').id;
    lv.walls.push({ id: 'mur', layerId: wallsLayer, points: [{ x: 2, y: 2 }, { x: 8, y: 2 }, { x: 8, y: 6 }, { x: 2, y: 6 }], closed: true, style: 'stone', thickness: 0.25, blocksSight: true, blocksMovement: true });
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('cartographie-jdr');
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const tx = req.result.transaction(['maps', 'meta'], 'readwrite');
        tx.objectStore('maps').put({ id: doc.id, name: doc.name, updatedAt: doc.updatedAt, doc });
        tx.objectStore('meta').put({ key: 'lastMapId', value: doc.id });
        tx.oncomplete = () => { req.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
    });
  });
  await page.reload();
  await page.waitForFunction(() => (window as any).__carto?.store.getState().doc.id === 'ancienne-carte');
  await page.waitForTimeout(500);
  let lv = await level(page);
  expect(lv.roofs).toEqual([]);
  expect(lv.walls).toHaveLength(1);
  await page.keyboard.press('u');
  await click(page, 5, 4);
  lv = await level(page);
  expect(lv.roofs).toHaveLength(1);
  await expect(page.getByTestId('canvas-host')).toBeVisible();
  expect(errors).toEqual([]);
});
