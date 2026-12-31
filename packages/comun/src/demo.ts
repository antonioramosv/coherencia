import { z } from 'zod';

/** Los personajes de la familia de demostración. Marta coordina casi todas las herencias; los demás heredan. */
export const PERSONAJES = ['Marta', 'Ana', 'Bruno', 'Carla'] as const;
export const EntrarEnDemo = z.object({ personaje: z.enum(PERSONAJES), /** Descarta la copia actual y empieza con otra. */ nueva: z.boolean().default(false) });
/** Si la app está publicada como demo y, dentro de ella, quién se es y cuándo se borra. */
export const EstadoDemo = z.object({ activa: z.boolean(), personaje: z.enum(PERSONAJES).nullable(), caducaEn: z.string().nullable() });
export type Personaje = (typeof PERSONAJES)[number];
export type EstadoDemo = z.infer<typeof EstadoDemo>;
