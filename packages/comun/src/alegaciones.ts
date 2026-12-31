import { z } from 'zod';
import { MAX_CENT } from './dinero.js';
import { FASES, type Fase } from './esquemas.js';

/** Sobre qué se alega. */
export const ASUNTOS = ['BIEN_QUE_FALTA', 'BIEN_QUE_SOBRA', 'DATOS', 'VALOR', 'DEUDA', 'PERSONAS', 'TESTAMENTO', 'REPARTO', 'OTRO'] as const;
export type Asunto = (typeof ASUNTOS)[number];
/** Los que hablan de un bien concreto. */
export const ASUNTOS_DE_BIEN: readonly Asunto[] = ['BIEN_QUE_SOBRA', 'DATOS', 'VALOR'];
/** Los que, si se aceptan, obligan a cambiar el inventario. */
export const ASUNTOS_DE_INVENTARIO: readonly Asunto[] = ['BIEN_QUE_FALTA', 'BIEN_QUE_SOBRA', 'DATOS', 'VALOR', 'DEUDA', 'TESTAMENTO'];
export const FASES_CON_ALEGACIONES: readonly Fase[] = ['INVENTARIO', 'PREFERENCIAS', 'PROPUESTA', 'RECLAMACIONES', 'ACEPTACION'];
const CON_REPARTO: readonly Fase[] = ['PROPUESTA', 'RECLAMACIONES', 'ACEPTACION'];
/** Sobre qué se puede alegar en cada fase. Del reparto, solo cuando hay una propuesta. */
export const asuntosEn = (fase: Fase): Asunto[] => (FASES_CON_ALEGACIONES.includes(fase) ? ASUNTOS.filter((a) => a !== 'REPARTO' || CON_REPARTO.includes(fase)) : []);

/**
 * ABIERTA: espera a quien coordina. RESPONDIDA: tiene respuesta y espera la conformidad de su autor.
 * EN_ACUERDO: responden las personas afectadas. RESUELTA y RETIRADA son finales.
 */
export const ESTADOS_ALEGACION = ['ABIERTA', 'RESPONDIDA', 'EN_ACUERDO', 'RESUELTA', 'RETIRADA'] as const;
/** SIN_ACUERDO: se sigue adelante y el desacuerdo queda por escrito. */
export const RESULTADOS = ['ACEPTADA', 'ACEPTADA_EN_PARTE', 'RECHAZADA', 'ACORDADA', 'SIN_ACUERDO'] as const;
export const ESTADOS_ACUERDO = ['ABIERTO', 'ALCANZADO', 'NO_ALCANZADO'] as const;
export const RESPUESTAS_ACUERDO = ['CONFORME', 'NO_CONFORME'] as const;
export const TIPOS_PASO = [
  'MENSAJE', 'DOCUMENTO', 'APERTURA', 'RESPUESTA', 'CONFORME', 'NO_CONFORME', 'ACUERDO_LANZADO', 'ACUERDO_ALCANZADO', 'ACUERDO_NO_ALCANZADO', 'CONSTANCIA', 'APLICADA', 'RETIRADA',
] as const;
/** Días sin respuesta tras los que su autor puede pedir el acuerdo de todos por su cuenta. */
export const DIAS_SIN_RESPUESTA = 7;

const texto = (max: number) => z.string().trim().min(1).max(max);
const id = z.uuid();

export const CrearAlegacion = z
  .object({
    asunto: z.enum(ASUNTOS),
    bienId: id.nullish(),
    /** De qué herencia habla, si no es de un bien. Decide a quién afecta. */
    herenciaId: id.nullish(),
    texto: texto(3000),
    /** Solo si se alega sobre un valor: cuánto cree que vale. */
    valorCent: z.number().int().min(0).max(MAX_CENT).nullish(),
    /** Su autor puede enseñarla a todos desde el principio. */
    paraTodos: z.boolean().default(false),
  })
  .superRefine((d, ctx) => {
    const deBien = ASUNTOS_DE_BIEN.includes(d.asunto);
    if (deBien && !d.bienId) ctx.addIssue({ code: 'custom', path: ['bienId'], message: 'Indica de qué bien se trata' });
    if (!deBien && d.bienId) ctx.addIssue({ code: 'custom', path: ['bienId'], message: 'Este asunto no es de un bien concreto' });
    if (!deBien && !d.herenciaId) ctx.addIssue({ code: 'custom', path: ['herenciaId'], message: 'Indica de qué herencia se trata' });
    if (d.valorCent != null && d.asunto !== 'VALOR') ctx.addIssue({ code: 'custom', path: ['valorCent'], message: 'Solo se indica un importe si se alega sobre un valor' });
  });
