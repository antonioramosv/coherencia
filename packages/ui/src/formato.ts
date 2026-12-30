import type { Centimos } from './tipos.js';

/** 4000000 → «40.000 €», con espacio duro. Sin coma flotante. Pasará a `packages/comun`. */
export const euros = (cent: Centimos): string => {
  const abs = Math.abs(cent);
  const resto = abs % 100;
  const enteros = String((abs - resto) / 100).replace(/\B(?=(\d{3})+$)/g, '.');
  return `${cent < 0 ? '−' : ''}${enteros}${resto ? `,${String(resto).padStart(2, '0')}` : ''}\u00a0€`;
};

const conAno = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });
const sinAno = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', timeZone: 'Europe/Madrid' });
export const fecha = (iso: string): string => conAno.format(new Date(iso));
export const diaMes = (iso: string): string => sinAno.format(new Date(iso));

/** «Piso, Joyas y Piano»; «Piso e Iglesia». */
export const lista = (xs: string[]): string => {
  if (xs.length < 2) return xs.join('');
  const ultimo = xs[xs.length - 1];
  return `${xs.slice(0, -1).join(', ')} ${/^h?i(?![aeou])/i.test(ultimo) ? 'e' : 'y'} ${ultimo}`;
};
