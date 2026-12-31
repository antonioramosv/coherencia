import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ZodSerializerInterceptor, ZodValidationPipe } from 'nestjs-zod';
import { AccesoController } from './acceso/acceso.controller.ts';
import { AccesoService } from './acceso/acceso.service.ts';
import { AdminGuard } from './administracion/admin.guard.ts';
import { AdministracionController } from './administracion/administracion.controller.ts';
import { AdministracionService } from './administracion/administracion.service.ts';
import { AlegacionesController } from './alegaciones/alegaciones.controller.ts';
import { AlegacionesService } from './alegaciones/alegaciones.service.ts';
import { HistorialService } from './alegaciones/historial.service.ts';
import { CampanaController } from './campana/campana.controller.ts';
import { CampanaService } from './campana/campana.service.ts';
import { CierreController } from './cierre/cierre.controller.ts';
import { CierreService } from './cierre/cierre.service.ts';
import { DocumentoService } from './cierre/documento.service.ts';
import { EncuentrosService } from './cierre/encuentros.service.ts';
import { IntercambiosService } from './cierre/intercambios.service.ts';
import { Cifrado } from './cifrado/cifrado.ts';
import { Correo, CorreoSmtp } from './comun/correo.ts';
import { PrismaFilter } from './comun/errores.ts';
import { LimiteGuard, LimiteService } from './comun/limite.ts';
import { ProcesoGuard, SesionGuard } from './comun/permisos.ts';
import { PrismaService } from './comun/prisma.service.ts';
import { MensajesController } from './mensajes/mensajes.controller.ts';
import { MensajesService } from './mensajes/mensajes.service.ts';
import { AdjuntosService } from './patrimonio/adjuntos.service.ts';
import { Almacen, AlmacenS3, AlmacenEnDisco } from './patrimonio/almacen.ts';
import { AvisosService } from './patrimonio/avisos.service.ts';
import { BienesService } from './patrimonio/bienes.service.ts';
import { CatastroService } from './patrimonio/catastro.service.ts';
import { ComentariosService } from './patrimonio/comentarios.service.ts';
import { MapaController } from './patrimonio/mapa.controller.ts';
import { PatrimonioController } from './patrimonio/patrimonio.controller.ts';
import { PdfService } from './patrimonio/pdf.service.ts';
import { PreferenciasController } from './preferencias/preferencias.controller.ts';
import { PreferenciasService } from './preferencias/preferencias.service.ts';
import { CambiosService } from './propuesta/cambios.service.ts';
import { PropuestaController } from './propuesta/propuesta.controller.ts';
import { PropuestaService } from './propuesta/propuesta.service.ts';
import { BorradoService } from './cuenta/borrado.service.ts';
import { ContactoController } from './contacto/contacto.controller.ts';
import { CuentaController } from './cuenta/cuenta.controller.ts';
import { CuentaService } from './cuenta/cuenta.service.ts';
import { DatosService } from './cuenta/datos.service.ts';
import { RelevoController } from './cuenta/relevo.controller.ts';
import { RetratoService } from './cuenta/retrato.service.ts';
import { RelevoService } from './cuenta/relevo.service.ts';
import { DemoController } from './demo/demo.controller.ts';
import { DemoGuard, DemoService } from './demo/demo.service.ts';
import { config } from './config.ts';
import { ConservacionController } from './conservacion/conservacion.controller.ts';
import { ConservacionService } from './conservacion/conservacion.service.ts';
import { FasesService } from './procesos/fases.service.ts';
import { ParticipantesService } from './procesos/participantes.service.ts';
import { ProcesosController } from './procesos/procesos.controller.ts';
import { ProcesosService } from './procesos/procesos.service.ts';
import { SimuladorController } from './simulador/simulador.controller.ts';
import { SimuladorService } from './simulador/simulador.service.ts';
import { VoluntadController } from './voluntad/voluntad.controller.ts';
import { VoluntadService } from './voluntad/voluntad.service.ts';

@Module({
  controllers: [AccesoController, CuentaController, RelevoController, ProcesosController, PatrimonioController, AlegacionesController, MensajesController, VoluntadController, PreferenciasController, PropuestaController, SimuladorController, CierreController, MapaController, CampanaController, ConservacionController, DemoController, AdministracionController, ContactoController],
  providers: [
    Cifrado, PrismaService, LimiteService, AccesoService, ProcesosService, ParticipantesService, FasesService,
    BienesService, AdjuntosService, ComentariosService, CatastroService, PdfService, AvisosService, AlegacionesService, HistorialService, MensajesService, VoluntadService, PreferenciasService, PropuestaService, SimuladorService,
    CambiosService, IntercambiosService, EncuentrosService, DocumentoService, CierreService,
    CuentaService, BorradoService, DatosService, RetratoService, RelevoService, CampanaService, ConservacionService, DemoService, AdministracionService,
    { provide: Almacen, useClass: config.s3 ? AlmacenS3 : AlmacenEnDisco },
    { provide: Correo, useClass: CorreoSmtp },
    // El orden importa: primero quién es, después si administra o participa y por último cuántas veces
    { provide: APP_GUARD, useClass: SesionGuard },
    { provide: APP_GUARD, useClass: AdminGuard },
    { provide: APP_GUARD, useClass: ProcesoGuard },
    { provide: APP_GUARD, useClass: DemoGuard },
    { provide: APP_GUARD, useClass: LimiteGuard },
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    // Las respuestas pasan por su esquema: un campo no declarado nunca sale
    { provide: APP_INTERCEPTOR, useClass: ZodSerializerInterceptor },
    { provide: APP_FILTER, useClass: PrismaFilter },
  ],
})
export class AppModule {}
