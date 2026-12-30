import { expect, test } from 'vitest';
import { normalizarReferencia } from '../src/index.js';

test('acepta referencias reales, escritas con espacios o en minúsculas', () => {
  expect(normalizarReferencia('1341701VK4714A0001AI')).toBe('1341701VK4714A0001AI');
  expect(normalizarReferencia(' 3170603 vk4737a 0084 la ')).toBe('3170603VK4737A0084LA');
  expect(normalizarReferencia('40184A008005690000XQ')).toBe('40184A008005690000XQ');
  expect(normalizarReferencia('1341701VK4714A')).toBe('1341701VK4714A');
});

test('completa los caracteres de control si faltan', () => {
  expect(normalizarReferencia('3170603VK4737A0084')).toBe('3170603VK4737A0084LA');
});

test.each(['', '1341701VK4714', '1341701VK4714A0001AJ', '1341702VK4714A0001AI', '1341701VK4714A000&AI'])(
  'rechaza %j antes de llamar al Catastro',
  (texto) => {
    expect(() => normalizarReferencia(texto)).toThrow(expect.objectContaining({ codigo: 'referencia_invalida' }));
  },
);
