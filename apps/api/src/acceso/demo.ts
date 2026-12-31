import type { Tx } from '../comun/prisma.service.ts';
import { enLocal } from '../config.ts';

/** Si el enlace permite abrir una demo. Provisional: los enlaces se crean en el panel de administración; hasta que exista, solo valen en este ordenador. */
export const usarEnlaceDemo = (_tx: Tx, token: string): Promise<boolean> => Promise.resolve(enLocal() && !token.startsWith('anulado'));
