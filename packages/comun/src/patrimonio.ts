import { z } from 'zod';
import { MAX_CENT } from './dinero.js';
import { sumanUno } from './fracciones.js';

export const CATEGORIAS = ['INMUEBLE', 'VEHICULO', 'DINERO', 'INVERSION', 'JOYA', 'MUEBLE', 'ARTE', 'RECUERDO', 'OTRO'] as const;
export const DESTINOS = ['REPARTIR', 'VENDER', 'DONAR'] as const;
export const ORIGENES_VALOR = ['TASACION', 'VALOR_REFERENCIA', 'ESTIMACION_ACORDADA', 'ESTIMACION_COORDINADOR'] as const;
export const TIPOS_COMENTARIO = ['COMENTARIO', 'RECUERDO'] as const;
export const TIPOS_ADJUNTO = ['FOTO', 'DOCUMENTO'] as const;
export type Categoria = (typeof CATEGORIAS)[number];

const texto = (max: number) => z.string().trim().min(1).max(max);
const id = z.uuid();
const version = z.number().int().nonnegative();
const importe = z.number().int().min(0).max(MAX_CENT);
const fecha = z.iso.date().refine((f) => f <= new Date(Date.now() + 86_400_000).toISOString().slice(0, 10), 'La fecha no puede ser futura');
const lat = z.number().min(-90).max(90);
const lon = z.number().min(-180).max(180);
const referencia = z.string().trim().toUpperCase().regex(/^[0-9A-ZÑ]{14}([0-9A-ZÑ]{6})?$/, 'La referencia catastral tiene 14 o 20 caracteres');

export const ParteDeHerencia = z.object({ herenciaId: id, num: z.number().int().min(1).max(10_000), den: z.number().int().min(1).max(10_000) });

const bien = {
  categoria: z.enum(CATEGORIAS),
  nombre: texto(120),
  descripcion: texto(2000).nullish(),
  valorCent: importe.nullish(),
  /** Hipoteca u otra deuda ligada al bien. Se resta de su valor. */
  cargaCent: importe.default(0),
  /** Lo que resta valor y va siempre con el bien: un usufructo de otra persona o una servidumbre. */
  gravamenCent: importe.default(0),
  origenValor: z.enum(ORIGENES_VALOR).nullish(),
  fechaValor: fecha.nullish(),
  destino: z.enum(DESTINOS).default('REPARTIR'),
  refCatastral: referencia.nullish(),
  direccion: texto(250).nullish(),
  lat: lat.nullish(),
  lon: lon.nullish(),
  /** Qué parte del bien viene de cada herencia. */
  herencias: z.array(ParteDeHerencia).min(1).max(20),
};
const objetoBien = z.object(bien);
const coherente = (b: z.infer<typeof objetoBien>, ctx: z.RefinementCtx) => {
  const falla = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
  if (b.valorCent != null && b.cargaCent + b.gravamenCent > b.valorCent) falla('cargaCent', 'Lo que se resta no puede superar el valor del bien');
  if (b.valorCent != null && (!b.origenValor || !b.fechaValor)) falla('origenValor', 'Indica de dónde sale el valor y su fecha');
  if (!sumanUno(b.herencias)) falla('herencias', 'Las partes de cada herencia deben sumar 1');
  if (new Set(b.herencias.map((h) => h.herenciaId)).size !== b.herencias.length) falla('herencias', 'Hay herencias repetidas');
  if (b.categoria === 'DINERO' && (b.herencias.length > 1 || b.destino !== 'REPARTIR' || b.cargaCent || b.gravamenCent)) falla('categoria', 'El dinero pertenece a una sola herencia y no tiene cargas');
  if ((b.lat == null) !== (b.lon == null)) falla('lat', 'Faltan coordenadas');
};
export const CrearBien = objetoBien.superRefine(coherente);
/** Se envía el bien completo: así no hay combinaciones a medias. */
export const CambiarBien = z.object({ ...bien, version }).superRefine(coherente);
export const ImportarBienes = z.object({ bienes: z.array(CrearBien).min(1).max(300) });

