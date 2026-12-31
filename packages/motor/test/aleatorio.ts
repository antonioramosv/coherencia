import * as fc from 'fast-check';
import type { Entrada } from '../src/index.js';

/** Reparte 100 puntos en proporción a unos pesos. */
const cien = (pesos: number[]): number[] => {
  const t = pesos.reduce((a, b) => a + b, 0);
  if (!t) return pesos;
  const p = pesos.map((x) => Math.floor((x * 100) / t));
  p[pesos.indexOf(Math.max(...pesos))] += 100 - p.reduce((a, b) => a + b, 0);
  return p;
};

export const entrada = (maxPersonas = 4, maxBienes = 7): fc.Arbitrary<Entrada> =>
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
