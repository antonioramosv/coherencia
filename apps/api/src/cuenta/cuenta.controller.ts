import { Body, Controller, Delete, Get, Header, HttpCode, Ip, Param, ParseUUIDPipe, Patch, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import { AccesoService } from '../acceso/acceso.service.ts';
import { CambiarCorreoDto, CambiarPerfilDto, ConTokenDto, HerenciaDeCuentaDto, SesionAbiertaDto, YoDto } from '../comun/dto.ts';
import { COOKIE, cookieSesion, type Peticion, Publico, UsuarioActual } from '../comun/permisos.ts';
import type { Usuario } from '../generado/client.ts';
import { CuentaService } from './cuenta.service.ts';
import { DatosService } from './datos.service.ts';

/** Lo público llega desde un enlace del correo, que puede abrirse en otro dispositivo sin sesión. */
@Controller()
export class CuentaController {
  constructor(private readonly cuenta: CuentaService, private readonly datos: DatosService, private readonly acceso: AccesoService) {}

  @Patch('yo') @ZodResponse({ type: YoDto })
  cambiar(@UsuarioActual() u: Usuario, @Body() d: CambiarPerfilDto) {
    return this.cuenta.cambiar(u, d);
  }

  @Get('yo/sesiones') @ZodResponse({ type: [SesionAbiertaDto] })
  sesiones(@UsuarioActual() u: Usuario, @Req() req: Peticion) {
    return this.cuenta.sesiones(u, req.sesionId!);
  }
  @Delete('yo/sesiones') @HttpCode(204)
  cerrarLasDemas(@UsuarioActual() u: Usuario, @Req() req: Peticion) {
    return this.cuenta.cerrarLasDemas(u, req.sesionId!);
  }
  @Delete('yo/sesiones/:id') @HttpCode(204)
  cerrarSesion(@UsuarioActual() u: Usuario, @Param('id', ParseUUIDPipe) id: string) {
    return this.cuenta.cerrarSesion(u, id);
  }

  @Get('yo/herencias') @ZodResponse({ type: [HerenciaDeCuentaDto] })
  herencias(@UsuarioActual() u: Usuario) {
    return this.cuenta.herencias(u);
  }
  @Get('yo/datos') @Header('Cache-Control', 'no-store') @Header('Content-Disposition', 'attachment; filename="mis-datos-coherencia.json"')
  misDatos(@UsuarioActual() u: Usuario) {
    return this.datos.de(u);
  }

  @Post('yo/correo') @HttpCode(202)
  async pedirCambioDeCorreo(@UsuarioActual() u: Usuario, @Body() { email }: CambiarCorreoDto) {
    await this.cuenta.pedirCambioDeCorreo(u, email);
    return { enviado: true };
  }
  @Publico() @Post('cuenta/correo') @HttpCode(204)
  confirmarCorreo(@Body() { token }: ConTokenDto, @Ip() ip: string) {
    this.acceso.limitarIp(ip);
    return this.cuenta.confirmarCorreo(token);
  }
  @Publico() @Post('cuenta/deshacer') @HttpCode(204)
  anularCorreo(@Body() { token }: ConTokenDto, @Ip() ip: string) {
    this.acceso.limitarIp(ip);
    return this.cuenta.anularCorreo(token);
  }

  @Post('yo/eliminar') @HttpCode(202)
  async pedirEliminar(@UsuarioActual() u: Usuario) {
    await this.cuenta.pedirEliminar(u);
    return { enviado: true };
  }
  @Publico() @Post('cuenta/eliminar') @HttpCode(204)
  async eliminar(@Body() { token }: ConTokenDto, @Ip() ip: string, @Res({ passthrough: true }) res: Response) {
    this.acceso.limitarIp(ip);
    await this.cuenta.eliminar(token);
    res.clearCookie(COOKIE, cookieSesion());
  }
}
