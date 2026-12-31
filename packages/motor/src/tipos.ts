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
}

/**
 * Donación en vida a un heredero forzoso que hereda junto a otros (art. 1035 CC).
 * Se suma al caudal y se descuenta de la parte de quien la recibió, salvo dispensa.
 */
export interface Donacion {
  personaId: string;
  /** Valor de hoy, no el del día de la donación (art. 1045 CC). */
  valorHoyCent: Centimos;
  /**
   * Herencia de cada donante. Con dos, cuenta la mitad en cada una (art. 1046 CC).
   * null si la herencia de ese donante no está en el proceso, por ejemplo porque vive.
   */
  donantes: (string | null)[];
  /** Quien donó dispensó expresamente de descontarla (art. 1036 CC). Es obligatorio indicarlo. */
  dispensa: boolean;
}

export interface Persona {
  id: string;
  nombre: string;
  /** Aportación máxima, única para todo el proceso. */
  aportacionMaxCent: Centimos;
  /** Puntos por bien. Suman 100, o 0 si la persona no respondió o le da igual todo. */
  puntos: Record<string, number>;
  noQuiere?: string[];
  /** Bienes que aceptaría compartir en copropiedad. Es tan privado como los puntos. */
  compartiria?: string[];
}

export type Destino = 'repartir' | 'vender' | 'donar' | 'copropiedad';

export interface Bien {
  id: string;
  nombre: string;
  valorCent: Centimos;
  /** Deuda vinculada, por ejemplo una hipoteca. Si el bien es un legado aparte, la paga la herencia. */
  cargaCent?: Centimos;
  /** Lo que resta valor y va siempre con el bien, por ejemplo un usufructo ajeno o una servidumbre. */
  gravamenCent?: Centimos;
  /** Herencia a la que pertenece, o varias por fracciones que suman 1. */
  herencias: (Fraccion & { herenciaId: string })[];
  destino: Destino;
  /** Solo con destino «copropiedad». Fracciones que suman 1. Siempre con el acuerdo de todas estas personas. */
  copropiedad?: Cuota[];
  /** Condición de origen: el bien no se puede vender. */
  noVender?: boolean;
}

export interface Obligatoria {
  bienId: string;
  personaId: string;
  motivo: string;
  /**
   * true u omitido: va además de la cuota, como un legado (art. 1037 CC). Si se omite, el resultado lo avisa.
   * false: descuenta de la parte, porque lo dice el testamento o porque lo asigna quien coordina.
   */
  aparte?: boolean;
  /** Lo propone quien coordina y no una condición de la herencia. Solo cambia la explicación. */
  decidida?: boolean;
  /** Solo si va aparte: el testamento dice que la deuda del bien la paga quien lo recibe (art. 867 CC). */
  pagaCarga?: boolean;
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
  donaciones?: Donacion[];
  /** Bienes que deben ir a la misma persona. */
  grupos?: string[][];
  /** Permite que el dinero de una herencia cubra las deudas de otra, si en ambas heredan las mismas personas. */
  dineroConjunto?: boolean;
  /**
   * Por defecto, solo se compensa entre herencias si no hay un reparto que cuadre en cada una.
   * true: se permite desde el principio, porque así lo han decidido tras ver el aviso `mejor_en_conjunto`.
   */
  preferirConjunto?: boolean;
}

export interface Asignacion {
  bienId: string;
  personaId: string;
  /** 1/1 salvo en copropiedad. */
  parte: Fraccion;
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
  /**
   * Dinero que tiene que poner. Puede ser más que el saldo negativo: lo que paga en una herencia
   * no siempre se puede descontar de lo que recibe en otra.
   */
  aportaCent: Centimos;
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

/** Lo que hay que confirmar o consultar antes de aceptar. No contiene puntos ni límites de nadie. */
export type Aviso =
  /** No se indicó si va aparte: se ha supuesto que sí. Hay que confirmarlo con la cláusula. */
  | { tipo: 'legado_sin_confirmar'; bienId: string; personaId: string; mensaje: string }
  | { tipo: 'deuda_de_legado'; bienId: string; importeCent: Centimos; mensaje: string }
  | { tipo: 'donacion_dispensada'; personaId: string; mensaje: string }
  /** Ningún reparto cuadra en cada herencia, o se ha elegido el conjunto. Puede tener impuestos. */
  | { tipo: 'compensa_entre_herencias'; excesos: { personaId: string; herenciaId: string; importeCent: Centimos }[]; mensaje: string }
  /**
   * Compensando entre herencias, la persona menos satisfecha quedaría mejor. Porcentajes sobre lo alcanzable.
   * Habla de satisfacción: solo para quien coordina, con la fase cerrada.
   */
  | { tipo: 'mejor_en_conjunto'; minimoActual: number; minimoConjunto: number; mensaje: string }
  /** Hay otro reparto con menos aportaciones: el exceso no es inevitable y puede tener impuestos. */
  | { tipo: 'exceso_evitable'; aportacionesCent: Centimos; minimoCent: Centimos; mensaje: string }
  | { tipo: 'copropiedad'; bienId: string; mensaje: string };

/**
 * Compartir un bien mejoraría a la persona menos satisfecha, y todas las que lo compartirían aceptaron hacerlo.
 * Revela preferencias: solo para quien coordina, con la fase cerrada. Para aplicarla, se pone el bien
 * con destino «copropiedad» y estas fracciones, y se recalcula.
 */
export interface OpcionCompartir {
  bienId: string;
  copropiedad: Cuota[];
  /** Porcentajes sobre lo que podía recibir la persona menos satisfecha. */
  minimoActual: number;
  minimoCompartiendo: number;
  mensaje: string;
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
  /** true si nadie necesita compensar entre herencias. */
  cuadraPorHerencia: boolean;
  avisos: Aviso[];
  /** De mayor a menor mejora. Vacío si no hay ninguna, sin decir por qué. */
  opcionesCompartir: OpcionCompartir[];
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
  /** Varias herencias cuando su dinero se considera conjunto. */
  faltas: { herenciasIds: string[]; importeCent: Centimos }[];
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
