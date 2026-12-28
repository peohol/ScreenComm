import { expect, test } from '@playwright/test';

const PDFKODE = '**/assets/pdf-*.js';

test('PDF-koden hentes i bakgrunnen, så eksporten virker også når filene er byttet ut', async ({
  page,
}) => {
  const hentet = page.waitForResponse(PDFKODE);
  await page.goto('/');
  await expect(page.locator('.dokument')).toBeFocused();
  await (await hentet).finished();
  // Som etter en ny publisering: de gamle filene finnes ikke lenger.
  await page.route('**/assets/**', (rute) => rute.fulfill({ status: 404 }));

  await page.keyboard.type('Hei');
  await page.getByRole('button', { name: 'Eksporter' }).click();
  const nedlasting = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Last ned PDF' }).click();
  expect((await nedlasting).suggestedFilename()).toBe('Hei.pdf');
});

test('mangler PDF-koden, får brukeren vite hva som må gjøres', async ({ page }) => {
  await page.route(PDFKODE, (rute) => rute.fulfill({ status: 404 }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Eksporter' }).click();
  await page.getByRole('button', { name: 'Last ned PDF' }).click();
  await expect(page.getByRole('alert')).toContainText('last siden på nytt');

  // Er det bare et brudd på nettet, virker det igjen uten ny lasting der nettleseren tillater det.
  await page.unroute(PDFKODE);
  const nedlasting = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Prøv igjen' }).click();
  expect((await nedlasting).suggestedFilename()).toBe('Uten tittel.pdf');
});
