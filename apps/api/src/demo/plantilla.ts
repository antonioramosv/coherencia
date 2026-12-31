import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Personaje } from '@coherencia/comun';
import type { Tx } from '../comun/prisma.service.ts';

/**
 * Los datos de demostración, ya calculados. Los escribe `pnpm demo:plantilla` a partir de `familia.ts`.
 * Las tablas van en un orden en el que cada una solo apunta a las anteriores.
 */
export interface Plantilla {
  creada: string;
  tablas: [modelo: string, filas: Record<string, unknown>[]][];
}
export const RUTA_PLANTILLA = new URL('../../demo/plantilla.json', import.meta.url);
/** Lo que no se copia: claves, sesiones y enlaces, que son de cada visita, y lo de la administración. */
export const NO_SE_COPIAN = ['ClaveDatos', 'Limite', 'Demo', 'Sesion', 'EnlaceAcceso', 'Confirmacion', 'Invitacion', 'CorreoAutorizado', 'EnlaceDemo', 'RegistroAdmin'];

const DIA = 86_400_000;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
/** Días y momentos. Dentro de un identificador nunca hay grupos de dos cifras sueltos. */
const FECHA = /\b20\d\d-\d\d-\d\d(T\d\d:\d\d:\d\d\.\d{3}Z)?\b/g;
let texto: string | undefined;

export const correoEnDemo = (nombre: Personaje, demoId: string) => `${nombre.toLowerCase()}@${demoId.slice(0, 8)}.vidal.example`;

/** Una copia con identificadores y correos propios, y las fechas traídas a hoy. */
export const copiar = (demoId: string, ahora = new Date()): Plantilla => {
  texto ??= readFileSync(RUTA_PLANTILLA, 'utf8');
  const dias = Math.max(0, Math.floor((ahora.getTime() - Date.parse((JSON.parse(texto.slice(0, texto.indexOf('\n')).replace(/,$/, '}')) as Plantilla).creada)) / DIA));
  const nuevos = new Map<string, string>();
  return JSON.parse(
    texto
      .replace(UUID, (id) => nuevos.get(id) ?? (nuevos.set(id, randomUUID()), nuevos.get(id)!))
      .replaceAll('@vidal.example', `@${demoId.slice(0, 8)}.vidal.example`)
      .replace(FECHA, (f, hora?: string) => new Date(Date.parse(f) + dias * DIA).toISOString().slice(0, hora ? undefined : 10)),
  ) as Plantilla;
};

type Delegado = { createMany(a: { data: object[] }): Promise<unknown> };
export const guardarCopia = async (tx: Tx, demoId: string, { tablas }: Plantilla) => {
  for (const [modelo, filas] of tablas) {
    const data = modelo === 'Usuario' ? filas.map((f) => ({ ...f, demoId })) : filas;
    await (tx as unknown as Record<string, Delegado>)[modelo[0].toLowerCase() + modelo.slice(1)].createMany({ data });
  }
};
