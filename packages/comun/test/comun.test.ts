import { expect, it } from 'vitest';
import { CrearParticipante, leerFraccion, sumanUno, sumarFracciones } from '../src/index.js';

it('suma fracciones sin perder exactitud', () => {
  expect(sumanUno([{ num: 1, den: 3 }, { num: 1, den: 3 }, { num: 1, den: 3 }])).toBe(true);
  expect(sumanUno([{ num: 333, den: 1000 }, { num: 333, den: 1000 }, { num: 333, den: 1000 }])).toBe(false);
  expect(sumarFracciones([{ num: 1, den: 2 }, { num: 1, den: 6 }])).toEqual({ num: 2, den: 3 });
});
it.each([['1/3', 1, 3], [' 2 / 6 ', 1, 3], ['50 %', 1, 2], ['12,5%', 1, 8], ['1', 1, 1]])('lee %s', (t, num, den) =>
  expect(leerFraccion(t)).toEqual({ num, den }),
);
it.each(['0/3', '4/3', 'un tercio', '1/0', '', '150 %'])('rechaza «%s»', (t) => expect(leerFraccion(t)).toBeNull());
it('un representante indica a quién representa', () => {
  expect(CrearParticipante.safeParse({ nombre: 'Luis', rol: 'REPRESENTANTE' }).success).toBe(false);
  expect(CrearParticipante.safeParse({ nombre: 'Luis', rol: 'HEREDERO', esArbitro: true }).success).toBe(false);
});
