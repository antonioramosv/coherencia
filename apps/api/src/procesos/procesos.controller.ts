import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import { ZodResponse } from '../comun/respuesta.ts';
import {
  CambiarCuotasDto, CambiarNecesariasDto, CambiarHerenciaDto, CambiarParticipanteDto, CambiarProcesoDto, CrearHerenciaDto, CrearParticipanteDto, CrearProcesoDto,
  DetalleProcesoDto, EventoDto, ProcesoEnListaDto, ResumenProcesoDto,
} from '../comun/dto.ts';
import { Limitar } from '../comun/limite.ts';
import { type Acceso, AccesoActual, UsuarioActual, VisibleEnBorrador } from '../comun/permisos.ts';
import type { Usuario } from '../generado/client.ts';
import { ParticipantesService } from './participantes.service.ts';
import { ProcesosService } from './procesos.service.ts';

/** ProcesoGuard protege toda ruta con `:procesoId`. Sin @Permitir, los cambios son solo de quien coordina. */
@Controller('procesos')
export class ProcesosController {
  constructor(private readonly procesos: ProcesosService, private readonly participantes: ParticipantesService) {}

  @Get() @ZodResponse({ type: [ProcesoEnListaDto] })
  mios(@UsuarioActual() u: Usuario) {
    return this.procesos.mios(u);
  }
  @Limitar('procesos', 20, 24 * 60) @Post() @ZodResponse({ type: ResumenProcesoDto, status: 201 })
  crear(@UsuarioActual() u: Usuario, @Body() d: CrearProcesoDto) {
    return this.procesos.crear(u, d);
  }
  @Get(':procesoId') @VisibleEnBorrador() @ZodResponse({ type: DetalleProcesoDto })
  detalle(@AccesoActual() a: Acceso) {
    return this.procesos.detalle(a);
  }
  @Patch(':procesoId') @HttpCode(204)
  cambiar(@AccesoActual() a: Acceso, @Body() d: CambiarProcesoDto) {
    return this.procesos.cambiar(a, d);
  }
  @Get(':procesoId/actividad') @ZodResponse({ type: [EventoDto] })
  actividad(@AccesoActual() a: Acceso) {
    return this.procesos.actividad(a);
  }

  @Post(':procesoId/herencias')
  crearHerencia(@AccesoActual() a: Acceso, @Body() d: CrearHerenciaDto) {
    return this.procesos.crearHerencia(a, d);
  }
  @Patch(':procesoId/herencias/:herenciaId') @HttpCode(204)
  cambiarHerencia(@AccesoActual() a: Acceso, @Param('herenciaId') id: string, @Body() d: CambiarHerenciaDto) {
    return this.procesos.cambiarHerencia(a, id, d);
  }
  @Delete(':procesoId/herencias/:herenciaId') @HttpCode(204)
  eliminarHerencia(@AccesoActual() a: Acceso, @Param('herenciaId') id: string) {
    return this.procesos.eliminarHerencia(a, id);
  }
  @Put(':procesoId/herencias/:herenciaId/cuotas') @HttpCode(204)
  cambiarCuotas(@AccesoActual() a: Acceso, @Param('herenciaId') id: string, @Body() d: CambiarCuotasDto) {
    return this.procesos.cambiarCuotas(a, id, d);
  }

  /** Personas sin cuota cuyo acuerdo hace falta. */
  @Put(':procesoId/herencias/:herenciaId/necesarias') @HttpCode(204)
  cambiarNecesarias(@AccesoActual() a: Acceso, @Param('herenciaId') id: string, @Body() d: CambiarNecesariasDto) {
    return this.procesos.cambiarNecesarias(a, id, d);
  }

  @Limitar('personas', 100, 24 * 60) @Post(':procesoId/participantes')
  async crearParticipante(@AccesoActual() a: Acceso, @Body() d: CrearParticipanteDto) {
    const r = await this.participantes.crear(a, d);
    // Con el inventario abierto ya hay algo que enseñarle
    if (a.proceso.fase !== 'BORRADOR' && d.email) await this.participantes.invitar(a, r.id);
    return r;
  }
  @Patch(':procesoId/participantes/:participanteId') @HttpCode(204)
  cambiarParticipante(@AccesoActual() a: Acceso, @Param('participanteId') id: string, @Body() d: CambiarParticipanteDto) {
    return this.participantes.cambiar(a, id, d);
  }
  @Delete(':procesoId/participantes/:participanteId') @HttpCode(204)
  eliminarParticipante(@AccesoActual() a: Acceso, @Param('participanteId') id: string) {
    return this.participantes.eliminar(a, id);
  }
  @Limitar('invitaciones', 60, 24 * 60) @Post(':procesoId/participantes/:participanteId/invitacion') @HttpCode(204)
  invitar(@AccesoActual() a: Acceso, @Param('participanteId') id: string) {
    return this.participantes.invitar(a, id);
  }
  @Delete(':procesoId/participantes/:participanteId/invitacion') @HttpCode(204)
  revocar(@AccesoActual() a: Acceso, @Param('participanteId') id: string) {
    return this.participantes.revocarInvitacion(a, id);
  }
}
