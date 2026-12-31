import type { Acceso } from '../comun/permisos.ts';
import type { Tx } from '../comun/prisma.service.ts';

/**
 * Herencias cuyo patrimonio puede ver quien pregunta. Con varias herencias, quien solo hereda en una,
 * o debe dar su acuerdo solo en una, no ve los bienes de las demás. Quien coordina y quien observa las ven todas.
 */
export const herenciasVisibles = async (tx: Tx, { proceso, yo }: Pick<Acceso, 'proceso' | 'yo'>): Promise<Set<string>> => {
  const todas = yo.rol === 'COORDINADOR' || yo.rol === 'OBSERVADOR';
  const persona = yo.representaAId ?? yo.id;
  const hs = await tx.herencia.findMany({
    where: { procesoId: proceso.id, ...(todas ? {} : { OR: [{ cuotas: { some: { participanteId: persona } } }, { necesarias: { some: { participanteId: persona } } }] }) },
    select: { id: true },
  });
  return new Set(hs.map((h) => h.id));
};
