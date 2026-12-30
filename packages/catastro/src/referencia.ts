import { ErrorCatastro } from './errores.js';

const PESOS = [13, 15, 12, 5, 4, 17, 9, 21, 3, 7, 1];
const LETRAS_CONTROL = 'MQWERTYUIOPASDFGHJKLBZX';
const ALFABETO = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';

function letraControl(texto: string): string {
  let suma = 0;
  [...texto].forEach((c, i) => {
    suma += PESOS[i]! * (/\d/.test(c) ? Number(c) : ALFABETO.indexOf(c) + 1);
  });
  return LETRAS_CONTROL[suma % 23]!;
}

/** Los dos caracteres finales de una referencia, calculados a partir de los 18 primeros. */
export function caracteresControl(referencia18: string): string {
  const inmueble = referencia18.slice(14, 18);
  return letraControl(referencia18.slice(0, 7) + inmueble) + letraControl(referencia18.slice(7, 14) + inmueble);
}

/**
 * Limpia una referencia escrita a mano y comprueba sus caracteres de control.
 * Devuelve 14 caracteres (parcela) o 20 (inmueble). Con 18, añade los de control.
 */
export function normalizarReferencia(texto: string): string {
  const ref = texto.toUpperCase().replace(/[\s.\-/]/g, '');
  if (!/^[0-9A-ZÑ]+$/.test(ref) || ![14, 18, 20].includes(ref.length)) {
    throw new ErrorCatastro(
      'referencia_invalida',
      'La referencia catastral tiene 20 letras y números, o 14 si es la de la parcela. Está en el recibo del IBI.',
    );
  }
  if (ref.length === 14) return ref;
  if (!/^\d{4}$/.test(ref.slice(14, 18)) || (ref.length === 20 && ref.slice(18) !== caracteresControl(ref))) {
    throw new ErrorCatastro(
      'referencia_invalida',
      'Hay algún carácter que no encaja en la referencia catastral. Revísala con el recibo del IBI.',
    );
  }
  return ref.length === 20 ? ref : ref + caracteresControl(ref);
}
