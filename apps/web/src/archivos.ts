import { t } from './textos/index.ts';

/** Lo que admite el alojamiento en una petición, con margen. El servidor aplica el mismo límite. */
const MAX_BYTES = 4 * 1024 * 1024;
const LADO = 2400;

/** Una foto grande se reduce antes de subirla: el servidor la guardaría reducida igualmente. */
export const prepararSubida = async (archivo: File): Promise<File> => {
  if (archivo.size <= MAX_BYTES) return archivo;
  const ligera = archivo.type.startsWith('image/') ? await reducir(archivo).catch(() => null) : null;
  if (!ligera || ligera.size > MAX_BYTES) throw new Error(t('bien.pesa'));
  return new File([ligera], archivo.name, { type: 'image/jpeg' });
};

const reducir = async (archivo: File): Promise<Blob | null> => {
  const foto = await createImageBitmap(archivo);
  const escala = Math.min(1, LADO / Math.max(foto.width, foto.height));
  const lienzo = document.createElement('canvas');
  [lienzo.width, lienzo.height] = [Math.round(foto.width * escala), Math.round(foto.height * escala)];
  const c = lienzo.getContext('2d')!;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, lienzo.width, lienzo.height);
  c.drawImage(foto, 0, 0, lienzo.width, lienzo.height);
  foto.close();
  return new Promise((r) => lienzo.toBlob(r, 'image/jpeg', 0.88));
};
