import { z } from 'zod';
import { ACCIONES_ALEGACION, ASUNTOS, RESULTADOS, TIPOS_PASO } from './alegaciones.js';
import { ACCIONES } from './esquemas.js';

/** Lo que alguien tiene que hacer para que una alegación avance. El resto de acciones son voluntarias. */
export const ACCIONES_PRINCIPALES = ['RESPONDER_ACUERDO', 'CONFORMIDAD', 'RESPONDER', 'APLICAR', 'CERRAR_ACUERDO', 'DEJAR_CONSTANCIA'] as const satisfies readonly (typeof ACCIONES_ALEGACION)[number][];
export const TIPOS_AVISO = [...ACCIONES_PRINCIPALES, 'CONFIRMAR_INVENTARIO', 'ELEGIR_PREFERENCIAS', 'COORDINACION_OFRECIDA', 'CERRAR_INVENTARIO', 'CERRAR_PREFERENCIAS', 'RESPONDER_COMPARTIR', 'PREPARAR_PROPUESTA', 'RESPONDER_PROPUESTA', 'RESPONDER_INTERCAMBIO', 'INCORPORAR_INTERCAMBIOS', 'PEDIR_ACEPTACION', 'CERRAR_REPARTO'] as const;

const proceso = z.object({ id: z.uuid(), nombre: z.string() });
const alegacion = z.object({ id: z.uuid(), asunto: z.enum(ASUNTOS), sobre: z.string() });
export const AvisoPendiente = z.object({ tipo: z.enum(TIPOS_AVISO), proceso, alegacion: alegacion.nullable(), plazo: z.string().nullable() });
export const Novedad = z.object({
  id: z.string(),
  proceso,
  creadoEn: z.string(),
  nueva: z.boolean(),
  actor: z.string().nullable(),
  /** Nula si la novedad es de una alegación. */
  accion: z.enum(ACCIONES).nullable(),
  sobre: z.string().nullable(),
  bienId: z.uuid().nullable(),
  alegacion: alegacion.nullable(),
  /** Último paso de la alegación. Nulo si se acaba de presentar. */
  paso: z.enum(TIPOS_PASO).nullable(),
  resultado: z.enum(RESULTADOS).nullable(),
});
export const Avisos = z.object({
  /** Esperan una decisión de quien pregunta. */
  pendientes: z.array(AvisoPendiente),
  /** Solo informan. */
  novedades: z.array(Novedad),
  /** Por proceso, sin las conversaciones silenciadas. Solo cuántos: ni de quién ni qué. */
  mensajes: z.array(z.object({ proceso, sinLeer: z.number() })),
  hasta: z.string(),
});
export const VerAvisos = z.object({ hasta: z.iso.datetime() });
export type AvisoPendiente = z.infer<typeof AvisoPendiente>;
export type Novedad = z.infer<typeof Novedad>;
export type Avisos = z.infer<typeof Avisos>;
