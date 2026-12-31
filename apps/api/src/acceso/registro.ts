import type { Tx } from '../comun/prisma.service.ts';
import { administra } from '../config.ts';

/** Una invitación a una herencia que todavía se puede aceptar. Las que salen de una demo no cuentan: las puede escribir cualquier visita. */
export const invitacionViva = () => ({
  aceptadaEn: null, revocadaEn: null, caducaEn: { gt: new Date() },
  participante: { proceso: { participantes: { none: { rol: 'COORDINADOR' as const, usuario: { demoId: { not: null } } } } } },
});

/**
 * Quién puede crear una cuenta mientras el registro es solo por invitación: los correos autorizados desde la
 * administración, quien tiene pendiente una invitación a una herencia y quien administra.
 */
export const tienePermiso = async (tx: Tx, email: string) => {
  // Siempre las dos consultas: lo que tarda no debe decir cuál de ellas lo permite
  const [autorizado, invitaciones] = await Promise.all([
    tx.correoAutorizado.findUnique({ where: { email }, select: { id: true } }),
    tx.invitacion.count({ where: { email, ...invitacionViva() } }),
  ]);
  return { autorizadoId: autorizado?.id, permitido: !!autorizado || invitaciones > 0 || administra(email) };
};
