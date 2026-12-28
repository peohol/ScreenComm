import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { lesPdf, limInnBilde } from '../src/test/nettleser';

/** Drar fra målet til der boksen skal stå, i andeler av bildet som er valgt. */
async function pek(page: Page, fra: [number, number], til: [number, number]) {
  const flate = await page.locator('figure:has(.tegning[data-valgt]) .bildeflate').boundingBox();
  if (!flate) throw new Error('Ingen valgt illustrasjon');
  const punkt = ([x, y]: [number, number]) =>
    [flate.x + x * flate.width, flate.y + y * flate.height] as const;
  await page.mouse.move(...punkt(fra));
  await page.mouse.down();
  await page.mouse.move(...punkt(til), { steps: 4 });
  await page.mouse.up();
}

test('lim inn, pek, skriv og gå videre til neste skjermbilde, og finn alt igjen i PDF-en', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('.dokument')).toBeFocused();

  // Ingen klikk mellom innliming, peking, skriving og neste bilde.
  await limInnBilde(page, 1600, 900);
  await expect(page.locator('.tegning[data-valgt]')).toHaveCount(1);
  await pek(page, [0.2, 0.3], [0.5, 0.5]);
  await page.keyboard.type('Større knapp');
  await page.keyboard.press('ControlOrMeta+Enter');
  await page.keyboard.type('Gjelder begge sidene');

  await limInnBilde(page, 1200, 600);
  await expect(page.locator('.tegning')).toHaveCount(2);
  await expect(page.locator('figure').nth(1).locator('.tegning[data-valgt]')).toHaveCount(1);
  await pek(page, [0.8, 0.2], [0.4, 0.6]);
  await page.keyboard.type('Bytt ikon');
  await page.keyboard.press('Escape');

  const nedlasting = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Eksporter' }).click();
  await page.getByRole('button', { name: 'Last ned PDF' }).click();
  const sider = await lesPdf(new Uint8Array(await readFile(await (await nedlasting).path())));
  const tekst = sider.map((s) => s.tekst).join(' ');
  expect(tekst).toContain('Større knapp');
  expect(tekst).toContain('Bytt ikon');
  expect(tekst).toContain('Gjelder begge sidene');
  // Boksen og pekeren er baner over bildet, ikke bakt inn i pikslene.
  expect(sider.flatMap((s) => s.bilder.map((b) => b.bredde))).toEqual([1600, 1200]);
  expect(sider.reduce((sum, s) => sum + s.antallBaner, 0)).toBeGreaterThanOrEqual(4);
});

test('markeringer og valgene for verktøyene finnes igjen etter at siden er lastet på nytt', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('.dokument')).toBeFocused();
  await limInnBilde(page, 1600, 900);
  await page.getByRole('button', { name: 'Rektangel', exact: true }).click();
  await pek(page, [0.2, 0.3], [0.5, 0.5]);
  await expect(page.getByRole('button', { name: /^Rektangel/, pressed: true })).toHaveCount(2);
  await expect(page.getByText('Lagret', { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.locator('.tegning')).toHaveCount(1);
  await page.locator('.tegning').click({ position: { x: 5, y: 5 } });
  await expect(page.locator('.objekt')).toHaveCount(1);
  await expect(
    page
      .getByRole('toolbar', { name: 'Markeringer' })
      .getByRole('button', { name: 'Rektangel', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
});

test.describe('arbeid går ikke tapt', () => {
  const bilder = (page: Page) => page.locator('.tegning');
  const markeringer = (page: Page) => page.locator('.objekt');

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.dokument')).toBeFocused();
    await limInnBilde(page, 1600, 900);
    await expect(page.locator('.tegning[data-valgt]')).toHaveCount(1);
    await pek(page, [0.2, 0.3], [0.5, 0.5]);
    await page.keyboard.type('Tekst en');
    await page.keyboard.press('Escape');
  });

  test('klipp ut, kopier og slett gjelder markeringen når den er valgt', async ({ page }) => {
    for (const tast of ['x', 'c']) {
      await page.keyboard.press(`ControlOrMeta+${tast}`);
      await expect(markeringer(page)).toHaveCount(1);
    }
    for (const tast of ['Backspace', 'ControlOrMeta+Backspace', 'Shift+Delete']) {
      await page.keyboard.press(tast);
      await expect(markeringer(page)).toHaveCount(0);
      await expect(bilder(page)).toHaveCount(1);
      await page.keyboard.press('ControlOrMeta+z');
      await expect(markeringer(page)).toHaveCount(1);
      await markeringer(page).focus();
    }
  });

  test('et bilde som slettes rett etter skriving, kommer tilbake med boksen', async ({ page }) => {
    await page.keyboard.press('Escape');
    await page.keyboard.press('Backspace');
    await expect(bilder(page)).toHaveCount(0);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(bilder(page)).toHaveCount(1);
    await expect(page.locator('.tegning')).toContainText('Tekst en');
  });

  test('tastaturet virker videre når bildet forsvinner mens en markering har fokus', async ({
    page,
  }) => {
    await markeringer(page).focus();
    await page.keyboard.press('Escape');
    await page.keyboard.press('ControlOrMeta+x');
    await expect(bilder(page)).toHaveCount(0);
    await expect(page.locator('.dokument')).toBeFocused();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(bilder(page)).toHaveCount(1);
    await expect(markeringer(page)).toHaveCount(1);
  });

  test('tastaturet virker videre når bildet slettes fra menyen på håndtaket', async ({ page }) => {
    await page.getByRole('button', { name: 'Flytt bilde 1' }).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('menuitem', { name: 'Slett bilde' }).press('Enter');
    await expect(bilder(page)).toHaveCount(0);
    await expect(page.locator('.dokument')).toBeFocused();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(bilder(page)).toHaveCount(1);
  });
});
