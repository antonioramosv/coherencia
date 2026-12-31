import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.ts';
import { configurar, documento } from './app.ts';
import { enLocal } from './config.ts';

const app = configurar(await NestFactory.create(AppModule));
if (enLocal()) SwaggerModule.setup('api/docs', app, documento(app));
await app.listen(Number(process.env.PORT ?? 3000));
