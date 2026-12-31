import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { CIFRADOS, EN_CLARO } from '../src/cifrado/campos.ts';
import { Cifrado } from '../src/cifrado/cifrado.ts';
import type { Modelos } from '../src/cifrado/extension.ts';
import { conTls, sinRemitente } from '../src/comun/correo.ts';
import { config, comprobarConfiguracion } from '../src/config.ts';
import { Almacen } from '../src/patrimonio/almacen.ts';
import { arrancar, type Entorno } from './ayuda.ts';
import { familia } from './ayuda-familia.ts';

let e: Entorno;
beforeAll(async () => (e = await arrancar()));
afterAll(() => e.app.close());
const cifrado = () => e.app.get(Cifrado);
const nueva = () => randomBytes(32).toString('base64');

describe('qué se cifra', () => {
  it('cada texto o número del esquema está clasificado: uno nuevo obliga a decidir', () => {
    const { models } = (e.prisma as unknown as { _runtimeDataModel: Modelos })._runtimeDataModel;
    const sueltos = Object.entries(models).flatMap(([m, { fields }]) => fields
      .filter((f) => ['String', 'Json', 'BigInt', 'Float', 'Decimal', 'Bytes'].includes(f.type))
      // Los identificadores no dicen nada de nadie
      .filter((f) => f.name !== 'id' && !/Id$/.test(f.name))
      .map((f) => [m, f.name] as const))
      .filter(([m, f]) => !CIFRADOS[m as 'Bien']?.[f] === !EN_CLARO[m as 'Bien']?.includes(f));
    expect(sueltos).toEqual([]);
    // Y en las listas no sobra nada
    for (const [m, campos] of [...Object.entries(CIFRADOS).map(([k, v]) => [k, Object.keys(v)] as const), ...Object.entries(EN_CLARO)]) for (const c of campos) expect(models[m]?.fields.map((f) => f.name), m).toContain(c);
  });
});

describe('cómo se cifra', () => {
  it('ni se repite ni delata la longitud, y no se puede tocar ni mover', () => {
    const c = cifrado();
    const [a, b] = [c.cifrar('NO', 'Preferencia.nivel', 'AZAR'), c.cifrar('NO', 'Preferencia.nivel', 'AZAR')];
    expect(a).not.toBe(b);
    expect(c.cifrar('GUSTARIA', 'Preferencia.nivel', 'AZAR')).toHaveLength(a.length);
    expect(c.descifrar(a, 'Preferencia.nivel', 'AZAR')).toBe('NO');
    expect(() => c.descifrar(a, 'Preferencia.motivo', 'AZAR')).toThrow();
    expect(() => c.descifrar(`${a.slice(0, 20)}${a[20] === 'A' ? 'B' : 'A'}${a.slice(21)}`, 'Preferencia.nivel', 'AZAR')).toThrow();
    // Si alguien escribe en la base de datos sin pasar por la app, se nota
    expect(() => c.descifrar('MUCHO', 'Preferencia.nivel', 'AZAR')).toThrow('Hay un dato sin cifrar en Preferencia.nivel');
    for (const t of ['', '\u0080', 'ñ'.repeat(31), 'x'.repeat(32), '€'.repeat(5000)]) expect(c.descifrar(c.cifrar(t, 'x', 'AZAR'), 'x', 'AZAR')).toBe(t);
  });

  it('un correo se puede buscar por igualdad, y solo dentro del mismo campo', async () => {
    const c = cifrado();
    expect(c.cifrar('ana@ejemplo.es', 'Usuario.email', 'FIJO')).toBe(c.cifrar('ana@ejemplo.es', 'Usuario.email', 'FIJO'));
    expect(c.cifrar('ana@ejemplo.es', 'Usuario.email', 'FIJO').slice(0, 20)).not.toBe(c.cifrar('ana@ejemplo.es', 'Participante.email', 'FIJO').slice(0, 20));
  });

  it('lo que ya no se puede filtrar u ordenar falla en vez de no encontrar nada', async () => {
    await expect(e.prisma.participante.findMany({ where: { nombre: 'Ana' } })).rejects.toThrow('no se puede buscar por él');
    await expect(e.prisma.usuario.findMany({ where: { email: { contains: 'ana' } } })).rejects.toThrow('no admite');
    await expect(e.prisma.bien.findMany({ orderBy: { nombre: 'asc' } })).rejects.toThrow('no se puede ordenar por él');
    await expect(e.prisma.proceso.findMany({ where: { herencias: { some: { fallecidoNombre: { equals: 'Rosa' } } } } })).rejects.toThrow('no se puede buscar por él');
  });

  it('llega a lo que va dentro de otra cosa, también al filtrar y al contar', async () => {
    const f = await familia(e);
    const p = await e.prisma.proceso.update({
      where: { id: f.id }, data: { herencias: { update: { where: { id: f.herenciaId }, data: { deudas: { createMany: { data: [{ concepto: 'Funeral', importeCent: '100' }] }, create: { concepto: 'Luz', importeCent: '7' } } } } } },
      include: { herencias: { include: { deudas: { orderBy: { creadoEn: 'asc' } }, _count: { select: { deudas: true } } } }, participantes: { where: { email: f.marta.email }, select: { nombre: true, usuario: { select: { email: true } } } } },
    });
    expect(p.herencias[0].deudas.map((d) => d.concepto).sort()).toEqual(['Funeral', 'Luz']);
    expect(p.herencias[0]._count.deudas).toBe(2);
    expect(p.participantes).toEqual([{ nombre: 'Marta', usuario: { email: f.marta.email } }]);
    const [cruda] = await e.prisma.$queryRaw<{ concepto: string }[]>`SELECT concepto FROM deuda WHERE herencia_id = ${f.herenciaId}::uuid`;
    expect(cruda.concepto).toMatch(/^c1\./);
  });

  it('un archivo cambiado o puesto en el lugar de otro no se abre', async () => {
    const almacen = e.app.get(Almacen);
    const [a, b] = [await almacen.guardar(Buffer.from('escritura')), await almacen.guardar(Buffer.from('tasación'))];
    const ruta = (x: string) => join(process.env.ARCHIVOS_DIR!, x);
    expect((await almacen.leer(a)).toString()).toBe('escritura');
    expect((await readFile(ruta(a))).toString('latin1')).not.toContain('escritura');
    await writeFile(ruta(a), await readFile(ruta(b)));
    await expect(almacen.leer(a)).rejects.toThrow();
    await writeFile(ruta(b), 'sin cifrar');
    await expect(almacen.leer(b)).rejects.toThrow('sin cifrar');
  });
});

