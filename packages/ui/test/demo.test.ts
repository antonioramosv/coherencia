import { calcularReparto, type Entrada } from '@coherencia/motor';
import { expect, test } from 'vitest';
import { BIEN_COMPARTIDO, casos, type Caso } from '../demo/datos.js';
import { calcularPuntos } from '../src/index.js';

const HERENCIAS: Record<string, { id: string; nombre: string; dineroCent: number }[]> = {
  carmen: [{ id: 'carmen', nombre: 'Herencia de Carmen', dineroCent: 9_000_000 }],
  manuelYRosa: [
    { id: 'padre', nombre: 'Herencia del padre', dineroCent: 0 },
    { id: 'madre', nombre: 'Herencia de la madre', dineroCent: 2_000_000 },
  ],
};

const entrada = (id: string, caso: Caso, copropiedad?: Entrada['bienes'][number]['copropiedad']): Entrada => ({
  herencias: HERENCIAS[id].map((h) => ({ ...h, deudasCent: 0, cuotas: caso.personas.map((p) => ({ personaId: p.id, num: 1, den: caso.personas.length })) })),
  personas: caso.personas.map((p) => ({
    id: p.id,
    nombre: p.nombre,
    aportacionMaxCent: p.preferencias.aportacionMaxCent,
    compartiria: p.preferencias.compartiria,
    puntos: calcularPuntos(
      caso.bienes.map((b) => b.id),
      p.preferencias.niveles,
    ),
    noQuiere: caso.bienes.filter((b) => p.preferencias.niveles[b.id] === 'no').map((b) => b.id),
  })),
  bienes: caso.bienes.map((b) => ({
    id: b.id,
    nombre: b.nombre,
    valorCent: b.valorCent,
    ...(copropiedad && b.id === BIEN_COMPARTIDO ? { destino: 'copropiedad', copropiedad } : { destino: 'repartir' }),
    noVender: Boolean(b.condiciones?.length),
    herencias: [{ herenciaId: (HERENCIAS[id].find((h) => h.nombre === b.herencia) ?? HERENCIAS[id][0]).id, num: 1, den: 1 }],
  })),
});

/** La demo no se inventa los repartos: son los del motor. Para actualizarlos: `vitest run -u`. */
test('las propuestas de ejemplo son las que calcula el motor', async () => {
  const salida: Record<string, unknown> = {};
  const calcular = async (...datos: Parameters<typeof entrada>) => {
    const r = await calcularReparto(entrada(...datos));
    if (r.tipo !== 'reparto') throw new Error(r.tipo);
    return r;
  };
  // La opción de compartir no la elige la demo: es la primera que ofrece el motor
  const [opcion] = (await calcular('carmen', casos.carmen)).opcionesCompartir;
  expect(opcion.bienId).toBe(BIEN_COMPARTIDO);
  for (const [clave, id, copropiedad] of [['carmen', 'carmen'], ['manuelYRosa', 'manuelYRosa'], ['carmenCompartiendo', 'carmen', opcion.copropiedad]] as const) {
    const caso: Caso = casos[id];
    const r = await calcular(id, caso, copropiedad);
    const relativa = r.saldos.map((s) => Math.floor((s.satisfaccion * 100) / s.puntosAlcanzables));
    expect(r.saldos.every((s) => s.parteCent === caso.parteCent)).toBe(true);
    salida[clave] = {
      optimo: r.optimo,
      avisos: r.avisos.filter((a) => a.tipo === 'copropiedad').map((a) => a.mensaje),
      personas: r.saldos.map((s) => ({
        id: s.personaId,
        nombre: caso.personas.find((p) => p.id === s.personaId)?.nombre,
        parteCent: s.parteCent,
        valorBienesCent: s.valorBienesCent,
        importeCent: s.importeCent,
        bienes: caso.bienes.flatMap((b) =>
          r.asignaciones
            .filter((a) => a.bienId === b.id && a.personaId === s.personaId)
            .map(({ parte }) => ({ id: b.id, ...(parte.num !== parte.den && { parte: { num: parte.num, den: parte.den }, con: r.asignaciones.filter((a) => a.bienId === b.id && a.personaId !== s.personaId).map((a) => a.personaId) }) })),
        ),
      })),
      vistas: r.saldos.map((s, i) => ({
        yo: s.personaId,
        explicacion: s.explicacion,
        // Con dos personas, el mínimo del grupo revelaría el dato de la otra
        satisfaccion: { propia: relativa[i], ...(r.saldos.length > 2 && { minimoGrupo: Math.min(...relativa) }) },
        porHerencia: s.porHerencia.map((h) => ({ nombre: HERENCIAS[id].find((x) => x.id === h.herenciaId)?.nombre, parteCent: h.parteCent, valorBienesCent: h.valorBienesCent })),
      })),
    };
  }
  await expect(`${JSON.stringify(salida, null, 2)}\n`).toMatchFileSnapshot('../demo/propuestas.json');
});
