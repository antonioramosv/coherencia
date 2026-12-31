import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

export const PUERTOS = { api: 3100, web: 5174, smtp: 1026, apiDemo: 3101, webDemo: 5175 };
const web = `http://localhost:${PUERTOS.web}`;
export const webDemo = `http://localhost:${PUERTOS.webDemo}`;
const base = process.env.DATABASE_URL ?? 'postgresql://coherencia:coherencia@localhost:5432/coherencia';
const DATABASE_URL = base.replace(/\/[^/?]+(\?|$)/, '/coherencia_e2e$1');

/** Dónde guarda sus datos la API de las pruebas. */
export const DATOS = { DATABASE_URL, ARCHIVOS_DIR: join(tmpdir(), 'coherencia-e2e') };

/** Antes hay que ejecutar `pnpm build`: la API y la web se prueban compiladas. */
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 60_000,
  use: { deviceScaleFactor: process.env.CAPTURAS ? 2 : 1, actionTimeout: 10_000, baseURL: web, locale: 'es-ES', viewport: { width: 1280, height: 800 } },
  webServer: [
    {
      command: 'node e2e/base.mjs && node --import ./e2e/red.mjs ../api/dist/main.js',
      url: `http://localhost:${PUERTOS.api}/api/docs`,
      env: { ...DATOS, BASE_ADMIN: base, APP_URL: web, PORT: String(PUERTOS.api), PROXIES: '1', SMTP_URL: `smtp://localhost:${PUERTOS.smtp}?ignoreTLS=true` },
    },
    { command: 'pnpm vite preview', url: web, env: { API_URL: `http://localhost:${PUERTOS.api}`, PUERTO_WEB: String(PUERTOS.web) } },
    // Publicada como demo, con la misma base de datos
    {
      command: 'node --import ./e2e/red.mjs ../api/dist/main.js',
      url: `http://localhost:${PUERTOS.apiDemo}/api/demo`,
      env: { ...DATOS, APP_URL: webDemo, PORT: String(PUERTOS.apiDemo), PROXIES: '1', MODO_DEMO: '1' },
    },
    { command: 'pnpm vite preview --bypass-lock', url: webDemo, env: { API_URL: `http://localhost:${PUERTOS.apiDemo}`, PUERTO_WEB: String(PUERTOS.webDemo) } },
  ],
});
