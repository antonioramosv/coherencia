import { Body, Controller, Get, HttpCode, Ip, Patch, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import { CambiarPerfilDto, ConTokenDto, PedirEnlaceDto, YoDto } from '../comun/dto.ts';
import { COOKIE, type Peticion, Publico, UsuarioActual } from '../comun/permisos.ts';
import { PrismaService } from '../comun/prisma.service.ts';
import { config } from '../config.ts';
import type { Usuario } from '../generado/client.ts';
import { AccesoService, DIAS_SESION } from './acceso.service.ts';

const cookie = () => ({ httpOnly: true, sameSite: 'lax' as const, secure: config.cookieSegura, path: '/' });

@Controller()
export class AccesoController {
  constructor(private readonly acceso: AccesoService, private readonly prisma: PrismaService) {}

  @Publico() @Post('acceso/enlace') @HttpCode(202)
  async pedirEnlace(@Body() { email }: PedirEnlaceDto, @Ip() ip: string) {
    this.acceso.limitarIp(ip);
    await this.acceso.pedirEnlace(email);
    return { enviado: true };
  }

  @Publico() @Post('acceso/entrar') @HttpCode(200)
  async entrar(@Body() { token }: ConTokenDto, @Ip() ip: string, @Res({ passthrough: true }) res: Response) {
    this.acceso.limitarIp(ip);
    const { sesion, procesoId } = await this.acceso.entrar(token);
    res.cookie(COOKIE, sesion, { ...cookie(), maxAge: DIAS_SESION * 86_400_000 });
    return { procesoId };
  }

  @Post('acceso/salir') @HttpCode(204)
  async salir(@Req() req: Peticion, @Res({ passthrough: true }) res: Response) {
    await this.acceso.salir(req.sesionId!);
    res.clearCookie(COOKIE, cookie());
  }

  @Publico() @Post('invitaciones/enlace') @HttpCode(202)
  async enlaceDeInvitacion(@Body() { token }: ConTokenDto, @Ip() ip: string) {
    this.acceso.limitarIp(ip);
    await this.acceso.enlaceDeInvitacion(token);
    return { enviado: true };
  }

  @Post('invitaciones/aceptar') @HttpCode(200)
  aceptar(@Body() { token }: ConTokenDto, @UsuarioActual() usuario: Usuario) {
    return this.acceso.aceptarConSesion(token, usuario);
  }

  @Get('yo') @ZodResponse({ type: YoDto })
  yo(@UsuarioActual() u: Usuario) {
    return u;
  }

  @Patch('yo') @ZodResponse({ type: YoDto })
  cambiar(@UsuarioActual() u: Usuario, @Body() data: CambiarPerfilDto) {
    return this.prisma.usuario.update({ where: { id: u.id }, data });
  }
}
