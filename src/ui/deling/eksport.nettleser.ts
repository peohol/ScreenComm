import { expect, test } from '@playwright/test';
import { visTesteksport } from '../../test/nettleser';
import { testdokument } from '../../test/testdokument';

test('viser arkene og hva som fjernes, laster ned og lukkes med Escape', async ({ page }) => {
  await visTesteksport(page, testdokument);
  await expect(page.getByRole('img', { name: 'Side 1 av 2' })).toHaveAttribute('data-tegnet');
  const utelatt = page.getByRole('complementary');
  await expect(utelatt).toContainText('Bilde 1');
  await expect(utelatt).toContainText('1 sladdet område');
  await expect(utelatt).toContainText('Kommentar «Skal ikke deles.», utenfor utsnittet');

  const nedlasting = page.waitForEvent('download');
  await page.keyboard.press('Enter');
  expect((await nedlasting).suggestedFilename()).toBe('Tilbakemelding på påmeldingen.pdf');
  await expect(page.getByRole('status')).toContainText('laster ned');

  await page.keyboard.press('Escape');
  await expect(page.getByText('Lukket')).toBeVisible();
});

test('forklarer hvorfor delingen er stoppet, og laster ikke ned noe', async ({ page }) => {
  let lastetNed = false;
  page.on('download', () => {
    lastetNed = true;
  });
  await visTesteksport(page, testdokument, 'feil maal');
  await expect(page.getByRole('alert')).toContainText('Ingenting er delt');
  await page.getByRole('button', { name: 'Prøv igjen' }).click();
  await expect(page.getByRole('alert')).toContainText('Bilde 1');
  expect(lastetNed).toBe(false);
});

test('kopierer prompten, og bildene kan lastes ned til den', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await visTesteksport(page, testdokument);
  await page.getByRole('radio', { name: 'Prompt' }).check();
  const vist = await page.getByRole('textbox', { name: 'Prompt' }).inputValue();
  expect(vist).toContain('Kommentar 3: Rutenettpunktet fra sak #1.');
  // Enter virker rett fra formatvalget.
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toHaveText(
    'Prompten er kopiert. Husk å legge ved bildene.',
  );
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(vist);

  const nedlasting = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Last ned bildene' }).click();
  expect((await nedlasting).suggestedFilename()).toBe('Tilbakemelding på påmeldingen – bilder.zip');
});

test('merker prompten når nettleseren ikke lar appen kopiere', async ({ page }) => {
  await visTesteksport(page, testdokument);
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.getByRole('radio', { name: 'Prompt' }).check();
  await page.getByRole('button', { name: 'Kopier prompt' }).click();
  await expect(page.getByRole('alert')).toContainText('teksten er merket');
  const felt = page.getByRole('textbox', { name: 'Prompt' });
  await expect(felt).toBeFocused();
  expect(
    await felt.evaluate((f: HTMLTextAreaElement) => [f.selectionStart, f.selectionEnd]),
  ).toEqual([0, (await felt.inputValue()).length]);
  await expect(page.getByRole('button', { name: 'Prøv igjen' })).toBeVisible();
});

test('kopierer eller laster ned bildet som er valgt', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await visTesteksport(page, testdokument);
  await page.getByRole('radio', { name: 'PNG' }).check();
  await expect(page.getByRole('radio', { name: 'Bilde 1' })).toBeChecked();
  await page.getByRole('radio', { name: 'Bilde 2' }).check();
  const nedlasting = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Last ned PNG' }).click();
  expect((await nedlasting).suggestedFilename()).toBe(
    'Tilbakemelding på påmeldingen – bilde 2.png',
  );

  await page.getByRole('button', { name: 'Kopier bildet' }).click();
  await expect(page.getByRole('status')).toHaveText('Bildet er kopiert.');
  const bredde = await page.evaluate(async () => {
    const [del] = await navigator.clipboard.read();
    return (await createImageBitmap((await del?.getType('image/png')) as Blob)).width;
  });
  // Utsnittet på 1200 piksler og margene rundt.
  expect(bredde).toBeGreaterThan(1200);
  expect(bredde).toBeLessThan(1300);
});

test('viser hvorfor kopieringen av et bilde er stoppet', async ({ page }) => {
  await visTesteksport(page, testdokument, 'feil maal');
  await page.getByRole('radio', { name: 'PNG' }).check();
  await page.getByRole('button', { name: 'Kopier bildet' }).click();
  await expect(page.getByRole('alert')).toContainText('Bilde 1 har ikke de målene');
});

test('foreslår formatet brukeren delte i sist', async ({ page }) => {
  await visTesteksport(page, testdokument);
  await page.getByRole('radio', { name: 'Markdown' }).check();
  const nedlasting = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Last ned Markdown' }).click();
  await nedlasting;
  await expect(page.getByRole('status')).toContainText('laster ned');
  await visTesteksport(page, testdokument);
  await expect(page.getByRole('button', { name: 'Last ned Markdown' })).toBeFocused();
});
