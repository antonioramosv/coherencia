import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { baseDeSimulacion, type Entrada, evaluarReparto } from '../src/index.js';
import { completar, cuentas, destinosValidos, VENTA } from '../src/simular.js';
import { entrada } from './aleatorio.js';
import { casoB, casoC } from './datos.js';

const RUNS = Number(process.env.MOTOR_RUNS ?? 300);
const todas = (e: Entrada) => new Set(e.herencias.map((h) => h.id));
const euros = (n: number) => n * 100;
/** El simulador no admite copropiedades: la API nunca las envía. */
const sinCompartir = entrada().map((e): Entrada => ({ ...e, bienes: e.bienes.map((b) => (b.destino === 'copropiedad' ? { ...b, destino: 'repartir', copropiedad: undefined } : b)) }));

describe('simulador', () => {
  it('caso de la especificación, a medio hacer y completo', () => {
    const b = baseDeSimulacion(casoB(), todas(casoB()));
    const de = (d: Record<string, string>) => {
      const c = cuentas(b, d);
      return { ...c, personas: Object.fromEntries(c.personas.map((p) => [p.id, [p.valorBienesCent / 100, p.saldoCent / 100, p.aportaCent / 100]])) };
    };
    expect(de({})).toMatchObject({ pendientes: 6, porRepartirCent: euros(240_000), dineroCent: euros(90_000), personas: { ana: [0, 110_000, 0] } });
    expect(de({ piso: 'ana' })).toMatchObject({ pendientes: 5, personas: { ana: [150_000, -40_000, 40_000], bruno: [0, 110_000, 0] } });
    const final = { piso: 'ana', finca: 'bruno', reloj: 'bruno', coche: 'carla', joyas: 'carla', piano: 'carla' };
    expect(de(final)).toMatchObject({ pendientes: 0, porRepartirCent: 0, personas: { ana: [150_000, -40_000, 40_000], bruno: [66_000, 44_000, 0], carla: [24_000, 86_000, 0] } });
    // Vender el piso no cambia la parte de nadie y evita que Ana ponga dinero
    expect(de({ ...final, piso: VENTA })).toMatchObject({ dineroCent: euros(240_000), personas: { ana: [0, 110_000, 0], carla: [24_000, 86_000, 0] } });
  });

  it('avisa si se compensa entre herencias, y no enseña las que no se ven', () => {
    const e = casoC();
    const c = cuentas(baseDeSimulacion(e, todas(e)), { piso: 'ana', casa: 'bruno' });
    expect(c.compensa).toBe(true);
    expect(c.personas.map((p) => [p.saldoCent, p.aportaCent])).toEqual([[0, 0], [euros(20_000), 0]]);
    const una = baseDeSimulacion(e, new Set(['madre']));
    expect(JSON.stringify(una)).not.toMatch(/piso|padre/);
    expect(cuentas(una, {}).personas.map((p) => p.parteCent)).toEqual([euros(100_000), euros(100_000)]);
  });

  it('da las mismas cuentas que el reparto definitivo', () => {
    let vistos = 0;
    fc.assert(fc.property(sinCompartir, fc.array(fc.nat(20), { minLength: 8, maxLength: 8 }), (e, azar) => {
      const b = baseDeSimulacion(e, todas(e));
      const d = destinosValidos(b, Object.fromEntries(b.unidades.filter((u) => u.candidatos.length).map((u, n) => [u.id, u.candidatos[azar[n] % u.candidatos.length]])));
      const c = cuentas(b, d);
      if (c.pendientes) return;
      const r = evaluarReparto(e, Object.fromEntries(b.unidades.flatMap((u) => u.bienesIds.map((id) => [id, d[u.id]]))), { acordado: { enConjunto: true } });
      if (!('reparto' in r)) return;
      vistos++;
      expect(c.dineroCent).toBe(r.reparto.dineroCent);
      expect(c.personas.map((p) => [p.id, p.parteCent, p.valorBienesCent, p.saldoCent])).toEqual(r.reparto.saldos.map((s) => [s.personaId, s.parteCent, s.valorBienesCent, s.importeCent]));
      // Quién adelanta dentro de una clase puede variar; el total, no
      if (!r.reparto.cuadraPorHerencia) expect(c.personas.reduce((s, p) => s + p.aportaCent, 0)).toBe(r.reparto.saldos.reduce((s, x) => s + x.aportaCent, 0));
    }), { numRuns: RUNS });
    expect(vistos).toBeGreaterThan(RUNS / 4);
  });

  it('completar respeta lo colocado y las condiciones, y no depende del orden', () => {
    fc.assert(fc.property(sinCompartir, fc.nat(20), (e, x) => {
      const b = baseDeSimulacion(e, todas(e));
      const u = b.unidades[x % Math.max(1, b.unidades.length)];
      const antes = destinosValidos(b, u?.candidatos.length ? { [u.id]: u.candidatos[0] } : {});
      const pasos = completar(b, antes);
      for (const p of pasos) {
        expect(antes[p.id]).toBeUndefined();
        expect(b.unidades.find((y) => y.id === p.id)!.candidatos).toContain(p.a);
      }
      const c = cuentas(b, { ...antes, ...Object.fromEntries(pasos.map((p) => [p.id, p.a])) });
      expect(c.pendientes).toBe(b.unidades.filter((y) => !y.candidatos.length).length);
      const girada = baseDeSimulacion({ ...e, personas: [...e.personas].reverse(), bienes: [...e.bienes].reverse(), herencias: [...e.herencias].reverse() }, todas(e));
      expect(completar(girada, antes)).toEqual(pasos);
    }), { numRuns: RUNS });
  });

  it('completar encuentra que nadie ponga dinero cuando es posible', () => {
    const e = casoB();
    const b = baseDeSimulacion({ ...e, bienes: e.bienes.map((x) => (x.id === 'piso' ? { ...x, valorCent: euros(80_000) } : x)) }, todas(e));
    const c = cuentas(b, Object.fromEntries(completar(b, {}).map((p) => [p.id, p.a])));
    expect(c.personas.every((p) => p.aportaCent === 0)).toBe(true);
  });
});
