import 'reflect-metadata';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NestFactory } from '@nestjs/core';
import pg from 'pg';
import { config, enLocal, esLocal } from '../config.ts';
import { FOTOS } from '../patrimonio/almacen.ts';
import { NO_SE_COPIAN, type Plantilla, RUTA_PLANTILLA } from './plantilla.ts';

/** Siembra la familia en una base de datos vacía, la vuelca a `demo/plantilla.json` y borra la base. */
if (!enLocal() || !esLocal(new URL(config.databaseUrl))) {
  console.error('La plantilla solo se genera con una base de datos local.');
  process.exit(1);
}
const nombre = `coherencia_plantilla_${process.pid}`;
const admin = new pg.Client({ connectionString: config.databaseUrl });
await admin.connect();
await admin.query(`CREATE DATABASE ${nombre}`);
const url = new URL(config.databaseUrl);
url.pathname = `/${nombre}`;
process.env.DATABASE_URL = url.href;
process.env.ARCHIVOS_DIR = mkdtempSync(join(tmpdir(), 'coherencia-'));
try {
  execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], { env: process.env, stdio: 'pipe' });
  // Después de fijar la base: los módulos la leen al cargarse
  const [{ AppModule }, { configurar }, { sembrar }, { PrismaService }] = await Promise.all([import('../app.module.ts'), import('../app.ts'), import('./familia.ts'), import('../comun/prisma.service.ts')]);
  const app = configurar(await NestFactory.create(AppModule, { logger: ['error'] }));
  await app.listen(0, '127.0.0.1');
  await sembrar(app);
  const prisma = app.get(PrismaService);
  const { models } = (prisma as unknown as { _runtimeDataModel: { models: Record<string, { dbName: string }> } })._runtimeDataModel;
  const faltan = new Map(Object.entries(models).filter(([m]) => !NO_SE_COPIAN.includes(m)).map(([m, { dbName }]) => [dbName, m]));
  const apunta = await prisma.$queryRaw<{ de: string; a: string }[]>`
    SELECT DISTINCT conrelid::regclass::text AS de, confrelid::regclass::text AS a FROM pg_constraint WHERE contype = 'f' AND conrelid <> confrelid`;
  const tablas: Plantilla['tablas'] = [];
  while (faltan.size) {
    // El relevo es la única vuelta: un proceso apunta a alguien que cuelga de él. En la demo está vacío
    const lista = [...faltan].filter(([t]) => !apunta.some((x) => x.de === t && faltan.has(x.a) && !(t === 'proceso' && x.a === 'participante')));
    if (!lista.length) throw new Error(`Hay tablas que se apuntan entre sí: ${[...faltan.keys()].join(', ')}`);
    for (const [tabla, m] of lista) {
      faltan.delete(tabla);
      const filas = await (prisma as unknown as Record<string, { findMany(): Promise<Record<string, unknown>[]> }>)[m[0].toLowerCase() + m.slice(1)].findMany();
      if (filas.length) tablas.push([m, filas]);
    }
  }
  // El número de cada mensaje lo pone la base de datos, en el orden en que llegan
  tablas.find(([m]) => m === 'Mensaje')?.[1].sort((a, b) => Number(a.n) - Number(b.n));
  for (const [, filas] of tablas) for (const f of filas) for (const [k, v] of Object.entries(f)) if (typeof v === 'bigint') delete f[k];
  // La lista enseña primero lo último: así empieza por la primera fase
  const procesos = tablas.find(([m]) => m === 'Proceso')![1].sort((a, b) => Number(a.creadoEn) - Number(b.creadoEn));
  const fechas = procesos.map((p) => p.creadoEn).reverse();
  procesos.forEach((p, i) => { p.creadoEn = fechas[i]; });
  // La foto se reconoce por su nombre: en la demo no hay almacén
  for (const f of tablas.find(([m]) => m === 'Adjunto')![1]) f.clave = `demo${FOTOS.indexOf(String(f.nombre).split('.')[0])}.${String(f.clave)}`;
  await app.close();
  await mkdir(new URL('.', RUTA_PLANTILLA), { recursive: true });
  // Una fila por línea, para que los cambios se puedan leer. La primera línea es la fecha
  await writeFile(RUTA_PLANTILLA, `{"creada":${JSON.stringify(new Date())},\n"tablas":[\n${tablas.map(([m, filas]) => `["${m}",[\n${filas.map((f) => JSON.stringify(f)).join(',\n')}\n]]`).join(',\n')}\n]}\n`);
  console.log(`Plantilla escrita: ${tablas.reduce((s, [, f]) => s + f.length, 0)} filas de ${tablas.length} tablas.`);
} finally {
  rmSync(process.env.ARCHIVOS_DIR, { recursive: true, force: true });
  await admin.query(`DROP DATABASE ${nombre} WITH (FORCE)`);
  await admin.end();
}
