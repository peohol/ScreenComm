import { expect, test } from '@playwright/test';

test('appen starter uten feil og uten eksterne kall', async ({ page, baseURL }) => {
  const feil: string[] = [];
  const eksterne: string[] = [];
  page.on('pageerror', (e) => feil.push(e.message));
  page.on('console', (m) => m.type() === 'error' && feil.push(m.text()));
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith(baseURL ?? '')) eksterne.push(r.url());
  });

  await page.goto('/');
  await expect(page).toHaveTitle('ScreenComm');
  await expect(page.locator('#app')).not.toBeEmpty();
  expect(feil).toEqual([]);
  expect(eksterne).toEqual([]);
});

test('det som skrives i tittelen straks siden vises, havner ikke på arket', async ({ page }) => {
  // Arket får fokus i neste tegning. En treg maskin rekker å slippe brukeren til først.
  await page.addInitScript(() => {
    const tegn = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => window.setTimeout(() => tegn(f), 300);
  });
  await page.goto('/');
  const tittel = page.getByLabel('Tittel');
  await tittel.focus();
  await page.evaluate(() => new Promise((ja) => requestAnimationFrame(ja)));
  await page.keyboard.type('Mitt');
  await expect(tittel).toHaveValue('Mitt');
  await expect(page.locator('.dokument')).toHaveText('');
});
