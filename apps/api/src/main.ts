import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.ts';
import { configurar, documento } from './app.ts';

const app = configurar(await NestFactory.create(AppModule));
if (process.env.NODE_ENV !== 'production') SwaggerModule.setup('api/docs', app, documento(app));
await app.listen(Number(process.env.PORT ?? 3000));
