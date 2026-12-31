import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ZodResponse } from 'nestjs-zod';
import { DecidirSinInteresDto, GuardarPreferenciasDto, MisPreferenciasDto, PreferenciasRecibidasDto, RecordarDto, SeguimientoPreferenciasDto, SinInteresDto } from '../comun/dto.ts';
import { type Acceso, AccesoActual, ConVoz } from '../comun/permisos.ts';
import { PreferenciasService } from './preferencias.service.ts';

/** El servicio decide en cada caso qué puede ver cada persona. */
@Controller('procesos/:procesoId/preferencias')
export class PreferenciasController {
  constructor(private readonly preferencias: PreferenciasService) {}

  @Get() @ConVoz() @ZodResponse({ type: MisPreferenciasDto })
  mias(@AccesoActual() a: Acceso) {
    return this.preferencias.mias(a);
  }
  @Put() @HttpCode(204) @ConVoz()
  guardar(@AccesoActual() a: Acceso, @Body() d: GuardarPreferenciasDto) {
    return this.preferencias.guardar(a, d);
  }
  @Get('seguimiento') @ZodResponse({ type: SeguimientoPreferenciasDto })
  seguimiento(@AccesoActual() a: Acceso) {
    return this.preferencias.seguimiento(a);
  }
  @Post('recordatorios') @HttpCode(204)
  recordar(@AccesoActual() a: Acceso, @Body() d: RecordarDto) {
    return this.preferencias.recordar(a, d.participanteId);
  }
  @Get('recibidas') @ZodResponse({ type: PreferenciasRecibidasDto })
  recibidas(@AccesoActual() a: Acceso) {
    return this.preferencias.recibidas(a);
  }
  @Get('sin-interes') @ZodResponse({ type: SinInteresDto })
  sinInteres(@AccesoActual() a: Acceso) {
    return this.preferencias.sinInteres(a);
  }
  @Put('sin-interes/:bienId') @HttpCode(204)
  decidir(@AccesoActual() a: Acceso, @Param('bienId') id: string, @Body() d: DecidirSinInteresDto) {
    return this.preferencias.decidir(a, id, d);
  }
}
