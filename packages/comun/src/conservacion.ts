import { z } from 'zod';

/** Meses que se puede guardar un reparto desde su cierre. Nulo: siempre. */
export const PLAZOS_CONSERVACION = [6, 12, 24, 60] as const;
export const CONSERVAR_POR_DEFECTO = 12;
export const Meses = z.union(PLAZOS_CONSERVACION.map((x) => z.literal(x))).nullable();
export type Meses = z.infer<typeof Meses>;
/** Días que faltan para el borrado en cada aviso por correo. */
export const AVISOS_BORRADO = [60, 30, 7, 1] as const;
export const CambiarConservacion = z.object({ version: z.number().int().min(0), meses: Meses });
export type CambiarConservacion = z.infer<typeof CambiarConservacion>;
