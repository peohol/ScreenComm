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
