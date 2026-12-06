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
const at = (page: Page, x: number, y: number) => page.evaluate(([x, y]) => window.__carto.view.cellToClient(x, y), [x, y] as const);
async function click(page: Page, x: number, y: number) {
  const p = await at(page, x, y);
  await page.mouse.click(p.x, p.y);
}
async function dblclick(page: Page, x: number, y: number) {
  const p = await at(page, x, y);
  await page.mouse.dblclick(p.x, p.y);
}
const docInfo = (page: Page) =>
  page.evaluate(() => {
    const d = window.__carto.store.getState().doc;
    return { id: d.id as string, name: d.name as string, parentId: d.parentId as string | undefined, objects: d.levels[0].objects as any[], labels: d.labels };
  });
const waitName = (page: Page, name: string) => page.waitForFunction((n) => window.__carto.store.getState().doc.name === n, name, { timeout: 60_000 });

test('atlas : relier un village et une grotte, entrer, remonter, vue joueur, fichier', async ({ page, browser }) => {
  // long parcours : trois cartes générées, un rechargement, un second navigateur
  // sur la CI (WebGL logiciel, deux workers) ce parcours prend de 5 à 8 min selon la machine
  test.setTimeout(process.env.CI ? 720_000 : 240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);

  // carte de région vierge
  await page.getByRole('button', { name: 'Fichier' }).click();
  await page.getByRole('menuitem', { name: /Nouvelle carte/ }).click();
  await page.getByRole('button', { name: 'Carte de région' }).click();
  await page.locator('.dialog').getByRole('textbox', { name: 'Nom', exact: true }).fill("Royaume d'Eryn");
  await page.getByLabel('Largeur (cases)').fill('30');
  await page.getByLabel('Hauteur (cases)').fill('20');
  await page.getByRole('group', { name: 'Pour quelle table virtuelle ?' }).getByRole('button', { name: /^Autre/ }).click();
  await page.getByRole('button', { name: 'Créer la carte' }).click();
  await expect(page.locator('.dialog')).toHaveCount(0, { timeout: 60_000 });
  const region = await docInfo(page);

  // un village (avec son nom juste dessous) et une grotte
  await page.evaluate(() => {
    const st = window.__carto.store.getState();
    st.edit((lv: any) => {
      const objects = lv.layers.find((l: any) => l.kind === 'objects').id;
      const labels = lv.layers.find((l: any) => l.kind === 'labels').id;
      lv.objects.push({ id: 'village', layerId: objects, assetId: 'r-village', position: { x: 10, y: 8 }, rotation: 0, scale: 1.5, mirror: false, blocksSight: false });
      lv.objects.push({ id: 'grotte', layerId: objects, assetId: 'r-grotte', position: { x: 20, y: 12 }, rotation: 0, scale: 1.5, mirror: false, blocksSight: false });
      lv.labels.push({ id: 'nom', layerId: labels, position: { x: 10, y: 9.4 }, text: 'Brumeval', style: 'place', size: 0.7, rotation: 0, curve: 0 });
    });
  });

  // sélection du village : le panneau propose un plan de village nommé d'après le lieu
  await page.keyboard.press('v');
  await click(page, 10, 7.9);
  const panel = page.getByTestId('link-panel');
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('textbox', { name: 'Nom de la carte reliée' })).toHaveValue('Brumeval');
  await expect(panel.getByRole('combobox', { name: 'Type de carte reliée' })).toHaveValue('village');
  await panel.getByRole('combobox', { name: 'Taille de la carte reliée' }).selectOption('small');
  await panel.getByRole('button', { name: 'Créer la carte reliée' }).click();
  await waitName(page, 'Brumeval');
  const town = await docInfo(page);
  expect(town.parentId).toBe(region.id);
  expect(town.objects.length).toBeGreaterThan(10); // village généré

  // fil d'Ariane
  const bar = page.getByRole('navigation', { name: 'Atlas : cartes reliées' });
  await expect(bar).toContainText("Royaume d'Eryn");
  await expect(bar).toContainText('Brumeval');
  await bar.getByRole('button', { name: "Royaume d'Eryn" }).click();
  await waitName(page, "Royaume d'Eryn");
  let r = await docInfo(page);
  expect(r.objects.find((o) => o.id === 'village').link).toEqual({ mapId: town.id });

  // double-clic sur le village : on y entre ; « Remonter » ramène à la région
  await page.mouse.move(0, 0);
  const p = await at(page, 10, 8);
  await page.mouse.move(p.x, p.y);
  await expect(page.getByTestId('link-hint')).toContainText('Brumeval');
  await dblclick(page, 10, 8);
  await waitName(page, 'Brumeval');
  await bar.getByRole('button', { name: /Remonter/ }).click();
  await waitName(page, "Royaume d'Eryn");

  // la grotte : caverne générée, puis lien réservé au MJ
  await page.keyboard.press('v');
  await click(page, 20, 12);
  await expect(panel.getByRole('combobox', { name: 'Type de carte reliée' })).toHaveValue('cave');
  await panel.getByRole('textbox', { name: 'Nom de la carte reliée' }).fill('Antre du ver');
  await panel.getByRole('combobox', { name: 'Taille de la carte reliée' }).selectOption('small');
  await panel.getByRole('button', { name: 'Créer la carte reliée' }).click();
  await waitName(page, 'Antre du ver');
  const lair = await docInfo(page);
  await bar.getByRole('button', { name: /Remonter/ }).click();
  await waitName(page, "Royaume d'Eryn");
  await click(page, 20, 12);
  await panel.getByRole('checkbox', { name: 'Lien réservé au MJ' }).check();
  r = await docInfo(page);
  expect(r.objects.find((o) => o.id === 'grotte').link).toEqual({ mapId: lair.id, gmOnly: true });
  // raccourci « Cartes reliées » : les deux cartes en vue MJ
  await expect(bar.getByRole('combobox', { name: 'Descendre vers une carte reliée' }).locator('option')).toHaveCount(3);

  // vue joueur : la grotte ne mène nulle part, le village si
  await page.getByRole('button', { name: 'Vue joueur' }).click();
  await expect(bar.getByRole('combobox', { name: 'Descendre vers une carte reliée' }).locator('option')).toHaveCount(2);
  await dblclick(page, 20, 12);
  await page.waitForTimeout(500);
  expect((await docInfo(page)).name).toBe("Royaume d'Eryn");
  const t0 = await page.evaluate(() => Date.now());
  await dblclick(page, 10, 8);
  await waitName(page, 'Brumeval');
  await page.getByRole('button', { name: 'Vue MJ' }).click();

  // rechargement : on revient sur Brumeval, le fil d'Ariane aussi
  await page.waitForFunction((t) => (window.__carto.store.getState().lastSavedAt ?? 0) >= t, t0, { timeout: 60_000 });
  await page.reload();
  await page.waitForFunction(() => window.__carto?.store.getState().doc.name === 'Brumeval', null, { timeout: 60_000 });
  await expect(bar.getByRole('button', { name: "Royaume d'Eryn" })).toBeVisible();

  // le fichier .carte emporte tout l'atlas
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120_000 }), page.keyboard.press('Control+s')]);
  expect(dl.suggestedFilename()).toBe('Brumeval.carte');
  await expect(page.getByRole('status')).toContainText('2 cartes reliées');
  const file = await dl.path();

  const ctx = await browser.newContext();
  const p2 = await ctx.newPage();
  await open(p2);
  await p2.getByRole('button', { name: 'Fichier' }).click();
  await p2.getByRole('menuitem', { name: 'Ouvrir…' }).click();
  await p2.getByTestId('open-carte').setInputFiles(file);
  await waitName(p2, 'Brumeval');
  const bar2 = p2.getByRole('navigation', { name: 'Atlas : cartes reliées' });
  await bar2.getByRole('button', { name: "Royaume d'Eryn" }).click();
  await waitName(p2, "Royaume d'Eryn");
  await dblclick(p2, 20, 12);
  await waitName(p2, 'Antre du ver');
  // la liste des cartes montre l'arbre de l'atlas
  await p2.getByRole('button', { name: 'Fichier' }).click();
  await p2.getByRole('menuitem', { name: 'Ouvrir…' }).click();
  await expect(p2.locator('.maplist li[data-depth="1"]')).toHaveCount(2);
  await ctx.close();

  expect(errors).toEqual([]);
});
