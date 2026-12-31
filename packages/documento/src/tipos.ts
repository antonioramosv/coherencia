import { CATEGORIAS, ORIGENES_VALOR } from '@coherencia/comun';
import { z } from 'zod';

/*
 * Todos los objetos son estrictos: un campo de más es un error. Así nadie puede pasar por descuido
 * puntos, preferencias, aportaciones máximas o motivos, que el documento no debe llevar nunca.
 */
const id = z.string().min(1);
const texto = z.string().trim().min(1);
const cent = z.number().int().refine(Number.isSafeInteger);
const importe = cent.min(0);
const dia = z.iso.date();
const fraccion = { num: z.number().int().min(1), den: z.number().int().min(1) };
/** Parte de un bien: 1/1 salvo en copropiedad. */
const parte = z.strictObject(fraccion).default({ num: 1, den: 1 });

/** Punto 22 de las respuestas legales. La mayoría pactada (7), solo con un contador-partidor que la confirma. */
export const REGLAS = ['ACUERDO_DE_TODOS', 'TESTADOR', 'CONTADOR_PARTIDOR', 'CONTADOR_PARTIDOR_DATIVO', 'MAYORIA_GALICIA', 'TERCERO', 'MAYORIA_PACTADA', 'DIVISION_JUDICIAL'] as const;
export const HITOS = ['INVITACION', 'INVENTARIO_ABIERTO', 'INVENTARIO_CONFIRMADO', 'PREFERENCIAS_CERRADAS', 'PROPUESTA_PUBLICADA', 'ALEGACIONES_RESPONDIDAS', 'CIERRE'] as const;

export const HerenciaDoc = z.strictObject({
  id,
  nombre: texto,
  fallecido: texto,
  fechaFallecimiento: dia.optional(),
  derecho: z.enum(['COMUN', 'GALICIA', 'OTRO', 'NO_SE_SABE', 'EXTRANJERO']),
  /** Nulo si no se sabe. */
  hayTestamento: z.boolean().nullable(),
  cuotas: z.array(z.strictObject({ personaId: id, ...fraccion })).min(1),
  deudas: z.array(z.strictObject({ concepto: texto, importeCent: importe })),
  donaciones: z.array(z.strictObject({ personaId: id, importeCent: importe })).default([]),
  /** Con varias herencias, cada una puede tener la suya. `decide` es quien reparte si no lo hacen los herederos. */
  regla: z.strictObject({ tipo: z.enum(REGLAS), decide: texto.optional() }),
});

export const PersonaDoc = z.strictObject({
  id,
  nombre: texto,
  /** Herencias en las que hace falta su acuerdo aunque no tenga cuota: viudo, legitimarios. */
  acuerdoSinCuota: z.array(id).default([]),
  representante: z.strictObject({ nombre: texto, calidad: z.enum(['REPRESENTANTE', 'DEFENSOR_JUDICIAL']) }).optional(),
  aprobacionJudicial: z.enum(['PENDIENTE', 'OBTENIDA']).optional(),
});

export const BienDoc = z.strictObject({
  id,
  categoria: z.enum(CATEGORIAS),
  nombre: texto,
  descripcion: texto.optional(),
  direccion: texto.optional(),
  refCatastral: z.string().regex(/^[0-9A-ZÑ]{14}([0-9A-ZÑ]{6})?$/).optional(),
  /** Datos transformados del Catastro. La foto y el plano se enlazan, no se copian. */
  catastro: z.strictObject({ uso: texto.optional(), superficieM2: z.number().optional(), anio: z.number().int().optional(), parcelaM2: z.number().optional(), consultadoEn: dia }).optional(),
  valorCent: importe,
  /** Deuda vinculada, por ejemplo una hipoteca. */
  cargaCent: importe.default(0),
  /** Lo que resta valor y va siempre con el bien, por ejemplo un usufructo ajeno. */
  gravamenCent: importe.default(0),
  origenValor: z.enum(ORIGENES_VALOR),
  fechaValor: dia,
  destino: z.enum(['REPARTIR', 'VENDER', 'DONAR', 'COPROPIEDAD']),
  herencias: z.array(z.strictObject({ herenciaId: id, ...fraccion })).min(1),
  /** JPEG o PNG hecho por la familia. */
  foto: z.custom<Uint8Array>((x) => x instanceof Uint8Array).optional(),
});

const base = {
  proceso: texto,
  generadoEl: z.iso.datetime(),
  coordina: z.strictObject({ nombre: texto, hereda: z.boolean() }),
  herencias: z.array(HerenciaDoc).min(1),
  personas: z.array(PersonaDoc).min(2),
  inventario: z.strictObject({ version: z.number().int().min(1), fecha: dia }),
  bienes: z.array(BienDoc).min(1),
  fechas: z.array(z.strictObject({ hito: z.enum(HITOS), fecha: dia })),
};

export const Acuerdo = z.strictObject({
  ...base,
  propuesta: z.strictObject({ version: z.number().int().min(1), ajustadaManualmente: z.boolean() }),
  asignaciones: z.array(z.strictObject({
    bienId: id,
    personaId: id,
    parte,
    /** Legado que va además de su parte. */
    aparte: z.boolean().default(false),
    /** Solo si va aparte: el testamento dice que la deuda del bien la paga quien lo recibe. Si no, la paga la herencia. */
    pagaCarga: z.boolean().default(false),
    /** Cláusula del testamento que lo dispone. La ven todos los participantes. */
    clausula: texto.optional(),
  })),
  /** Tal como lo calcula el motor en `saldos[].porHerencia`. */
  saldos: z.array(z.strictObject({
    personaId: id,
    porHerencia: z.array(z.strictObject({ herenciaId: id, parteCent: cent, valorBienesCent: cent, importeCent: cent })),
  })),
  respuestas: z.array(z.strictObject({ personaId: id, propuestaVersion: z.number().int(), decision: z.enum(['ACEPTA', 'ALEGA']), fecha: dia })),
});

const conformes = z.array(z.strictObject({ personaId: id, fecha: dia }));
/** Los textos salen de plantillas: no hay campo libre por el que se cuele un motivo. */
export const Punto = z.discriminatedUnion('tipo', [
  z.strictObject({ tipo: z.literal('INVENTARIO'), conformes }),
  z.strictObject({ tipo: z.literal('VALOR'), bienId: id, conformes }),
  /** `para` solo se imprime si el punto está acordado: pendiente, sería revelar una propuesta. */
  z.strictObject({ tipo: z.literal('DESTINO'), bienId: id, para: z.array(z.strictObject({ personaId: id, parte })).min(1).optional(), conformes }),
  z.strictObject({ tipo: z.literal('COMPENSACIONES'), conformes }),
]);

export const SinAcuerdo = z.strictObject({ ...base, puntos: z.array(Punto).min(1) });

/** Lo que se entrega; los valores por defecto se pueden omitir. */
export type DatosAcuerdo = z.input<typeof Acuerdo>;
export type DatosSinAcuerdo = z.input<typeof SinAcuerdo>;
export type Acuerdo = z.infer<typeof Acuerdo>;
export type SinAcuerdo = z.infer<typeof SinAcuerdo>;
export type Base = Omit<SinAcuerdo, 'puntos'>;
export type HerenciaDoc = z.infer<typeof HerenciaDoc>;
export type PersonaDoc = z.infer<typeof PersonaDoc>;
export type BienDoc = z.infer<typeof BienDoc>;
export type Punto = z.infer<typeof Punto>;
