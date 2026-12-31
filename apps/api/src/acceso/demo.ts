import type { Tx } from '../comun/prisma.service.ts';
import { huella } from '../comun/secretos.ts';

/** Cuenta un uso y dice si el enlace vale. Sirve varias veces, hasta que caduca o se anula desde la administración. */
export const usarEnlaceDemo = async (tx: Tx, secreto: string): Promise<boolean> => {
  const { count } = await tx.enlaceDemo.updateMany({ where: { hash: huella(secreto), caducaEn: { gt: new Date() } }, data: { usos: { increment: 1 }, usadoEn: new Date() } });
  return count > 0;
};
