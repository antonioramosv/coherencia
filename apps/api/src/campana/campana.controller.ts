import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ZodResponse } from '../comun/respuesta.ts';
import { AvisosDto, VerAvisosDto } from '../comun/dto.ts';
import { UsuarioActual } from '../comun/permisos.ts';
import type { Usuario } from '../generado/client.ts';
import { CampanaService } from './campana.service.ts';

@Controller('yo/avisos')
export class CampanaController {
  constructor(private readonly campana: CampanaService) {}

  @Get() @ZodResponse({ type: AvisosDto })
  avisos(@UsuarioActual() u: Usuario) {
    return this.campana.de(u);
  }
  @Post('vistos') @HttpCode(204)
  vistos(@UsuarioActual() u: Usuario, @Body() { hasta }: VerAvisosDto) {
    return this.campana.vistos(u, hasta);
  }
}
