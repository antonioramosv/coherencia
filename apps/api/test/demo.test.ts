import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { MiPropuesta } from '@coherencia/comun';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { CIFRADOS } from '../src/cifrado/campos.ts';
import { sembrar } from '../src/demo/familia.ts';
import { arrancar, crearProceso, type Entorno } from './ayuda.ts';

let e: Entorno;
beforeAll(async () => {
  e = await arrancar();
  await e.app.listen(0, '127.0.0.1');
});
afterAll(() => e.app.close());

/** Lo que vería quien se llevara una copia de la base de datos y de los archivos. */
const todoCifrado = async () => {
  const { models } = (e.prisma as unknown as { _runtimeDataModel: { models: Record<string, { dbName: string; fields: { name: string; dbName?: string }[] }> } })._runtimeDataModel;
  const conDatos: string[] = [];
  for (const [modelo, campos] of Object.entries(CIFRADOS)) {
    const filas = (await e.prisma.$queryRawUnsafe<{ f: Record<string, unknown> }[]>(`SELECT to_jsonb(t) AS f FROM "${models[modelo].dbName}" t`)).map((x) => x.f);
    for (const campo of Object.keys(campos)) {
      const columna = models[modelo].fields.find((x) => x.name === campo)!.dbName ?? campo;
      const valores = filas.map((x) => x[columna]);
      expect(valores.filter((v) => v !== null && !/^c1\.[\w-]{80,}$/.test(String(v))), `${modelo}.${campo}`).toEqual([]);
      if (valores.some(Boolean)) conDatos.push(`${modelo}.${campo}`);
    }
  }
  expect(conDatos.length).toBeGreaterThanOrEqual(35);
  const tablas = await e.prisma.$queryRaw<{ t: string }[]>`SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> '_prisma_migrations'`;
  const copia = (await Promise.all(tablas.map(({ t }) => e.prisma.$queryRawUnsafe<{ f: unknown }[]>(`SELECT to_jsonb(t) AS f FROM "${t}" t`)))).map((x) => JSON.stringify(x)).join('\n');
  expect(copia.length).toBeGreaterThan(100_000);
  // Lo cifrado es azar y podría formar cualquier palabra corta
  expect(copia.replace(/c1\.[\w-]+/g, '').match(/.{40}(vidal|rosa|marta|bruno|carla|piso|finca|piano|mucho|gustaria|@|chrome).{20}/gi)).toBeNull();
  const archivos = await readdir(process.env.ARCHIVOS_DIR!);
  expect(archivos.length).toBeGreaterThan(5);
  for (const a of archivos) {
    const datos = await readFile(join(process.env.ARCHIVOS_DIR!, a));
    expect(datos.subarray(0, 4).toString()).toBe('CHA1');
    expect(datos.includes('JFIF') || datos.subarray(4, 40).includes(Buffer.from([0xff, 0xd8, 0xff]))).toBe(false);
  }
};

it('los datos de demostración: un reparto en cada fase, los casos A y C, y repetirlo no duplica nada', async () => {
  const ajeno = await crearProceso(await e.entrar('ajena'));
  await sembrar(e.app);
  await sembrar(e.app);
  const suyos = await e.prisma.proceso.findMany({ where: { participantes: { some: { email: { in: ['marta', 'ana', 'bruno', 'carla'].map((x) => `${x}@vidal.example`) } } } }, orderBy: { creadoEn: 'asc' }, select: { id: true, nombre: true, fase: true } });
  expect(suyos.map((p) => p.fase)).toEqual(['BORRADOR', 'INVENTARIO', 'PREFERENCIAS', 'PROPUESTA', 'RECLAMACIONES', 'ACEPTACION', 'CERRADO', 'PAUSADO', 'SIN_ACUERDO', 'RECLAMACIONES', 'RECLAMACIONES']);
  expect(await e.prisma.proceso.count({ where: { id: ajeno.id } })).toBe(1);

  await todoCifrado();

  await e.prisma.limite.deleteMany();
  const ver = async (nombre: string, i: number) => {
    await e.http().post('/api/acceso/enlace').send({ email: `${nombre}@vidal.example` }).expect(202);
    const { agente } = await e.conEnlace(`${nombre}@vidal.example`);
    return ((await agente.get(`/api/procesos/${suyos[i].id}/propuesta`).expect(200)).body as MiPropuesta).publicada!.personas.map((p) => [p.nombre, p.bienes.map((b) => b.nombre).sort(), p.importeCent / 100]);
  };
  // Los resultados de la sección 4.7
  expect(await ver('ana', 4)).toEqual([['Ana', ['Piso'], -40_000], ['Bruno', ['Finca', 'Reloj'], 44_000], ['Carla', ['Coche', 'Joyas', 'Piano'], 86_000]]);
  expect(await ver('bruno', 10)).toEqual([['Ana', ['Piso'], 0], ['Bruno', ['Casa'], 20_000]]);
}, 90_000);
