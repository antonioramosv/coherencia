import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { calcularReparto, evaluarReparto, type Entrada } from '../src/index.js';
import { fuerzaBruta } from './fuerzaBruta.js';

const RUNS = Number(process.env.MOTOR_RUNS ?? 300);

/** Reparte 100 puntos en proporción a unos pesos. */
const cien = (pesos: number[]): number[] => {
  const t = pesos.reduce((a, b) => a + b, 0);
  if (!t) return pesos;
  const p = pesos.map((x) => Math.floor((x * 100) / t));
  p[pesos.indexOf(Math.max(...pesos))] += 100 - p.reduce((a, b) => a + b, 0);
  return p;
};

const entrada = (maxPersonas = 4, maxBienes = 7): fc.Arbitrary<Entrada> =>
  fc
    .record({
      n: fc.integer({ min: 2, max: maxPersonas }),
      m: fc.integer({ min: 1, max: maxBienes }),
      dos: fc.boolean(),
      redondo: fc.boolean(),
      semilla: fc.array(fc.nat(1_000_000), { minLength: 150, maxLength: 150 }),
    })
    .map(({ n, m, dos, redondo, semilla }) => {
      let usados = 0;
      const r = (k: number) => semilla[usados++ % semilla.length] % k;
      const cent = (max: number) => (redondo ? r(max) * 100_000 : r(max * 100_000));
      const ps = Array.from({ length: n }, (_, i) => `p${i}`);
      const hs = dos ? ['h0', 'h1'] : ['h0'];
      const herencias = hs.map((id, k) => {
        const quienes = n > 2 && r(3) === 0 ? (k ? ps.slice(1) : dos ? ps.slice(0, -1) : ps) : ps;
        const w = quienes.map(() => 1 + r(3));
        const den = w.reduce((a, b) => a + b, 0);
        return {
          id,
          nombre: id,
          dineroCent: cent(200),
          deudasCent: r(4) ? 0 : cent(30),
          cuotas: quienes.map((personaId, i) => ({ personaId, num: w[i], den })),
        };
      });
      const bienes: Entrada['bienes'] = Array.from({ length: m }, (_, j) => {
        const destino = (['repartir', 'repartir', 'repartir', 'repartir', 'repartir', 'repartir', 'vender', 'donar', 'copropiedad'] as const)[r(9)];
        const compartido = dos && r(4) === 0;
        const pc = 1 + r(99);
        return {
          id: `b${j}`,
          nombre: `b${j}`,
          valorCent: cent(100),
          cargaCent: r(5) ? 0 : cent(60),
          gravamenCent: r(8) ? 0 : cent(20),
          destino,
          herencias: compartido
            ? [{ herenciaId: 'h0', num: 1, den: 3 }, { herenciaId: 'h1', num: 2, den: 3 }]
            : [{ herenciaId: hs[r(hs.length)], num: 1, den: 1 }],
          copropiedad:
            destino !== 'copropiedad' ? undefined
            : n > 2 && r(2) ? ps.slice(-3).map((personaId) => ({ personaId, num: 1, den: 3 }))
            : [{ personaId: ps[n - 1], num: pc, den: 100 }, { personaId: ps[n - 2], num: 100 - pc, den: 100 }],
        };
      });
      const personas = ps.map((id) => {
        const responde = r(6) > 0;
        const no = bienes.filter(() => r(8) === 0).map((b) => b.id);
        const pts = cien(bienes.map((b) => (!responde || no.includes(b.id) ? 0 : r(6))));
        return {
          id,
          nombre: id,
          aportacionMaxCent: r(2) ? 0 : cent(80),
          puntos: Object.fromEntries(bienes.map((b, j) => [b.id, pts[j]])),
          noQuiere: no,
          compartiria: bienes.filter((b) => !no.includes(b.id) && r(3) === 0).map((b) => b.id),
        };
      });
      const comun = ps.filter((id) => herencias.every((h) => h.cuotas.some((c) => c.personaId === id)));
      const cualquiera = () => ({ bienId: `b${r(m)}`, personaId: ps[r(n)], motivo: 'cláusula' });
      return {
        herencias,
        personas,
        bienes,
        obligatorias: r(3) ? [] : [{ ...cualquiera(), ...[{ aparte: false }, { aparte: true }, {}, { pagaCarga: true }][r(4)] }],
        donaciones: r(4) ? [] : [{ personaId: comun[r(comun.length)], valorHoyCent: cent(20), dispensa: r(3) === 0, donantes: [['h0'], ['h0', null], [...hs]][r(3)] }],
        preferirConjunto: r(4) === 0,
        exclusiones: r(4) ? [] : [cualquiera()],
        grupos: m > 1 && r(4) === 0 ? [['b0', 'b1']] : [],
        dineroConjunto: r(2) === 0,
      };
    });

const barajar = <T,>(xs: T[]): T[] => [...xs].reverse();

