import { type Alegacion, euros } from '@coherencia/comun';
import { COLOR, Lienzo, MARGEN } from './lienzo.js';
import { AVISO, fecha, lista } from './textos.js';

export interface DatosHistorial {
  proceso: string;
  /** Quien lo pide. El documento solo lleva lo que puede ver. */
  para: string;
  generadoEl: string;
  alegaciones: Alegacion[];
}

const ASUNTO: Record<Alegacion['asunto'], string> = {
  BIEN_QUE_FALTA: 'Falta un bien', BIEN_QUE_SOBRA: 'No debería estar en el inventario', DATOS: 'Datos o descripción', VALOR: 'Valor', DEUDA: 'Deudas', PERSONAS: 'Personas y cuotas',
  TESTAMENTO: 'Testamento y condiciones', REPARTO: 'Propuesta de reparto', OTRO: 'Otro asunto',
};
const RESULTADO: Record<NonNullable<Alegacion['resultado']>, string> = {
  ACEPTADA: 'aceptada', ACEPTADA_EN_PARTE: 'aceptada en parte', RECHAZADA: 'no aceptada', ACORDADA: 'resuelta por acuerdo de todas las personas afectadas', SIN_ACUERDO: 'sin acuerdo; el desacuerdo queda por escrito',
};
const estado = (x: Alegacion): string => {
  const pendiente = x.porAplicar ? ', y falta hacer el cambio' : '';
  if (x.estado === 'RESUELTA') return `${x.resultado ? RESULTADO[x.resultado].replace(/^./, (l) => l.toUpperCase()) : 'Respondida'}${pendiente}.`;
  if (x.estado === 'RESPONDIDA') return `Respondida: ${RESULTADO[x.resultado!]}${pendiente}. Su autor no ha dicho todavía si está conforme.`;
  return { ABIERTA: 'Pendiente de respuesta.', EN_ACUERDO: 'Pendiente del acuerdo de las personas afectadas.', RETIRADA: 'Retirada por su autor.' }[x.estado];
};
const PASO: Record<Alegacion['pasos'][number]['tipo'], (autor: string, p: Alegacion['pasos'][number]) => string> = {
  MENSAJE: (a) => `${a} escribió`,
  DOCUMENTO: (a) => `${a} añadió un documento`,
  APERTURA: (a) => `${a} la abrió a todas las personas afectadas`,
  RESPUESTA: (a, p) => `${a} respondió${p.resultado ? `: ${RESULTADO[p.resultado]}` : ''}`,
  CONFORME: (a) => `${a} dijo que está conforme con la respuesta`,
  NO_CONFORME: (a) => `${a} dijo que no está conforme con la respuesta`,
  ACUERDO_LANZADO: (a) => `${a} pidió el acuerdo de todas las personas afectadas`,
  ACUERDO_ALCANZADO: () => 'Hubo acuerdo',
  ACUERDO_NO_ALCANZADO: () => 'No hubo acuerdo',
  CONSTANCIA: (a) => `${a} dejó constancia del desacuerdo`,
  APLICADA: (a) => `${a} hizo el cambio`,
  RETIRADA: (a) => `${a} la retiró`,
};
const momento = (f: string): string => new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Madrid' }).format(new Date(f));

/** La historia completa de cada alegación, por orden. Mismos datos, mismo archivo. */
export const documentoHistorial = async ({ proceso, para, generadoEl, alegaciones }: DatosHistorial): Promise<Uint8Array> => {
  const l = new Lienzo(`Historial de alegaciones · ${proceso}`, 'Alegaciones, respuestas y acuerdos', new Date(generadoEl));
  l.adorno(() => l.logotipo(MARGEN, MARGEN, 30));
  l.separar(44).escribir('H1', 'Historial de alegaciones', { f: 'fuerte', t: 25, tras: 4 });
  l.p(`${proceso} · ${momento(generadoEl)}`, { color: COLOR.suave, tras: 12 });
  l.aviso([
    `Contiene lo que puede ver ${para} en esa fecha. Otras personas pueden ver más o menos.`,
    'Lo escrito en la app no se puede cambiar ni borrar después. Estar conforme con un punto no supone aceptar la herencia ni el reparto.',
    'Las propuestas de una negociación son confidenciales: no se pueden llevar a un juicio salvo que todos lo autoricen. Consulta con un profesional antes de usar este documento fuera de la familia.',
  ]);
  const orden = [...alegaciones].sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));
  if (!orden.length) l.p('No hay ninguna alegación.');
  orden.forEach((x, n) => {
    l.h2(`${n + 1}. ${ASUNTO[x.asunto]}: ${x.sobre}`);
    l.p(`Presentada por ${x.autor} el ${momento(x.creadoEn)}. ${x.abierta ? 'La ven todas las personas afectadas' : 'Reservada'}: ${lista(x.laVen)}.`, { color: COLOR.suave });
    l.p(x.texto);
    if (x.valorAntesCent !== null) l.p(`Valor en ese momento: ${euros(x.valorAntesCent)}.`);
    if (x.valorCent !== null) l.p(`Valor que propone: ${euros(x.valorCent)}.`);
    l.p(`Estado: ${estado(x)}`, { f: 'media' });
    if (x.hayReservados) l.p('Antes de abrirse hubo mensajes entre su autor y quien coordina que no aparecen aquí.', { color: COLOR.suave });
    if (x.pasos.length) l.h3('Qué ha pasado');
    for (const p of x.pasos) {
      l.hueco(46);
      l.p(`${momento(p.creadoEn)} · ${PASO[p.tipo](p.autor, p)}${p.reservado ? ' (reservado)' : ''}`, { f: 'media', t: 10, tras: 2 });
      if (p.texto) l.p(p.texto, { x: MARGEN + 14, ancho: l.ancho - 14 });
      if (p.valorCent !== null) l.p(`El valor quedó en ${euros(p.valorCent)}.`, { x: MARGEN + 14, ancho: l.ancho - 14 });
      // El resultado va con todas las respuestas, no solo con la última
      const k = p.tipo === 'ACUERDO_ALCANZADO' || p.tipo === 'ACUERDO_NO_ALCANZADO' ? x.acuerdos.find((y) => y.id === p.acuerdoId) : undefined;
      if (k) l.tabla(
        [{ titulo: 'Persona', ancho: 3 }, { titulo: 'Respuesta', ancho: 3 }, { titulo: 'Motivo', ancho: 5 }, { titulo: 'Fecha', ancho: 3 }],
        k.partes.map((y) => [
          y.respondidoPor ? `${y.nombre} (respondió ${y.respondidoPor})` : y.nombre,
          y.respuesta === 'CONFORME' ? 'Conforme' : y.respuesta === 'NO_CONFORME' ? 'No conforme' : `No respondió${y.vistoEn ? `. La abrió el ${fecha(y.vistoEn)}` : ''}`,
          y.motivo ?? '–', y.respondidoEn ? momento(y.respondidoEn) : '–',
        ]),
      );
    }
    for (const k of x.acuerdos.filter((y) => y.estado === 'ABIERTO')) l.p(`Han respondido ${k.respondidas} de ${k.total}. El plazo termina el ${fecha(k.plazo)}.`);
  });
  l.separar(20).hueco(60);
  l.p(AVISO, { color: COLOR.suave });
  return l.terminar(`Historial de alegaciones · ${proceso}`);
};
