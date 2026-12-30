/** Punto en grados WGS84. */
export interface Punto {
  lat: number;
  lon: number;
}

/** Datos públicos comunes a la ficha completa y a los listados. */
export interface InmuebleResumen {
  /** Referencia catastral de 20 caracteres. */
  referencia: string;
  /** Primeros 14 caracteres: identifican la parcela. */
  referenciaParcela: string;
  /** Dirección en una línea, tal y como la escribe el Catastro o compuesta con sus partes. */
  direccion: string;
  provincia: string;
  municipio: string;
  codigoPostal: string | null;
  bloque: string | null;
  escalera: string | null;
  planta: string | null;
  puerta: string | null;
  uso: string | null;
  /** Incluye la parte de elementos comunes. En rústica suele ser null. */
  superficieConstruidaM2: number | null;
  anioConstruccion: number | null;
}

export interface Construccion {
  uso: string;
  tipo: string | null;
  planta: string | null;
  puerta: string | null;
  superficieM2: number | null;
}

export interface Cultivo {
  descripcion: string;
  superficieM2: number | null;
}

export interface Inmueble extends InmuebleResumen {
  clase: 'urbano' | 'rustico' | 'otro';
  /** Porcentaje del inmueble en el edificio, como texto decimal exacto: "0.890000". */
  participacion: string | null;
  parcela: { descripcion: string | null; superficieM2: number | null };
  construcciones: Construccion[];
  cultivos: Cultivo[];
  /** Mapa de la parcela en la web del Catastro. */
  enlaceCatastro: string | null;
  origen: 'Dirección General del Catastro';
  /** Fecha y hora de la consulta, en ISO 8601. */
  consultadoEn: string;
}

export interface Municipio {
  nombre: string;
}

export interface Via {
  /** Sigla del Catastro: CL, AV, PZ... */
  tipo: string;
  nombre: string;
}

export interface Direccion {
  provincia: string;
  municipio: string;
  /** Texto libre ("Avenida de América") o una vía devuelta por `buscarVias`. */
  via: string | Via;
  numero: string | number;
  bloque?: string;
  escalera?: string;
  planta?: string;
  puerta?: string;
}

export interface ParcelaCercana {
  referenciaParcela: string;
  direccion: string;
  distanciaM: number;
}

export type ResultadoReferencia =
  | { tipo: 'inmueble'; inmueble: Inmueble }
  /** La parcela tiene varios inmuebles: la persona elige cuál es. */
  | { tipo: 'varios'; inmuebles: InmuebleResumen[] };

export type ResultadoDireccion =
  | { tipo: 'inmueble'; inmueble: Inmueble }
  /** `coincideDetalle` es false si ningún inmueble tiene la planta o puerta pedidas y se devuelven todos. */
  | { tipo: 'varios'; inmuebles: InmuebleResumen[]; coincideDetalle: boolean }
  | { tipo: 'elegir_via'; vias: Via[] }
  | { tipo: 'numero_inexistente'; cercanos: { numero: string; referenciaParcela: string }[] };

/** Polígonos en [longitud, latitud], como en GeoJSON. */
export interface Contorno {
  type: 'MultiPolygon';
  coordinates: [number, number][][][];
}

export interface Localizacion {
  referenciaParcela: string;
  centro: Punto;
  contorno: Contorno | null;
}

export interface Plano {
  png: Uint8Array;
  /** El mismo plano con la parcela resaltada. Listo para la web o el PDF. */
  svg: string;
  ancho: number;
  alto: number;
}

/** Todo lo público de una referencia. Lo accesorio que falle queda en null y se explica en `avisos`. */
export interface Ficha {
  resultado: ResultadoReferencia;
  localizacion: Localizacion | null;
  plano: Plano | null;
  /** JPEG sin metadatos. */
  fotoFachada: Uint8Array | null;
  avisos: string[];
}
