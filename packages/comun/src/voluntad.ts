import { z } from 'zod';
import { MAX_CENT } from './dinero.js';

/** Lo que dispuso la persona fallecida, y lo que ya entregó en vida. */
export const TIPOS_CONDICION = ['BIEN_PARA', 'BIEN_NO_PARA', 'JUNTOS', 'NO_VENDER', 'USUFRUCTO', 'DONACION'] as const;
export type TipoCondicion = (typeof TIPOS_CONDICION)[number];

const texto = (max: number) => z.string().trim().min(1).max(max);
const id = z.uuid();
const version = z.number().int().nonnegative();

const condicion = {
  herenciaId: id,
  tipo: z.enum(TIPOS_CONDICION),
  bienes: z.array(id).max(50).default([]),
  /** De quién habla: a quién se da, a quién no, o quién recibió la donación. */
  participanteId: id.nullish(),
  /** Solo BIEN_PARA. true: además de su parte. false: dentro de ella, porque lo dice el testamento. */
  aparte: z.boolean().nullish(),
  /** Solo BIEN_PARA aparte: el testamento pone la deuda del bien a cargo de quien lo recibe. */
  pagaCarga: z.boolean().default(false),
  /** Solo DONACION: valor de hoy de lo que se dio. */
  importeCent: z.number().int().min(1).max(MAX_CENT).nullish(),
  /** Solo DONACION: quien donó dijo expresamente que no se descontara. */
  dispensa: z.boolean().nullish(),
  /** Solo DONACION, si donaron dos personas. `herenciaId` nulo si la herencia de la otra no está en este reparto. */
  otroDonante: z.object({ herenciaId: id.nullable() }).nullish(),
  /** Solo USUFRUCTO: quién lo tiene. Puede no participar. */
  titular: texto(120).nullish(),
  /** Dónde lo dice: cláusula del testamento, escritura… */
  clausula: texto(1000),
};
const objeto = z.object(condicion);
const coherente = (c: z.infer<typeof objeto>, ctx: z.RefinementCtx) => {
  const exige = (ok: boolean, path: string, message: string) => { if (!ok) ctx.addIssue({ code: 'custom', path: [path], message }); };
  const n = c.bienes.length;
  exige(new Set(c.bienes).size === n, 'bienes', 'Hay bienes repetidos');
  exige(c.tipo === 'JUNTOS' ? n >= 2 : c.tipo === 'DONACION' ? n === 0 : n === 1, 'bienes', 'Ese número de bienes no encaja con la condición');
  const conPersona = c.tipo === 'BIEN_PARA' || c.tipo === 'BIEN_NO_PARA' || c.tipo === 'DONACION';
  exige(conPersona === !!c.participanteId, 'participanteId', 'Indica a quién se refiere');
  exige((c.tipo === 'BIEN_PARA') === (c.aparte != null), 'aparte', 'Indica si va además de su parte');
  exige(!c.pagaCarga || (c.tipo === 'BIEN_PARA' && c.aparte === true), 'pagaCarga', 'Solo se indica si el bien va además de su parte');
  exige((c.tipo === 'DONACION') === (c.importeCent != null), 'importeCent', 'Indica cuánto vale hoy');
  exige((c.tipo === 'DONACION') === (c.dispensa != null), 'dispensa', 'Indica si se dispensó de descontarla');
  exige(!c.otroDonante || (c.tipo === 'DONACION' && c.otroDonante.herenciaId !== c.herenciaId), 'otroDonante', 'La otra herencia debe ser distinta');
  exige((c.tipo === 'USUFRUCTO') === !!c.titular, 'titular', 'Indica quién tiene el usufructo');
};
export const CrearCondicion = objeto.superRefine(coherente);
/** Se envía completa, como un bien. */
export const CambiarCondicion = z.object({ ...condicion, version }).superRefine(coherente);

export const Condicion = z.object({
  id,
  herenciaId: id,
  tipo: z.enum(TIPOS_CONDICION),
  bienes: z.array(z.object({ id, nombre: z.string() })),
  participanteId: id.nullable(),
  aparte: z.boolean().nullable(),
  pagaCarga: z.boolean(),
  importeCent: z.number().nullable(),
  dispensa: z.boolean().nullable(),
  otroDonante: z.object({ herenciaId: id.nullable() }).nullable(),
  titular: z.string().nullable(),
  clausula: z.string(),
  introducidaPor: z.string(),
  creadoEn: z.string(),
  version,
});
export const Voluntad = z.object({
  condiciones: z.array(Condicion),
  /** Las que no se pueden cumplir a la vez. Solo para quien coordina. */
  contradicciones: z.array(z.string()),
});
export type CrearCondicion = z.infer<typeof CrearCondicion>;
export type CambiarCondicion = z.infer<typeof CambiarCondicion>;
export type Condicion = z.infer<typeof Condicion>;
export type Voluntad = z.infer<typeof Voluntad>;
