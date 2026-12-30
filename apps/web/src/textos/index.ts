import es from './es.json';

export type Clave = keyof typeof es;
/** Para añadir gallego: un gl.json con las mismas claves y su entrada aquí. */
const idiomas: Record<string, Record<Clave, string>> = { es };
let actual = es as Record<Clave, string>;

export const usarIdioma = (codigo: string) => {
  actual = idiomas[codigo] ?? es;
};
export const t = (clave: Clave, valores: Record<string, string | number> = {}): string =>
  actual[clave].replace(/\{(\w+)\}/g, (entero, k: string) => String(valores[k] ?? entero));

export const fecha = (iso: string) => new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(iso));
export const momento = (iso: string) => new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
