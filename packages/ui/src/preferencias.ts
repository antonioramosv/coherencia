import type { BienBreve, Centimos, Nivel, Preferencias } from './tipos.js';

const PESO: Record<Nivel, number> = { mucho: 3, gustaria: 1, igual: 0, no: 0 };

/**
 * 100 puntos según lo marcado, en enteros y por mayor resto. A igual resto gana el identificador menor,
 * para que no dependa del orden en pantalla. Todo a 0 si no hay nada elegido.
 * El servidor debe recalcularlos: los de la pantalla son solo informativos.
 */
export const calcularPuntos = (ids: string[], niveles: Record<string, Nivel>): Record<string, number> => {
  const pesos = ids.map((id) => ({ id, peso: PESO[niveles[id] ?? 'igual'] }));
  const total = pesos.reduce((s, x) => s + x.peso, 0);
  if (!total) return Object.fromEntries(ids.map((id) => [id, 0]));
  const puntos = pesos.map(({ id, peso }) => ({ id, resto: (peso * 100) % total, n: Math.floor((peso * 100) / total) }));
  const falta = 100 - puntos.reduce((s, x) => s + x.n, 0);
  [...puntos]
    .sort((a, b) => b.resto - a.resto || (a.id < b.id ? -1 : 1))
    .slice(0, falta)
    .forEach((x) => x.n++);
  return Object.fromEntries(puntos.map((x) => [x.id, x.n]));
};

/** Cuántos bienes se pueden marcar como «Me importa mucho»: un tercio, hacia arriba. */
export const cupoDe = (bienes: number): number => Math.ceil(bienes / 3);

export interface Encaje {
  /** Valor de lo marcado como «Me importa mucho». */
  deseadoCent: Centimos;
  /** Su parte más lo que podría aportar. */
  topeCent: Centimos;
  /** Lo que falta para poder recibirlo todo. 0 si cabe. */
  faltaCent: Centimos;
  /** Bienes elegidos que no caben ni siquiera solos, con lo que habría que poder aportar para cada uno. */
  fueraDeAlcance: { id: string; nombre: string; aportacionNecesariaCent: Centimos }[];
}

export const calcularEncaje = (bienes: BienBreve[], p: Preferencias, parteCent: Centimos): Encaje => {
  const topeCent = parteCent + p.aportacionMaxCent;
  const deseadoCent = bienes.filter((b) => p.niveles[b.id] === 'mucho').reduce((s, b) => s + b.valorCent, 0);
  return {
    deseadoCent,
    topeCent,
    faltaCent: Math.max(0, deseadoCent - topeCent),
    fueraDeAlcance: bienes
      .filter((b) => PESO[p.niveles[b.id] ?? 'igual'] > 0 && b.valorCent > topeCent)
      .map((b) => ({ id: b.id, nombre: b.nombre, aportacionNecesariaCent: b.valorCent - parteCent })),
  };
};
