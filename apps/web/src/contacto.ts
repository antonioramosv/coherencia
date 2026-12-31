import { t } from './textos/index.ts';

/** Se indica al compilar, para que no quede en un repositorio público. */
export const CONTACTO: string | undefined = import.meta.env.VITE_CONTACTO || undefined;

/** Abre el programa de correo con la solicitud ya escrita. */
export const pedirAcceso = (email = '') =>
  CONTACTO && `mailto:${CONTACTO}?subject=${encodeURIComponent(t('registro.asunto'))}&body=${encodeURIComponent(t('registro.cuerpo', { email }))}`;
