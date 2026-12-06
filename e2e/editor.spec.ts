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
async function drag(page: Page, a: [number, number], b: [number, number], steps = 10) {
  const p = await at(page, ...a);
  const q = await at(page, ...b);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(q.x, q.y, { steps });
  await page.mouse.up();
}
async function click(page: Page, x: number, y: number) {
  const p = await at(page, x, y);
  await page.mouse.click(p.x, p.y);
}
const level = (page: Page) => page.evaluate(() => window.__carto.store.getState().doc.levels[0]);

test('dessiner une pièce avec porte, peindre, meubler, annuler', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);

  await page.keyboard.press('w');
  await drag(page, [3, 3], [12, 10]);
  let lv = await level(page);
  expect(lv.walls).toHaveLength(1);
  expect(lv.walls[0].closed).toBe(true);
  expect(lv.walls[0].points).toEqual([{ x: 3, y: 3 }, { x: 12, y: 3 }, { x: 12, y: 10 }, { x: 3, y: 10 }]);

  await page.keyboard.press('d');
  await click(page, 5.3, 10.1);
  await page.getByRole('button', { name: 'Secrète', exact: true }).first().click();
  await click(page, 12, 6.4);
  lv = await level(page);
  expect(lv.openings.map((o: any) => [o.kind, o.segment, o.offset])).toEqual([
    ['door', 2, 6.5],
    ['secret', 1, 3.5],
  ]);

  await page.keyboard.press('b');
  await page.getByRole('button', { name: 'Terre', exact: true }).click();
  await drag(page, [1, 15], [20, 16], 25);
  lv = await level(page);
  expect(lv.terrain.layers[0].textureId).toBe('dirt');

  await page.locator('[data-asset="table-ronde"]').click();
  await click(page, 5.2, 5.7);
  lv = await level(page);
  expect(lv.objects[0]).toMatchObject({ assetId: 'table-ronde', position: { x: 5, y: 6 } });

  // un geste de pinceau = une seule entrée d'historique
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  lv = await level(page);
  expect(lv.objects).toHaveLength(0);
  expect(lv.terrain.layers.length === 0 || Object.keys(lv.terrain.layers[0].chunks).length === 0).toBe(true);
  await page.keyboard.press('Control+Shift+z');
  await page.keyboard.press('Control+Shift+z');
  lv = await level(page);
  expect(lv.objects).toHaveLength(1);

  // sélection, déplacement, rotation, suppression
  await page.keyboard.press('v');
  await drag(page, [5, 6], [8, 6]);
  lv = await level(page);
  expect(lv.objects[0].position).toEqual({ x: 8, y: 6 });
  await page.keyboard.press('r');
  expect((await level(page)).objects[0].rotation).toBe(90);
  await page.keyboard.press('Delete');
  expect((await level(page)).objects).toHaveLength(0);
  expect(errors).toEqual([]);
});

test('glisser un objet depuis la bibliothèque', async ({ page }) => {
  await open(page);
  const tgt = await at(page, 10.2, 7.9);
  const dt = await page.evaluateHandle(() => new DataTransfer());
  await page.dispatchEvent('[data-asset="arbre"]', 'dragstart', { dataTransfer: dt });
  await page.dispatchEvent('canvas', 'dragover', { dataTransfer: dt, clientX: tgt.x, clientY: tgt.y });
  await page.dispatchEvent('canvas', 'drop', { dataTransfer: dt, clientX: tgt.x, clientY: tgt.y });
  const lv = await level(page);
  expect(lv.objects).toHaveLength(1);
  // arbre de 3×3 : centré au milieu d'une case
  expect(lv.objects[0]).toMatchObject({ assetId: 'arbre', position: { x: 10.5, y: 7.5 } });
});

test('export image Eryndral : taille connue, sans grille', async ({ page }) => {
  await open(page);
  await page.keyboard.press('w');
  await drag(page, [2, 2], [8, 6]);
  await page.getByRole('button', { name: 'Exporter' }).click();
  await expect(page.getByTestId('export-summary')).toContainText('3000 × 2000 px');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: "Télécharger l'image" }).click()]);
  expect(dl.suggestedFilename()).toMatch(/100px\.png$/);
  const png = readFileSync(await dl.path());
  // en-tête PNG : largeur et hauteur
  expect(png.readUInt32BE(16)).toBe(3000);
  expect(png.readUInt32BE(20)).toBe(2000);
});

async function roomWithDoorAndTorch(page: Page) {
  await open(page);
  await page.keyboard.press('w');
  await drag(page, [2, 2], [8, 6]);
  await page.keyboard.press('d');
  await click(page, 4.3, 6.05);
  await page.locator('[data-asset="torche"]').click();
  await click(page, 3.5, 2.5);
  await page.keyboard.press('Escape');
  const lv = await level(page);
  expect(lv.openings).toHaveLength(1);
  expect(lv.objects.map((o: any) => o.assetId)).toEqual(['torche']);
}

