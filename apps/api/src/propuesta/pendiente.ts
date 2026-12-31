import type { Tx } from '../comun/prisma.service.ts';
import type { Participante, Proceso } from '../generado/client.ts';

/** Persona por la que decide. Quien representa con intereses propios no decide por nadie. */
export const decidePor = (yo: Pick<Participante, 'id' | 'representaAId' | 'interesPropio'>) => (yo.interesPropio ? null : (yo.representaAId ?? yo.id));

/** Preguntas abiertas para una persona mientras se prepara la propuesta. */
export const preguntasPara = async (tx: Tx, proceso: Pick<Proceso, 'id' | 'fase'>, personaId: string | null) => {
  if (!personaId || proceso.fase !== 'PROPUESTA') return { aportacion: false, ofertas: [] };
  const v = await tx.inventarioVersion.findFirst({ where: { procesoId: proceso.id }, orderBy: { numero: 'desc' }, select: { id: true } });
  const [borradores, ofertas] = await Promise.all([
    tx.propuesta.count({ where: { procesoId: proceso.id, publicadaEn: null, aportacionPedidaEn: { not: null } } }),
    tx.ofertaCompartir.findMany({
      where: { inventarioVersionId: v?.id, estado: 'PENDIENTE', respuestas: { some: { participanteId: personaId } } },
      include: { bien: true, respuestas: { include: { participante: { select: { nombre: true } } } } }, orderBy: { creadoEn: 'asc' },
    }),
  ]);
  const hereda = borradores > 0 && (await tx.cuota.count({ where: { participanteId: personaId } })) > 0;
  return { aportacion: hereda, ofertas };
};
