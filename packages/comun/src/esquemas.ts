import { z } from 'zod';
import { CONSERVAR_POR_DEFECTO, Meses } from './conservacion.js';
import { REGLAS_CIERRE } from './reglas.js';

export const FASES = ['BORRADOR', 'INVENTARIO', 'PREFERENCIAS', 'PROPUESTA', 'RECLAMACIONES', 'ACEPTACION', 'CERRADO', 'PAUSADO', 'SIN_ACUERDO'] as const;
export const ROLES = ['COORDINADOR', 'HEREDERO', 'REPRESENTANTE', 'OBSERVADOR'] as const;
export const ESTADOS_INVITACION = ['SIN_INVITAR', 'ENVIADA', 'ACEPTADA'] as const;
/** Qué derecho civil se aplica. Decide qué reglas y avisos corresponden. */
export const TERRITORIOS = ['COMUN', 'GALICIA', 'OTRO', 'NO_LO_SE', 'EXTRANJERO'] as const;
export type Territorio = (typeof TERRITORIOS)[number];
export type Fase = (typeof FASES)[number];
export type Rol = (typeof ROLES)[number];
export type EstadoInvitacion = (typeof ESTADOS_INVITACION)[number];

const texto = (max: number) => z.string().trim().min(1).max(max);
const id = z.uuid();
/** Versión que la persona tenía delante. Si ya hay otra, se rechaza el cambio. */
const version = z.number().int().nonnegative();
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const fechaPasada = z.iso.date().refine((f) => f <= new Date(Date.now() + 86_400_000).toISOString().slice(0, 10), 'La fecha no puede ser futura');

export const PedirEnlace = z.object({ email });
export const ConToken = z.object({ token });
export const Entrar = z.object({ token, /** false en un dispositivo compartido. */ recordar: z.boolean().default(true) });
export const CambiarCorreo = z.object({ email });
export const OfrecerRelevo = z.object({ participanteId: id });
export const CambiarPerfil = z.object({ nombre: texto(80).optional(), idioma: z.enum(['es', 'gl']).optional() });

const herencia = {
  nombre: texto(120),
  fallecidoNombre: texto(120),
  fechaFallecimiento: fechaPasada.nullish(),
  territorio: z.enum(TERRITORIOS),
  hayTestamento: z.boolean().nullish(),
  regla: z.enum(REGLAS_CIERRE).optional(),
  /** Nombre de quien decide el reparto, si no lo hacen quienes heredan. */
  reglaDecide: texto(120).nullish(),
};
export const CrearHerencia = z.object(herencia);
export const CambiarHerencia = z.object(herencia).partial().extend({ version });
export const CrearProceso = z.object({ nombre: texto(120), miNombre: texto(80), herencia: CrearHerencia, conservarMeses: Meses.default(CONSERVAR_POR_DEFECTO) });
export const CambiarProceso = z.object({ nombre: texto(120), version });

const participante = {
  nombre: texto(80),
  email: email.nullish(),
  rol: z.enum(ROLES).exclude(['COORDINADOR']),
  /** Solo para representantes: a qué heredero representan. */
  representaAId: id.nullish(),
  /** Solo para observadores: puede dar el visto bueno a reclamaciones que afectan a quien coordina. */
  esArbitro: z.boolean().default(false),
  /** Solo para representantes: también hereda, es la viuda o el viudo, o tiene otro interés en el reparto. */
  interesPropio: z.boolean().default(false),
};
const coherente = (p: { rol?: string; representaAId?: string | null; esArbitro?: boolean; interesPropio?: boolean }, ctx: z.RefinementCtx) => {
  if ((p.rol === 'REPRESENTANTE') !== !!p.representaAId)
    ctx.addIssue({ code: 'custom', path: ['representaAId'], message: 'Un representante, y solo él, indica a quién representa' });
  if (p.esArbitro && p.rol !== 'OBSERVADOR') ctx.addIssue({ code: 'custom', path: ['esArbitro'], message: 'Solo un observador puede ser árbitro' });
  if (p.interesPropio && p.rol !== 'REPRESENTANTE') ctx.addIssue({ code: 'custom', path: ['interesPropio'], message: 'Solo se indica de quien representa a alguien' });
};
export const CrearParticipante = z.object(participante).superRefine(coherente);
export const CambiarParticipante = z.object({ nombre: texto(80), email: email.nullish(), esArbitro: z.boolean().optional(), interesPropio: z.boolean().optional(), version });

export const CambiarCuotas = z.object({
  version,
  cuotas: z
    .array(z.object({ participanteId: id, num: z.number().int().min(1).max(10_000), den: z.number().int().min(1).max(10_000) }))
    .max(50)
    .refine((cs) => cs.every((c) => c.num <= c.den), 'Una cuota no puede ser mayor que 1')
    .refine((cs) => new Set(cs.map((c) => c.participanteId)).size === cs.length, 'Hay personas repetidas'),
});

