/** Cómo se cierra el reparto de una herencia. Se elige al prepararla y la ven todas las personas. */
export const REGLAS_CIERRE = ['ACUERDO_DE_TODOS', 'TESTADOR', 'CONTADOR_PARTIDOR', 'CONTADOR_PARTIDOR_DATIVO', 'MAYORIA_GALICIA', 'TERCERO', 'MAYORIA_PACTADA'] as const;
export type ReglaCierre = (typeof REGLAS_CIERRE)[number];

type Datos = { territorio: string; hayTestamento?: boolean | null };
/** Las que tienen base legal con esos datos. */
export const reglasPosibles = ({ territorio, hayTestamento }: Datos): ReglaCierre[] =>
  REGLAS_CIERRE.filter((r) => (r === 'TESTADOR' || r === 'CONTADOR_PARTIDOR' ? !!hayTestamento : r === 'MAYORIA_GALICIA' ? territorio === 'GALICIA' : true));
/** Hay que decir quién decide: contador-partidor o tercero. La mayoría pactada también necesita un contador-partidor. */
export const pideQuienDecide = (r: ReglaCierre) => r === 'CONTADOR_PARTIDOR' || r === 'CONTADOR_PARTIDOR_DATIVO' || r === 'TERCERO' || r === 'MAYORIA_PACTADA';
/** Alguien tiene que confirmar el resultado: no basta con las respuestas. */
export const pideConfirmacion = (r: ReglaCierre) => r !== 'ACUERDO_DE_TODOS';
/** Qué falla, o nulo. */
export const problemaDeRegla = (d: Datos & { regla: ReglaCierre; reglaDecide?: string | null }): string | null =>
  !reglasPosibles(d).includes(d.regla) ? 'Esa regla de cierre no se puede usar en esta herencia.'
  : pideQuienDecide(d.regla) && !d.reglaDecide ? 'Indica quién decide el reparto.'
  : null;
