import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { lesPdf } from '../src/test/nettleser';

/** Legger et skjermbilde på utklippstavlen slik nettleseren gjør det, og limer inn. */
const limInnBilde = (page: Page, bredde: number, hoyde: number) =>
  page.evaluate(
    async ([bredde, hoyde]) => {
      const flate = new OffscreenCanvas(bredde, hoyde);
      const ctx = flate.getContext('2d') as OffscreenCanvasRenderingContext2D;
      ctx.fillStyle = '#336699';
      ctx.fillRect(0, 0, bredde, hoyde);
      const data = new DataTransfer();
      data.items.add(new File([await flate.convertToBlob()], 'image.png', { type: 'image/png' }));
      document.activeElement?.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
      );
    },
    [bredde, hoyde] as const,
  );

test('fra blankt ark til gjenåpnet PDF, uten mus og uten oppsett', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.dokument')).toBeFocused();
  await page.keyboard.type('Blåbær, øvelse og mål');

  await limInnBilde(page, 1920, 1080);
  await expect(page.locator('.tegning')).toHaveCount(1);
  // Enter går fra bildet til teksten under.
  await page.keyboard.press('Enter');
  await page.keyboard.type('Mellom bildene');
  await limInnBilde(page, 390, 844);
  await expect(page.locator('.tegning')).toHaveCount(2);
  await page.keyboard.press('Enter');
  await page.keyboard.type('Til slutt');

  // Teksten, bildet og teksten før det angres hver for seg, og kommer tilbake.
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator('.tegning')).toHaveCount(2);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator('.tegning')).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(page.locator('.dokument')).toContainText('Til slutt');

  const nedlasting = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Eksporter PDF' }).click();
  const fil = await nedlasting;
  expect(fil.suggestedFilename()).toBe('Uten tittel.pdf');
  const sider = await lesPdf(new Uint8Array(await readFile(await fil.path())));

  const tekst = sider.map((s) => s.tekst).join('');
  expect(tekst.replace(/\s+/g, ' ')).toMatch(/Blåbær, øvelse og mål ?Mellom bildene ?Til slutt/);
  expect(sider.flatMap((s) => s.bilder.map((b) => [b.bredde, b.hoyde]))).toEqual([
    [1920, 1080],
    [390, 844],
  ]);
});
