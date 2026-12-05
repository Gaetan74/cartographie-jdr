import { readFileSync } from 'node:fs';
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
const notes = (page: Page) => page.evaluate(() => window.__carto.store.getState().doc.levels[0].notes as any[]);
/** Repères dessinés sur la carte (conteneur des notes de la scène de l'éditeur) */
const drawnPins = (page: Page) =>
  page.evaluate(async () => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return (window.__carto.view as any).scene.notesRoot.children.length as number;
  });

test('notes du MJ : repères numérotés, lieu suivi, vue joueur, Foundry, livret', async ({ page }) => {
  test.setTimeout(process.env.CI ? 360_000 : 120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);

  // un coffre sur la carte vierge
  await page.evaluate(() => {
    window.__carto.store.getState().edit((lv: any) => {
      const objects = lv.layers.find((l: any) => l.kind === 'objects').id;
      lv.objects.push({ id: 'coffre1', layerId: objects, assetId: 'coffre', position: { x: 10.5, y: 8.5 }, rotation: 0, scale: 1, mirror: false, blocksSight: false });
    });
  });

  // 1. repère libre, numéroté 1
  await page.keyboard.press('n');
  await expect(page.getByLabel('Liste des notes')).toContainText('Aucune note');
  await click(page, 4, 4);
  const editor = page.getByTestId('note-editor');
  await expect(editor).toBeVisible();
  await expect(editor.getByLabel('Numéro du repère')).toHaveValue('1');
  await editor.getByLabel('Titre de la note').fill('Entrée');
  await editor.getByLabel('Texte de la note').fill('Un escalier humide.\n- Piège : fil tendu');
  await editor.getByLabel('Texte de la note').evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(0, 19));
  await editor.getByRole('button', { name: 'Gras' }).click();
  await editor.getByRole('button', { name: 'Aperçu' }).click();
  await expect(editor.getByTestId('note-preview').locator('strong')).toContainText('Un escalier humide.');

  // 2. clic sur le coffre : note n° 2 rattachée, titre = nom de l'objet
  await click(page, 10.5, 8.5);
  await expect(editor.getByLabel('Numéro du repère')).toHaveValue('2');
  await expect(editor).toContainText('Suit');
  let list = await notes(page);
  expect(list).toHaveLength(2);
  expect(list[1].anchor).toEqual({ kind: 'object', id: 'coffre1' });
  expect(list[0].text).toContain('**Un escalier humide.**');

  // 3. déplacer le coffre : sa note suit
  await page.keyboard.press('v');
  const from = await at(page, 10.7, 8.9);
  const to = await at(page, 14.7, 10.9);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
  list = await notes(page);
  const coffre = await page.evaluate(() => window.__carto.store.getState().doc.levels[0].objects[0].position);
  expect(coffre.x).toBeGreaterThan(13);
  expect(list[1].position.x - 10.5).toBeCloseTo(coffre.x - 10.5, 1);
  expect(list[0].position).toEqual({ x: 4, y: 4 });

  // 4. la liste du panneau Notes et le centrage
  await page.keyboard.press('n');
  const panel = page.getByLabel('Liste des notes');
  await expect(panel.locator('.noteitem')).toHaveCount(2);
  await panel.getByRole('button', { name: /Entrée/ }).click();
  await expect(page.getByTestId('note-editor').getByLabel('Titre de la note')).toHaveValue('Entrée');

  // 5. vue joueur : rien, sauf les notes marquées visibles
  expect(await drawnPins(page)).toBe(2);
  await page.getByRole('button', { name: 'Vue joueur' }).click();
  expect(await drawnPins(page)).toBe(0);
  await page.getByRole('button', { name: 'Vue MJ' }).click();
  await page.evaluate(() => window.__carto.store.getState().edit((lv: any) => void (lv.notes[0].playerVisible = true)));
  await page.getByRole('button', { name: 'Vue joueur' }).click();
  expect(await drawnPins(page)).toBe(1);
  await page.getByRole('button', { name: 'Vue MJ' }).click();

  // 6. export Foundry : macro du journal et des épingles
  await page.getByRole('button', { name: 'Exporter' }).click();
  await page.getByRole('button', { name: /Scène Foundry v12/ }).click();
  await expect(page.getByLabel('Notes MJ dans la scène Foundry')).toBeChecked();
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120_000 }), page.getByRole('button', { name: 'Télécharger la scène Foundry' }).click()]);
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(readFileSync(await dl.path()));
  const names = Object.keys(zip.files);
  const macroName = names.find((n) => n.startsWith('macro-notes-mj-'))!;
  expect(macroName).toBeTruthy();
  const macro = await zip.file(macroName)!.async('string');
  expect(macro).toContain('2. ');
  expect(macro).toContain('JournalEntry.create');
  const scene = JSON.parse(await zip.file(names.find((n) => n.startsWith('fvtt-Scene-'))!)!.async('string'));
  expect(scene.notes).toEqual([]); // pas d'épingle orpheline visible des joueurs
  expect(await zip.file('LISEZMOI.txt')!.async('string')).toContain('Notes du MJ (2)');

  // 7. livret du MJ en HTML
  await page.getByRole('button', { name: 'Livret du MJ…' }).click();
  await expect(page.getByTestId('book-summary')).toContainText('2 notes');
  await page.getByRole('checkbox', { name: 'Plan numéroté de chaque carte' }).uncheck();
  const [book] = await Promise.all([page.waitForEvent('download', { timeout: 120_000 }), page.getByRole('button', { name: 'Page HTML' }).click()]);
  const html = readFileSync(await book.path(), 'utf8');
  expect(html).toContain('<strong>Un escalier humide.</strong>');
  expect(html.match(/class="note"/g)).toHaveLength(2);

  // 8. supprimer le coffre : la note reste, détachée
  await page.keyboard.press('v');
  await page.getByRole('button', { name: 'Cadrer la carte' }).click(); // la liste a centré la vue sur la note 1
  const c = await page.evaluate(() => window.__carto.store.getState().doc.levels[0].objects[0].position);
  await click(page, c.x + 0.3, c.y + 0.35);
  await page.keyboard.press('Delete');
  list = await notes(page);
  expect(list).toHaveLength(2);
  expect(list[1].anchor).toBeUndefined();
  expect(errors).toEqual([]);
});