describe('la clave maestra', () => {
  /** Una base de datos aparte, reducida a la tabla de la clave. */
  const base = () => {
    let envuelta: string | undefined;
    return {
      get envuelta() { return envuelta; },
      $queryRaw: async <T,>() => [{ envuelta }] as T,
      $executeRaw: async (sql: TemplateStringsArray, v: unknown) => { if (sql[0].startsWith('UPDATE') || !envuelta) envuelta = v as string; return 1; },
    };
  };
  const con = async (b: ReturnType<typeof base>, clave: string, anterior?: string) => {
    process.env.CLAVE_MAESTRA = clave;
    if (anterior) process.env.CLAVE_MAESTRA_ANTERIOR = anterior; else delete process.env.CLAVE_MAESTRA_ANTERIOR;
    const c = new Cifrado();
    await c.preparar(b);
    return c;
  };
  afterEach(() => { delete process.env.CLAVE_MAESTRA; delete process.env.CLAVE_MAESTRA_ANTERIOR; });

  it('sin ella no se abre nada, y se puede cambiar sin volver a cifrar los datos', async () => {
    const [b, vieja, otra] = [base(), nueva(), nueva()];
    const dato = (await con(b, vieja)).cifrar('Piso', 'Bien.nombre', 'AZAR');
    await expect(con(b, otra)).rejects.toThrow('no abre los datos');
    const antes = b.envuelta;
    expect((await con(b, otra, vieja)).descifrar(dato, 'Bien.nombre', 'AZAR')).toBe('Piso');
    expect(b.envuelta).not.toBe(antes);
    expect((await con(b, otra)).descifrar(dato, 'Bien.nombre', 'AZAR')).toBe('Piso');
    await expect(con(b, vieja)).rejects.toThrow();
    await expect(con(b, 'corta')).rejects.toThrow('32 bytes');
  });

  it('la fila con la clave de los datos no se puede borrar', async () => {
    await expect(e.prisma.claveDatos.deleteMany()).rejects.toThrow('no se puede borrar');
    await expect(e.prisma.$executeRaw`TRUNCATE clave_datos`).rejects.toThrow('no se puede borrar');
  });
});

describe('un servidor publicado no arranca con una configuración insegura', () => {
  const antes = { ...process.env };
  afterEach(() => { process.env = { ...antes }; });
  const BUENA = { APP_URL: 'https://coherencia.example', CLAVE_MAESTRA: nueva(), CRON_SECRET: 'x'.repeat(32), DATABASE_URL: 'postgresql://u:p@base.example/x?sslmode=verify-full' };
  const con = (d: Partial<Record<keyof typeof BUENA | 'NODE_ENV', string>>) => { process.env = { ...antes, ...BUENA, ...d }; return comprobarConfiguracion; };
  it('sin https, sin clave, con un secreto corto o con una conexión que no comprueba a quién llama', async () => {
    expect(con({})).not.toThrow();
    expect(con({ APP_URL: 'http://coherencia.example' })).toThrow('https');
    expect(con({ APP_URL: 'http://localhost:5173', NODE_ENV: 'production' })).toThrow('https');
    expect(con({ CLAVE_MAESTRA: '' })).toThrow('CLAVE_MAESTRA');
    expect(con({ CRON_SECRET: 'corto' })).toThrow('CRON_SECRET');
    for (const q of ['', '?sslmode=disable', '?sslmode=prefer']) expect(con({ DATABASE_URL: `postgresql://u:p@base.example/x${q}` })).toThrow('verify-full');
    // Neon la entrega así: se endurece sola
    expect(con({ DATABASE_URL: 'postgresql://u:p@base.example/x?sslmode=require' })).not.toThrow();
    expect(config.databaseUrl).toContain('sslmode=verify-full');
  });
  it('los correos solo salen por una conexión cifrada', () => {
    expect(conTls('smtp://u:p@correo.example:587?ignoreTLS=true')).toBe('smtp://u:p@correo.example:587?requireTLS=true');
    expect(conTls('smtp://localhost:1025')).toBe('smtp://localhost:1025');
    // Ni la respuesta ni el identificador llevan el remitente configurado
    const oculto = sinRemitente('https://app.example/');
    expect(oculto.replyTo).toBe('Coherencia <no-responder@app.example>');
    expect(oculto.messageId).toMatch(/^<[0-9a-f-]{36}@app\.example>$/);
  });
});
