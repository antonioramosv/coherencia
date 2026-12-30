import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable } from '@nestjs/common';
import { config } from '../config.ts';

/** Almacén privado. Los archivos solo salen por la API, que comprueba el permiso en cada descarga. */
export abstract class Almacen {
  abstract guardar(datos: Uint8Array): Promise<string>;
  abstract leer(clave: string): Promise<Buffer>;
  abstract borrar(clave: string): Promise<void>;
}

@Injectable()
export class AlmacenEnDisco extends Almacen {
  private ruta = (clave: string) => join(config.carpetaArchivos, clave);
  async guardar(datos: Uint8Array) {
    const clave = randomUUID();
    await mkdir(config.carpetaArchivos, { recursive: true });
    await writeFile(this.ruta(clave), datos, { flag: 'wx' });
    return clave;
  }
  leer(clave: string) {
    return readFile(this.ruta(clave));
  }
  borrar(clave: string) {
    return rm(this.ruta(clave), { force: true });
  }
}
