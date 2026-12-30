import { readFileSync } from 'node:fs';

export const leerRespuesta = (nombre: string): string => readFileSync(new URL(`./respuestas/${nombre}`, import.meta.url), 'utf8');

export type Regla = [contiene: string, respuesta: string | (() => Response | Promise<Response>)];

/** Catastro simulado: contesta con la primera regla que encaja y apunta las llamadas. */
export function simular(reglas: Regla[]) {
  const llamadas: { url: string; agente: string | null }[] = [];
  const falso = (async (entrada: string | URL | Request, init?: RequestInit) => {
    const url = decodeURIComponent(String(entrada));
    llamadas.push({ url, agente: new Headers(init?.headers).get('user-agent') });
    const regla = reglas.find(([contiene]) => url.includes(contiene));
    if (!regla) throw new Error(`Llamada no prevista: ${url}`);
    if (typeof regla[1] !== 'string') return regla[1]();
    const tipo = regla[1].endsWith('.xml') ? 'text/xml' : 'application/json; charset=utf-8';
    return new Response(leerRespuesta(regla[1]), { headers: { 'content-type': tipo } });
  }) as typeof fetch;
  return { fetch: falso, llamadas };
}

const segmento = (marca: number, datos: number[]) => [0xff, marca, 0, datos.length + 2, ...datos];
const EXIF_GPS = [...Buffer.from('Exif\0\0GPS 40.41,-3.69')];

/** JPEG mínimo con la misma estructura que las fotos del Catastro: JFIF, Exif con GPS e imagen. */
export const JPEG_CON_GPS = new Uint8Array([
  0xff, 0xd8,
  ...segmento(0xe0, [...Buffer.from('JFIF\0')]),
  ...segmento(0xe1, EXIF_GPS),
  ...segmento(0xfe, [...Buffer.from('comentario')]),
  ...segmento(0xdb, [1, 2, 3]),
  ...segmento(0xda, [1]), 10, 20, 0xff, 0x00, 30, 0xff, 0xd9,
  ...segmento(0xe1, EXIF_GPS),
]);
