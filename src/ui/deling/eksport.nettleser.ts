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
