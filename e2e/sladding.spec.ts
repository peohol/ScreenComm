import { expect, type Page, test } from '@playwright/test';
import { lesBildeobjekter, lesPdf, limInnBilde } from '../src/test/nettleser';
import { lastNedPdf, pek, velgIVerktoylinjen } from './tegning';

const HEMMELIG = '#facade';
const UTENFOR = '#c0ffee';

/** Limer inn et hvitt bilde med et felt som skal sladdes, og en stripe som skal skjæres bort. */
async function limInnHemmelig(page: Page) {
  await page.goto('/');
  await expect(page.locator('.dokument')).toBeFocused();
  await limInnBilde(page, 1600, 900, '#ffffff', [
    { farge: UTENFOR, rekt: { x: 0, y: 0, bredde: 160, hoyde: 900 } },
    { farge: HEMMELIG, rekt: { x: 400, y: 270, bredde: 400, hoyde: 90 } },
  ]);
  await expect(page.locator('.tegning[data-valgt]')).toHaveCount(1);
}

/** Dekker feltet med god margin: fra (320, 225) til (880, 405). */
async function sladd(page: Page) {
  await velgIVerktoylinjen(page, 'Sladd');
  await pek(page, [0.2, 0.25], [0.55, 0.45]);
  await expect(page.getByRole('button', { name: 'Sladd', exact: true }).last()).toBeVisible();
}

async function slettBildet(page: Page, nr: number) {
  await page.locator('figure').nth(nr).getByRole('button', { name: /flytt/i }).first().click();
  await page.getByRole('menuitem', { name: 'Slett bilde' }).click();
}

/** Fra markeringen til hele bildet, slik at tastene gjelder det. */
async function velgBildet(page: Page, nr: number) {
  await page.locator('figure').nth(nr).getByRole('button', { name: /flytt/i }).first().click();
  await page.keyboard.press('Escape');
  await expect(page.locator('figure').nth(nr).locator('.tegning[data-valgt]')).toHaveCount(1);
}

const farger = async (page: Page) =>
  (await lesBildeobjekter(await lastNedPdf(page))).map((b) => b.farger);

test.describe('en sladd forsvinner bare når brukeren fjerner den', () => {
  test.beforeEach(async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await limInnHemmelig(page);
    // Samme bilde to ganger. Sladden settes på det første etterpå, og gjelder begge.
    await page.keyboard.press('ControlOrMeta+c');
    await page.keyboard.press('Enter');
    await page.keyboard.press('ControlOrMeta+v');
    await expect(page.locator('.tegning')).toHaveCount(2);
    await velgBildet(page, 0);
    // Uten sladd er feltet i filen, så prøven ville merket det.
    for (const f of await farger(page)) expect(f).toContain(HEMMELIG);
    await velgBildet(page, 0);
    await sladd(page);
  });

  test('når bildet den står på, slettes', async ({ page }) => {
    for (const f of await farger(page)) expect(f).not.toContain(HEMMELIG);
    await slettBildet(page, 0);
    await expect(page.locator('.tegning')).toHaveCount(1);
    const [igjen, ...flere] = await farger(page);
    expect(flere).toEqual([]);
    expect(igjen).toContain('#000000');
    expect(igjen).not.toContain(HEMMELIG);
  });

  test('når det andre klippes ut, det første slettes, og det andre limes inn igjen', async ({
    page,
  }) => {
    await velgBildet(page, 1);
    await page.keyboard.press('ControlOrMeta+x');
    await expect(page.locator('.tegning')).toHaveCount(1);
    await slettBildet(page, 0);
    await expect(page.locator('.tegning')).toHaveCount(0);
    await page.keyboard.press('ControlOrMeta+v');
    await expect(page.locator('.tegning')).toHaveCount(1);
    const [igjen] = await farger(page);
    expect(igjen).toContain('#000000');
    expect(igjen).not.toContain(HEMMELIG);
  });
});

test('beskåret og sladdet innhold er borte fra filen, også i et forstørret utsnitt', async ({
  page,
}) => {
  await limInnHemmelig(page);
  // Utsnittet lages før sladden, av nettopp det som sladdes.
  await velgIVerktoylinjen(page, 'Forstørr utsnitt');
  await pek(page, [0.22, 0.27], [0.53, 0.43]);
  await sladd(page);

  // Kanten til venstre dras forbi stripen, fra 0 til 200.
  await page.keyboard.press('Escape');
  await velgIVerktoylinjen(page, 'Beskjær');
  await pek(page, [0, 0.5], [0.125, 0.5]);
  await expect(page.locator('.beskjaeringsinfo')).toHaveText(/^1400 × 900 piksler/);
  await page.keyboard.press('Enter');
  await expect(page.locator('.beskjaeringsinfo')).toHaveCount(0);

  const fil = await lastNedPdf(page);
  const bilder = await lesBildeobjekter(fil);
  expect(bilder).toHaveLength(2);
  for (const b of bilder) {
    expect(b.farger).toContain('#000000');
    expect(b.farger).not.toContain(HEMMELIG);
    expect(b.farger).not.toContain(UTENFOR);
  }
  expect((await lesPdf(fil))[0]?.bilder[0]).toMatchObject({ bredde: 1400, hoyde: 900 });
});
