import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Injectable } from '@nestjs/common';
import { Cifrado } from '../cifrado/cifrado.ts';
import { config } from '../config.ts';

/** Vale igual desde src y desde dist. */
export const FOTOS_DEMO = fileURLToPath(new URL('../../../../packages/ui/demo/fotos', import.meta.url));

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

/** Las fotos de la demo van con el programa y son las mismas para todas las visitas. No se guarda ninguna más. */
@Injectable()
export class AlmacenDeDemo extends Almacen {
  constructor(cifrado: Cifrado) {
    super(cifrado);
  }
  /** La clave es la foto y un identificador: «piso.6f1c…». */
  override leer(clave: string) {
    return readFile(join(FOTOS_DEMO, `${basename(clave).split('.')[0]}.jpg`));
  }
  protected traer(clave: string) {
    return this.leer(clave);
  }
  protected escribir(): Promise<void> {
    return Promise.reject(new Error('La demo no guarda archivos'));
  }
  async borrar() {}
}
