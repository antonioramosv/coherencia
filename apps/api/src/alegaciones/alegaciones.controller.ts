import { BadRequestException, Body, Controller, Get, HttpCode, Param, Post, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes } from '@nestjs/swagger';
import { ZodResponse } from '../comun/respuesta.ts';
import {
  AlegacionDto, CrearAlegacionDto, DarConformidadDto, EscribirEnAlegacionDto, PedirAcuerdoDto, ResponderAcuerdoDto, ResponderAlegacionDto, SubirDocumentoDto,
} from '../comun/dto.ts';
import { Limitar, LimitarPdf } from '../comun/limite.ts';
import { type Acceso, AccesoActual, ConVoz, Permitir } from '../comun/permisos.ts';
import { LimitarSubidas, MAX_BYTES } from '../patrimonio/archivos.ts';
import { AvisosService } from '../patrimonio/avisos.service.ts';
import { AlegacionesService } from './alegaciones.service.ts';
import { HistorialService } from './historial.service.ts';

type Quienes = Parameters<AlegacionesService['destinatarios']>[2];
type Correo = Parameters<AvisosService['enviar']>[2];

/** Los permisos por rol van aquí. Lo que se puede hacer en cada momento lo decide `reglas.ts`. */
@Controller('procesos/:procesoId/alegaciones')
export class AlegacionesController {
  constructor(private readonly alegaciones: AlegacionesService, private readonly historial: HistorialService, private readonly avisos: AvisosService) {}

  private async avisar(a: Acceso, id: string, quienes: Quienes, correo: Correo) {
    this.avisos.enviar(a.proceso.id, await this.alegaciones.destinatarios(a, id, quienes), correo, `/alegaciones/${id}`);
  }

