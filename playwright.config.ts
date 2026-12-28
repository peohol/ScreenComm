import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
    // Uten UTF-8 kaller Chromium på Linux alle filer med norske tegn «download».
    launchOptions: { env: { ...process.env, LC_ALL: 'C.UTF-8' } },
  },
  // Testene kjører mot det ferdige bygget, slik at sikkerhetsreglene også prøves.
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
