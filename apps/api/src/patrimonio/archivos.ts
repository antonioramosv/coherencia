import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';
import { conflicto } from '../comun/errores.ts';
import { Limitar } from '../comun/limite.ts';
import type { Tx } from '../comun/prisma.service.ts';

/** Todo lo que cabe en un proceso. */
const MAX_BYTES_PROCESO = 300 * 1024 * 1024;
export const comprobarEspacio = async (tx: Tx, procesoId: string, bytes: number) => {
  const deEste = { procesoId };
  const { _sum } = await tx.adjunto.aggregate({ where: { OR: [{ bien: deEste }, { herencia: deEste }, { alegacion: deEste }] }, _sum: { bytes: true } });
  if ((_sum.bytes ?? 0) + bytes > MAX_BYTES_PROCESO) throw conflicto('SIN_ESPACIO', 'Ya no caben más archivos en este proceso.');
};

/** Solo mapas de bits: un SVG puede llevar código o pedir cosas de fuera. */
/** Una foto pequeña en bytes puede ocupar gigas al abrirla. */
const MAX_PIXELES = 80_000_000;
const FORMATOS = ['jpeg', 'png', 'webp', 'heif', 'tiff', 'gif'];

/** Preparar cada archivo cuesta memoria y procesador. */
export const LimitarSubidas = () => Limitar('subidas', 200, 60);
/** Vercel no admite peticiones de más de 4,5 MB. La web reduce antes las fotos grandes. */
export const MAX_BYTES = 4 * 1024 * 1024;

/** Vuelve a dibujar la foto: endereza, reduce y elimina todos los metadatos, incluida la ubicación. */
export const prepararFoto = async (datos: Uint8Array): Promise<Buffer> => {
  try {
    const imagen = sharp(datos, { limitInputPixels: MAX_PIXELES });
    if (!FORMATOS.includes((await imagen.metadata()).format)) throw new Error();
    return await imagen
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
  } catch {
    throw new BadRequestException({ statusCode: 400, codigo: 'IMAGEN_ILEGIBLE', message: 'No podemos leer ese archivo. Prueba con una foto en JPG o PNG, o con un PDF si es un documento.' });
  }
};

/** Foto de una persona: cuadrada, pequeña y centrada en lo que más destaca. */
export const prepararRetrato = async (datos: Uint8Array): Promise<Buffer> =>
  sharp(await prepararFoto(datos)).resize({ width: 480, height: 480, fit: 'cover', position: 'attention' }).jpeg({ quality: 82, mozjpeg: true }).toBuffer();

/** El tipo se decide por el contenido, no por lo que diga el navegador. */
export const prepararDocumento = async (datos: Uint8Array): Promise<{ datos: Uint8Array; mime: string }> => {
  if (Buffer.from(datos.subarray(0, 5)).toString('latin1') === '%PDF-') return { datos, mime: 'application/pdf' };
  return { datos: await prepararFoto(datos), mime: 'image/jpeg' };
};

/** Multer entrega los nombres en latin1. Se quitan rutas y caracteres de control. */
export const limpiarNombre = (nombre: string): string =>
  Buffer.from(nombre, 'latin1').toString('utf8').replace(/^.*[\\/]/, '').replace(/\p{Cc}/gu, '').trim().slice(0, 150) || 'archivo';
