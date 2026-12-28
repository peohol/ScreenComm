import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const MODULPORT = 4174;

export default defineConfig({
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'off' },
  webServer: [
    // Brukerreisene kjører mot det ferdige bygget, slik at sikkerhetsreglene også prøves.
    {
      command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
      port: PORT,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `npm run dev -- --port ${MODULPORT} --strictPort`,
      port: MODULPORT,
      reuseExistingServer: !process.env.CI,
    },
  ],
  projects: [
    { name: 'app', testMatch: 'e2e/**/*.spec.ts', use: { ...devices['Desktop Chrome'] } },
    {
      // Moduler som trenger en ekte nettleser, prøvd hver for seg med `import` i siden.
      name: 'moduler',
      testMatch: 'src/**/*.nettleser.ts',
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${MODULPORT}` },
    },
  ],
});
