import { execFileSync } from 'node:child_process';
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
  process.env.APP_URL = 'http://localhost:5173';
  execFileSync('node_modules/.bin/prisma', ['migrate', 'deploy'], { env: process.env, stdio: 'pipe' });
  return async () => {
    await admin.query(`DROP DATABASE ${nombre} WITH (FORCE)`);
    await admin.end();
  };
};
