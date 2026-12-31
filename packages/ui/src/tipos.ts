/**
 * Lo que necesita ver cada pantalla. No son las entidades de la base de datos:
 * quien integre las pantallas convierte la respuesta de la API a estos tipos.
 * Los importes son céntimos enteros y las fechas, ISO 8601.
 */
export type Centimos = number;

export type Fase = 'inventario' | 'preferencias' | 'propuesta' | 'reclamaciones' | 'aceptacion';

export interface Proceso {
  nombre: string;
  coordina: string;
  /** Conflicto de interés: se muestra a todos. */
  coordinaYHereda: boolean;
  /** Último día de la fase. */
  hasta?: string;
}

export type Categoria = 'inmueble' | 'vehiculo' | 'dinero' | 'inversion' | 'joya' | 'mueble' | 'arte' | 'recuerdo' | 'otro';
export type OrigenValor = 'tasacion' | 'valor_referencia' | 'estimacion_acordada' | 'estimacion_coordinador';

export interface Foto {
  url: string;
  alt: string;
}

/** Lo mínimo para dibujar un bien en cualquier pantalla. */
export interface BienBreve {
  id: string;
  nombre: string;
  categoria: Categoria;
  /** Valor neto, sin las cargas del bien. */
  valorCent: Centimos;
  foto?: Foto;
}

export interface Bien extends BienBreve {
  descripcion?: string;
  origenValor: OrigenValor;
  fechaValor: string;
  /** Solo con varias herencias. */
  herencia?: string;
  datos?: { etiqueta: string; valor: string }[];
  fuenteDatos?: string;
  condiciones?: { texto: string; clausula: string; introducidaPor: string }[];
  recuerdos: { id: string; autor: string; texto: string }[];
  comentarios?: { id: string; autor: string; texto: string }[];
  /** Avisos sobre este bien, con su respuesta si ya la tienen. */
  avisos?: AvisoEnviado[];
  /** Todavía no se conoce su valor: `valorCent` es 0. */
  sinValor?: boolean;
  /** Además de `foto`. */
  masFotos?: Foto[];
}

export interface AvisoEnviado {
  id: string;
  autor: string;
  texto: string;
  respuesta?: string;
}

export type TipoAviso = 'bien_que_falta' | 'valor_cuestionado' | 'condicion_cuestionada';
export interface Aviso {
  tipo: TipoAviso;
  /** Sin él, el aviso es sobre todo el inventario. */
  bienId?: string;
  texto: string;
}

export type Nivel = 'mucho' | 'gustaria' | 'igual' | 'no';

export interface Preferencias {
  /** Un bien sin marcar cuenta como «Sin preferencia». */
  niveles: Record<string, Nivel>;
  motivos: Record<string, { texto: string; compartido: boolean }>;
  aportacionMaxCent: Centimos;
  /** Bienes que aceptaría compartir. Tan privado como los puntos. Solo entre los marcados «mucho» o «gustaría». */
  compartiria?: string[];
}

export interface BienRecibido extends BienBreve {
  /** Legado aparte: no descuenta de la parte. */
  aparte?: boolean;
  /** Solo si se comparte: su fracción y el nombre de las demás personas. `valorCent` sigue siendo el valor del bien entero. */
  compartido?: { num: number; den: number; con: string[] };
}

export interface ParteDe {
  id: string;
  nombre: string;
  parteCent: Centimos;
  valorBienesCent: Centimos;
  /** Positivo: recibe dinero. Negativo: aporta dinero. */
  importeCent: Centimos;
  bienes: BienRecibido[];
}

/** No contiene puntos, límites ni preferencias de otras personas. */
export interface Propuesta {
  version: number;
  publicadaEn: string;
  personas: ParteDe[];
  /** Persona que está mirando la pantalla. Sin ella, quien mira no hereda. */
  yo?: string;
  explicacion: string[];
  /** Porcentajes sobre los puntos alcanzables. `minimoGrupo` se omite con dos personas: revelaría el dato de la otra. */
  satisfaccion?: { propia: number; minimoGrupo?: number };
  /** Solo con varias herencias, y solo las de quien mira. */
  porHerencia?: { nombre: string; parteCent: Centimos; valorBienesCent: Centimos }[];
  ajustadaManualmente?: boolean;
  /** Por qué se ajustó. */
  motivoAjuste?: string;
  /** Bienes que se venden o se donan. */
  fuera?: (BienBreve & { destino: 'vender' | 'donar'; motivo?: string })[];
  /** Solo los que sus autores quisieron compartir. */
  motivos?: { bien: string; persona: string; texto: string }[];
  optimo: boolean;
  dependeDeVentas?: boolean;
  /** Lo que conviene saber antes de responder, para todos. Nunca los avisos dirigidos solo a quien coordina. */
  avisos?: string[];
}

/**
 * Cuándo se cierra el reparto. Se elige al configurar cada proceso.
 * El acuerdo de todos trae sus textos; cualquier otra regla llega con los suyos, ya revisados.
 */
export type ReglaCierre =
  | { tipo: 'unanimidad' }
  | {
      tipo: 'otra';
      nombre: string;
      /** Quién decide y qué valor tiene la respuesta de cada persona. */
      explicacion: string;
      /** Qué pasa después de alegar. */
      trasAlegar: string;
    };

export interface Alegacion {
  motivo: string;
  /** Sin él, la alegación es sobre todo el reparto. */
  bienId?: string;
}

export type ResultadoAlegacion = 'aceptada' | 'en_parte' | 'no_aceptada';

/** Una respuesta sobre una versión concreta. Alegar exige motivo y siempre recibe contestación. */
export type Respuesta =
  | { decision: 'acepta'; fecha: string }
  | { decision: 'alega'; fecha: string; alegacion: Alegacion; contestacion?: { resultado: ResultadoAlegacion; texto: string; fecha: string } };
