import { z } from 'zod';
import { CATEGORIAS } from './patrimonio.js';
import { MAX_CENT } from './dinero.js';

export const NIVELES = ['MUCHO', 'GUSTARIA', 'IGUAL', 'NO'] as const;
export type Nivel = (typeof NIVELES)[number];
const PESO: Record<Nivel, number> = { MUCHO: 3, GUSTARIA: 1, IGUAL: 0, NO: 0 };

/** Cuántos bienes se pueden marcar como «Me importa mucho»: un tercio, hacia arriba. */
export const cupoDe = (bienes: number): number => Math.ceil(bienes / 3);

/**
 * 100 puntos según lo marcado, en enteros y por mayor resto. A igual resto gana el identificador menor,
 * para que no dependa del orden en pantalla. Todo a 0 si no hay nada elegido.
 */
export const calcularPuntos = (ids: string[], niveles: Record<string, Nivel | undefined>): Record<string, number> => {
  const pesos = ids.map((id) => ({ id, peso: PESO[niveles[id] ?? 'IGUAL'] }));
  const total = pesos.reduce((s, x) => s + x.peso, 0);
  if (!total) return Object.fromEntries(ids.map((id) => [id, 0]));
  const puntos = pesos.map(({ id, peso }) => ({ id, resto: (peso * 100) % total, n: Math.floor((peso * 100) / total) }));
  const falta = 100 - puntos.reduce((s, x) => s + x.n, 0);
  [...puntos]
    .sort((a, b) => b.resto - a.resto || (a.id < b.id ? -1 : 1))
    .slice(0, falta)
    .forEach((x) => x.n++);
  return Object.fromEntries(puntos.map((x) => [x.id, x.n]));
};

/** Recordatorios que hacen falta para seguir sin alguien, y días entre ellos y tras el último. */
export const RECORDATORIOS = 2;
export const DIAS_ENTRE_RECORDATORIOS = 3;

const id = z.uuid();
const Eleccion = z.object({
  bienId: id,
  nivel: z.enum(NIVELES),
  /** Aceptaría compartirlo con otras personas. Tan privado como el resto. */
  compartiria: z.boolean().default(false),
  motivo: z.string().trim().max(1000).nullish(),
  /** false: solo lo lee quien coordina, si puede ver las preferencias. */
  motivoCompartido: z.boolean().default(false),
});
export const GuardarPreferencias = z
  .object({
    /** Nulo la primera vez. */
    version: z.number().int().nonnegative().nullable(),
    /** false: solo guarda el borrador. */
    enviar: z.boolean(),
    aportacionMaxCent: z.number().int().min(0).max(MAX_CENT),
    /** Un bien que no está aquí cuenta como «Sin preferencia». */
    bienes: z.array(Eleccion).max(1000),
  })
  .superRefine((d, ctx) => {
    if (new Set(d.bienes.map((b) => b.bienId)).size !== d.bienes.length) ctx.addIssue({ code: 'custom', path: ['bienes'], message: 'Hay bienes repetidos' });
    if (d.bienes.some((b) => b.compartiria && b.nivel !== 'MUCHO' && b.nivel !== 'GUSTARIA'))
      ctx.addIssue({ code: 'custom', path: ['bienes'], message: 'Solo se puede compartir un bien que se quiere' });
  });

export const MisPreferencias = z.object({
  /** La fase está abierta y se pueden cambiar. */
  abierta: z.boolean(),
  /** Si se responde por otra persona. */
  enNombreDe: z.string().nullable(),
  /** Los que puede recibir: sin el dinero, lo ya asignado por el testamento ni lo que se vende o se dona. */
  bienes: z.array(z.object({ id, nombre: z.string(), categoria: z.enum(CATEGORIAS), valorCent: z.number(), fotoId: id.nullable() })),
  parteCent: z.number(),
  cupo: z.number(),
  aportacionMaxCent: z.number(),
  elecciones: z.array(z.object({ bienId: id, nivel: z.enum(NIVELES), puntos: z.number(), compartiria: z.boolean(), motivo: z.string().nullable(), motivoCompartido: z.boolean() })),
  version: z.number().nullable(),
  enviadoEn: z.string().nullable(),
  /** Vienen de antes de que se reabriera el inventario: hay que revisarlas y volver a enviarlas. */
  recuperadas: z.boolean(),
  /** Si quien coordina podrá leerlas al cerrarse la fase. */
  lasVeraQuienCoordina: z.boolean(),
});
/** Lo único que ven los demás. */
export const SeguimientoPreferencias = z.object({
  personas: z.array(z.object({
    participanteId: id,
    enviado: z.boolean(),
    /** Solo para quien coordina. */
    recordatorios: z.number().nullable(),
    ultimoRecordatorio: z.string().nullable(),
    sePuedeRecordar: z.boolean(),
  })),
  /** Solo para quien coordina, con la fase abierta. */
  puedeCerrar: z.boolean(),
  /** Hay alegaciones sin resolver. */
  alegacionesPendientes: z.boolean(),
});
export const Recordar = z.object({ participanteId: id.nullish() });

/** Todas las respuestas. Solo con la fase cerrada, y solo para quien coordina sin heredar. */
export const PreferenciasRecibidas = z.object({
  personas: z.array(z.object({
    participanteId: id,
    enviado: z.boolean(),
    aportacionMaxCent: z.number(),
    elecciones: z.array(z.object({ bienId: id, bien: z.string(), nivel: z.enum(NIVELES), puntos: z.number(), compartiria: z.boolean(), motivo: z.string().nullable(), motivoCompartido: z.boolean() })),
  })),
});
export const DESTINOS_SIN_INTERES = ['VENDER', 'DONAR', 'ASIGNAR'] as const;
/** Bienes que nadie quiere. Los que van juntos se deciden a la vez. */
export const SinInteres = z.object({
  bienes: z.array(z.object({
    bienes: z.array(z.object({ id, nombre: z.string() })),
    sePuedeVender: z.boolean(),
    /** A quién se puede asignar igualmente. */
    candidatos: z.array(id),
    /** Sin decisión, se propone para la venta. Si no se puede vender, hay que decidir. */
    decision: z.object({ destino: z.enum(DESTINOS_SIN_INTERES), participanteId: id.nullable(), motivo: z.string() }).nullable(),
  })),
});
export const DecidirSinInteres = z
  .object({ destino: z.enum(DESTINOS_SIN_INTERES), participanteId: id.nullish(), motivo: z.string().trim().min(1).max(500) })
  .refine((d) => (d.destino === 'ASIGNAR') === !!d.participanteId, { path: ['participanteId'], message: 'Indica a quién se asigna' });

export type GuardarPreferencias = z.infer<typeof GuardarPreferencias>;
export type MisPreferencias = z.infer<typeof MisPreferencias>;
export type SeguimientoPreferencias = z.infer<typeof SeguimientoPreferencias>;
export type PreferenciasRecibidas = z.infer<typeof PreferenciasRecibidas>;
export type SinInteres = z.infer<typeof SinInteres>;
export type DecidirSinInteres = z.infer<typeof DecidirSinInteres>;
