import { AVISOS_BORRADO } from '@coherencia/comun';

export const DIA = 86_400_000;
export const dentro = (dias: number, desde = new Date()) => new Date(desde.getTime() + dias * DIA);

/** Cuándo se borra un expediente cerrado. Al cambiar el plazo nunca queda menos tiempo que el de todos los avisos. */
export const fechaDeBorrado = (cerradoEn: Date, meses: number | null, ahora = cerradoEn) => {
  if (meses === null) return null;
  const f = new Date(cerradoEn);
  f.setUTCMonth(f.getUTCMonth() + meses);
  const minima = dentro(AVISOS_BORRADO[0], ahora);
  return f > minima ? f : minima;
};

/**
 * Qué toca hoy. Los avisos van de uno en uno y en orden: si las tareas estuvieron paradas, o el correo falló,
 * el borrado se retrasa lo que haga falta. Nadie pierde el expediente sin haber recibido todos los avisos a tiempo.
 */
export const queToca = (borrarEl: Date, avisos: number, ahora: Date): { tipo: 'NADA' } | { tipo: 'BORRAR' } | { tipo: 'AVISAR'; borrarEl: Date } => {
  const dias = AVISOS_BORRADO[avisos];
  if (dias === undefined) return { tipo: borrarEl <= ahora ? 'BORRAR' : 'NADA' };
  if (borrarEl > dentro(dias, ahora)) return { tipo: 'NADA' };
  // Las tareas corren una vez al día: hasta un día de desfase no cambia la fecha
  const minima = dentro(dias - 1, ahora);
  return { tipo: 'AVISAR', borrarEl: borrarEl < minima ? dentro(dias, ahora) : borrarEl };
};
