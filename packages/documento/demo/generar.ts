// node demo/generar.ts [carpeta de salida] [carpeta con fotos: piso.jpg, finca.jpg…]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { documentoAcuerdo, documentoSinAcuerdo } from '@coherencia/documento';
import { casoA, casoC, sinAcuerdo } from './datos.ts';

const [salida = 'dist-demo', carpeta] = process.argv.slice(2);
const fotos = Object.fromEntries(['piso', 'finca', 'coche', 'joyas', 'piano', 'reloj'].flatMap((id) => {
  const ruta = carpeta && join(carpeta, `${id}.jpg`);
  return ruta && existsSync(ruta) ? [[id, new Uint8Array(readFileSync(ruta))]] : [];
}));
mkdirSync(salida, { recursive: true });
writeFileSync(join(salida, 'acuerdo.pdf'), await documentoAcuerdo(await casoA(fotos)));
writeFileSync(join(salida, 'acuerdo-dos-herencias.pdf'), await documentoAcuerdo(await casoC()));
writeFileSync(join(salida, 'sin-acuerdo.pdf'), await documentoSinAcuerdo(sinAcuerdo(fotos)));
