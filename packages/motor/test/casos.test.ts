import { describe, expect, it } from 'vitest';
import { calcularReparto, type Entrada, type ResultadoReparto, type ResultadoSinSolucion } from '../src/index.js';
import { casoA, casoB, casoC } from './datos.js';

const reparto = async (e: Entrada): Promise<ResultadoReparto> => {
  const r = await calcularReparto(e);
  if (r.tipo !== 'reparto') throw new Error(JSON.stringify(r));
  return r;
};
const bienesDe = (r: ResultadoReparto, id: string) =>
  r.asignaciones.filter((a) => a.personaId === id).map((a) => a.bienId).sort();
const resumen = (r: ResultadoReparto) =>
  r.saldos.map((s) => [s.personaId, bienesDe(r, s.personaId), s.valorBienesCent, s.importeCent, s.satisfaccion]);

describe('casos obligatorios', () => {
  it('caso A', async () => {
    const r = await reparto(casoA());
    expect(r.optimo).toBe(true);
    expect(resumen(r)).toEqual([
      ['ana', ['piso'], 15_000_000, -4_000_000, 50],
      ['bruno', ['finca', 'reloj'], 6_600_000, 4_400_000, 60],
      ['carla', ['coche', 'joyas', 'piano'], 2_400_000, 8_600_000, 70],
    ]);
  });

  it('caso B: sin solución, faltan 20.000 €', async () => {
    const r = (await calcularReparto(casoB())) as ResultadoSinSolucion;
    expect(r.tipo).toBe('sin_solucion');
    expect(r.causas).toEqual([expect.objectContaining({ tipo: 'bien_supera_limites', bienesIds: ['piso'] })]);
    expect(r.salidas).toContainEqual(expect.objectContaining({ tipo: 'aumentar_aportaciones', totalCent: 2_000_000 }));
    for (const personaId of ['ana', 'bruno', 'carla'])
      expect(r.salidas).toContainEqual(
        expect.objectContaining({ tipo: 'aumentar_aportacion_de', personaId, importeCent: 2_000_000 }),
      );
    expect(r.salidas).toContainEqual(expect.objectContaining({ tipo: 'vender', bienesIds: ['piso'] }));
  });

  it('caso C: dos herencias que solo cuadran juntas', async () => {
    const r = await reparto(casoC());
    expect(resumen(r)).toEqual([
      ['ana', ['piso'], 20_000_000, 0, 70],
      ['bruno', ['casa'], 18_000_000, 2_000_000, 60],
    ]);
    expect(r.saldos.map((s) => s.porHerencia.map((h) => [h.herenciaId, h.importeCent]))).toEqual([
      [['madre', 10_000_000], ['padre', -10_000_000]],
      [['madre', -8_000_000], ['padre', 10_000_000]],
    ]);
  });

  it.each([['padre', 'piso', 10_000_000], ['madre', 'casa', 8_000_000]] as const)(
    'caso C: la herencia de %s no tiene solución por separado',
    async (h, b, falta) => {
      const e = casoC();
      const r = (await calcularReparto({
        herencias: e.herencias.filter((x) => x.id === h),
        bienes: e.bienes.filter((x) => x.id === b),
        personas: e.personas.map((p) => ({ ...p, puntos: { [b]: 100 } })),
      })) as ResultadoSinSolucion;
      expect(r.tipo).toBe('sin_solucion');
      expect(r.salidas).toContainEqual(expect.objectContaining({ tipo: 'aumentar_aportaciones', totalCent: falta }));
    },
  );
});
