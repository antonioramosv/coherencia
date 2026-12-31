import { FASES_DE_ACUERDO, pideConfirmacion } from '@coherencia/comun';
import type { Tx } from '../comun/prisma.service.ts';
import type { Proceso } from '../generado/client.ts';
import { estadoDeRegla } from './reglas.ts';

/** Última versión publicada, si el inventario en que se apoya sigue siendo el último. */
export const propuestaVigente = async (tx: Tx, { id, fase }: Pick<Proceso, 'id' | 'fase'>) => {
  const [p, v] = await Promise.all([
    tx.propuesta.findFirst({ where: { procesoId: id, publicadaEn: { not: null } }, orderBy: { numero: 'desc' }, include: { inventarioVersion: true } }),
    tx.inventarioVersion.findFirst({ where: { procesoId: id }, orderBy: { numero: 'desc' }, select: { id: true } }),
  ]);
  return p && p.inventarioVersionId === v?.id && fase !== 'INVENTARIO' && fase !== 'PREFERENCIAS' ? p : null;
};
export type Vigente = NonNullable<Awaited<ReturnType<typeof propuestaVigente>>>;

/** Respuestas a la versión vigente y si con ellas se cumple la regla de cada herencia. */
export const leerCierre = async (tx: Tx, proceso: Pick<Proceso, 'id' | 'fase' | 'plazoFase'>, ahora = new Date()) => {
  const [propuesta, herencias, personas] = await Promise.all([
    propuestaVigente(tx, proceso),
    tx.herencia.findMany({ where: { procesoId: proceso.id }, include: { cuotas: true, necesarias: true }, orderBy: { creadoEn: 'asc' } }),
    tx.participante.findMany({ where: { procesoId: proceso.id }, orderBy: [{ creadoEn: 'asc' }, { id: 'asc' }] }),
  ]);
  const dadas = propuesta ? await tx.aceptacion.findMany({ where: { propuestaId: propuesta.id }, orderBy: { orden: 'asc' } }) : [];
  const ultima = new Map(dadas.map((x) => [x.participanteId, x]));
  const vencido = proceso.fase === 'ACEPTACION' && !!proceso.plazoFase && proceso.plazoFase <= ahora;
  return {
    propuesta, ultima, personas,
    herencias: herencias.map((h) => ({
      ...h,
      ...estadoDeRegla({ regla: h.regla, cuotas: h.cuotas, necesarias: h.necesarias.map((n) => n.participanteId) }, (id) => ultima.get(id)?.decision ?? null, vencido),
      pideConfirmacion: pideConfirmacion(h.regla),
    })),
  };
};
export type EstadoCierre = Awaited<ReturnType<typeof leerCierre>>;

/** Lo que espera respuesta de una persona: la propuesta o un intercambio. Alegar también es responder. */
export const faltaPorResponder = async (tx: Tx, proceso: Pick<Proceso, 'id' | 'fase' | 'plazoFase'>, personaId: string | null) => {
  if (!personaId || !FASES_DE_ACUERDO.some((f) => f === proceso.fase)) return { propuesta: false, intercambio: false };
  const c = await leerCierre(tx, proceso);
  if (!c.propuesta) return { propuesta: false, intercambio: false };
  return {
    propuesta: proceso.fase === 'ACEPTACION' && c.herencias.some((h) => h.personas.includes(personaId)) && !c.ultima.has(personaId),
    intercambio: (await tx.intercambio.count({ where: { propuestaId: c.propuesta.id, conId: personaId, estado: 'PENDIENTE' } })) > 0,
  };
};
