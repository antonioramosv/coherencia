// Base de datos nueva, solo para el recorrido en el navegador
import { execFileSync } from 'node:child_process';
import pg from 'pg';

const nombre = new URL(process.env.DATABASE_URL).pathname.slice(1);
if (!/^coherencia_e2e\w*$/.test(nombre)) throw new Error(`No es una base de pruebas: ${nombre}`);
const db = new pg.Client({ connectionString: process.env.BASE_ADMIN });
await db.connect();
await db.query(`DROP DATABASE IF EXISTS ${nombre} WITH (FORCE)`);
await db.query(`CREATE DATABASE ${nombre}`);
await db.end();
execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], { cwd: '../api', stdio: 'inherit' });
