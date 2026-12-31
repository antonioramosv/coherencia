import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ZodResponse } from '../comun/respuesta.ts';
import { CalcularDto, DecidirSinInteresDto, MiPropuestaDto, MoverBienDto, PreguntarCompartirDto, PublicarDto, ResponderCompartirDto, RevisarAportacionDto, TallerDto, VerPropuestaDto } from '../comun/dto.ts';
import { Limitar } from '../comun/limite.ts';
import { type Acceso, AccesoActual, ConVoz, Permitir } from '../comun/permisos.ts';
import { PropuestaService } from './propuesta.service.ts';

@Controller('procesos/:procesoId/propuesta')
export class PropuestaController {
  constructor(private readonly propuesta: PropuestaService) {}

  @Get() @ZodResponse({ type: MiPropuestaDto })
  mia(@AccesoActual() a: Acceso, @Query() q: VerPropuestaDto) {
    return this.propuesta.mia(a, q.version);
  }
  @Put('aportacion') @HttpCode(204) @ConVoz()
  aportacion(@AccesoActual() a: Acceso, @Body() d: RevisarAportacionDto) {
    return this.propuesta.revisarAportacion(a, d.aportacionMaxCent);
  }
  @Put('compartir/:ofertaId') @HttpCode(204) @ConVoz()
  responder(@AccesoActual() a: Acceso, @Param('ofertaId') id: string, @Body() d: ResponderCompartirDto) {
    return this.propuesta.responderCompartir(a, id, d.acepta);
  }

  @Get('taller') @Permitir('COORDINADOR') @ZodResponse({ type: TallerDto })
  taller(@AccesoActual() a: Acceso) {
    return this.propuesta.taller(a);
  }
  @Limitar('calcular', 30, 60) @Post('calcular') @HttpCode(204)
  calcular(@AccesoActual() a: Acceso, @Body() d: CalcularDto) {
    return this.propuesta.calcular(a, d.preferirConjunto);
  }
  @Limitar('pruebas', 300, 60) @Put('mover') @HttpCode(204)
  mover(@AccesoActual() a: Acceso, @Body() d: MoverBienDto) {
    return this.propuesta.mover(a, d);
  }
  @Put('destinos/:bienId') @HttpCode(204)
  decidir(@AccesoActual() a: Acceso, @Param('bienId') id: string, @Body() d: DecidirSinInteresDto) {
    return this.propuesta.decidir(a, id, d);
  }
  /** Vuelve a lo que se hace por defecto. */
  @Delete('destinos/:bienId') @HttpCode(204)
  quitarDecision(@AccesoActual() a: Acceso, @Param('bienId') id: string) {
    return this.propuesta.decidir(a, id, null);
  }
  @Post('aportaciones') @HttpCode(204)
  pedirAportacion(@AccesoActual() a: Acceso) {
    return this.propuesta.pedirAportacion(a);
  }
  @Post('compartir') @HttpCode(204)
  preguntar(@AccesoActual() a: Acceso, @Body() d: PreguntarCompartirDto) {
    return this.propuesta.preguntarCompartir(a, d.bienId);
  }
  @Post('publicar') @HttpCode(204)
  publicar(@AccesoActual() a: Acceso, @Body() d: PublicarDto) {
    return this.propuesta.publicar(a, d);
  }
}
