import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Req } from '@nestjs/common';
import { ZodResponse } from '../comun/respuesta.ts';
import { AnotacionAdminDto, AutorizadosDto, AutorizarCorreosDto, CambiarCuentaDto, ConTokenDto, CrearEnlaceDemoDto, CuentaAdminDto, EnlaceDemoDto, InvitacionesAdminDto } from '../comun/dto.ts';
import { Limitar } from '../comun/limite.ts';
import { type Peticion, UsuarioActual } from '../comun/permisos.ts';
import type { Usuario } from '../generado/client.ts';
import { SinConfirmar } from './admin.guard.ts';
import { AdministracionService } from './administracion.service.ts';

const LimitarInvitaciones = () => Limitar('admin-invitar', 60, 60);

/** Panel de administración. Lo protege AdminGuard. */
@Controller('admin')
export class AdministracionController {
  constructor(private readonly admin: AdministracionService) {}

  @SinConfirmar() @Post('confirmacion') @HttpCode(202)
  async pedirConfirmacion(@UsuarioActual() u: Usuario) {
    await this.admin.pedirConfirmacion(u);
    return { enviado: true };
  }
  @SinConfirmar() @Post('abrir') @HttpCode(204)
  abrir(@UsuarioActual() u: Usuario, @Req() req: Peticion, @Body() { token }: ConTokenDto) {
    return this.admin.abrir(u, req.sesionId!, token);
  }

  @Get('cuentas') @ZodResponse({ type: [CuentaAdminDto] })
  cuentas() {
    return this.admin.cuentas();
  }
  @Patch('cuentas/:id') @HttpCode(204)
  cambiar(@UsuarioActual() u: Usuario, @Param('id', ParseUUIDPipe) id: string, @Body() d: CambiarCuentaDto) {
    return this.admin.cambiar(u, id, d);
  }
  @Delete('cuentas/:id/sesiones') @HttpCode(204)
  cerrarSesiones(@UsuarioActual() u: Usuario, @Param('id', ParseUUIDPipe) id: string) {
    return this.admin.cerrarSesiones(u, id);
  }
  @Delete('cuentas/:id') @HttpCode(204)
  eliminar(@UsuarioActual() u: Usuario, @Param('id', ParseUUIDPipe) id: string) {
    return this.admin.eliminar(u, id);
  }

  @Get('invitaciones') @ZodResponse({ type: InvitacionesAdminDto })
  invitaciones() {
    return this.admin.invitaciones();
  }
  @LimitarInvitaciones() @Post('invitaciones') @ZodResponse({ status: 201, type: AutorizadosDto })
  autorizar(@UsuarioActual() u: Usuario, @Body() d: AutorizarCorreosDto) {
    return this.admin.autorizar(u, d);
  }
  @LimitarInvitaciones() @Post('invitaciones/:id/correo') @HttpCode(204)
  avisar(@UsuarioActual() u: Usuario, @Param('id', ParseUUIDPipe) id: string) {
    return this.admin.avisar(u, id);
  }
  @Delete('invitaciones/:id') @HttpCode(204)
  retirar(@UsuarioActual() u: Usuario, @Param('id', ParseUUIDPipe) id: string) {
    return this.admin.retirar(u, id);
  }

  @Get('demo') @ZodResponse({ type: [EnlaceDemoDto] })
  enlacesDemo() {
    return this.admin.enlacesDemo();
  }
  @Post('demo') @HttpCode(204)
  crearEnlaceDemo(@UsuarioActual() u: Usuario, @Body() { nota }: CrearEnlaceDemoDto) {
    return this.admin.crearEnlaceDemo(u, nota);
  }
  @Delete('demo/:id') @HttpCode(204)
  anularEnlaceDemo(@UsuarioActual() u: Usuario, @Param('id', ParseUUIDPipe) id: string) {
    return this.admin.anularEnlaceDemo(u, id);
  }

  @Get('registro') @ZodResponse({ type: [AnotacionAdminDto] })
  registro() {
    return this.admin.registro();
  }
}
