import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ZodResponse } from '../comun/respuesta.ts';
import { CambiarCondicionDto, CrearCondicionDto, VoluntadDto } from '../comun/dto.ts';
import { type Acceso, AccesoActual } from '../comun/permisos.ts';
import { VoluntadService } from './voluntad.service.ts';

@Controller('procesos/:procesoId/condiciones')
export class VoluntadController {
  constructor(private readonly voluntad: VoluntadService) {}

  @Get() @ZodResponse({ type: VoluntadDto })
  ver(@AccesoActual() a: Acceso) {
    return this.voluntad.ver(a);
  }
  @Post()
  crear(@AccesoActual() a: Acceso, @Body() d: CrearCondicionDto) {
    return this.voluntad.crear(a, d);
  }
  @Put(':condicionId') @HttpCode(204)
  cambiar(@AccesoActual() a: Acceso, @Param('condicionId') id: string, @Body() d: CambiarCondicionDto) {
    return this.voluntad.cambiar(a, id, d);
  }
  @Delete(':condicionId') @HttpCode(204)
  eliminar(@AccesoActual() a: Acceso, @Param('condicionId') id: string) {
    return this.voluntad.eliminar(a, id);
  }
}
