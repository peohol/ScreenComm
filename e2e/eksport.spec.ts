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

test('mangler PDF-koden, ber appen om ny lasting, og arbeidet er på plass etterpå', async ({
  page,
}) => {
  await page.route(PDFKODE, (rute) => rute.fulfill({ status: 404 }));
  await page.goto('/');
  await expect(page.locator('.dokument')).toBeFocused();
  await page.keyboard.type('Hei');
  await expect(page.locator('.lagringsstatus')).toHaveAttribute('data-status', 'lagret');
  await page.getByRole('button', { name: 'Eksporter' }).click();
  await page.getByRole('button', { name: 'Last ned PDF' }).click();
  await expect(page.getByRole('alert')).toContainText('ny versjon');

  await page.unroute(PDFKODE);
  await page.getByRole('button', { name: 'Last siden på nytt' }).click();
  await expect(page.locator('.dokument')).toHaveText('Hei');
  await page.getByRole('button', { name: 'Eksporter' }).click();
  const nedlasting = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Last ned PDF' }).click();
  expect((await nedlasting).suggestedFilename()).toBe('Hei.pdf');
});

test('uten nett kan eksporten prøves igjen når nettet er tilbake', async ({ page, context }) => {
  await page.route(PDFKODE, (rute) => rute.abort());
  await page.goto('/');
  await expect(page.locator('.dokument')).toBeFocused();
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Eksporter' }).click();
  await page.getByRole('button', { name: 'Last ned PDF' }).click();
  await expect(page.getByRole('alert')).toContainText('uten nett');
  await expect(page.getByRole('button', { name: 'Prøv igjen' })).toBeVisible();
});
