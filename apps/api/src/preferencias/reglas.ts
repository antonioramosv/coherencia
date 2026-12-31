import { DIAS_ENTRE_RECORDATORIOS, RECORDATORIOS } from '@coherencia/comun';
import type { Fase } from '../generado/client.ts';

/** Fases en las que las preferencias ya no se pueden cambiar. En pausa o sin acuerdo no consta que se cerraran: siguen secretas. */
const CERRADAS: readonly Fase[] = ['PROPUESTA', 'RECLAMACIONES', 'ACEPTACION', 'CERRADO'];
export const cerradas = (fase: Fase) => CERRADAS.includes(fase);

/**
 * Quién lee las preferencias de los demás: quien coordina, con la fase cerrada, y nunca si también hereda.
 * Es la única regla que da acceso a respuestas ajenas.
 */
export const puedeLeerlas = (x: { fase: Fase; coordina: boolean; hereda: boolean }) => x.coordina && !x.hereda && cerradas(x.fase);

const DIAS = DIAS_ENTRE_RECORDATORIOS * 86_400_000;
const pasado = (ultimo: Date | undefined, ahora: Date) => !ultimo || ahora.getTime() - ultimo.getTime() >= DIAS;
/** `fechas` de menor a mayor. */
export const sePuedeRecordar = (fechas: Date[], ahora = new Date()) => pasado(fechas.at(-1), ahora);
/** Se avisó las veces necesarias y tuvo tiempo para responder tras la última. */
export const sePuedeSeguirSin = (fechas: Date[], ahora = new Date()) => fechas.length >= RECORDATORIOS && pasado(fechas.at(-1), ahora);
