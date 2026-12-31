import { FASES_DE_PROPUESTA } from '@coherencia/comun';
import type { Tx } from '../comun/prisma.service.ts';
import type { Participante, Proceso } from '../generado/client.ts';

/** Persona por la que decide. Quien representa con intereses propios no decide por nadie. */
export const decidePor = (yo: Pick<Participante, 'id' | 'representaAId' | 'interesPropio'>) => (yo.interesPropio ? null : (yo.representaAId ?? yo.id));

/** Preguntas abiertas para una persona mientras se prepara la propuesta. */
export const preguntasPara = async (tx: Tx, proceso: Pick<Proceso, 'id' | 'fase'>, personaId: string | null) => {
  if (!personaId || !FASES_DE_PROPUESTA.some((f) => f === proceso.fase)) return { aportacion: false, faltaAportacion: false, ofertas: [], faltaCompartir: false };
  const v = await tx.inventarioVersion.findFirst({ where: { procesoId: proceso.id }, orderBy: { numero: 'desc' }, select: { id: true } });
  const [borrador, ofertas] = await Promise.all([
    tx.propuesta.findFirst({ where: { procesoId: proceso.id, publicadaEn: null, aportacionPedidaEn: { not: null } }, select: { aportacionPedidaEn: true } }),
    tx.ofertaCompartir.findMany({
      where: { inventarioVersionId: v?.id, estado: 'PENDIENTE', respuestas: { some: { participanteId: personaId } } },
      include: { bien: true, respuestas: { include: { participante: { select: { nombre: true } } } } }, orderBy: { creadoEn: 'asc' },
    }),
  ]);
  const persona = borrador && (await tx.participante.findFirst({ where: { id: personaId, cuotas: { some: {} } }, select: { aportacionRevisadaEn: true } }));
  return {
    aportacion: !!persona,
    /** Todavía no ha contestado a la última pregunta. */
    faltaAportacion: !!persona && !(persona.aportacionRevisadaEn && persona.aportacionRevisadaEn >= borrador!.aportacionPedidaEn!),
    ofertas,
    faltaCompartir: ofertas.some((o) => o.respuestas.some((r) => r.participanteId === personaId && r.acepta === null)),
  };
};
