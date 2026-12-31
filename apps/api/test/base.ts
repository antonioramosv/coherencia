import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';

const BASE = process.env.DATABASE_URL ?? 'postgresql://coherencia:coherencia@localhost:5432/coherencia';

/** Cada ejecución usa una base de datos nueva: el registro de eventos no se puede vaciar. */
export default async () => {
  const nombre = `coherencia_test_${process.pid}`;
  const url = new URL(BASE);
  url.pathname = `/${nombre}`;
  const admin = new pg.Client({ connectionString: BASE });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${nombre}`);
  process.env.DATABASE_URL = url.href;
  process.env.ARCHIVOS_DIR = mkdtempSync(join(tmpdir(), 'coherencia-'));
  process.env.APP_URL = 'http://localhost:5173';
  process.env.ALTAS_AL_DIA = '100000';
  // administracion.test.ts prueba el registro limitado
  process.env.REGISTRO = 'abierto';
  // Sin pasar por node_modules/.bin, que Windows no puede ejecutar directamente
  execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], { env: process.env, stdio: 'pipe' });
  return async () => {
    rmSync(process.env.ARCHIVOS_DIR!, { recursive: true, force: true });
    await admin.query(`DROP DATABASE ${nombre} WITH (FORCE)`);
    await admin.end();
  };
};