export const EscribirEnAlegacion = z.object({ texto: texto(3000) });
export const ResponderAlegacion = z.object({ resultado: z.enum(RESULTADOS).extract(['ACEPTADA', 'ACEPTADA_EN_PARTE', 'RECHAZADA']), texto: texto(3000) });
const conMotivo = (d: { conforme: boolean; motivo?: string | null }, ctx: z.RefinementCtx) => {
  if (!d.conforme && !d.motivo) ctx.addIssue({ code: 'custom', path: ['motivo'], message: 'Explica por qué no estás conforme' });
};
/** `pasoId`: la respuesta que tenía delante. */
export const DarConformidad = z.object({ pasoId: id, conforme: z.boolean(), motivo: texto(2000).nullish() }).superRefine(conMotivo);
export const PedirAcuerdo = z.object({ propuesta: texto(3000), plazoDias: z.number().int().min(1).max(180).default(14) });
export const ResponderAcuerdo = z.object({ conforme: z.boolean(), motivo: texto(2000).nullish() }).superRefine(conMotivo);
/** El archivo va aparte, en el mismo formulario. */
export const SubirDocumento = z.object({});

// Respuestas
export const DocumentoDeAlegacion = z.object({ id, nombre: z.string(), bytes: z.number(), creadoEn: z.string() });
export const PasoDeAlegacion = z.object({
  id,
  tipo: z.enum(TIPOS_PASO),
  resultado: z.enum(RESULTADOS).nullable(),
  texto: z.string().nullable(),
  autor: z.string(),
  /** Solo lo ven su autor y quien coordina. */
  reservado: z.boolean(),
  acuerdoId: id.nullable(),
  /** Valor con el que quedó el bien al hacer el cambio. */
  valorCent: z.number().nullable(),
  creadoEn: z.string(),
});
export const Acuerdo = z.object({
  id,
  propuesta: z.string(),
  estado: z.enum(ESTADOS_ACUERDO),
  lanzadoPor: z.string(),
  creadoEn: z.string(),
  plazo: z.string(),
  cerradoEn: z.string().nullable(),
  total: z.number(),
  respondidas: z.number(),
  /** Si quien pregunta tiene que responder todavía. */
  meToca: z.boolean(),
  /** Mientras está abierto, cada persona solo ve lo suyo, y quien coordina además quién falta. Al cerrarse, todos ven todo. */
  partes: z.array(z.object({
    participanteId: id,
    nombre: z.string(),
    respuesta: z.enum(RESPUESTAS_ACUERDO).nullable(),
    motivo: z.string().nullable(),
    /** Quien respondió en su nombre, si la representa. */
    respondidoPor: z.string().nullable(),
    respondidoEn: z.string().nullable(),
    vistoEn: z.string().nullable(),
  })),
});
/** Lo que puede hacer ahora mismo quien pregunta. Lo decide el servidor. */
export const ACCIONES_ALEGACION = ['ESCRIBIR', 'ADJUNTAR', 'ABRIR', 'RESPONDER', 'CONFORMIDAD', 'PEDIR_ACUERDO', 'RESPONDER_ACUERDO', 'CERRAR_ACUERDO', 'DEJAR_CONSTANCIA', 'APLICAR', 'RETIRAR'] as const;
export const Alegacion = z.object({
  id,
  asunto: z.enum(ASUNTOS),
  bienId: id.nullable(),
  /** El bien o la herencia de que se trata, con el nombre que tenía entonces. */
  sobre: z.string(),
  fase: z.enum(FASES),
  texto: z.string(),
  valorCent: z.number().nullable(),
  /** Valor que tenía el bien cuando se presentó. */
  valorAntesCent: z.number().nullable(),
  autor: z.string(),
  esMia: z.boolean(),
  /** false: reservada a su autor y a quien coordina. */
  abierta: z.boolean(),
  estado: z.enum(ESTADOS_ALEGACION),
  resultado: z.enum(RESULTADOS).nullable(),
  /** Aceptada o acordada, y falta hacer el cambio. */
  porAplicar: z.boolean(),
  /** Quien coordina también hereda en lo que se discute: no puede cerrarla en solitario. */
  coordinaConInteres: z.boolean(),
  /** Impide pasar de fase. */
  bloquea: z.boolean(),
  creadoEn: z.string(),
  /** Nombres de quienes la ven. */
  laVen: z.array(z.string()),
  /** Antes de abrirse hubo mensajes que quien pregunta no puede ver. */
  hayReservados: z.boolean(),
  pasos: z.array(PasoDeAlegacion),
  documentos: z.array(DocumentoDeAlegacion),
  acuerdos: z.array(Acuerdo),
  puedo: z.array(z.enum(ACCIONES_ALEGACION)),
});
export type Alegacion = z.infer<typeof Alegacion>;
export type AccionAlegacion = (typeof ACCIONES_ALEGACION)[number];
export type CrearAlegacion = z.infer<typeof CrearAlegacion>;
export type ResponderAlegacion = z.infer<typeof ResponderAlegacion>;
export type DarConformidad = z.infer<typeof DarConformidad>;
export type PedirAcuerdo = z.infer<typeof PedirAcuerdo>;
export type ResponderAcuerdo = z.infer<typeof ResponderAcuerdo>;
