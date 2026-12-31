import { z } from 'zod';
import { MAX_CENT } from './dinero.js';
import { CATEGORIAS } from './patrimonio.js';

const id = z.uuid();
const importe = z.number().int();

export const BienEnPropuesta = z.object({ id, nombre: z.string(), categoria: z.enum(CATEGORIAS), valorCent: importe, fotoId: id.nullable() });
export const ParteDePersona = z.object({
  participanteId: id,
  nombre: z.string(),
  parteCent: importe,
  valorBienesCent: importe,
  /** Positivo: recibe dinero. Negativo: aporta dinero. */
  importeCent: importe,
  bienes: z.array(BienEnPropuesta.extend({
    /** No descuenta de su parte. */
    aparte: z.boolean(),
    /** Lo dice una condición o ya está decidido: no se puede mover. */
    fijo: z.boolean(),
    compartido: z.object({ num: z.number(), den: z.number(), con: z.array(z.string()) }).nullable(),
  })),
});
/** Bienes que se venden o se donan. El motivo solo está si lo escribió quien coordina. */
const Fuera = BienEnPropuesta.extend({ destino: z.enum(['VENDER', 'DONAR']), motivo: z.string().nullable() });

/** Una versión publicada, tal como la puede ver quien pregunta. */
export const PropuestaPublicada = z.object({
  numero: z.number(),
  publicadaEn: z.string(),
  /** Es la última y el inventario no ha cambiado desde entonces. */
  vigente: z.boolean(),
  ajustada: z.boolean(),
  /** Por qué se ajustó a mano. */
  motivoAjuste: z.string().nullable(),
  optimo: z.boolean(),
  dependeDeVentas: z.boolean(),
  personas: z.array(ParteDePersona),
  fuera: z.array(Fuera),
  avisos: z.array(z.string()),
  /** Solo de la persona por la que responde quien pregunta. Nulo si mira sin heredar. */
  mia: z.object({
    participanteId: id,
    explicacion: z.array(z.string()),
    /** Porcentajes. `minimo` es nulo si revelaría el dato de otra persona. */
    satisfaccion: z.object({ propia: z.number(), minimo: z.number().nullable() }).nullable(),
    porHerencia: z.array(z.object({ nombre: z.string(), parteCent: importe, valorBienesCent: importe })),
  }).nullable(),
  /** Los que sus autores quisieron compartir. */
  motivos: z.array(z.object({ bienId: id, bien: z.string(), persona: z.string(), texto: z.string() })),
  /** Hay bienes o dinero de herencias que quien pregunta no puede ver. */
  hayMasHerencias: z.boolean(),
});
export const MiPropuesta = z.object({
  versiones: z.array(z.object({ numero: z.number(), publicadaEn: z.string() })),
  publicada: PropuestaPublicada.nullable(),
  /** No hay reparto posible y se pide revisar cuánto podría aportar cada persona. */
  aportacion: z.object({ actualCent: importe, parteCent: importe, revisada: z.boolean() }).nullable(),
  /** Bienes que se podrían compartir, a la espera de su respuesta. */
  compartir: z.array(z.object({ id, bien: z.string(), valorCent: importe, num: z.number(), den: z.number(), con: z.array(z.string()), respuesta: z.boolean().nullable() })),
});

const DatosPrivados = z.object({
  /** Porcentaje de lo que podía recibir. */
  satisfaccion: z.number().nullable(),
  aportacionMaxCent: importe,
  superaLimite: z.boolean(),
  prefiereLoDe: z.array(z.string()),
  explicacion: z.array(z.string()),
});
export const Borrador = z.object({
  version: z.number(),
  /** false: ha cambiado algo desde que se calculó. */
  alDia: z.boolean(),
  ajustada: z.boolean(),
  resultado: z.discriminatedUnion('tipo', [
    z.object({
      tipo: z.literal('REPARTO'),
      publicable: z.boolean(),
      /** Por qué no se puede publicar. */
      problemas: z.array(z.string()),
      optimo: z.boolean(),
      dependeDeVentas: z.boolean(),
      dineroCent: importe,
      personas: z.array(ParteDePersona.extend({ privado: DatosPrivados.nullable() })),
      fuera: z.array(Fuera),
      avisos: z.array(z.string()),
      /** Repartir varias herencias como un conjunto mejoraría el resultado. */
      conjunto: z.object({ texto: z.string(), elegido: z.boolean() }).nullable(),
      compartir: z.array(z.object({ bienId: id, bien: z.string(), texto: z.string() })),
    }),
    z.object({
      tipo: z.literal('SIN_SOLUCION'),
      causas: z.array(z.string()),
      /** Importe mínimo que falta entre todas las personas. */
      faltaCent: importe.nullable(),
      salidas: z.array(z.string()),
      /** Bienes que se pueden vender para que haya reparto. Los que van juntos, a la vez. */
      vender: z.array(z.object({ bienes: z.array(z.object({ id, nombre: z.string() })) })),
      /** Se arregla si alguien puede aportar más dinero. */
      porAportaciones: z.boolean(),
      aportacionPedida: z.boolean(),
    }),
  ]),
});
/** Quien coordina prepara aquí la siguiente versión. */
export const Taller = z.object({
  /** false si también hereda: ni ve datos de los demás ni cambia el reparto a mano. */
  puedeAjustar: z.boolean(),
  borrador: Borrador.nullable(),
  /** Falta decidir qué se hace con algo que nadie quiere y no se puede vender. */
  faltanDecisiones: z.boolean(),
  preguntas: z.array(z.object({ bienId: id, bien: z.string(), estado: z.enum(['PENDIENTE', 'CONFIRMADA', 'DESCARTADA']) })),
  versiones: z.array(z.object({ numero: z.number(), publicadaEn: z.string() })),
});

export const VerPropuesta = z.object({ version: z.coerce.number().int().min(1).max(100_000).optional() });
export const Calcular = z.object({ preferirConjunto: z.boolean().default(false) });
export const MoverBien = z.object({ version: z.number().int(), bienId: id, participanteId: id });
export const Publicar = z.object({
  version: z.number().int(),
  /** Obligatorio si se ha ajustado a mano. Lo leen todas las personas. */
  motivo: z.string().trim().min(1).max(1000).nullish(),
});
export const RevisarAportacion = z.object({ aportacionMaxCent: importe.min(0).max(MAX_CENT) });
export const PreguntarCompartir = z.object({ bienId: id });
export const ResponderCompartir = z.object({ acepta: z.boolean() });

export type BienEnPropuesta = z.infer<typeof BienEnPropuesta>;
export type ParteDePersona = z.infer<typeof ParteDePersona>;
export type PropuestaPublicada = z.infer<typeof PropuestaPublicada>;
export type MiPropuesta = z.infer<typeof MiPropuesta>;
export type Borrador = z.infer<typeof Borrador>;
export type Taller = z.infer<typeof Taller>;
export type MoverBien = z.infer<typeof MoverBien>;
export type Publicar = z.infer<typeof Publicar>;
