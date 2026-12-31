import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.ts';
import { configurar } from '../app.ts';
import { config } from '../config.ts';
import { sembrar } from './familia.ts';

const { hostname } = new URL(config.databaseUrl);
if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1', '[::1]'].includes(hostname)) {
  console.error('Los datos de demostración solo se cargan en una base de datos local.');
  process.exit(1);
}
const app = configurar(await NestFactory.create(AppModule, { logger: ['error'] }));
await app.listen(0, '127.0.0.1');
try {
  const emails = await sembrar(app, (texto) => console.log(`  ${texto}`));
  console.log(`\nListo. Entra en ${config.appUrl} con cualquiera de estos correos y abre el enlace en http://localhost:8025:\n  ${emails.join('\n  ')}`);
} finally {
  await app.close();
}
