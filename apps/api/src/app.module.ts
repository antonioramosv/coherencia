import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ZodSerializerInterceptor, ZodValidationPipe } from 'nestjs-zod';
import { AccesoController } from './acceso/acceso.controller.ts';
import { AccesoService } from './acceso/acceso.service.ts';
import { Correo, CorreoSmtp } from './comun/correo.ts';
import { PrismaFilter } from './comun/errores.ts';
import { ProcesoGuard, SesionGuard } from './comun/permisos.ts';
import { PrismaService } from './comun/prisma.service.ts';
import { FasesService } from './procesos/fases.service.ts';
import { ParticipantesService } from './procesos/participantes.service.ts';
import { ProcesosController } from './procesos/procesos.controller.ts';
import { ProcesosService } from './procesos/procesos.service.ts';

@Module({
  controllers: [AccesoController, ProcesosController],
  providers: [
    PrismaService, AccesoService, ProcesosService, ParticipantesService, FasesService,
    { provide: Correo, useClass: CorreoSmtp },
    // El orden importa: primero quién es, después si participa
    { provide: APP_GUARD, useClass: SesionGuard },
    { provide: APP_GUARD, useClass: ProcesoGuard },
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    // Las respuestas pasan por su esquema: un campo no declarado nunca sale
    { provide: APP_INTERCEPTOR, useClass: ZodSerializerInterceptor },
    { provide: APP_FILTER, useClass: PrismaFilter },
  ],
})
export class AppModule {}
