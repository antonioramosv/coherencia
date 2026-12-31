import { z } from 'zod';
import { ConToken } from './esquemas.js';

/** Los personajes de la familia de demostración. Marta coordina casi todas las herencias; los demás heredan. */
export const PERSONAJES = ['Marta', 'Ana', 'Bruno', 'Carla'] as const;
export const EntrarEnDemo = z.object({ /** El del enlace. Dentro de una copia no hace falta. */ token: ConToken.shape.token.optional(), personaje: z.enum(PERSONAJES), /** Descarta la copia actual y empieza con otra. */ nueva: z.boolean().default(false) });
/** Dentro de una demo, quién se es y cuándo se borra. */
export const EstadoDemo = z.object({ personaje: z.enum(PERSONAJES).nullable(), caducaEn: z.string().nullable() });
export type Personaje = (typeof PERSONAJES)[number];
export type EstadoDemo = z.infer<typeof EstadoDemo>;
export type EntrarEnDemo = z.infer<typeof EntrarEnDemo>;
