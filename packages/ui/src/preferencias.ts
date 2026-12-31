import { calcularPuntos as calcular, cupoDe, type Nivel as NivelComun } from '@coherencia/comun';
import type { BienBreve, Centimos, Nivel, Preferencias } from './tipos.js';

const quiere = (n?: Nivel) => n === 'mucho' || n === 'gustaria';

export { cupoDe };
/** La misma cuenta que hace el servidor al guardar. */
export const calcularPuntos = (ids: string[], niveles: Record<string, Nivel>): Record<string, number> =>
  calcular(ids, Object.fromEntries(Object.entries(niveles).map(([id, n]) => [id, n.toUpperCase() as NivelComun])));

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
      .filter((b) => quiere(p.niveles[b.id]) && b.valorCent > topeCent)
      .map((b) => ({ id: b.id, nombre: b.nombre, aportacionNecesariaCent: b.valorCent - parteCent })),
  };
};
