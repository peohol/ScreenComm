import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { lesPng, limInnBilde } from '../src/test/nettleser';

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

test('prompten har det siste som ble skrevet, og kopieres med ett klikk neste gang', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const kvittering = page.getByRole('dialog').getByRole('status');
  await page.goto('/');
  await expect(page.locator('.dokument')).toBeFocused();
  await limInnBilde(page, 400, 300);
  await expect(page.locator('.tegning')).toHaveCount(1);
  await page.keyboard.type('Gjør knappen');
  await page.getByRole('button', { name: 'Eksporter' }).click();
  await page.getByRole('radio', { name: 'Prompt' }).check();
  await page.keyboard.press('Enter');
  await expect(kvittering).toContainText('Prompten er kopiert');

  // Fokus er tilbake der brukeren skrev, og formatet er husket.
  await page.keyboard.press('Escape');
  await page.keyboard.type(' større');
  await page.getByRole('button', { name: 'Eksporter' }).click();
  await page.keyboard.press('Enter');
  await expect(kvittering).toContainText('Prompten er kopiert');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'Teksten viser til Bilde 1. Bildet følger ikke med teksten og må legges ved.\n\n[Bilde 1]\n\nGjør knappen større\n',
  );
});

test('foreslår bildet som er valgt i dokumentet, som PNG', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.dokument')).toBeFocused();
  await page.getByRole('button', { name: 'Eksporter' }).click();
  await expect(page.getByRole('radio', { name: 'PNG' })).toBeDisabled();
  await page.keyboard.press('Escape');

  for (const [i, bredde] of [400, 300, 200].entries()) {
    await limInnBilde(page, bredde, 100);
    await expect(page.locator('.tegning')).toHaveCount(i + 1);
    await page.keyboard.press('Enter');
  }
  await page.locator('.tegning').nth(1).click();
  await page.getByRole('button', { name: 'Eksporter' }).click();
  await page.getByRole('radio', { name: 'PNG' }).check();
  await expect(page.getByRole('radio', { name: 'Bilde 2' })).toBeChecked();
  const nedlasting = page.waitForEvent('download');
  await page.keyboard.press('Enter');
  const fil = await nedlasting;
  expect(fil.suggestedFilename()).toBe('Uten tittel – bilde 2.png');
  // Bildet er 300 bredt. Margene er 12 punkt, altså 16 piksler i naturlig størrelse.
  expect(lesPng(await readFile(await fil.path())).bredde).toBe(332);
});

test('tekst i en boks på bildet er med selv om markøren fortsatt står i den', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.dokument')).toBeFocused();
  await limInnBilde(page, 1600, 900);
  const flate = await page.locator('.tegning[data-valgt]').boundingBox();
  if (!flate) throw new Error('Bildet er ikke valgt');
  await page.mouse.move(flate.x + 60, flate.y + 60);
  await page.mouse.down();
  await page.mouse.move(flate.x + 200, flate.y + 150, { steps: 4 });
  await page.mouse.up();
  await page.keyboard.type('Større knapp');

  await page.getByRole('button', { name: 'Eksporter' }).click();
  await page.getByRole('radio', { name: 'Prompt' }).check();
  await expect(page.getByRole('textbox', { name: 'Prompt' })).toHaveValue(
    /\[Bilde 1\]\nTekst på bildet: Større knapp\n/,
  );
});
