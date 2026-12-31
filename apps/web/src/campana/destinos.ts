import type { AvisoPendiente, Novedad } from '@coherencia/comun';

/** Cada aviso lleva directamente a donde se resuelve o se ve. */
export const dePendiente = ({ tipo, proceso, alegacion }: AvisoPendiente) => {
  const base = `/procesos/${proceso.id}`;
  if (alegacion) return `${base}/alegaciones/${alegacion.id}`;
  switch (tipo) {
    case 'COORDINACION_OFRECIDA': return '/cuenta';
    case 'ELEGIR_PREFERENCIAS': return `${base}/preferencias`;
    case 'CERRAR_PREFERENCIAS': return `${base}/preferencias/seguimiento`;
    case 'RESPONDER_COMPARTIR': case 'PREPARAR_PROPUESTA': return `${base}/propuesta`;
    default: return `${base}/patrimonio`;
  }
};
export const deNovedad = ({ accion, proceso, alegacion, bienId }: Novedad) => {
  const base = `/procesos/${proceso.id}`;
  if (alegacion) return `${base}/alegaciones/${alegacion.id}`;
  if (!accion) return base;
  if (accion === 'DESTINO_DECIDIDO' || accion.startsWith('PREFERENCIAS')) return `${base}/preferencias/seguimiento`;
  if (/^(PROPUESTA|APORTACION|COMPARTIR)/.test(accion)) return `${base}/propuesta`;
  if (bienId) return `${base}/bienes/${bienId}`;
  if (accion.startsWith('CONDICION')) return `${base}/voluntad`;
  if (accion.startsWith('DOCUMENTO')) return `${base}/documentos`;
  if (/^(BIEN|DEUDA|INVENTARIO)/.test(accion)) return `${base}/patrimonio`;
  return `${base}/actividad`;
};
