import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';

/** Drar fra målet til der boksen skal stå, i andeler av bildet som er valgt. */
export async function pek(page: Page, fra: [number, number], til: [number, number]) {
  const flate = await page.locator('figure:has(.tegning[data-valgt]) .bildeflate').boundingBox();
  if (!flate) throw new Error('Ingen valgt illustrasjon');
  const punkt = ([x, y]: [number, number]) =>
    [flate.x + x * flate.width, flate.y + y * flate.height] as const;
  await page.mouse.move(...punkt(fra));
  await page.mouse.down();
  await page.mouse.move(...punkt(til), { steps: 4 });
  await page.mouse.up();
}

/** Velger et verktøy i linjen, også når det ligger under «Mer». */
export async function velgIVerktoylinjen(page: Page, navn: string) {
  const knapp = page.getByRole('toolbar').getByRole('button', { name: navn, exact: true });
  if (await knapp.isVisible()) return knapp.click();
  await page.getByRole('button', { name: 'Mer', exact: true }).click();
  await page.getByRole('menu').getByText(navn, { exact: true }).click();
}

/** Laster ned PDF-en slik brukeren gjør det. */
export async function lastNedPdf(page: Page): Promise<Uint8Array> {
  const nedlasting = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Eksporter' }).click();
  await page.getByRole('button', { name: 'Last ned PDF' }).click();
  const fil = await readFile(await (await nedlasting).path());
  await page.keyboard.press('Escape');
  return new Uint8Array(fil);
}
