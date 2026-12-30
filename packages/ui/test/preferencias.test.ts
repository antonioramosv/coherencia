import { expect, test } from 'vitest';
import { calcularEncaje, calcularPuntos, cupoDe, euros, lista, type BienBreve, type Nivel } from '../src/index.js';

test('los puntos suman 100 o 0, y «mucho» pesa el triple', () => {
  const niveles: Nivel[] = ['mucho', 'gustaria', 'igual', 'no'];
  // Todas las combinaciones de 5 bienes
  for (let n = 0; n < 4 ** 5; n++) {
    const marcas = Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`b${i}`, niveles[Math.floor(n / 4 ** i) % 4]]));
    const puntos = calcularPuntos(Object.keys(marcas), marcas);
    const algo = Object.values(marcas).some((x) => x === 'mucho' || x === 'gustaria');
    expect(Object.values(puntos).reduce((a, b) => a + b, 0)).toBe(algo ? 100 : 0);
    for (const [id, x] of Object.entries(marcas)) if (x === 'igual' || x === 'no') expect(puntos[id]).toBe(0);
  }
  expect(calcularPuntos(['a', 'b'], { a: 'mucho', b: 'gustaria' })).toEqual({ a: 75, b: 25 });
});

test('los puntos no dependen del orden, y sin marcar cuenta como «me da igual»', () => {
  const marcas: Record<string, Nivel> = { a: 'mucho', b: 'mucho', c: 'mucho' };
  expect(calcularPuntos(['a', 'b', 'c', 'd'], marcas)).toEqual(calcularPuntos(['d', 'c', 'b', 'a'], marcas));
  expect(calcularPuntos(['d'], marcas)).toEqual({ d: 0 });
});

test('cupo: un tercio hacia arriba', () => expect([1, 3, 4, 6, 7].map(cupoDe)).toEqual([1, 1, 2, 2, 3]));

test('encaje con la parte y la aportación', () => {
  const bienes: BienBreve[] = [
    { id: 'piso', nombre: 'Piso', categoria: 'inmueble', valorCent: 15_000_000 },
    { id: 'joyas', nombre: 'Joyas', categoria: 'joya', valorCent: 900_000 },
  ];
  const p = (aportacionMaxCent: number) => ({ niveles: { piso: 'mucho', joyas: 'mucho' } as const, motivos: {}, aportacionMaxCent });
  expect(calcularEncaje(bienes, p(4_000_000), 11_000_000)).toMatchObject({ faltaCent: 900_000, fueraDeAlcance: [] });
  expect(calcularEncaje(bienes, p(3_999_999), 11_000_000).fueraDeAlcance).toEqual([{ id: 'piso', nombre: 'Piso', aportacionNecesariaCent: 4_000_000 }]);
  expect(calcularEncaje(bienes, p(4_900_000), 11_000_000).faltaCent).toBe(0);
});

test('formato', () => {
  expect([4_000_000, 4_000_005, 0, 123_456_700].map(euros)).toEqual(['40.000\u00a0€', '40.000,05\u00a0€', '0\u00a0€', '1.234.567\u00a0€']);
  expect([lista([]), lista(['Piso']), lista(['Piso', 'Joyas', 'Piano']), lista(['Piso', 'Iglesia'])]).toEqual(['', 'Piso', 'Piso, Joyas y Piano', 'Piso e Iglesia']);
});
