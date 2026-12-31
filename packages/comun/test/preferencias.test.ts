import { expect, it } from 'vitest';
import { calcularPuntos, cupoDe } from '../src/index.js';

it('el cupo es un tercio, hacia arriba', () => expect([0, 1, 3, 4, 10].map(cupoDe)).toEqual([0, 1, 1, 2, 4]));

it('reparte 100 puntos exactos y sin depender del orden', () => {
  const niveles = { a: 'MUCHO', b: 'GUSTARIA', c: 'GUSTARIA', d: 'GUSTARIA', e: 'NO' } as const;
  const puntos = calcularPuntos(['a', 'b', 'c', 'd', 'e'], niveles);
  expect(puntos).toEqual({ a: 50, b: 17, c: 17, d: 16, e: 0 });
  expect(calcularPuntos(['e', 'd', 'c', 'b', 'a'], niveles)).toEqual(puntos);
});

it('sin nada elegido no hay puntos', () => expect(calcularPuntos(['a', 'b'], { a: 'IGUAL', b: 'NO' })).toEqual({ a: 0, b: 0 }));
