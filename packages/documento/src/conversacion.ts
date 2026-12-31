import type { Mensaje } from '@coherencia/comun';
import { COLOR, Lienzo, MARGEN } from './lienzo.js';
import { AVISO, lista } from './textos.js';

export interface DatosConversacion {
  proceso: string;
  nombre: string;
  tipo: 'GRUPO' | 'INDIVIDUAL';
  personas: string[];
  generadoEl: string;
  mensajes: Pick<Mensaje, 'autor' | 'texto' | 'creadoEn'>[];
}
const momento = (f: string): string => new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Madrid' }).format(new Date(f));

/** Una conversación entera, tal y como se escribió. Mismos datos, mismo archivo. */
export const documentoConversacion = async ({ proceso, nombre, tipo, personas, generadoEl, mensajes }: DatosConversacion): Promise<Uint8Array> => {
  const titulo = tipo === 'GRUPO' ? `Mensajes del grupo · ${nombre}` : `Mensajes entre ${lista(personas)}`;
  const l = new Lienzo(`${titulo} · ${proceso}`, 'Mensajes', new Date(generadoEl));
  l.adorno(() => l.logotipo(MARGEN, MARGEN, 30));
  l.separar(44).escribir('H1', titulo, { f: 'fuerte', t: 25, tras: 4 });
  l.p(`${proceso} · ${momento(generadoEl)}`, { color: COLOR.suave, tras: 12 });
  l.aviso([
    `La pueden leer: ${lista(personas)}.`,
    'Los mensajes no se pueden cambiar ni borrar. Ninguno vale como aceptación, acuerdo ni alegación.',
    'Las propuestas de una negociación son confidenciales: no se pueden llevar a un juicio salvo que todos lo autoricen. Consulta con un profesional antes de usar este documento fuera de la familia.',
    AVISO,
  ]);
  if (!mensajes.length) l.p('No hay ningún mensaje.');
  for (const m of mensajes) {
    l.hueco(46);
    l.p(`${m.autor} · ${momento(m.creadoEn)}`, { f: 'media', t: 10, tras: 2 });
    l.p(m.texto, { x: MARGEN + 14, ancho: l.ancho - 14 });
  }
  return l.terminar(`${titulo} · ${proceso}`);
};
