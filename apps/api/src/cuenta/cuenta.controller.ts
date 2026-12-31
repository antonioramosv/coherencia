import { applyDecorators, BadRequestException, Body, Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Patch, Post, Req, Res, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes } from '@nestjs/swagger';
import type { Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import { LimitarAcceso } from '../acceso/acceso.service.ts';
import { CambiarCorreoDto, CambiarPerfilDto, ConTokenDto, HerenciaDeCuentaDto, SesionAbiertaDto, YoDto } from '../comun/dto.ts';
import { Limitar } from '../comun/limite.ts';
import { type Acceso, AccesoActual, cookieSesion, nombreCookie, type Peticion, Publico, UsuarioActual } from '../comun/permisos.ts';
import { SinDemo } from '../demo/sinDemo.ts';
import type { Usuario } from '../generado/client.ts';
import { CuentaService } from './cuenta.service.ts';
import { LimitarSubidas, MAX_BYTES } from '../patrimonio/archivos.ts';
import { DatosService } from './datos.service.ts';
import { RetratoService, versionDeFoto } from './retrato.service.ts';

const ConFoto = () => applyDecorators(UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: MAX_BYTES, files: 1, fields: 0 } })), ApiConsumes('multipart/form-data'));
const enJpeg = (datos: Buffer) => new StreamableFile(datos, { type: 'image/jpeg', length: datos.length, disposition: 'inline' });

/** Lo público llega desde un enlace del correo, que puede abrirse en otro dispositivo sin sesión. */
@Controller()
export class CuentaController {
  constructor(private readonly cuenta: CuentaService, private readonly datos: DatosService, private readonly retrato: RetratoService) {}

  @Patch('yo') @ZodResponse({ type: YoDto })
  async cambiar(@UsuarioActual() u: Usuario, @Body() d: CambiarPerfilDto) {
    return { ...(await this.cuenta.cambiar(u, d)), foto: versionDeFoto(u.fotoClave) };
  }

  @LimitarSubidas() @Post('yo/foto') @HttpCode(204) @ConFoto()
  ponerFoto(@UsuarioActual() u: Usuario, @UploadedFile() archivo?: Express.Multer.File) {
    if (!archivo?.size) throw new BadRequestException('Falta el archivo');
    return this.retrato.poner(u, archivo.buffer);
  }
  @Delete('yo/foto') @HttpCode(204)
  quitarFoto(@UsuarioActual() u: Usuario) {
    return this.retrato.quitar(u);
  }
  @Get('yo/foto')
  async miFoto(@UsuarioActual() u: Usuario) {
    return enJpeg(await this.retrato.mia(u));
  }
  @Get('procesos/:procesoId/participantes/:participanteId/foto')
  async fotoDe(@AccesoActual() a: Acceso, @Param('participanteId') id: string) {
    return enJpeg(await this.retrato.de(a, id));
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
  @Limitar('datos', 10, 60) @Get('yo/datos') @Header('Content-Disposition', 'attachment; filename="mis-datos-coherencia.json"')
  misDatos(@UsuarioActual() u: Usuario) {
    return this.datos.de(u);
  }

  @SinDemo() @Post('yo/correo') @HttpCode(202)
  async pedirCambioDeCorreo(@UsuarioActual() u: Usuario, @Body() { email }: CambiarCorreoDto) {
    await this.cuenta.pedirCambioDeCorreo(u, email);
    return { enviado: true };
  }
  /** Con la sesión de quien lo pidió: si no, bastaría con que otra persona pulsara un correo que no esperaba. */
  @Post('cuenta/correo') @HttpCode(204)
  confirmarCorreo(@UsuarioActual() u: Usuario, @Body() { token }: ConTokenDto) {
    return this.cuenta.confirmarCorreo(u, token);
  }
  @Publico() @LimitarAcceso() @Post('cuenta/deshacer') @HttpCode(204)
  anularCorreo(@Body() { token }: ConTokenDto) {
    return this.cuenta.anularCorreo(token);
  }

  @SinDemo() @Post('yo/eliminar') @HttpCode(202)
  async pedirEliminar(@UsuarioActual() u: Usuario) {
    await this.cuenta.pedirEliminar(u);
    return { enviado: true };
  }
  @Publico() @LimitarAcceso() @Post('cuenta/eliminar') @HttpCode(204)
  async eliminar(@Body() { token }: ConTokenDto, @Res({ passthrough: true }) res: Response) {
    await this.cuenta.eliminar(token);
    res.clearCookie(nombreCookie(), cookieSesion());
  }
}
