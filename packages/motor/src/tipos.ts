/** Todos los importes son céntimos enteros. */
export type Centimos = number;

export interface Fraccion {
  num: number;
  den: number;
}

export interface Cuota extends Fraccion {
  personaId: string;
}

export interface Herencia {
  id: string;
  nombre: string;
  dineroCent: Centimos;
  /** Deudas generales, sin las cargas vinculadas a un bien. */
  deudasCent: Centimos;
  /** Deben sumar exactamente 1. */
  cuotas: Cuota[];
  /** Donaciones en vida que cuentan: se suman al caudal y se descuentan de la parte de quien las recibió. */
  donacionesEnVida?: { personaId: string; importeCent: Centimos }[];
}

export interface Persona {
  id: string;
  nombre: string;
  /** Aportación máxima, única para todo el proceso. */
  aportacionMaxCent: Centimos;
  /** Puntos por bien. Suman 100, o 0 si la persona no respondió o le da igual todo. */
  puntos: Record<string, number>;
  noQuiere?: string[];
}

export type Destino = 'repartir' | 'vender' | 'donar' | 'copropiedad';

export interface Bien {
  id: string;
  nombre: string;
  valorCent: Centimos;
  /** Carga vinculada, por ejemplo una hipoteca o el valor de un usufructo ajeno. */
  cargaCent?: Centimos;
  /** Herencia a la que pertenece, o varias por fracciones que suman 1. */
  herencias: (Fraccion & { herenciaId: string })[];
  destino: Destino;
  /** Solo con destino «copropiedad». Porcentajes enteros que suman 100. */
  copropiedad?: { personaId: string; porcentaje: number }[];
  /** Condición de origen: el bien no se puede vender. */
  noVender?: boolean;
}

export interface Obligatoria {
  bienId: string;
  personaId: string;
  motivo: string;
  /** true: va además de la cuota (legado aparte). false u omitido: descuenta de la parte. */
  aparte?: boolean;
}

export interface Exclusion {
  bienId: string;
  personaId: string;
  motivo: string;
}

export interface Entrada {
  herencias: Herencia[];
  personas: Persona[];
  bienes: Bien[];
  obligatorias?: Obligatoria[];
  exclusiones?: Exclusion[];
  /** Bienes que deben ir a la misma persona. */
  grupos?: string[][];
  /** Permite que el dinero de una herencia cubra las deudas de otra. */
  dineroConjunto?: boolean;
}

export interface Asignacion {
  bienId: string;
  personaId: string;
  porcentaje: number;
  obligatoria: boolean;
  aparte: boolean;
}

export interface Saldo {
  personaId: string;
  /** Lo que le corresponde en total, sin contar legados aparte. */
  parteCent: Centimos;
  /** Valor de los bienes que recibe a cuenta de su parte. */
  valorBienesCent: Centimos;
  /** Positivo: recibe dinero. Negativo: aporta dinero. */
  importeCent: Centimos;
  /** Diferencia en cada herencia. Suman `importeCent`. */
  porHerencia: { herenciaId: string; parteCent: Centimos; valorBienesCent: Centimos; importeCent: Centimos }[];
  /** Puntos de los bienes que recibe. */
  satisfaccion: number;
  /** Puntos que dio a bienes que podían ser para ella. Sirve de referencia: 60 de 80. */
  puntosAlcanzables: number;
  /**
   * Personas cuyos bienes preferiría, según sus propios puntos, y que podría haber recibido.
   * Revela preferencias: solo para el coordinador, con la fase cerrada.
   */
  prefiereLoDe: string[];
  explicacion: string[];
}

export interface ResultadoReparto {
  tipo: 'reparto';
  versionMotor: string;
  /** false si no se pudo demostrar que es el mejor reparto posible. */
  optimo: boolean;
  /** Dinero disponible de todas las herencias. Es la suma de los saldos. */
  dineroCent: Centimos;
  /** Hay bienes por vender: el importe real puede variar. */
  dependeDeVentas: boolean;
  asignaciones: Asignacion[];
  saldos: Saldo[];
}

export type Causa =
  | { tipo: 'condiciones_contradictorias'; bienesIds: string[]; mensaje: string }
  | { tipo: 'nadie_puede_recibirlo'; bienesIds: string[]; mensaje: string }
  | { tipo: 'donacion_supera_parte'; personaId: string; herenciaId: string; excesoCent: Centimos; mensaje: string }
  | { tipo: 'bien_supera_limites'; bienesIds: string[]; mensaje: string }
  | { tipo: 'combinacion_supera_limites'; mensaje: string };

export type Salida =
  /** Importe mínimo que falta entre todos. `reparto` indica una forma de cubrirlo. */
  | { tipo: 'aumentar_aportaciones'; totalCent: Centimos; reparto: { personaId: string; importeCent: Centimos }[]; mensaje: string }
  /** Bastaría con que esta persona aumentara su aportación. */
  | { tipo: 'aumentar_aportacion_de'; personaId: string; importeCent: Centimos; mensaje: string }
  | { tipo: 'vender'; bienesIds: string[]; mensaje: string }
  | { tipo: 'copropiedad'; bienesIds: string[]; mensaje: string }
  | { tipo: 'revisar_condiciones'; mensaje: string };

export interface ResultadoSinSolucion {
  tipo: 'sin_solucion';
  versionMotor: string;
  causas: Causa[];
  salidas: Salida[];
}

export interface ResultadoFaltaLiquidez {
  tipo: 'falta_liquidez';
  versionMotor: string;
  /** Sin `herenciaId` cuando el dinero se considera conjunto. */
  faltas: { herenciaId?: string; importeCent: Centimos }[];
  mensaje: string;
}

/** Se agotó el límite de cálculo sin encontrar un reparto ni demostrar que no existe. */
export interface ResultadoNoConcluyente {
  tipo: 'no_concluyente';
  versionMotor: string;
  mensaje: string;
}

export type Resultado = ResultadoReparto | ResultadoSinSolucion | ResultadoFaltaLiquidez | ResultadoNoConcluyente;

export interface Opciones {
  /** Tope de seguridad para todo el cálculo. Por defecto, 30. */
  limiteSegundos?: number;
  /** Límite por paso, igual en cualquier ordenador. */
  maxNodos?: number;
}
