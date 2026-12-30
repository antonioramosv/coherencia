import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import { COOKIE } from './comun/permisos.ts';
import { soloMismoOrigen } from './comun/origen.ts';
import { config } from './config.ts';

export const configurar = (app: INestApplication) => {
  (app as NestExpressApplication).set('trust proxy', config.proxies);
  app.setGlobalPrefix('api');
  app.use(helmet(), cookieParser(), soloMismoOrigen);
  app.enableShutdownHooks();
  return app;
};

export const documento = (app: INestApplication) =>
  cleanupOpenApiDoc(SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('Coherencia').setVersion('0.1.0').addCookieAuth(COOKIE).build()));
