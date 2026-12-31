import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

export const PUERTOS = { api: 3100, web: 5174, smtp: 1026, apiLimitada: 3101, webLimitada: 5175 };
const web = `http://localhost:${PUERTOS.web}`;
const base = process.env.DATABASE_URL ?? 'postgresql://coherencia:coherencia@localhost:5432/coherencia';
const enBase = (nombre: string) => base.replace(/\/[^/?]+(\?|$)/, `/${nombre}$1`);
const DATABASE_URL = enBase('coherencia_e2e');

/** Dónde guarda sus datos la API de las pruebas. */
export const DATOS = { DATABASE_URL, ARCHIVOS_DIR: join(tmpdir(), 'coherencia-e2e') };

const servidores = (api: number, puerto: number, env: Record<string, string>): { command: string; url: string; env: Record<string, string> }[] => [
  {
    command: 'node e2e/base.mjs && node --import ./e2e/red.mjs ../api/dist/main.js',
    url: `http://localhost:${api}/api/docs`,
    env: { ...DATOS, BASE_ADMIN: base, APP_URL: `http://localhost:${puerto}`, PORT: String(api), PROXIES: '1', SMTP_URL: `smtp://localhost:${PUERTOS.smtp}?ignoreTLS=true`, ...env },
  },
  { command: 'pnpm vite preview --bypass-lock', url: `http://localhost:${puerto}`, env: { API_URL: `http://localhost:${api}`, PUERTO_WEB: String(puerto) } },
];
/** Con el registro solo por invitación, como publicada. La usa administracion.spec.ts. */
export const LIMITADA = { web: `http://localhost:${PUERTOS.webLimitada}`, admin: 'administra@ejemplo.es' };

/** Antes hay que ejecutar `pnpm build`: la API y la web se prueban compiladas. */
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 60_000,
  use: { deviceScaleFactor: process.env.CAPTURAS ? 2 : 1, actionTimeout: 10_000, baseURL: web, locale: 'es-ES', viewport: { width: 1280, height: 800 } },
  webServer: [
    ...servidores(PUERTOS.api, PUERTOS.web, { REGISTRO: 'abierto' }),
    ...servidores(PUERTOS.apiLimitada, PUERTOS.webLimitada, { REGISTRO: '', ADMINISTRADORES: LIMITADA.admin, CONTACTO: 'contacto@ejemplo.es', DATABASE_URL: enBase('coherencia_e2e_limitada'), ARCHIVOS_DIR: join(tmpdir(), 'coherencia-e2e-limitada') }),
  ],
});