describe('propiedades con datos aleatorios', () => {
  it('coincide con la fuerza bruta y cumple los invariantes', async () => {
    const vistos: Record<string, number> = {};
    await fc.assert(
      fc.asyncProperty(entrada(), async (e) => {
        const r = await calcularReparto(e);
        vistos[r.tipo] = (vistos[r.tipo] ?? 0) + 1;
        if (r.tipo === 'no_concluyente') throw new Error(r.mensaje);
        if (r.tipo === 'falta_liquidez') return;
        if (r.tipo === 'sin_solucion') {
          expect(r.causas.length).toBeGreaterThan(0);
          if (r.causas.some((c) => c.tipo.endsWith('limites'))) expect(fuerzaBruta(e)).toBeNull();
          // Aumentar justo lo que falta lo desbloquea; un céntimo menos, no
          for (const s of r.salidas) {
            const cambios = s.tipo === 'aumentar_aportaciones' ? s.reparto : s.tipo === 'aumentar_aportacion_de' ? [s] : [];
            if (!cambios.length) continue;
            const con = (menos: number) => ({
              ...e,
              personas: e.personas.map((p) => {
                const c = cambios.find((x) => x.personaId === p.id);
                return c ? { ...p, aportacionMaxCent: p.aportacionMaxCent + c.importeCent - menos } : p;
              }),
            });
            expect(fuerzaBruta(con(0))).not.toBeNull();
            if (cambios.length === 1) expect(fuerzaBruta(con(1))).toBeNull();
          }
          return;
        }
        expect(r.optimo).toBe(true);
        const clase = r.cuadraPorHerencia ? 'cuadra' : 'compensa';
        vistos[clase] = (vistos[clase] ?? 0) + 1;
        expect(r.avisos.some((a) => a.tipo === 'compensa_entre_herencias')).toBe(!r.cuadraPorHerencia);
        const bruta = fuerzaBruta(e)!;
        const libres = r.asignaciones.filter((a) => a.bienId in bruta.destino);
        expect(Object.fromEntries(libres.map((a) => [a.bienId, a.personaId]))).toEqual(bruta.destino);
        expect(Object.fromEntries(r.saldos.map((s) => [s.personaId, s.importeCent]))).toEqual(bruta.saldos);
        expect(r.saldos.reduce((s, x) => s + x.importeCent, 0)).toBe(r.dineroCent);
        for (const s of r.saldos) {
          expect(s.aportaCent).toBeGreaterThanOrEqual(Math.max(0, -s.importeCent));
          expect(s.aportaCent).toBeLessThanOrEqual(e.personas.find((p) => p.id === s.personaId)!.aportacionMaxCent);
          if (r.cuadraPorHerencia) expect(s.aportaCent).toBe(s.porHerencia.reduce((t, h) => t + Math.max(0, -h.importeCent), 0));
          expect(s.valorBienesCent + s.importeCent).toBe(s.parteCent);
          expect(s.porHerencia.reduce((t, h) => t + h.importeCent, 0)).toBe(s.importeCent);
          expect(s.explicacion.length).toBeGreaterThan(0);
        }
        // Compartir es siempre voluntario, y aplicar la opción da un reparto que mejora como se dijo
        for (const o of r.opcionesCompartir) {
          vistos.compartir = (vistos.compartir ?? 0) + 1;
          expect(o.copropiedad.length).toBeGreaterThan(1);
          expect(o.copropiedad.every((c) => e.personas.find((p) => p.id === c.personaId)!.compartiria!.includes(o.bienId))).toBe(true);
          expect(o.minimoCompartiendo).toBeGreaterThan(o.minimoActual);
          const con: Entrada = { ...e, bienes: e.bienes.map((b) => (b.id === o.bienId ? { ...b, destino: 'copropiedad', copropiedad: o.copropiedad } : b)) };
          expect(fuerzaBruta(con)).not.toBeNull();
          expect((await calcularReparto(con)).tipo).toBe('reparto');
        }
        // Evaluar a mano el mismo reparto da las mismas cuentas
        const m = evaluarReparto(e, bruta.destino);
        if (!('reparto' in m)) throw new Error('debía evaluarse');
        expect(m.publicable).toBe(true);
        expect(m.reparto.saldos.map((s) => s.importeCent)).toEqual(r.saldos.map((s) => s.importeCent));
      }),
      { numRuns: RUNS },
    );
    if (process.env.MOTOR_RUNS) process.stderr.write(`${JSON.stringify(vistos)}\n`);
    expect(vistos.reparto).toBeGreaterThan(0);
    if (RUNS >= 300) expect(vistos.sin_solucion).toBeGreaterThan(0);
  }, 1_200_000);

  it('no depende del orden de entrada', async () => {
    await fc.assert(
      fc.asyncProperty(entrada(), async (e) => {
        const girada: Entrada = {
          ...e,
          herencias: barajar(e.herencias).map((h) => ({ ...h, cuotas: barajar(h.cuotas) })),
          personas: barajar(e.personas),
          bienes: barajar(e.bienes).map((b) => ({ ...b, herencias: barajar(b.herencias), copropiedad: b.copropiedad && barajar(b.copropiedad) })),
          grupos: e.grupos!.map(barajar),
        };
        expect(await calcularReparto(girada)).toEqual(await calcularReparto(e));
      }),
      { numRuns: Math.ceil(RUNS / 3) },
    );
  }, 600_000);
});
