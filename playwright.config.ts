import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const MODULPORT = 4174;

export default defineConfig({
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    // På GitHub tas sporet vare på når en prøve feiler. Lokalt koster det for mye tid.
    trace: process.env.CI ? 'retain-on-failure' : 'off',
    // Uten UTF-8 kaller Chromium på Linux alle filer med norske tegn «download».
    launchOptions: { env: { ...process.env, LC_ALL: 'C.UTF-8' } },
  },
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
