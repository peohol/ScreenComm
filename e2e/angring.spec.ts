import { expect, test } from '@playwright/test';
import { limInnBilde } from '../src/test/nettleser';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.dokument')).toBeFocused();
  await page.keyboard.type('Første');
  await limInnBilde(page, 300, 150);
  await expect(page.locator('.tegning')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await page.keyboard.type('Andre avsnitt');
});

test('«Gjør om» uten noe å gjøre om endrer ingenting', async ({ page }) => {
  const dokument = page.locator('.dokument');
  for (const tast of ['Control+Shift+z', 'Control+y']) {
    await page.keyboard.press(tast);
    await expect(dokument).toContainText('Andre avsnitt');
  }
  await page.keyboard.press('Control+z');
  await expect(dokument).not.toContainText('Andre avsnitt');
  await page.keyboard.press('Control+Shift+z');
  await expect(dokument).toContainText('Andre avsnitt');
});

test('Ctrl+Z i et åpent vindu endrer ikke dokumentet', async ({ page }) => {
  const dokument = page.locator('.dokument');
  const vindu = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Dokumenter' }).click();
  await expect(vindu).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(dokument).toContainText('Andre avsnitt');
  await page.keyboard.press('Escape');
  await expect(vindu).toBeHidden();

  const tittel = page.getByRole('textbox', { name: /tittel/i }).first();
  await tittel.focus();
  await page.keyboard.press('Control+z');
  await expect(dokument).toContainText('Andre avsnitt');
});

test('Ctrl+Z med fokus på en knapp i linjen angrer i appens historikk', async ({ page }) => {
  const dokument = page.locator('.dokument');
  await page.getByRole('button', { name: 'Angre' }).focus();
  await page.keyboard.press('Control+z');
  await expect(dokument).not.toContainText('Andre avsnitt');
  await page.getByRole('button', { name: 'Gjør om' }).click();
  await expect(dokument).toContainText('Andre avsnitt');
});
