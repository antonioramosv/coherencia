import { Body, Controller, Get, Headers, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import { ConTokenDto, EntrarDto, PedirEnlaceDto, YoDto } from '../comun/dto.ts';
import { cookieSesion, nombreCookie, type Peticion, ponerCookie, Publico, UsuarioActual } from '../comun/permisos.ts';
import { versionDeFoto } from '../cuenta/retrato.service.ts';
import { SinDemo } from '../demo/sinDemo.ts';
import type { Usuario } from '../generado/client.ts';
import { AccesoService, LimitarAcceso } from './acceso.service.ts';

@Controller()
export class AccesoController {
  constructor(private readonly acceso: AccesoService) {}

  @Publico() @LimitarAcceso() @SinDemo() @Post('acceso/enlace') @HttpCode(202)
  async pedirEnlace(@Body() { email }: PedirEnlaceDto) {
    await this.acceso.pedirEnlace(email);
    return { enviado: true };
  }

  @Publico() @LimitarAcceso() @Post('acceso/entrar') @HttpCode(200)
  async entrar(@Body() { token, recordar }: EntrarDto, @Headers('user-agent') agente: string | undefined, @Res({ passthrough: true }) res: Response) {
    const { sesion, procesoId } = await this.acceso.entrar(token, recordar, agente);
    ponerCookie(res, sesion, recordar);
    return { procesoId };
  }

  @Post('acceso/salir') @HttpCode(204)
  async salir(@Req() req: Peticion, @Res({ passthrough: true }) res: Response) {
    await this.acceso.salir(req.sesionId!);
    res.clearCookie(nombreCookie(), cookieSesion());
  }

  @Publico() @LimitarAcceso() @SinDemo() @Post('invitaciones/enlace') @HttpCode(202)
  async enlaceDeInvitacion(@Body() { token }: ConTokenDto) {
    await this.acceso.enlaceDeInvitacion(token);
    return { enviado: true };
  }

  @Post('invitaciones/aceptar') @HttpCode(200)
  aceptar(@Body() { token }: ConTokenDto, @UsuarioActual() usuario: Usuario) {
    return this.acceso.aceptarConSesion(token, usuario);
  }

  @Get('yo') @ZodResponse({ type: YoDto })
  yo(@UsuarioActual() u: Usuario) {
    return { ...u, foto: versionDeFoto(u.fotoClave) };
  }
}
