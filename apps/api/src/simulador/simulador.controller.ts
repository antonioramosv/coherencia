import { Controller, Get } from '@nestjs/common';
import { ZodResponse } from '../comun/respuesta.ts';
import { SimuladorDto } from '../comun/dto.ts';
import { type Acceso, AccesoActual } from '../comun/permisos.ts';
import { SimuladorService } from './simulador.service.ts';

@Controller('procesos/:procesoId/simulador')
export class SimuladorController {
  constructor(private readonly simulador: SimuladorService) {}

  @Get() @ZodResponse({ type: SimuladorDto })
  base(@AccesoActual() a: Acceso) {
    return this.simulador.base(a);
  }
}
