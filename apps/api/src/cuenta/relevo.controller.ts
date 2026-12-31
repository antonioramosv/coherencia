import { Body, Controller, Delete, HttpCode, Post, Put } from '@nestjs/common';
import { OfrecerRelevoDto } from '../comun/dto.ts';
import { Limitar } from '../comun/limite.ts';
import { type Acceso, AccesoActual, Permitir, VisibleEnBorrador } from '../comun/permisos.ts';
import { RelevoService } from './relevo.service.ts';

@Controller('procesos/:procesoId/relevo')
export class RelevoController {
  constructor(private readonly relevo: RelevoService) {}

  @Limitar('relevos', 10, 24 * 60) @Put() @HttpCode(204)
  ofrecer(@AccesoActual() a: Acceso, @Body() { participanteId }: OfrecerRelevoDto) {
    return this.relevo.ofrecer(a, participanteId);
  }
  @Delete() @Permitir('COORDINADOR', 'HEREDERO', 'OBSERVADOR') @VisibleEnBorrador() @HttpCode(204)
  cancelar(@AccesoActual() a: Acceso) {
    return this.relevo.cancelar(a);
  }
  @Post('aceptar') @Permitir('HEREDERO', 'OBSERVADOR') @VisibleEnBorrador() @HttpCode(204)
  aceptar(@AccesoActual() a: Acceso) {
    return this.relevo.aceptar(a);
  }
}