export const CrearDeuda = z.object({ herenciaId: id, concepto: texto(120), importeCent: importe.min(1) });
export const CambiarDeuda = z.object({ concepto: texto(120), importeCent: importe.min(1), version });

export const CrearComentario = z.object({ tipo: z.enum(TIPOS_COMENTARIO), texto: texto(1000) });
/** Llega como formulario, por eso son textos. */
export const SubirAdjunto = z.object({ tipo: z.enum(TIPOS_ADJUNTO), paraTodos: z.enum(['true', 'false']).default('true') });

export const CambiarAdjunto = z.object({ paraTodos: z.boolean() });

export const CambiarFase = z.object({
  a: z.enum(['INVENTARIO', 'PREFERENCIAS', 'PROPUESTA', 'RECLAMACIONES', 'ACEPTACION', 'PAUSADO', 'SIN_ACUERDO']),
  plazoDias: z.number().int().min(1).max(180).default(14),
  /** Obligatorio para seguir sin la confirmación de alguien, para pausar y para terminar sin acuerdo. */
  motivo: texto(500).nullish(),
});

export const BuscarDireccion = z.object({
  provincia: texto(60),
  municipio: texto(80),
  via: z.union([texto(120), z.object({ tipo: z.string().max(5), nombre: texto(120) })]),
  numero: z.string().trim().regex(/^\d{1,4}$/, 'Escribe el número solo con cifras'),
  planta: z.string().trim().max(10).optional(),
  puerta: z.string().trim().max(10).optional(),
});
export const BuscarReferencia = z.object({ referencia: texto(40) });
export const BuscarPunto = z.object({ lat, lon });

// Respuestas
export const Adjunto = z.object({
  id,
  tipo: z.enum(TIPOS_ADJUNTO),
  nombre: z.string(),
  mime: z.string(),
  bytes: z.number(),
  paraTodos: z.boolean(),
  creadoEn: z.string(),
});
export const DocumentoDeHerencia = Adjunto.extend({ herenciaId: id });
export const Comentario = z.object({
  id,
  bienId: id,
  tipo: z.enum(TIPOS_COMENTARIO),
  texto: z.string(),
  autor: z.string(),
  esMio: z.boolean(),
  creadoEn: z.string(),
});
export const FALTAS = ['VALOR', 'FOTO', 'DOCUMENTO', 'IDENTIFICAR'] as const;
const contorno = z.object({ type: z.literal('MultiPolygon'), coordinates: z.array(z.array(z.array(z.tuple([z.number(), z.number()])))) });
export const DatosCatastro = z.object({
  direccion: z.string(),
  uso: z.string().nullable(),
  superficieM2: z.number().nullable(),
  parcelaM2: z.number().nullable(),
  anio: z.number().nullable(),
  contorno: contorno.nullable(),
  enlace: z.string().nullable(),
  consultadoEn: z.string(),
});
export const Bien = z.object({
  id,
  categoria: z.enum(CATEGORIAS),
  nombre: z.string(),
  descripcion: z.string().nullable(),
  valorCent: z.number().nullable(),
  cargaCent: z.number(),
  gravamenCent: z.number(),
  origenValor: z.enum(ORIGENES_VALOR).nullable(),
  fechaValor: z.string().nullable(),
  destino: z.enum(DESTINOS),
  refCatastral: z.string().nullable(),
  direccion: z.string().nullable(),
  lat: z.number().nullable(),
  lon: z.number().nullable(),
  /** Solo las herencias que puede ver quien pregunta. */
  herencias: z.array(ParteDeHerencia),
  /** Valor sin cargas, contando solo esas herencias. */
  netoCent: z.number().nullable(),
  adjuntos: z.array(Adjunto),
  catastro: DatosCatastro.nullable(),
  faltas: z.array(z.enum(FALTAS)),
  version,
});
export const Deuda = z.object({ id, herenciaId: id, concepto: z.string(), importeCent: z.number(), version });
export const PENDIENTES_INVENTARIO = ['SIN_BIENES', 'BIEN_SIN_VALOR', 'ALEGACION_PENDIENTE', 'SIN_CONFIRMAR', 'CONDICIONES_CONTRADICTORIAS', 'TERRITORIO_SIN_REPARTO', 'USUFRUCTO_SIN_VALOR', 'REPRESENTANTE_CON_INTERES'] as const;
export const Inventario = z.object({
  fase: z.string(),
  bienes: z.array(Bien),
  deudas: z.array(Deuda),
  /** Los de cada herencia entera. Los de un bien van con él. */
  documentos: z.array(DocumentoDeHerencia),
  comentarios: z.array(Comentario),
  /** Lo que hay en las herencias que ve quien pregunta: bienes y dinero menos cargas y deudas. */
  totalCent: z.number(),
  /** Cuánto del total falta por saber: bienes sin valor. */
  sinValor: z.number(),
  /** Su parte del total, si hereda. */
  parteCent: z.number().nullable(),
  /** Si tiene que confirmar que lo ha visto. */
  debeConfirmar: z.boolean(),
  confirmado: z.boolean(),
  /** Última versión congelada. */
  versionCongelada: z.number().nullable(),
  /** Solo para quien coordina. */
  pendientes: z.array(z.object({ codigo: z.enum(PENDIENTES_INVENTARIO), bienId: id.optional(), participanteId: id.optional(), alegacionId: id.optional(), herenciaId: id.optional(), mensaje: z.string().optional() })),
});

