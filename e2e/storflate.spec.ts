import { devices, expect, type Page, test } from '@playwright/test';
import { limInnBilde } from '../src/test/nettleser';

const flaten = (page: Page) => page.locator('.storflate');
const tilbake = (page: Page) => page.getByRole('button', { name: 'Tilbake til dokumentet' });

async function medBilde(page: Page) {
  await page.goto('/');
  await expect(page.locator('.dokument')).toBeFocused();
  await page.keyboard.type('Over');
  await limInnBilde(page, 1600, 900);
  await expect(page.locator('.tegning[data-valgt]')).toHaveCount(1);
}

async function dra(page: Page, fra: [number, number], til: [number, number]) {
  await page.mouse.move(...fra);
  await page.mouse.down();
  await page.mouse.move(...til, { steps: 4 });
  await page.mouse.up();
}

test('dobbeltklikk, pek, skriv og gå tilbake for å skrive videre', async ({ page }) => {
  const feil: string[] = [];
  page.on('pageerror', (e) => feil.push(e.message));
  await medBilde(page);
  await page.locator('.bildeflate').dblclick({ position: { x: 300, y: 200 } });
  await expect(flaten(page)).toBeVisible();
  // Det første klikket laget en tom boks med det valgte verktøyet. Den skal ikke bli med.
  await expect(page.locator('.objekt')).toHaveCount(0);

  await dra(page, [700, 500], [400, 300]);
  await expect(page.locator('.tekstfelt')).toBeFocused();
  await page.keyboard.type('Større knapp');
  await page.keyboard.press('Escape');
  await expect(page.locator('.tegning')).toContainText('Større knapp');

  // Menyen for markeringen virker her også, og angring gjelder det samme dokumentet.
  await page.keyboard.press('ContextMenu');
  await page.getByRole('menuitem', { name: 'Dupliser', exact: true }).press('Enter');
  await expect(page.locator('.objekt')).toHaveCount(2);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator('.objekt')).toHaveCount(1);
  await expect(flaten(page)).toBeVisible();

  // Zoomknappene i linjen gjelder bildet nå.
  await expect(page.getByRole('button', { name: 'Bildets visning, 66 %' })).toBeVisible();
  await page.getByRole('button', { name: 'Zoom inn' }).click();
  await expect(page.getByRole('button', { name: 'Bildets visning, 75 %' })).toBeVisible();

  await tilbake(page).click();
  await expect(flaten(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Visning, 100 %' })).toBeVisible();
  await expect(page.locator('.tegning')).toContainText('Større knapp');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Videre');
  await expect(page.locator('.dokument > figure + p')).toHaveText('Videre');
  expect(feil).toEqual([]);
});

test('nummererte kommentarer skrives ved siden av bildet', async ({ page }) => {
  await medBilde(page);
  await page.getByRole('button', { name: 'Rediger bilde', exact: true }).click();
  const utsyn = page.locator('.utsyn');
  const forst = await utsyn.boundingBox();
  await page.getByRole('button', { name: 'Nummerert kommentar', exact: true }).click();
  for (const [x, y, tekst] of [
    [500, 300, 'Større knapp'],
    [700, 450, 'Kortere tekst'],
  ] as const) {
    await page.mouse.click(x, y);
    await expect(page.locator('.kommentarfelt').last()).toBeFocused();
    await page.keyboard.type(tekst);
    // Klar til å sikte på det neste uten å avslutte skrivingen først.
    await page.keyboard.down('Alt');
    await page.mouse.move(x + 60, y - 40, { steps: 2 });
    await expect(page.locator('.lupe')).toBeVisible();
    await page.keyboard.up('Alt');
    await page.keyboard.press('Escape');
  }
  // Listen finnes bare ett sted, og dekker ikke bildet. Hele bildet synes fortsatt.
  await expect(page.locator('.kommentarer')).toHaveCount(1);
  const felt = page.locator('.storflate .kommentarfelt');
  await expect(felt).toHaveText(['Større knapp', 'Kortere tekst']);
  const [naa, bildet, listen] = await Promise.all(
    [utsyn, page.locator('.bildeflate image'), page.locator('.storflateliste')].map((l) =>
      l.boundingBox(),
    ),
  );
  if (!forst || !naa || !bildet || !listen) throw new Error('Mangler en flate');
  expect(naa.width).toBeCloseTo(forst.width - listen.width, 0);
  expect(bildet.x + bildet.width).toBeLessThan(listen.x);

  // Rekkefølgen kan endres her også.
  const [en, to] = await Promise.all(
    [0, 1].map((i) => page.locator('.storflate .nummer').nth(i).boundingBox()),
  );
  if (!en || !to) throw new Error('Mangler et nummer');
  await dra(page, [to.x + 5, to.y + 5], [en.x + 8, en.y - 2]);
  await expect(felt).toHaveText(['Kortere tekst', 'Større knapp']);

  await tilbake(page).click();
  await expect(flaten(page)).toHaveCount(0);
  await expect(page.locator('.kommentarfelt')).toHaveText(['Kortere tekst', 'Større knapp']);
});

test('å skrive, lime inn et bilde eller eksportere virker rett fra den store flaten', async ({
  page,
}) => {
  await medBilde(page);
  const apne = page.getByRole('button', { name: 'Rediger bilde', exact: true });
  await apne.click();
  await expect(flaten(page)).toBeVisible();

  await page.getByRole('button', { name: 'Eksporter' }).click();
  await page.getByRole('button', { name: 'Last ned PDF' }).click({ trial: true });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Last ned PDF' })).toHaveCount(0);
  await expect(flaten(page)).toBeVisible();

  // Det neste skjermbildet settes inn i dokumentet, og er klart til å pekes på der.
  await limInnBilde(page, 1200, 600);
  await expect(page.locator('figure')).toHaveCount(2);
  await expect(flaten(page)).toHaveCount(0);
  await expect(page.locator('figure').nth(1).locator('.tegning[data-valgt]')).toHaveCount(1);

  await apne.click();
  await expect(flaten(page)).toBeVisible();
  await page.keyboard.press('Enter');
  await page.keyboard.type('Under');
  await expect(flaten(page)).toHaveCount(0);
  await expect(page.locator('.dokument > p').last()).toHaveText('Under');
});

test('lupen slås på med bryteren, og Tab blir i den store flaten', async ({ page }) => {
  await medBilde(page);
  await limInnBilde(page, 800, 400);
  await expect(page.locator('figure')).toHaveCount(2);
  await page.getByRole('button', { name: 'Rediger bilde', exact: true }).click();
  await expect(flaten(page)).toBeVisible();
  await page.getByRole('button', { name: 'Rektangel', exact: true }).click();
  await page.getByRole('button', { name: 'Lupe', exact: true }).click();
  await page.mouse.move(500, 400);
  await expect(page.locator('.lupe')).toBeVisible();
  await dra(page, [500, 400], [700, 500]);
  await page.mouse.move(640, 60);
  await page.mouse.move(640, 20);
  await expect(page.locator('.lupe')).toHaveCount(0);

  const iFlaten = () => page.evaluate(() => !!document.activeElement?.closest('.storflate'));
  await page.locator('.dokument').focus();
  // Tilbakeknappen, rektangelet og de åtte håndtakene.
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Tab');
    expect(await iFlaten()).toBe(true);
  }
  await expect(page.locator('.lupe')).toBeVisible();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !!document.activeElement?.closest('figure'))).toBe(false);
});

