import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable } from '@nestjs/common';
import { Cifrado } from '../cifrado/cifrado.ts';
import { config } from '../config.ts';

/**
 * Almacén privado. Los archivos solo salen por la API, que comprueba el permiso en cada descarga.
 * Se cifran aquí, sea cual sea el almacén: quien lo aloja nunca los ve.
 */
@Injectable()
export abstract class Almacen {
  constructor(private readonly cifrado: Cifrado) {}
  protected abstract escribir(clave: string, datos: Buffer): Promise<void>;
  protected abstract traer(clave: string): Promise<Buffer>;
  abstract borrar(clave: string): Promise<void>;

  async guardar(datos: Uint8Array): Promise<string> {
    const clave = randomUUID();
    await this.escribir(clave, this.cifrado.cifrarArchivo(datos, clave));
    return clave;
  }
  async leer(clave: string): Promise<Buffer> {
    return this.cifrado.descifrarArchivo(await this.traer(clave), clave);
  }
}

@Injectable()
export class AlmacenEnDisco extends Almacen {
  constructor(cifrado: Cifrado) {
    super(cifrado);
  }
  private ruta = (clave: string) => join(config.carpetaArchivos, clave);
  protected async escribir(clave: string, datos: Buffer) {
    await mkdir(config.carpetaArchivos, { recursive: true, mode: 0o700 });
    await writeFile(this.ruta(clave), datos, { flag: 'wx', mode: 0o600 });
  }
  protected traer(clave: string) {
    return readFile(this.ruta(clave));
  }
  borrar(clave: string) {
    return rm(this.ruta(clave), { force: true });
  }
}
