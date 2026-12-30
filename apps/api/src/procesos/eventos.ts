import type { ACCIONES } from '@coherencia/comun';
import type { Tx } from '../comun/prisma.service.ts';

/** Solo identificadores: el registro no se puede borrar, así que no guarda datos personales. */
export type DatosEvento = { participanteId?: string; herenciaId?: string };

/** Se llama siempre dentro de la transacción que hace el cambio. */
export const registrar = (tx: Tx, procesoId: string, actorId: string | null, accion: (typeof ACCIONES)[number], datos: DatosEvento = {}) =>
  tx.evento.create({ data: { procesoId, actorId, accion, datos } });
