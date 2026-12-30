import { expect, test } from 'vitest';
import { interpretarVia, mismoDetalle, normalizarTexto, resolverProvincia, viaExacta } from '../src/direccion.js';

test('quita tildes y conserva la Ñ', () => {
  expect(normalizarTexto('  A  Coruña, avión ')).toBe('A CORUÑA, AVION');
  expect(normalizarTexto('Espan\u0303a')).toBe('ESPAÑA');
});

test.each([
  ['Avenida de América', 'AV', 'AMERICA'],
  ['C/ Alcalá', 'CL', 'ALCALA'],
  ['Calle de la Princesa', 'CL', 'PRINCESA'],
  ['Calleja del Pozo', null, 'CALLEJA DEL POZO'],
  ['Clavel', null, 'CLAVEL'],
  ['Plazuela', null, 'PLAZUELA'],
  ['Praza do Obradoiro', 'PZ', 'OBRADOIRO'],
  ['Rúa do Franco', 'RU', 'FRANCO'],
])('interpreta %s', (texto, tipo, nombre) => {
  expect(interpretarVia(texto)).toEqual({ tipo, nombre });
});

test('elige la vía sola solo si no hay duda', () => {
  const vias = [
    { tipo: 'CL', nombre: 'DOS DE MAYO' },
    { tipo: 'PZ', nombre: 'DOS DE MAYO' },
  ];
  expect(viaExacta(vias, interpretarVia('Calle Dos de Mayo'))).toEqual(vias[0]);
  expect(viaExacta(vias, interpretarVia('Dos de Mayo'))).toBeNull();
  expect(viaExacta(vias, interpretarVia('Calle Uno de Mayo'))).toBeNull();
});

test('admite los nombres habituales de las provincias', () => {
  expect(resolverProvincia('La Coruña')).toBe('A CORUÑA');
  expect(resolverProvincia('Alicante')).toBe('ALACANT');
  expect(resolverProvincia('Santa Cruz de Tenerife')).toBe('S.C. TENERIFE');
});

test('avisa de que País Vasco y Navarra van a mano', () => {
  for (const p of ['Navarra', 'Álava', 'Bizkaia', 'Gipuzkoa']) {
    expect(() => resolverProvincia(p)).toThrow(expect.objectContaining({ codigo: 'fuera_de_cobertura' }));
  }
  expect(() => resolverProvincia('Narnia')).toThrow(expect.objectContaining({ codigo: 'direccion_incompleta' }));
});

test('compara plantas y puertas sin exigir el formato del Catastro', () => {
  expect(mismoDetalle('2º', '02')).toBe(true);
  expect(mismoDetalle('0', '00')).toBe(true);
  expect(mismoDetalle('a', 'A')).toBe(true);
  expect(mismoDetalle('', null)).toBe(true);
  expect(mismoDetalle('2', '12')).toBe(false);
  expect(mismoDetalle('2', null)).toBe(false);
});