test('beskjær i den store flaten med hånden på og av underveis', async ({ page }) => {
  await medBilde(page);
  const knapp = (name: string) => page.getByRole('button', { name, exact: true });
  await knapp('Rediger bilde').click();
  await knapp('Beskjær').click();
  const info = page.locator('.beskjaeringsinfo');
  await expect(info).toHaveText('1600 × 900 piksler');
  await knapp('Flytt utsnittet').click();
  await dra(page, [600, 400], [560, 420]);
  await expect(info).toHaveText('1600 × 900 piksler');
  await knapp('Flytt utsnittet').click();
  await dra(page, [400, 300], [700, 500]);
  await expect(info).not.toHaveText('1600 × 900 piksler');
  await knapp('Ferdig').click();
  await expect(info).toHaveCount(0);
  await expect(flaten(page)).toBeVisible();
  await tilbake(page).click();
  await expect(knapp('Rediger bilde')).toBeVisible();
});

test.describe('smal skjerm', () => {
  const { defaultBrowserType: _, ...telefon } = devices['Pixel 7'];
  test.use(telefon);

  test('rediger bildet stort med fingeren, og gå tilbake', async ({ page }) => {
    await medBilde(page);
    await page.getByRole('button', { name: 'Rediger bilde', exact: true }).tap();
    const flate = await flaten(page).boundingBox();
    expect(flate?.width).toBe(412);
    await page.getByRole('button', { name: 'Flytt utsnittet' }).tap();
    await expect(
      page.getByRole('button', { name: 'Flytt utsnittet', pressed: true }),
    ).toBeVisible();
    await tilbake(page).tap();
    await expect(flaten(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Velg', pressed: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      412,
    );
  });
});
