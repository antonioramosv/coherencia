import { CATEGORIAS } from '@coherencia/comun';
import type { Base, HerenciaDoc, Punto } from './tipos.js';

export const fecha = (f: string): string =>
  new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' }).format(new Date(f));
export const lista = (xs: string[]): string => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} ${/^h?i(?![aeou])/i.test(xs[xs.length - 1]) ? 'e' : 'y'} ${xs[xs.length - 1]}`);

/** Punto 20 de las respuestas legales. */
export const AVISO = 'Coherencia ayuda a preparar un acuerdo y no presta asesoramiento jurídico ni fiscal. Lo que aceptéis puede tener consecuencias. Revisadlo con un profesional antes de aceptar.';
/** Punto 12. */
export const ALCANCE = [
  'Quien acepta dice: «Acepto esta propuesta como base para formalizarla».',
  'Con ello no se acepta la herencia ni se hace todavía el reparto. Este documento no es una escritura y no sustituye a la que hace falta para inscribir los inmuebles.',
];
/** Punto 5. */
export const LEGITIMAS = 'Coherencia no ha comprobado las legítimas. Alguien podría tener derecho a más.';
export const CONFIDENCIAL = 'Este documento es para la familia y para quien la ayude a llegar a un acuerdo. Las propuestas de una negociación son confidenciales y no se pueden llevar a un juicio salvo que todos lo autoricen. Por eso aquí no se detallan.';

export const CATEGORIA: Record<(typeof CATEGORIAS)[number], string> = {
  INMUEBLE: 'Inmuebles', VEHICULO: 'Vehículos', DINERO: 'Dinero', INVERSION: 'Inversiones', JOYA: 'Joyas', MUEBLE: 'Muebles', ARTE: 'Arte', RECUERDO: 'Recuerdos', OTRO: 'Otros bienes',
};
export const ORIGEN = { TASACION: 'Tasación', VALOR_REFERENCIA: 'Valor de referencia', ESTIMACION_ACORDADA: 'Estimación acordada', ESTIMACION_COORDINADOR: 'Estimación de quien coordina' };
export const DERECHO: Record<HerenciaDoc['derecho'], string> = {
  COMUN: 'Derecho común', GALICIA: 'Derecho civil de Galicia', OTRO: 'Otro derecho civil propio', NO_SE_SABE: 'Sin determinar', EXTRANJERO: 'Con elemento extranjero',
};
export const HITO: Record<Base['fechas'][number]['hito'], string> = {
  INVITACION: 'Invitación a participar', INVENTARIO_ABIERTO: 'Inventario compartido con todos', INVENTARIO_CONFIRMADO: 'Inventario cerrado', PREFERENCIAS_CERRADAS: 'Fin de la recogida de preferencias',
  PROPUESTA_PUBLICADA: 'Propuesta publicada', ALEGACIONES_RESPONDIDAS: 'Alegaciones respondidas', CIERRE: 'Cierre del proceso',
};
export const REGLA: Record<HerenciaDoc['regla']['tipo'], string> = {
  ACUERDO_DE_TODOS: 'Acuerdo de todos. Solo se cierra si aceptan todas las personas cuyo acuerdo es necesario.',
  TESTADOR: 'Reparto hecho en el testamento. Se cumple lo que dispuso la persona fallecida, con el límite de las legítimas.',
  CONTADOR_PARTIDOR: 'Decide el contador-partidor nombrado en el testamento. No necesita la aceptación de los herederos.',
  CONTADOR_PARTIDOR_DATIVO: 'Reparte un contador-partidor dativo. Lo aprueba el notario o el letrado judicial, salvo que lo confirmen todos.',
  MAYORIA_GALICIA: 'Partición por mayoría ante notario, según el derecho civil de Galicia.',
  TERCERO: 'Decide la persona o el árbitro que eligieron todos, dentro de lo que le encargaron.',
  MAYORIA_PACTADA: 'Mayoría que acordaron las personas que heredan. Un contador-partidor confirma el resultado, y nadie recibe menos de lo que le corresponde.',
  DIVISION_JUDICIAL: 'División judicial de la herencia.',
};

/** Tema de cada punto, sin decir quién no está conforme ni qué se propuso. */
export const PUNTO: Record<Punto['tipo'], { si: string; no: string }> = {
  INVENTARIO: { si: 'Qué bienes y deudas hay', no: 'Si el inventario está completo' },
  VALOR: { si: 'Cuánto vale', no: 'Cuánto vale' },
  DESTINO: { si: 'Para quién es', no: 'Para quién es' },
  COMPENSACIONES: { si: 'Cómo se compensan las diferencias con dinero', no: 'Cómo se compensan las diferencias con dinero' },
};

export const sede = (ref: string): string =>
  `https://www1.sedecatastro.gob.es/CYCBienInmueble/OVCListaBienes.aspx?rc1=${encodeURIComponent(ref.slice(0, 7))}&rc2=${encodeURIComponent(ref.slice(7, 14))}`;