  @Get() @ZodResponse({ type: [AlegacionDto] })
  lista(@AccesoActual() a: Acceso) {
    return this.alegaciones.lista(a);
  }
  /** Todo lo que puede ver quien lo pide, por orden, para guardarlo o llevarlo a un profesional. */
  @LimitarPdf() @Get('historial')
  async enPdf(@AccesoActual() a: Acceso) {
    return new StreamableFile(await this.historial.pdf(a), { type: 'application/pdf', disposition: 'attachment; filename="historial.pdf"' });
  }
  @Limitar('alegaciones', 30, 60) @Post() @ConVoz()
  async crear(@AccesoActual() a: Acceso, @Body() d: CrearAlegacionDto) {
    const r = await this.alegaciones.crear(a, d);
    await this.avisar(a, r.id, d.paraTodos ? 'todos' : 'coordina', 'PRESENTADA');
    return r;
  }
  @Post(':alegacionId/apertura') @HttpCode(204) @ConVoz()
  async abrir(@AccesoActual() a: Acceso, @Param('alegacionId') id: string) {
    await this.alegaciones.abrir(a, id);
    await this.avisar(a, id, 'todos', 'NOVEDAD');
  }
  @Limitar('replicas', 60, 60) @Post(':alegacionId/mensajes') @HttpCode(204) @ConVoz()
  async escribir(@AccesoActual() a: Acceso, @Param('alegacionId') id: string, @Body() d: EscribirEnAlegacionDto) {
    await this.alegaciones.escribir(a, id, d.texto);
    await this.avisar(a, id, 'interlocutores', 'NOVEDAD');
  }
  @LimitarSubidas() @Post(':alegacionId/documentos') @ConVoz() @UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: MAX_BYTES, files: 1, fields: 5 } })) @ApiConsumes('multipart/form-data')
  async subir(@AccesoActual() a: Acceso, @Param('alegacionId') id: string, @Body() _: SubirDocumentoDto, @UploadedFile() archivo?: Express.Multer.File) {
    if (!archivo?.size) throw new BadRequestException('Falta el archivo');
    return this.alegaciones.subir(a, id, { nombre: archivo.originalname, datos: archivo.buffer });
  }
  @Get(':alegacionId/documentos/:documentoId')
  async leer(@AccesoActual() a: Acceso, @Param('alegacionId') id: string, @Param('documentoId') documentoId: string) {
    const d = await this.alegaciones.leerDocumento(a, id, documentoId);
    const nombre = encodeURIComponent(d.nombre).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
    return new StreamableFile(d.datos, { type: d.mime, length: d.datos.length, disposition: `attachment; filename*=UTF-8''${nombre}` });
  }
  @Post(':alegacionId/respuesta') @HttpCode(204)
  async responder(@AccesoActual() a: Acceso, @Param('alegacionId') id: string, @Body() d: ResponderAlegacionDto) {
    await this.alegaciones.responder(a, id, d);
    await this.avisar(a, id, d.resultado === 'RECHAZADA' ? 'interlocutores' : 'todos', 'NOVEDAD');
  }
  @Post(':alegacionId/conformidad') @HttpCode(204) @Permitir('COORDINADOR', 'HEREDERO', 'REPRESENTANTE', 'OBSERVADOR')
  async conformidad(@AccesoActual() a: Acceso, @Param('alegacionId') id: string, @Body() d: DarConformidadDto) {
    await this.alegaciones.conformidad(a, id, d);
    await this.avisar(a, id, 'interlocutores', 'NOVEDAD');
  }
  @Post(':alegacionId/retirada') @HttpCode(204) @ConVoz()
  async retirar(@AccesoActual() a: Acceso, @Param('alegacionId') id: string, @Body() d: EscribirEnAlegacionDto) {
    await this.alegaciones.retirar(a, id, d.texto);
    await this.avisar(a, id, 'coordina', 'NOVEDAD');
  }
  @Post(':alegacionId/constancia') @HttpCode(204)
  async constancia(@AccesoActual() a: Acceso, @Param('alegacionId') id: string, @Body() d: EscribirEnAlegacionDto) {
    await this.alegaciones.dejarConstancia(a, id, d.texto);
    await this.avisar(a, id, 'todos', 'NOVEDAD');
  }
  @Post(':alegacionId/aplicacion') @HttpCode(204)
  async aplicar(@AccesoActual() a: Acceso, @Param('alegacionId') id: string, @Body() d: EscribirEnAlegacionDto) {
    await this.alegaciones.aplicar(a, id, d.texto);
    await this.avisar(a, id, 'todos', 'NOVEDAD');
  }

  @Post(':alegacionId/acuerdos') @HttpCode(204) @ConVoz()
  async pedirAcuerdo(@AccesoActual() a: Acceso, @Param('alegacionId') id: string, @Body() d: PedirAcuerdoDto) {
    await this.alegaciones.pedirAcuerdo(a, id, d);
    await this.avisar(a, id, 'acuerdo', 'ACUERDO');
  }
  @Post(':alegacionId/acuerdos/:acuerdoId/respuesta') @HttpCode(204) @ConVoz()
  async responderAcuerdo(@AccesoActual() a: Acceso, @Param('alegacionId') id: string, @Param('acuerdoId') acuerdoId: string, @Body() d: ResponderAcuerdoDto) {
    if (await this.alegaciones.responderAcuerdo(a, id, acuerdoId, d)) await this.avisar(a, id, 'todos', 'RESUELTO');
  }
  @Post(':alegacionId/acuerdos/:acuerdoId/cierre') @HttpCode(204) @ConVoz()
  async cerrarAcuerdo(@AccesoActual() a: Acceso, @Param('alegacionId') id: string, @Param('acuerdoId') acuerdoId: string) {
    await this.alegaciones.cerrarAcuerdo(a, id, acuerdoId);
    await this.avisar(a, id, 'todos', 'RESUELTO');
  }
  @Post(':alegacionId/visto') @HttpCode(204) @ConVoz()
  visto(@AccesoActual() a: Acceso, @Param('alegacionId') id: string) {
    return this.alegaciones.visto(a, id);
  }
}
