import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import { conContexto } from './comun/contexto.ts';
import { nombreCookie } from './comun/permisos.ts';
import { sinGuardar, soloMismoOrigen } from './comun/origen.ts';
import { comprobarConfiguracion, config } from './config.ts';

export const configurar = (app: INestApplication) => {
  comprobarConfiguracion();
  (app as NestExpressApplication).set('trust proxy', config.proxies);
  app.setGlobalPrefix('api');
  app.use(conContexto, helmet(), cookieParser(), soloMismoOrigen, sinGuardar);
  app.enableShutdownHooks();
  return app;
};

export const documento = (app: INestApplication) =>
  cleanupOpenApiDoc(SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('Coherencia').setVersion('0.1.0').addCookieAuth(nombreCookie()).build()));
