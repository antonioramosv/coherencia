import { z } from 'zod';
import type { Fase } from './esquemas.js';

/** En borrador solo entra quien coordina, y al terminar el proceso solo se lee. */
export const FASES_CON_MENSAJES: readonly Fase[] = ['INVENTARIO', 'PREFERENCIAS', 'PROPUESTA', 'RECLAMACIONES', 'ACEPTACION', 'PAUSADO'];
export const MAX_MENSAJE = 2000;

const id = z.uuid();
export const EscribirMensaje = z.object({ texto: z.string().trim().min(1).max(MAX_MENSAJE) });
/** `hasta`: el último mensaje que se tenía delante. */
export const MarcarLeido = z.object({ hasta: id });
/** `bloqueada` solo vale en una individual. */
export const AjustarConversacion = z.object({ silenciada: z.boolean().optional(), bloqueada: z.boolean().optional() });
/** `antes`: para pedir los anteriores a ese mensaje. */
export const VerMensajes = z.object({ antes: id.optional() });

// Respuestas
export const Mensaje = z.object({ id, autorId: id, autor: z.string(), esMio: z.boolean(), texto: z.string(), creadoEn: z.string() });
/** Por qué no se puede escribir. LA_BLOQUEE: quien mira. NO_RECIBE: la otra persona. SIN_ACCESO: no ha entrado todavía o eliminó su cuenta. */
export const IMPEDIMENTOS_MENSAJE = ['FASE', 'OBSERVA', 'LA_BLOQUEE', 'NO_RECIBE', 'SIN_ACCESO'] as const;
export const Conversacion = z.object({
  /** El de la herencia, si es un grupo, o el de la otra persona. */
  id,
  tipo: z.enum(['GRUPO', 'INDIVIDUAL']),
  nombre: z.string(),
  sinLeer: z.number(),
  silenciada: z.boolean(),
  bloqueada: z.boolean(),
  impedimento: z.enum(IMPEDIMENTOS_MENSAJE).nullable(),
  ultimo: Mensaje.nullable(),
});
export const ConversacionAbierta = Conversacion.omit({ ultimo: true, sinLeer: true }).extend({
  /** Quién la lee, además de quien mira. */
  laLeen: z.array(z.string()),
  mensajes: z.array(Mensaje),
  hayAnteriores: z.boolean(),
});
export const SinLeer = z.object({ total: z.number() });

export type Mensaje = z.infer<typeof Mensaje>;
export type Conversacion = z.infer<typeof Conversacion>;
export type ConversacionAbierta = z.infer<typeof ConversacionAbierta>;
export type SinLeer = z.infer<typeof SinLeer>;
export type AjustarConversacion = z.infer<typeof AjustarConversacion>;
