import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { calcularReparto, evaluarReparto, type Entrada } from '../src/index.js';
import { entrada } from './aleatorio.js';
import { fuerzaBruta } from './fuerzaBruta.js';

const RUNS = Number(process.env.MOTOR_RUNS ?? 300);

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
