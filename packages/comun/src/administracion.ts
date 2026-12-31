import { z } from 'zod';
import { email } from './esquemas.js';

const id = z.uuid();

export const ACCIONES_ADMIN = [
  'PANEL_ABIERTO', 'CORREO_AUTORIZADO', 'CORREO_INVITADO', 'CORREO_RETIRADO', 'CUENTA_SUSPENDIDA', 'CUENTA_REACTIVADA',
  'CREAR_PERMITIDO', 'CREAR_RETIRADO', 'SESIONES_CERRADAS', 'CUENTA_ELIMINADA', 'DEMO_CREADA', 'DEMO_ANULADA',
] as const;

export const AutorizarCorreos = z.object({ emails: z.array(email).min(1).max(50), /** Escribirles para que creen su cuenta. */ avisar: z.boolean() });
export const CambiarCuenta = z.object({ creaHerencias: z.boolean().optional(), suspendida: z.boolean().optional() });

/** Lo que ve la administración de una cuenta. Ni el nombre ni nada del contenido de sus herencias: solo cuántas. */
export const CuentaAdmin = z.object({
  id, email: z.string(), nombre: z.string().nullable(), creadaEn: z.string(),
  /** Nulo si no tiene ninguna sesión abierta. */
  usadaEn: z.string().nullable(),
  sesiones: z.number(), coordina: z.number(), participa: z.number(),
  administra: z.boolean(), creaHerencias: z.boolean(), suspendidaEn: z.string().nullable(),
});
export const InvitacionesAdmin = z.object({
  /** false: se puede registrar cualquiera. */
  limitado: z.boolean(),
  autorizados: z.array(z.object({ id, email: z.string(), creadoEn: z.string(), avisadoEn: z.string().nullable() })),
  /** Invitados a una herencia que todavía no tienen cuenta. No se dice a cuál. */
  deHerencias: z.array(z.object({ email: z.string(), caducaEn: z.string() })),
});
export const CrearEnlaceDemo = z.object({ /** Para quién es. */ nota: z.string().trim().min(1).max(120) });
export const EnlaceDemo = z.object({ id, nota: z.string(), url: z.string(), creadoEn: z.string(), caducaEn: z.string(), usos: z.number(), usadoEn: z.string().nullable() });
export const Autorizados = z.object({ nuevos: z.number(), /** Ya tenían cuenta o permiso. */ repetidos: z.number() });
export const AnotacionAdmin = z.object({
  id, accion: z.enum(ACCIONES_ADMIN), creadoEn: z.string(),
  /** Nulo si esa cuenta o ese correo ya no existe. */
  actor: z.string().nullable(), sobre: z.string().nullable(), haySobre: z.boolean(),
});

export type AutorizarCorreos = z.infer<typeof AutorizarCorreos>;
export type CambiarCuenta = z.infer<typeof CambiarCuenta>;
export type CuentaAdmin = z.infer<typeof CuentaAdmin>;
export type InvitacionesAdmin = z.infer<typeof InvitacionesAdmin>;
export type EnlaceDemo = z.infer<typeof EnlaceDemo>;
export type Autorizados = z.infer<typeof Autorizados>;
export type AnotacionAdmin = z.infer<typeof AnotacionAdmin>;
