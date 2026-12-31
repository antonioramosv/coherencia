import { describe, expect, it } from 'vitest';
import { euros, leerEuros, parteDe } from '@coherencia/comun';
import { agrupar } from '../src/patrimonio/agrupar.ts';
import { interpretar, leerCsv } from '../src/patrimonio/csv.ts';
import { formVacio, leerForm } from '../src/patrimonio/formulario.ts';

describe('importes', () => {
  it('lee los importes como se escriben aquí', () => {
    expect(['150.000', '1.234,56 €', '1234.5', '1234', '0', '12,3'].map(leerEuros)).toEqual([15_000_000, 123_456, 123_450, 123_400, 0, 1_230]);
    expect(['abc', '1,234', '12.34.5', '-3', '1.23.456', '', '9'.repeat(20)].map(leerEuros)).toEqual(Array(7).fill(null));
  });
  it('escribe y reparte sin coma flotante', () => {
    expect(euros(-1_234_505)).toBe('−12.345,05\u00a0€');
    expect(parteDe(100, { num: 1, den: 3 })).toBe(33);
    expect(parteDe(-100, { num: 1, den: 3 })).toBe(-34);
  });
});

describe('CSV', () => {
  it('admite punto y coma, comillas y saltos dentro de un campo', () => {
    expect(leerCsv('\uFEFFnombre;valor\r\n"Casa; la ""vieja""";1.000\n\n"a\nb";2')).toEqual([['nombre', 'valor'], ['Casa; la "vieja"', '1.000'], ['a\nb', '2']]);
  });
  it('convierte cada fila y explica las que no entiende', () => {
    const r = interpretar('Nombre;Categoría;Valor;Fecha\nPiso;inmueble;150.000,50;02/03/2026\nReloj;joyas;;\n;;;\nCoche;nave;1;\nAnillo;joya;mucho;\nMesa;mueble;5;31/02/2026', 'h');
    expect(r.bienes.map((b) => [b.nombre, b.categoria, b.valorCent, b.fechaValor])).toEqual([['Piso', 'INMUEBLE', 15_000_050, '2026-03-02'], ['Reloj', 'JOYA', null, null]]);
    expect(r.errores.map((e) => e.motivo)).toEqual(['imp.categoriaMal', 'imp.valorMal', 'imp.fechaMal']);
    expect(interpretar('cosa\nx', 'h').fallo).toBe('imp.sinColumna');
  });
});

it('agrupa las chinchetas que se taparían', () => {
  const g = agrupar([0, 10, 100, 130, 300], (x) => ({ x, y: 0 }));
  expect(g).toEqual([[0, 10], [100, 130], [300]]);
});

it('el formulario señala lo que no cuadra', () => {
  const f = { ...formVacio('INMUEBLE', [{ id: 'a' }, { id: 'b' }]), nombre: 'x', valor: '10', carga: '11', refCatastral: '12', partes: { a: '1/2' } };
  expect(leerForm(f)).toEqual({ errores: { carga: true, refCatastral: true, partes: true } });
  expect(leerForm({ ...f, carga: '', refCatastral: '', partes: { a: '1/2', b: '50 %' } })).toMatchObject({ bien: { valorCent: 1000, herencias: [{ num: 1, den: 2 }, { num: 1, den: 2 }] } });
});
