export type CodigoErrorCatastro =
  | 'referencia_invalida'
  | 'direccion_incompleta'
  | 'fuera_de_cobertura'
  | 'no_encontrado'
  | 'no_disponible'
  | 'respuesta_inesperada';

/** `message` se puede enseñar a la persona. No incluye la referencia ni la dirección consultadas. */
export class ErrorCatastro extends Error {
  override readonly name = 'ErrorCatastro';
  constructor(
    readonly codigo: CodigoErrorCatastro,
    mensaje: string,
    opciones?: ErrorOptions,
  ) {
    super(mensaje, opciones);
  }
}
