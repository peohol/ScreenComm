import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** Appen er lokal: det ferdige bygget kan verken kjøre fremmed kode eller sende data ut. */
const SIKKERHETSREGLER = [
  "default-src 'self'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "connect-src 'self' blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function sikkerhetsregler(): Plugin {
  return {
    name: 'sikkerhetsregler',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: SIKKERHETSREGLER },
        injectTo: 'head-prepend',
      },
    ],
  };
}

export default defineConfig({
  // Relative adresser gjør at bygget kan legges på hvilken som helst sti.
  base: './',
  plugins: [react(), sikkerhetsregler()],
  build: { target: 'es2023' },
  // Uten dette lastes siden på nytt når en test henter en modul appen ikke har brukt ennå.
  optimizeDeps: { entries: ['index.html', 'src/*/*.ts', '!src/**/*.{test,nettleser}.ts'] },
});
