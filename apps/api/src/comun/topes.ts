import { conflicto } from './errores.ts';

/** Muy por encima de lo que necesita una familia. Sin ellos, una sola cuenta podría llenar la base de datos. */
export const TOPES = { herencias: 20, participantes: 60, bienes: 500, deudas: 300, condiciones: 300 } as const;
export const comprobarTope = async (que: keyof typeof TOPES, hay: Promise<number>, nuevos = 1) => {
  if ((await hay) + nuevos > TOPES[que]) throw conflicto('DEMASIADOS', `Se ha llegado al máximo: ${TOPES[que]}.`);
};
