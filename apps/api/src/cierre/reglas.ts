import { type Fraccion, type ReglaCierre, sumarFracciones } from '@coherencia/comun';
import type { DecisionPropuesta } from '../generado/client.ts';

/** Las reglas de cierre, sin base de datos. */
export interface HerenciaACerrar {
  regla: ReglaCierre;
  cuotas: (Fraccion & { participanteId: string })[];
  /** Sin cuota, pero su acuerdo es necesario. */
  necesarias: string[];
}

/**
 * Si con esas respuestas se puede cerrar. El silencio nunca cuenta como aceptación: con cualquier regla que no pida
 * el acuerdo de todos, cada persona ha respondido o ha tenido el plazo entero para hacerlo.
 */
export const estadoDeRegla = (h: HerenciaACerrar, decision: (id: string) => DecisionPropuesta | null, plazoVencido: boolean) => {
  const personas = [...h.cuotas.map((c) => c.participanteId), ...h.necesarias];
  const acepta = (id: string) => decision(id) === 'ACEPTA';
  const conTiempo = plazoVencido || personas.every((id) => decision(id) !== null);
  const aFavor = h.cuotas.filter((c) => acepta(c.participanteId));
  const { num, den } = sumarFracciones(aFavor);
  const cumplida =
    h.regla === 'ACUERDO_DE_TODOS' ? personas.every(acepta)
    // Ley 2/2006 de derecho civil de Galicia: al menos dos partícipes y tres cuartas partes del haber
    : h.regla === 'MAYORIA_GALICIA' ? conTiempo && aFavor.length >= 2 && num * 4 >= den * 3
    : h.regla === 'MAYORIA_PACTADA' ? conTiempo && num * 2 > den
    : conTiempo;
  return { personas, necesarias: personas.length, aceptan: personas.filter(acepta).length, cumplida };
};