const Resumen = z.object({
  referencia: z.string(),
  direccion: z.string(),
  planta: z.string().nullable(),
  puerta: z.string().nullable(),
  uso: z.string().nullable(),
  superficieM2: z.number().nullable(),
  anio: z.number().nullable(),
});
/** Resultado de cualquier búsqueda en el Catastro. */
export const ResultadoCatastro = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('INMUEBLES'), inmuebles: z.array(Resumen), coincideDetalle: z.boolean() }),
  z.object({ tipo: z.literal('ELEGIR_VIA'), vias: z.array(z.object({ tipo: z.string(), nombre: z.string() })) }),
  z.object({ tipo: z.literal('OTRO_NUMERO'), numeros: z.array(z.string()) }),
  z.object({ tipo: z.literal('PARCELAS'), parcelas: z.array(z.object({ referencia: z.string(), direccion: z.string(), distanciaM: z.number() })) }),
]);
export const RespuestaCatastro = z.object({ resultado: ResultadoCatastro });
export const AvisosCatastro = z.object({ avisos: z.array(z.string()) });

export type Bien = z.infer<typeof Bien>;
export type Deuda = z.infer<typeof Deuda>;
export type Adjunto = z.infer<typeof Adjunto>;
export type DocumentoDeHerencia = z.infer<typeof DocumentoDeHerencia>;
export type Comentario = z.infer<typeof Comentario>;
export type Inventario = z.infer<typeof Inventario>;
export type DatosCatastro = z.infer<typeof DatosCatastro>;
export type ResultadoCatastro = z.infer<typeof ResultadoCatastro>;
export type InmuebleCatastro = z.infer<typeof Resumen>;
export type CrearBien = z.infer<typeof CrearBien>;
export type CambiarBien = z.infer<typeof CambiarBien>;
export type CrearDeuda = z.infer<typeof CrearDeuda>;
export type CambiarDeuda = z.infer<typeof CambiarDeuda>;
export type CrearComentario = z.infer<typeof CrearComentario>;
export type CambiarFase = z.infer<typeof CambiarFase>;
export type BuscarDireccion = z.infer<typeof BuscarDireccion>;