/** Personas sin cuota cuyo acuerdo hace falta en una herencia, como el viudo o la viuda. */
export const CambiarNecesarias = z.object({ version, participantes: z.array(id).max(50).refine((xs) => new Set(xs).size === xs.length, 'Hay personas repetidas') });

// Respuestas
/** Versión de su foto, para pedirla sin que valga la anterior. Nula si no tiene. */
const foto = z.string().nullable();
export const Yo = z.object({ id, email: z.string(), nombre: z.string().nullable(), idioma: z.string(), foto, /** Lo dice la configuración del servidor. */ administra: z.boolean(), creaHerencias: z.boolean() });
export const SesionAbierta = z.object({ id, dispositivo: z.string().nullable(), usadaEn: z.string(), estaMisma: z.boolean() });
const persona = z.object({ id, nombre: z.string() });
/** Qué pasa con cada herencia si se elimina la cuenta. */
export const HerenciaDeCuenta = z.object({
  id,
  nombre: z.string(),
  coordino: z.boolean(),
  /** BORRAR: nadie más ha entrado. RELEVO: antes debe coordinarla otra persona. SIGUE: continúa sin ti. */
  alEliminar: z.enum(['BORRAR', 'RELEVO', 'SIGUE']),
  /** A quién se ha ofrecido la coordinación. Solo para quien coordina. */
  ofrecidaA: persona.nullable(),
  /** Quien coordina me la ofrece. */
  meLaOfrecen: z.boolean(),
  candidatos: z.array(persona),
});
export const ResumenProceso = z.object({
  id,
  nombre: z.string(),
  fase: z.enum(FASES),
  plazoFase: z.string().nullable(),
  miRol: z.enum(ROLES),
  /** false mientras el coordinador prepara el borrador: aún no hay nada que ver. */
  abierto: z.boolean(),
  /** Solo lo propio, con la fase abierta. Nulo si no le toca responder. */
  misPreferencias: z.enum(['PENDIENTES', 'ENVIADAS']).nullable(),
  /** Ya hay una propuesta publicada que se puede ver. */
  hayPropuesta: z.boolean(),
  /** Se le ha preguntado algo para preparar la propuesta y no ha respondido. */
  tePreguntan: z.boolean(),
  /** Falta su respuesta a la propuesta, o a un intercambio. */
  faltaTuRespuesta: z.boolean(),
});
/** En la lista, con las primeras fotos de su inventario que puede ver quien pregunta. */
export const ProcesoEnLista = ResumenProceso.extend({ fotos: z.array(id) });
export const Participante = z.object({
  id,
  nombre: z.string(),
  rol: z.enum(ROLES),
  hereda: z.boolean(),
  representaAId: id.nullable(),
  esArbitro: z.boolean(),
  /** Tiene intereses propios: no puede decidir por la persona a la que representa. */
  interesPropio: z.boolean(),
  estadoInvitacion: z.enum(ESTADOS_INVITACION),
  soyYo: z.boolean(),
  foto,
  /** Solo para quien coordina y para la propia persona. */
  email: z.string().nullable(),
  version,
});
export const Herencia = z.object({
  id,
  nombre: z.string(),
  fallecidoNombre: z.string(),
  fechaFallecimiento: z.string().nullable(),
  territorio: z.enum(TERRITORIOS),
  hayTestamento: z.boolean().nullable(),
  regla: z.enum(REGLAS_CIERRE),
  reglaDecide: z.string().nullable(),
  /** Sin cuota, pero su acuerdo es necesario. */
  necesarias: z.array(id),
  cuotas: z.array(z.object({ participanteId: id, num: z.number(), den: z.number() })),
  version,
});
export const PENDIENTES = ['FALTAN_HEREDEROS', 'CUOTAS_NO_SUMAN_UNO', 'HEREDERO_SIN_CUOTA', 'HEREDERO_SIN_CONTACTO', 'SIN_BIENES', 'CONDICIONES_CONTRADICTORIAS'] as const;
export const Pendiente = z.object({ codigo: z.enum(PENDIENTES), herenciaId: id.optional(), participanteId: id.optional(), mensaje: z.string().optional() });
export const DetalleProceso = ResumenProceso.extend({
  version,
  /** Cuánto se guarda desde el cierre. Nulo: siempre. */
  conservarMeses: z.number().nullable(),
  /** Con el reparto cerrado, cuándo se borra. */
  borrarEl: z.string().nullable(),
  herencias: z.array(Herencia),
  participantes: z.array(Participante),
  /** Solo para quien coordina, en borrador. */
  pendientes: z.array(Pendiente),
});
export const ACCIONES = [
  'PROCESO_CREADO', 'PROCESO_CAMBIADO', 'HERENCIA_CREADA', 'HERENCIA_CAMBIADA', 'HERENCIA_ELIMINADA', 'CUOTAS_CAMBIADAS',
  'PARTICIPANTE_CREADO', 'PARTICIPANTE_CAMBIADO', 'PARTICIPANTE_ELIMINADO', 'INVITACION_ENVIADA', 'INVITACION_REVOCADA', 'INVITACION_ACEPTADA',
  'BIEN_CREADO', 'BIEN_CAMBIADO', 'VALOR_CAMBIADO', 'BIEN_ELIMINADO', 'DEUDA_CREADA', 'DEUDA_CAMBIADA', 'DEUDA_ELIMINADA',
  'FOTO_ANADIDA', 'DOCUMENTO_ANADIDO', 'ADJUNTO_ELIMINADO', 'VISIBILIDAD_CAMBIADA', 'CATASTRO_CONSULTADO', 'COMENTARIO_CREADO', 'RECUERDO_CREADO', 'AVISO_CREADO', 'AVISO_RESUELTO', 'COMENTARIO_ELIMINADO',
  'INVENTARIO_CONFIRMADO', 'INVENTARIO_ABIERTO', 'INVENTARIO_REABIERTO', 'INVENTARIO_CONGELADO', 'INVENTARIO_CONGELADO_SIN_CONFIRMAR',
  'ALEGACION_PRESENTADA', 'ALEGACION_ABIERTA', 'ALEGACION_RESPONDIDA', 'ALEGACION_NO_CONFORME', 'ALEGACION_CONFORME', 'ALEGACION_RETIRADA', 'ALEGACION_CONSTANCIA', 'ALEGACION_APLICADA',
  'CONDICION_CREADA', 'CONDICION_CAMBIADA', 'CONDICION_ELIMINADA', 'PREFERENCIAS_ENVIADAS', 'RECORDATORIO_ENVIADO', 'PREFERENCIAS_CERRADAS', 'PREFERENCIAS_CERRADAS_SIN_RESPUESTA', 'DESTINO_DECIDIDO',
  'PROPUESTA_PUBLICADA', 'PROPUESTA_AJUSTADA_PUBLICADA', 'APORTACION_PEDIDA', 'COMPARTIR_PREGUNTADO', 'COMPARTIR_CONFIRMADO', 'COMPARTIR_DESCARTADO',
  'ACUERDO_NECESARIO_CAMBIADO', 'ACEPTACION_ABIERTA', 'ALEGACIONES_REABIERTAS', 'PROPUESTA_ACEPTADA', 'INTERCAMBIO_ACORDADO',
  'ENCUENTRO_CONVOCADO', 'ENCUENTRO_ANULADO', 'ENCUENTRO_TERMINADO', 'PROCESO_PAUSADO', 'PROCESO_RETOMADO', 'PROCESO_SIN_ACUERDO', 'PROCESO_CERRADO', 'CONSERVACION_CAMBIADA',
  'CUENTA_ELIMINADA', 'COORDINACION_OFRECIDA', 'COORDINACION_CAMBIADA',
  'ACUERDO_LANZADO', 'ACUERDO_RESPONDIDO', 'ACUERDO_ALCANZADO', 'ACUERDO_NO_ALCANZADO',
] as const;
export const Evento = z.object({
  id,
  accion: z.enum(ACCIONES),
  creadoEn: z.string(),
  actor: z.string().nullable(),
  /** Persona o herencia afectada, si todavía existe. */
  sobre: z.string().nullable(),
  /** Para enlazarlo, si todavía existe. */
  bienId: id.nullable(),
});

export type CambiarPerfil = z.infer<typeof CambiarPerfil>;
export type SesionAbierta = z.infer<typeof SesionAbierta>;
export type HerenciaDeCuenta = z.infer<typeof HerenciaDeCuenta>;
export type Yo = z.infer<typeof Yo>;
export type ProcesoEnLista = z.infer<typeof ProcesoEnLista>;
export type ResumenProceso = z.infer<typeof ResumenProceso>;
export type DetalleProceso = z.infer<typeof DetalleProceso>;
export type Participante = z.infer<typeof Participante>;
export type Herencia = z.infer<typeof Herencia>;
export type Pendiente = z.infer<typeof Pendiente>;
export type Evento = z.infer<typeof Evento>;
export type CrearProceso = z.infer<typeof CrearProceso>;
export type CrearHerencia = z.infer<typeof CrearHerencia>;
export type CambiarHerencia = z.infer<typeof CambiarHerencia>;
export type CrearParticipante = z.infer<typeof CrearParticipante>;
export type CambiarParticipante = z.infer<typeof CambiarParticipante>;
export type CambiarNecesarias = z.infer<typeof CambiarNecesarias>;
export type CambiarCuotas = z.infer<typeof CambiarCuotas>;
