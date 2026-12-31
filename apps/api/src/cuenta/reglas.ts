import type { Tx } from '../comun/prisma.service.ts';
import type { Fase } from '../generado/client.ts';

/**
 * Quién puede recibir la coordinación: quien hereda u observa, con cuenta. Quien representa a otra persona, no:
 * leería las preferencias de los demás sin constar como parte interesada.
 *
 * Si quien coordina hereda, se prometió que nadie leería las preferencias (VP-1). Desde que las hay,
 * solo puede pasar a alguien que también herede.
 */
export const candidatosARelevo = async (tx: Tx, p: { id: string; fase: Fase }) => {
  const personas = await tx.participante.findMany({ where: { procesoId: p.id }, include: { _count: { select: { cuotas: true, envios: true } } }, orderBy: { creadoEn: 'asc' } });
  const coordina = personas.find((x) => x.rol === 'COORDINADOR')!;
  const yaHayPreferencias = !(p.fase === 'BORRADOR' || p.fase === 'INVENTARIO') || personas.some((x) => x._count.envios);
  const soloQuienHereda = coordina._count.cuotas > 0 && yaHayPreferencias;
  return personas.filter((x) => (x.rol === 'HEREDERO' || x.rol === 'OBSERVADOR') && x.usuarioId && (!soloQuienHereda || x._count.cuotas > 0));
};
