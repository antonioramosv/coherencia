import type { Centimos, Fraccion } from './tipos.js';

export const mcd = (a: bigint, b: bigint): bigint => {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y) [x, y] = [y, x % y];
  return x;
};
export const mcm = (a: bigint, b: bigint): bigint => (a / mcd(a, b)) * b;

/** División entera hacia menos infinito. */
const suelo = (a: bigint, b: bigint): bigint => (a % b !== 0n && a < 0n !== b < 0n ? a / b - 1n : a / b);

export const sumanUno = (fs: Fraccion[]): boolean => {
  const den = fs.reduce((d, f) => mcm(d, BigInt(f.den)), 1n);
  return fs.reduce((s, f) => s + (BigInt(f.num) * den) / BigInt(f.den), 0n) === den;
};

/**
 * Reparte un importe por fracciones que suman 1, en céntimos enteros y por mayor resto.
 * A igual resto, gana quien aparece antes: quien llama ordena por identificador.
 */
export const repartirImporte = (importe: Centimos, fracciones: Fraccion[]): Centimos[] => {
  const den = fracciones.reduce((d, f) => mcm(d, BigInt(f.den)), 1n);
  const productos = fracciones.map((f) => BigInt(importe) * ((BigInt(f.num) * den) / BigInt(f.den)));
  const partes = productos.map((p) => suelo(p, den));
  const falta = Number(BigInt(importe) - partes.reduce((a, b) => a + b, 0n));
  productos
    .map((p, i) => ({ i, resto: p - partes[i] * den }))
    .sort((a, b) => (a.resto === b.resto ? a.i - b.i : a.resto > b.resto ? -1 : 1))
    .slice(0, falta)
    .forEach(({ i }) => (partes[i] += 1n));
  return partes.map(Number);
};

/** 4000000 → «40.000 €»; 4000005 → «40.000,05 €». Sin coma flotante ni configuración regional. */
export const formatearEuros = (cent: Centimos): string => {
  const abs = Math.abs(cent);
  const resto = abs % 100;
  const euros = String((abs - resto) / 100).replace(/\B(?=(\d{3})+$)/g, '.');
  return `${cent < 0 ? '-' : ''}${euros}${resto ? `,${String(resto).padStart(2, '0')}` : ''} €`;
};
