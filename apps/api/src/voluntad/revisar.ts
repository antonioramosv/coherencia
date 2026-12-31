import { revisarCondiciones } from '@coherencia/motor';
import { aEntrada, donacionValida, type Foto } from '../procesos/foto.ts';

/** Condiciones que no se pueden cumplir a la vez, explicadas para quien coordina. Nombra bienes: no es para los demás. */
export const contradicciones = (f: Foto): string[] => {
  const heredan = new Set(f.personas.map((p) => p.id));
  const nombre = (id: string) => f.bienes.find((b) => b.id === id)?.nombre ?? '';
  const sueltas = f.condiciones.flatMap((c) => {
    if (c.tipo === 'DONACION') return donacionValida(f, c) ? [] : ['Hay una donación a una persona que no tiene cuota en la herencia de quien donó.'];
    return c.participanteId && !heredan.has(c.participanteId) ? [`Una condición sobre «${nombre(c.bienes[0])}» se refiere a una persona sin cuota en ninguna herencia.`] : [];
  });
  return [...new Set([...sueltas, ...revisarCondiciones(aEntrada(f)).map((c) => c.mensaje)])];
};
