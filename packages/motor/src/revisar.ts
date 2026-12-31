import { lista, preparar } from './preparar.js';
import type { Causa, Centimos, Entrada } from './tipos.js';

/** Un bien, o varios que van juntos, tal como los ve el motor. */
export interface Repartible {
  bienesIds: string[];
  /** Quiénes podrían recibirlo según las condiciones, sin mirar preferencias ni dinero. */
  candidatos: string[];
  /** Ya tiene destinatario por una condición. */
  asignado: boolean;
  noVender: boolean;
  /** Nadie puede recibirlo, contando también quién ha dicho que no lo quiere. */
  sinDestino: boolean;
}

const sinPreferencias = (e: Entrada): Entrada => ({ ...e, personas: e.personas.map((p) => ({ ...p, puntos: {}, noQuiere: [], compartiria: [] })) });

export const repartibles = (e: Entrada): Repartible[] => {
  const { personas, unidades: libres } = preparar(sinPreferencias(e));
  return preparar(e).unidades.map((u, n) => ({
    bienesIds: u.bienes.map((b) => b.id),
    candidatos: personas.filter((_, i) => libres[n].permitida[i]).map((x) => x.id),
    asignado: u.obligatoria,
    noVender: u.noVender,
    sinDestino: !u.permitida.some(Boolean),
  }));
};

/** Parte de cada persona en dinero, con las donaciones descontadas y sin los legados aparte. No calcula el reparto. */
export const calcularPartes = (e: Entrada): Record<string, Centimos> => {
  const p = preparar(sinPreferencias(e));
  return Object.fromEntries(p.personas.map((x, i) => [x.id, p.parteTotal[i]]));
};

/**
 * Condiciones que se contradicen. Se puede usar antes de tener todos los valores y cuotas:
 * no mira el dinero ni las preferencias.
 */
export const revisarCondiciones = (e: Entrada): Causa[] => {
  const neutra: Entrada = {
    ...sinPreferencias(e),
    donaciones: [],
    herencias: e.herencias.map((h) => ({ ...h, dineroCent: 0, deudasCent: 0 })),
    bienes: e.bienes.map((b) => ({ ...b, valorCent: 0, cargaCent: 0, gravamenCent: 0 })),
  };
  const libres = preparar({ ...neutra, exclusiones: [] }).unidades;
  const p = preparar(neutra);
  return [
    ...p.causas,
    // Si tampoco había nadie sin las prohibiciones, no es cosa de las condiciones
    ...p.unidades
      .filter((u, n) => !u.permitida.some(Boolean) && libres[n].permitida.some(Boolean))
      .map((u): Causa => ({
        tipo: 'condiciones_contradictorias',
        bienesIds: u.bienes.map((b) => b.id),
        mensaje: `Las condiciones no dejan a nadie que pueda recibir ${lista(u.bienes.map((b) => `«${b.nombre}»`))}.`,
      })),
  ];
};
