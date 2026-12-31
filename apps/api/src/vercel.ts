import 'reflect-metadata';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.ts';
import { configurar } from './app.ts';

type Manejador = (req: IncomingMessage, res: ServerResponse) => void;
let app: Promise<Manejador> | undefined;
const arrancar = async (): Promise<Manejador> => {
  const nest = configurar(await NestFactory.create(AppModule, { logger: ['error', 'warn'] }));
  await nest.init();
  return nest.getHttpAdapter().getInstance() as Manejador;
};

/** La API como función de Vercel. Se arranca una vez y sirve muchas peticiones. */
export default async (req: IncomingMessage, res: ServerResponse) => {
  // Si falla al arrancar, la siguiente petición lo vuelve a intentar
  app ??= arrancar().catch((e) => { app = undefined; throw e; });
  (await app)(req, res);
};
