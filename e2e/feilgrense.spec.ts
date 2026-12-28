import { expect, type Page, test } from '@playwright/test';

const stoppet = (side: Page) => side.getByRole('heading', { name: 'Noe gikk galt' });
const tittel = (side: Page) => side.getByLabel('Tittel');

/** Verktøytipset er en vanlig del av grensesnittet, og stopper når nettleseren svikter her. */
async function utlosFeil(side: Page) {
  await side.evaluate(() => {
    HTMLElement.prototype.showPopover = () => {
      throw new Error('prøve');
    };
  });
  await side.getByRole('button', { name: 'Fet' }).hover();
  await expect(stoppet(side)).toBeFocused();
}

test('stopper grensesnittet, lagres arbeidet, og det er der etter ny lasting', async ({ page }) => {
  await page.goto('/');
  await tittel(page).fill('Trygt');
  await page.locator('.dokument').click();
  await page.keyboard.type('Første');
  await expect(page.getByText('Lagret', { exact: true })).toBeVisible();
  await page.keyboard.type(' og siste ord');
  await utlosFeil(page);
  await expect(page.getByRole('status')).toContainText('arbeidet ditt er lagret');
  await page.getByRole('button', { name: 'Last siden på nytt' }).click();
  await expect(tittel(page)).toHaveValue('Trygt');
  await expect(page.locator('.dokument')).toHaveText('Første og siste ord');

  await utlosFeil(page);
  await page.getByRole('button', { name: 'Åpne et tomt ark' }).click();
  await expect(tittel(page)).toHaveValue('');
  await page.getByRole('button', { name: 'Dokumenter' }).click();
  await expect(page.getByRole('list', { name: 'Lagrede dokumenter' })).toContainText('Trygt');
});

test('kan arbeidet ikke lagres når grensesnittet stopper, sies det, og filen kan lastes ned', async ({
  page,
}) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('sperret', 'SecurityError');
    };
  });
  await page.goto('/');
  await tittel(page).fill('Bare her');
  await utlosFeil(page);
  await expect(page.getByRole('status')).toContainText('ikke lagret');
  await expect(page.getByRole('button', { name: 'Åpne et tomt ark' })).toHaveCount(0);
  const [fil] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Last ned arbeidsfil' }).click(),
  ]);
  expect(fil.suggestedFilename()).toBe('Bare her.screencomm');
});

test('kan ikke appen starte, blir ikke siden blank', async ({ page }) => {
  await page.route('**/*.ttf', (rute) => rute.abort());
  await page.goto('/');
  await expect(stoppet(page)).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Ingen endringer er gått tapt');
  await page.unroute('**/*.ttf');
  await page.getByRole('button', { name: 'Last siden på nytt' }).click();
  await expect(page.locator('.dokument')).toBeFocused();
});
