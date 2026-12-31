import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { config } from '../config.ts';
import type { Modo } from './campos.ts';

const ALGORITMO = 'aes-256-gcm';
const IV = 12;
const SELLO = 16;
/** Los textos se rellenan hasta un múltiplo de esto: así su longitud no delata un «no» ni cuántas cifras tiene un importe. */
const BLOQUE = 32;
const PREFIJO = 'c1.';
const MARCA_ARCHIVO = Buffer.from('CHA1');

const sellar = (clave: Buffer, iv: Buffer, claro: Uint8Array, donde: string) => {
  const c = createCipheriv(ALGORITMO, clave, iv, { authTagLength: SELLO }).setAAD(Buffer.from(donde));
  return Buffer.concat([iv, c.update(claro), c.final(), c.getAuthTag()]);
};
/** Falla si se ha tocado un solo bit, o si el dato se ha copiado de otro sitio. */
const abrir = (clave: Buffer, sellado: Buffer, donde: string) => {
  const d = createDecipheriv(ALGORITMO, clave, sellado.subarray(0, IV), { authTagLength: SELLO }).setAAD(Buffer.from(donde)).setAuthTag(sellado.subarray(-SELLO));
  return Buffer.concat([d.update(sellado.subarray(IV, -SELLO)), d.final()]);
};
const rellenar = (b: Buffer) => Buffer.concat([b, Buffer.from([0x80]), Buffer.alloc(BLOQUE - 1 - (b.length % BLOQUE))]);
const sinRelleno = (b: Buffer) => b.subarray(0, b.lastIndexOf(0x80));

const claveDe = (texto: string) => {
  const b = Buffer.from(texto, 'base64');
  if (b.length !== 32) throw new Error('CLAVE_MAESTRA tiene que ser de 32 bytes en base64. Se crea con: openssl rand -base64 32');
  return b;
};

interface Base {
  $queryRaw<T>(sql: TemplateStringsArray, ...valores: unknown[]): Promise<T>;
  $executeRaw(sql: TemplateStringsArray, ...valores: unknown[]): Promise<number>;
}

/**
 * Cifra lo que se guarda en la base de datos y en el almacén. Los datos se cifran con una clave propia, que está en
 * la base de datos envuelta con CLAVE_MAESTRA. La maestra solo la conoce el servidor: una copia de la base de datos,
 * de los archivos o de las dos cosas no se puede leer. Cambiar la maestra solo vuelve a envolver esa clave.
 */
@Injectable()
export class Cifrado {
  private claves?: { datos: Buffer; correos: Buffer; ivCorreos: Buffer; archivos: Buffer; huellas: Buffer };

  /** Se llama una vez, al arrancar. */
  async preparar(base: Base) {
    const maestra = claveDe(config.claveMaestra);
    const nueva = sellar(maestra, randomBytes(IV), randomBytes(32), 'clave_datos').toString('base64');
    await base.$executeRaw`INSERT INTO clave_datos (id, envuelta) VALUES (1, ${nueva}) ON CONFLICT DO NOTHING`;
    const [{ envuelta }] = await base.$queryRaw<{ envuelta: string }[]>`SELECT envuelta FROM clave_datos WHERE id = 1`;
    const sellada = Buffer.from(envuelta, 'base64');
    let raiz: Buffer;
    try {
      raiz = abrir(maestra, sellada, 'clave_datos');
    } catch {
      if (!config.claveMaestraAnterior) throw new Error('CLAVE_MAESTRA no abre los datos de esta base de datos');
      raiz = abrir(claveDe(config.claveMaestraAnterior), sellada, 'clave_datos');
      const otra = sellar(maestra, randomBytes(IV), raiz, 'clave_datos').toString('base64');
      await base.$executeRaw`UPDATE clave_datos SET envuelta = ${otra} WHERE id = 1 AND envuelta = ${envuelta}`;
    }
    const derivar = (uso: string) => Buffer.from(hkdfSync('sha256', raiz, '', `coherencia/${uso}`, 32));
    this.claves = { datos: derivar('datos'), correos: derivar('correos'), ivCorreos: derivar('iv-correos'), archivos: derivar('archivos'), huellas: derivar('huellas') };
  }

  private get k() {
    if (!this.claves) throw new Error('El cifrado todavía no está preparado');
    return this.claves;
  }

  /** `donde` es el campo: un dato copiado a otro campo no se abre. */
  cifrar(texto: string, donde: string, modo: Modo): string {
    const claro = rellenar(Buffer.from(texto));
    // Con el IV sacado del propio texto, el mismo correo da siempre lo mismo
    const [clave, iv] = modo === 'FIJO'
      ? [this.k.correos, createHmac('sha256', this.k.ivCorreos).update(`${donde}\0`).update(claro).digest().subarray(0, IV)]
      : [this.k.datos, randomBytes(IV)];
    return PREFIJO + sellar(clave, iv, claro, donde).toString('base64url');
  }

  descifrar(guardado: string, donde: string, modo: Modo): string {
    // El mensaje no lleva el dato: puede acabar en un registro
    if (!guardado.startsWith(PREFIJO)) throw new Error(`Hay un dato sin cifrar en ${donde}`);
    return sinRelleno(abrir(modo === 'FIJO' ? this.k.correos : this.k.datos, Buffer.from(guardado.slice(PREFIJO.length), 'base64url'), donde)).toString();
  }

  /** `nombre` es el del archivo en el almacén: cambiar uno por otro no funciona. */
  cifrarArchivo(datos: Uint8Array, nombre: string): Buffer {
    return Buffer.concat([MARCA_ARCHIVO, sellar(this.k.archivos, randomBytes(IV), datos, nombre)]);
  }
  descifrarArchivo(guardado: Buffer, nombre: string): Buffer {
    if (!guardado.subarray(0, MARCA_ARCHIVO.length).equals(MARCA_ARCHIVO)) throw new Error('Hay un archivo sin cifrar en el almacén');
    return abrir(this.k.archivos, guardado.subarray(MARCA_ARCHIVO.length), nombre);
  }

  /** Para reconocer algo sin guardarlo. Sin la clave no se puede probar por fuerza bruta, y una IP se probaría en segundos. */
  huella(texto: string): string {
    return createHmac('sha256', this.k.huellas).update(texto).digest('base64url');
  }
}