test('export Universal VTT : murs, porte et lumière de la torche', async ({ page }) => {
  await roomWithDoorAndTorch(page);
  await page.getByRole('button', { name: 'Exporter' }).click();
  await page.getByRole('button', { name: /Universal VTT/ }).click();
  await expect(page.getByTestId('export-summary')).toContainText('1 porte(s)');
  await expect(page.getByTestId('export-summary')).toContainText('dont 1 venant des torches');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Télécharger le .dd2vtt' }).click()]);
  expect(dl.suggestedFilename()).toBe('nouvelle-carte.dd2vtt');
  const vtt = JSON.parse(readFileSync(await dl.path(), 'utf8'));
  expect(vtt.resolution.pixels_per_grid).toBe(100);
  expect(vtt.portals).toHaveLength(1);
  expect(vtt.lights).toHaveLength(1);
  expect(vtt.lights[0].position).toEqual({ x: 3.5, y: 2.5 });
  expect(vtt.line_of_sight.length).toBeGreaterThan(0);
  const png = Buffer.from(vtt.image, 'base64');
  expect(png.readUInt32BE(16)).toBe(3000);
});

test('export scène Foundry : archive avec image, scène et mode d\'emploi', async ({ page }) => {
  await roomWithDoorAndTorch(page);
  await page.getByRole('button', { name: 'Exporter' }).click();
  await page.getByRole('button', { name: /Scène Foundry/ }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Télécharger la scène Foundry' }).click()]);
  expect(dl.suggestedFilename()).toBe('nouvelle-carte-foundry.zip');
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(readFileSync(await dl.path()));
  expect(Object.keys(zip.files).sort()).toEqual(['LISEZMOI.txt', 'cartographie-jdr/', 'cartographie-jdr/nouvelle-carte.webp', 'fvtt-Scene-nouvelle-carte.json']);
  const scene = JSON.parse(await zip.file('fvtt-Scene-nouvelle-carte.json')!.async('string'));
  expect(scene.background.src).toBe('cartographie-jdr/nouvelle-carte.webp');
  expect(scene.grid).toMatchObject({ type: 1, size: 100, distance: 1.5, units: 'm' });
  expect(scene.walls.filter((w: any) => w.door === 1)).toHaveLength(1);
  expect(scene.lights).toHaveLength(1);
});

test('fichier .carte : enregistrer puis rouvrir, avec une image importée', async ({ page, browser }) => {
  await open(page);
  // petite image PNG 400×200 générée dans la page
  const pngBytes = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 400;
    c.height = 200;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#c33';
    ctx.fillRect(0, 0, 400, 200);
    const b: Blob = await new Promise((r) => c.toBlob((x) => r(x!), 'image/png'));
    return Array.from(new Uint8Array(await b.arrayBuffer()));
  });
  await page.getByTestId('import-images').setInputFiles({ name: 'mon_chariot.png', mimeType: 'image/png', buffer: Buffer.from(pngBytes) });
  await expect(page.locator('.asset', { hasText: 'mon chariot' })).toBeVisible();
  const asset = await page.evaluate(() => window.__carto.store.getState().userAssets[0]);
  expect(asset.footprint).toEqual({ w: 2, h: 1 });
  await click(page, 6, 4);
  expect((await level(page)).objects).toHaveLength(1);
  await page.getByRole('textbox', { name: 'Nom de la carte' }).fill('Ferme');

  const [dl] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')]);
  expect(dl.suggestedFilename()).toBe('Ferme.carte');
  const file = await dl.path();

  // nouveau navigateur, stockage vide
  const ctx = await browser.newContext();
  const p2 = await ctx.newPage();
  await open(p2);
  await p2.getByRole('button', { name: 'Fichier' }).click();
  await p2.getByRole('menuitem', { name: 'Ouvrir…' }).click();
  await p2.getByTestId('open-carte').setInputFiles(file);
  await p2.waitForFunction(() => window.__carto.store.getState().doc.name === 'Ferme');
  const lv = await level(p2);
  expect(lv.objects).toHaveLength(1);
  expect(await p2.evaluate(() => window.__carto.store.getState().userAssets.map((a: any) => a.name))).toEqual(['mon chariot']);
  await ctx.close();
});

test('sauvegarde automatique : la carte revient après rechargement', async ({ page }) => {
  await open(page);
  await page.keyboard.press('w');
  await drag(page, [2, 2], [6, 6]);
  // on attend la vraie fin de la sauvegarde (la CI est lente), pas un délai fixe
  const t0 = await page.evaluate(() => Date.now());
  await page.waitForFunction((t) => (window.__carto.store.getState().lastSavedAt ?? 0) >= t, t0);
  await page.reload();
  await page.waitForFunction(() => window.__carto?.store.getState().doc.levels[0].walls.length === 1);
});

