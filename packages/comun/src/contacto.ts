import { z } from 'zod';
import { email } from './esquemas.js';

export const MOTIVOS_CONTACTO = ['INVITACION', 'DEMO', 'CONSULTA'] as const;
export const Contactar = z.object({
  motivo: z.enum(MOTIVOS_CONTACTO),
  nombre: z.string().trim().min(1).max(80),
  email,
  mensaje: z.string().trim().max(2000).default(''),
}).refine((d) => d.motivo !== 'CONSULTA' || d.mensaje, { path: ['mensaje'], message: 'Escribe tu consulta.' });
export type Contactar = z.infer<typeof Contactar>;
export type MotivoContacto = Contactar['motivo'];
