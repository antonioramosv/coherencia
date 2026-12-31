import { timingSafeEqual } from 'node:crypto';
import { Body, Controller, Get, Headers, HttpCode, Put, UnauthorizedException } from '@nestjs/common';
import { CambiarConservacionDto } from '../comun/dto.ts';
import { type Acceso, AccesoActual, Publico } from '../comun/permisos.ts';
import { huella } from '../comun/secretos.ts';
import { config } from '../config.ts';
import { AvisosService } from '../patrimonio/avisos.service.ts';
import { DemoService } from '../demo/demo.service.ts';
import { ConservacionService } from './conservacion.service.ts';

@Controller()
export class ConservacionController {
  constructor(private readonly conservacion: ConservacionService, private readonly avisos: AvisosService, private readonly demo: DemoService) {}

  @Put('procesos/:procesoId/conservacion') @HttpCode(204)
  async cambiar(@AccesoActual() a: Acceso, @Body() d: CambiarConservacionDto) {
    await this.conservacion.cambiar(a, d);
    if (a.proceso.fase === 'CERRADO') await this.avisos.aLasDemas(a, 'CONSERVACION', '');
  }

  /** La llama el programador del alojamiento, una vez al día, con `Authorization: Bearer $CRON_SECRET`. */
  @Get('tareas/diarias') @Publico()
  async diarias(@Headers('authorization') auth = '') {
    const secreto = config.secretoTareas;
    if (!secreto || !timingSafeEqual(Buffer.from(huella(auth)), Buffer.from(huella(`Bearer ${secreto}`)))) throw new UnauthorizedException();
    return { ...(await this.conservacion.revisar()), demos: await this.demo.limpiar() };
  }
}
