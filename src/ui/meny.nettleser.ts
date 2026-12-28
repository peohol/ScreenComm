import { expect, type Page, test } from '@playwright/test';

const vis = async (page: Page) => {
  // Bare prøvebenken, så den virkelige appen ikke lever videre i bakgrunnen.
  await page.route('**/src/main.tsx', (r) =>
    r.fulfill({ contentType: 'text/javascript', body: '' }),
  );
  await page.goto('/');
  await page.evaluate(async (benk) => {
    const { visMeny } = await import(/* @vite-ignore */ benk);
    visMeny();
  }, '/src/test/menybenk.tsx');
  await page.getByLabel('Dokument').click();
  await page.keyboard.type('abc');
};

test('med mus beholder menyen fokus i teksten, og piltastene går inn i menyen', async ({
  page,
}) => {
  await vis(page);
  const knapp = page.getByRole('button', { name: 'Stil' });
  const meny = page.getByRole('menu', { name: 'Stil' });

  await knapp.click();
  await expect(meny).toBeVisible();
  await expect(page.getByLabel('Dokument')).toBeFocused();
  await knapp.click();
  await expect(meny).toBeHidden();

  await knapp.click();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitemcheckbox', { name: 'Brødtekst' })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('menuitemradio', { name: 'Gul' })).toBeFocused();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(meny).toBeHidden();
  await expect(page.getByLabel('Dokument')).toBeFocused();
  await expect(page.getByRole('status')).toHaveText('Overskrift');

  // Den som skriver videre, slipper å lukke menyen først.
  await knapp.click();
  await page.keyboard.type('d');
  await expect(meny).toBeHidden();
  await expect(page.getByLabel('Dokument')).toHaveValue('abcd');
});

test('med tastatur går fokus til menyen og tilbake til knappen', async ({ page }) => {
  await vis(page);
  const knapp = page.getByRole('button', { name: 'Stil' });
  await knapp.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitemcheckbox', { name: 'Brødtekst' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(knapp).toBeFocused();
});

test('valg som ikke gjelder, gjør ingenting, og et klikk utenfor lukker', async ({ page }) => {
  await vis(page);
  await page.getByRole('button', { name: 'Stil' }).click();
  await page.getByRole('menuitem', { name: 'Slett' }).click({ force: true });
  await expect(page.getByRole('menu')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('');
  await page.mouse.click(600, 500);
  await expect(page.getByRole('menu')).toBeHidden();
});

test('verktøytipset viser navn og snarvei', async ({ page }) => {
  await vis(page);
  await page.getByRole('button', { name: 'Stil' }).hover();
  await expect(page.locator('.verktoytips')).toBeVisible();
  await expect(page.locator('.verktoytips')).toContainText('Stil');
  await page.mouse.down();
  await expect(page.locator('.verktoytips')).toBeHidden();
});

test('verktøytipset kommer ikke når pekeren bare passerer', async ({ page }) => {
  await vis(page);
  await page.getByRole('button', { name: 'Stil' }).hover();
  await page.mouse.move(600, 500);
  // Lenger enn ventetiden i Verktoytips.tsx.
  await page.waitForTimeout(600);
  await expect(page.locator('.verktoytips')).toBeHidden();
});

test('på smal skjerm er menyen et ark nederst', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await vis(page);
  await page.getByRole('button', { name: 'Stil' }).click();
  const boks = await page.getByRole('menu').boundingBox();
  expect(boks?.x).toBe(0);
  expect(boks?.width).toBe(390);
  expect((boks?.y ?? 0) + (boks?.height ?? 0)).toBeCloseTo(700, 0);
});
