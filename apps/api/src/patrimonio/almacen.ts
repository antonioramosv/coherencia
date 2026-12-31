import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Injectable } from '@nestjs/common';
import { AwsClient } from 'aws4fetch';
import { Cifrado } from '../cifrado/cifrado.ts';
import { config } from '../config.ts';

/** Vale igual desde src y desde dist. */
export const FOTOS_DEMO = fileURLToPath(new URL('../../../../packages/ui/demo/fotos', import.meta.url));

/** Las fotos de la demo van con el programa y son las mismas para todas las visitas. Su clave es «demo5.6f1c…»: el número es el sitio en esta lista. */
export const FOTOS = ['casa', 'coche', 'finca', 'joyas', 'piano', 'piso', 'reloj'];
const deDemo = (clave: string) => FOTOS[Number(/^demo(\d)\.[0-9a-f-]{36}$/.exec(clave)?.[1])];

/**
 * Almacén privado. Los archivos solo salen por la API, que comprueba el permiso en cada descarga.
 * Se cifran aquí, sea cual sea el almacén: quien lo aloja nunca los ve.
 */
@Injectable()
export abstract class Almacen {
  constructor(private readonly cifrado: Cifrado) {}
  protected abstract escribir(clave: string, datos: Buffer): Promise<void>;
  protected abstract traer(clave: string): Promise<Buffer>;
  protected abstract quitar(clave: string): Promise<void>;

  async guardar(datos: Uint8Array): Promise<string> {
    const clave = randomUUID();
    await this.escribir(clave, this.cifrado.cifrarArchivo(datos, clave));
    return clave;
  }
  async leer(clave: string): Promise<Buffer> {
    const foto = deDemo(clave);
    if (foto) return readFile(join(FOTOS_DEMO, `${foto}.jpg`));
    return this.cifrado.descifrarArchivo(await this.traer(clave), clave);
  }
  async borrar(clave: string): Promise<void> {
    if (!deDemo(clave)) await this.quitar(clave);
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
  protected quitar(clave: string) {
    return rm(this.ruta(clave), { force: true });
  }
}

@Injectable()
export class AlmacenS3 extends Almacen {
  private readonly s3 = config.s3!;
  private readonly cliente = new AwsClient({ ...this.s3, service: 's3' });
  constructor(cifrado: Cifrado) {
    super(cifrado);
  }
  private async pedir(clave: string, method: string, body?: Uint8Array<ArrayBuffer>) {
    const r = await this.cliente.fetch(`${this.s3.url}/${clave}`, { method, body });
    if (!r.ok) throw new Error(`El almacén respondió ${r.status}`);
    return r;
  }
  protected async escribir(clave: string, datos: Buffer) {
    await this.pedir(clave, 'PUT', new Uint8Array(datos));
  }
  protected async traer(clave: string) {
    return Buffer.from(await (await this.pedir(clave, 'GET')).arrayBuffer());
  }
  protected async quitar(clave: string) {
    await this.pedir(clave, 'DELETE');
  }
}
