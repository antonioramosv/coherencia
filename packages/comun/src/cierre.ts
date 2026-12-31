import { z } from 'zod';
import type { Fase } from './esquemas.js';
import { ParteDePersona } from './propuesta.js';
import { REGLAS_CIERRE } from './reglas.js';

const id = z.uuid();
const texto = (max: number) => z.string().trim().min(1).max(max);

/** Fases en las que se trabaja en la propuesta: prepararla, corregirla y volver a publicarla. */
export const FASES_DE_PROPUESTA = ['PROPUESTA', 'RECLAMACIONES', 'ACEPTACION'] as const satisfies readonly Fase[];
/** Con una propuesta delante: se alega, se acuerdan intercambios y se convoca la puesta en común. */
export const FASES_DE_ACUERDO = ['RECLAMACIONES', 'ACEPTACION'] as const satisfies readonly Fase[];
/** Se puede pausar o dar por terminado sin acuerdo. */
export const FASES_ABIERTAS = ['INVENTARIO', 'PREFERENCIAS', ...FASES_DE_PROPUESTA] as const satisfies readonly Fase[];
export const DIAS_PARA_ALEGAR = 10;
export const DIAS_PARA_ACEPTAR = 7;

export const DECISIONES = ['ACEPTA', 'ALEGA'] as const;
/** Partes de la propuesta en las que se está de acuerdo aunque se alegue. `DESTINO:` va con el identificador del bien. */
export const PuntoConforme = z.string().regex(/^(INVENTARIO|COMPENSACIONES|DESTINO:[0-9a-f-]{36})$/);
export const ResponderPropuesta = z
  .object({
    /** Versión que tenía delante. */
    numero: z.number().int().min(1),
    decision: z.enum(DECISIONES),
    /** Qué alega. */
    motivo: texto(3000).nullish(),
    /** La alegación la ven también las demás personas afectadas. */
    paraTodos: z.boolean().default(false),
    conformes: z.array(PuntoConforme).max(300).default([]),
  })
  .superRefine((d, ctx) => {
    if (d.decision === 'ALEGA' && !d.motivo) ctx.addIssue({ code: 'custom', path: ['motivo'], message: 'Explica qué cambiarías' });
  });

const cambio = z.object({ bienId: id, participanteId: id });
const bienes = z.array(id).max(50).refine((xs) => new Set(xs).size === xs.length, 'Hay bienes repetidos');
export const ProponerIntercambio = z.object({ conId: id, da: bienes, recibe: bienes }).refine((d) => d.da.length + d.recibe.length > 0, 'Elige al menos un bien');
export const ResponderIntercambio = z.object({ acepta: z.boolean() });
export const ConvocarEncuentro = z.object({ fecha: z.iso.datetime(), lugar: texto(200) });
export const ProbarCambios = z.object({ cambios: z.array(cambio).max(200) });
export const TerminarEncuentro = z.object({
  resumen: texto(5000),
  asistentes: z.array(id).max(50),
  /** Lo que se acordó mover. Si hay algo, se publica como versión nueva. */
  cambios: z.array(cambio).max(200).default([]),
});
export const Retomar = z.object({ plazoDias: z.number().int().min(1).max(180).default(14) });
export const Cerrar = z.object({
  /** Qué ha confirmado quien decide el reparto, si la regla lo pide. */
  confirmacion: texto(1000).nullish(),
});

/** Cómo queda el reparto entre las personas a las que afecta un cambio. Solo dinero y bienes, que son de todos. */
export const Prueba = z.object({
  /** false: lo impide una condición del testamento. */
  posible: z.boolean(),
  antes: z.array(ParteDePersona),
  despues: z.array(ParteDePersona),
});
const conNombre = z.object({ id, nombre: z.string() });
export const Intercambio = z.object({
  id,
  de: conNombre,
  con: conNombre,
  /** Lo que entrega cada parte. */
  da: z.array(conNombre),
  recibe: z.array(conNombre),
  /** Que se descartó solo lo saben las dos personas. */
  estado: z.enum(['PENDIENTE', 'ACEPTADO', 'DESCARTADO']),
  /** Lo propuse yo, o la persona por la que respondo. */
  esMio: z.boolean(),
  meToca: z.boolean(),
  /** Nulo para quien coordina sin ser parte. */
  prueba: Prueba.nullable(),
});
export const Encuentro = z.object({
  id,
  fecha: z.string(),
  lugar: z.string(),
  terminado: z.boolean(),
  resumen: z.string().nullable(),
  asistentes: z.array(z.string()),
  /** Versión que salió de lo hablado. */
  propuesta: z.number().nullable(),
});

export const EstadoDeHerencia = z.object({
  id,
  nombre: z.string(),
  regla: z.enum(REGLAS_CIERRE),
  decide: z.string().nullable(),
  /** Personas cuyo acuerdo cuenta, y cuántas han aceptado esta versión. */
  necesarias: z.number(),
  aceptan: z.number(),
  /** Con lo que hay, se puede cerrar. Si falta la confirmación de quien decide, se escribe al cerrar. */
  cumplida: z.boolean(),
  pideConfirmacion: z.boolean(),
});
export const Cierre = z.object({
  /** Versión sobre la que se responde. Nula si no hay ninguna vigente. */
  numero: z.number().nullable(),
  herencias: z.array(EstadoDeHerencia),
  /** Quién ha respondido y qué. Solo para quien coordina, y para todos cuando se cierra. */
  personas: z.array(z.object({ participanteId: id, nombre: z.string(), sinCuota: z.boolean(), decision: z.enum(DECISIONES).nullable(), fecha: z.string().nullable() })),
  /** Lo de la persona por la que responde quien pregunta. Nulo si no hace falta su acuerdo. */
  mia: z.object({
    participanteId: id,
    /** Nombre de la persona representada. */
    enNombreDe: z.string().nullable(),
    puedeResponder: z.boolean(),
    decision: z.enum(DECISIONES).nullable(),
    fecha: z.string().nullable(),
    conformes: z.array(z.string()),
    alegacionId: id.nullable(),
  }).nullable(),
  alegacionesPendientes: z.number(),
  /** Solo quien coordina. */
  puedePedirAceptacion: z.boolean(),
  puedeCerrar: z.boolean(),
  /** Por qué se pausó o terminó, o qué confirmó quien decide. */
  nota: z.string().nullable(),
  hayDocumento: z.boolean(),
  intercambios: z.array(Intercambio),
  encuentros: z.array(Encuentro),
  /** Lo que queda por hablar: alegaciones abiertas y lo que sale del reparto. */
  temas: z.array(z.object({ tipo: z.enum(['ALEGACION', 'FUERA']), id, nombre: z.string() })),
});

export type ResponderPropuesta = z.infer<typeof ResponderPropuesta>;
export type ProponerIntercambio = z.infer<typeof ProponerIntercambio>;
export type ConvocarEncuentro = z.infer<typeof ConvocarEncuentro>;
export type TerminarEncuentro = z.infer<typeof TerminarEncuentro>;
export type Prueba = z.infer<typeof Prueba>;
export type Intercambio = z.infer<typeof Intercambio>;
export type Encuentro = z.infer<typeof Encuentro>;
export type EstadoDeHerencia = z.infer<typeof EstadoDeHerencia>;
export type Cierre = z.infer<typeof Cierre>;