test('falaise : tracer, inverser, annuler', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await page.keyboard.press('k');
  await drag(page, [4, 4], [12, 6], 20);
  let lv = await level(page);
  expect(lv.cliffs).toHaveLength(1);
  expect(lv.cliffs[0].closed).toBe(false);
  expect(lv.cliffs[0].flip).toBe(false);

  // sélection puis F : le côté bas s'inverse
  await page.keyboard.press('v');
  await click(page, 8, 5);
  expect(await page.evaluate(() => window.__carto.store.getState().selection)).toEqual([{ kind: 'cliff', id: lv.cliffs[0].id }]);
  await page.keyboard.press('f');
  lv = await level(page);
  expect(lv.cliffs[0].flip).toBe(true);

  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  lv = await level(page);
  expect(lv.cliffs).toHaveLength(0);
  expect(errors).toEqual([]);
});

test('carte de région : rivière, semis de montagnes, texte', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  // tracé : une rivière
  await page.keyboard.press('p');
  await drag(page, [3, 3], [12, 9], 15);
  let lv = await level(page);
  expect(lv.paths).toHaveLength(1);
  expect(lv.paths[0].kind).toBe('river');

  // semis de montagnes : plusieurs symboles, rangés du haut vers le bas
  await page.keyboard.press('s');
  await page.evaluate(() => {
    const s = window.__carto.store.getState();
    s.set({ scatter: { ...s.scatter, setId: 'montagnes', radius: 3, density: 1 } });
  });
  await drag(page, [15, 5], [22, 8], 10);
  lv = await level(page);
  const mountains = lv.objects.filter((o: any) => o.assetId.startsWith('r-montagne'));
  expect(mountains.length).toBeGreaterThan(3);
  const ys = mountains.map((o: any) => o.position.y);
  expect([...ys].sort((a, b) => a - b)).toEqual(ys);
  // un seul geste = une seule annulation
  await page.keyboard.press('Control+z');
  lv = await level(page);
  expect(lv.objects.filter((o: any) => o.assetId.startsWith('r-montagne'))).toHaveLength(0);

  // texte : posé, renommé dans le panneau
  await page.keyboard.press('t');
  await click(page, 10, 14);
  await page.locator('[data-label-input]').fill('Val de Brume');
  lv = await level(page);
  expect(lv.labels).toHaveLength(1);
  expect(lv.labels[0].text).toBe('Val de Brume');
  expect(errors).toEqual([]);
});

test('générer un donjon puis le retoucher', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await page.getByRole('button', { name: 'Générer…' }).click();
  await page.getByRole('group', { name: 'Type de carte à générer' }).getByRole('button', { name: 'Donjon', exact: true }).click();
  await page.getByLabel('Graine').fill('e2e-crypte');
  await page.getByRole('group', { name: 'Pour quelle table virtuelle ?' }).getByRole('button', { name: /^Autre/ }).click();
  await page.getByRole('button', { name: 'Générer la carte' }).click();
  // en intégration continue (WebGL logiciel), le premier rendu de la carte générée est lent
  await expect(page.locator('.dialog')).toHaveCount(0, { timeout: 120_000 });
  let lv = await level(page);
  expect(lv.walls.length).toBeGreaterThan(2);
  expect(lv.openings.length).toBeGreaterThan(1);
  expect(lv.objects.length).toBeGreaterThan(10);
  const name = await page.evaluate(() => window.__carto.store.getState().doc.name);
  expect(name).not.toBe('Nouvelle carte');
  // même graine = même plan
  const walls = JSON.stringify(lv.walls.map((w: any) => w.points));
  await page.getByRole('button', { name: 'Générer…' }).click();
  await page.getByLabel('Graine').fill('e2e-crypte');
  await page.getByRole('group', { name: 'Pour quelle table virtuelle ?' }).getByRole('button', { name: /^Autre/ }).click();
  await page.getByRole('button', { name: 'Générer la carte' }).click();
  // en intégration continue (WebGL logiciel), le premier rendu de la carte générée est lent
  await expect(page.locator('.dialog')).toHaveCount(0, { timeout: 120_000 });
  lv = await level(page);
  expect(JSON.stringify(lv.walls.map((w: any) => w.points))).toBe(walls);
  // c'est une carte normale : on peut annuler une retouche
  const before = lv.objects.length;
  await page.evaluate(() => window.__carto.store.getState().edit((l: any) => { l.objects.pop(); }));
  expect((await level(page)).objects.length).toBe(before - 1);
  await page.keyboard.press('Control+z');
  expect((await level(page)).objects.length).toBe(before);
  expect(errors).toEqual([]);
});
