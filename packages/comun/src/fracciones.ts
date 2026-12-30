export interface Fraccion {
  num: number;
  den: number;
}

const mcd = (a: bigint, b: bigint): bigint => (b ? mcd(b, a % b) : a);

/** Suma exacta, reducida. La suma de una lista vacía es 0/1. */
export const sumarFracciones = (fs: Fraccion[]): Fraccion => {
  let [n, d] = [0n, 1n];
  for (const f of fs) {
    n = n * BigInt(f.den) + BigInt(f.num) * d;
    d *= BigInt(f.den);
    const g = mcd(n, d) || 1n;
    [n, d] = [n / g, d / g];
  }
  return { num: Number(n), den: Number(d) };
};

export const sumanUno = (fs: Fraccion[]): boolean => {
  const s = sumarFracciones(fs);
  return s.num === 1 && s.den === 1;
};

/** «1/3», «50 %» o «1» → fracción reducida; null si no se entiende. */
export const leerFraccion = (texto: string): Fraccion | null => {
  const t = texto.trim();
  let par: [bigint, bigint] | null = null;
  const barra = /^(\d{1,4})\s*\/\s*(\d{1,4})$/.exec(t);
  const porcentaje = /^(\d{1,3})(?:[.,](\d{1,2}))?\s*%$/.exec(t);
  if (barra) par = [BigInt(barra[1]), BigInt(barra[2])];
  else if (porcentaje) par = [BigInt(porcentaje[1] + (porcentaje[2] ?? '').padEnd(2, '0')), 10_000n];
  else if (t === '1') par = [1n, 1n];
  if (!par || par[0] <= 0n || par[1] <= 0n || par[0] > par[1]) return null;
  const g = mcd(par[0], par[1]);
  return { num: Number(par[0] / g), den: Number(par[1] / g) };
};

export const escribirFraccion = (f: Fraccion): string => (f.den === 1 ? String(f.num) : `${f.num}/${f.den}`);
