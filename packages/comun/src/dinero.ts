import type { Fraccion } from './fracciones.js';

/** 4000000 → «40.000 €», con espacio duro. Sin coma flotante. */
export const euros = (cent: number): string => {
  const abs = Math.abs(cent);
  const resto = abs % 100;
  const enteros = String((abs - resto) / 100).replace(/\B(?=(\d{3})+$)/g, '.');
  return `${cent < 0 ? '−' : ''}${enteros}${resto ? `,${String(resto).padStart(2, '0')}` : ''}\u00a0€`;
};

export const MAX_CENT = 100_000_000_000;

/** «150.000», «1.234,56 €» o «1234.5» → céntimos; null si no se entiende. Un punto con tres cifras detrás separa miles. */
export const leerEuros = (texto: string): number | null => {
  const t = texto.replace(/[\s\u00a0€]/g, '');
  const m = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(t) ?? /^(\d+)\.(\d{1,2})$/.exec(t);
  if (!m) return null;
  const cent = BigInt(m[1].replaceAll('.', '')) * 100n + BigInt((m[2] ?? '').padEnd(2, '0'));
  return cent <= BigInt(MAX_CENT) ? Number(cent) : null;
};

/** Parte de un importe, en céntimos enteros y redondeada hacia abajo. */
export const parteDe = (cent: number, f: Fraccion): number => {
  const [n, d] = [BigInt(cent) * BigInt(f.num), BigInt(f.den)];
  const q = n / d;
  return Number(n % d < 0n ? q - 1n : q);
};
