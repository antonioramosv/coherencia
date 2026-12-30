import { createHash, randomBytes } from 'node:crypto';

/** 256 bits aleatorios: 43 caracteres en base64url. */
export const nuevoSecreto = () => randomBytes(32).toString('base64url');
/** En la base de datos solo se guarda el hash. */
export const huella = (secreto: string) => createHash('sha256').update(secreto).digest('hex');
export const dentroDe = (minutos: number) => new Date(Date.now() + minutos * 60_000);
