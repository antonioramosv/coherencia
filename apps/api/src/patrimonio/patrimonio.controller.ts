import {
  applyDecorators, BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, StreamableFile, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import {
  AvisarDeBienDto, CambiarAdjuntoDto, AvisosCatastroDto, BuscarDireccionDto, BuscarPuntoDto, BuscarReferenciaDto, CambiarBienDto, CambiarDeudaDto, CambiarFaseDto, CrearBienDto,
  CrearComentarioDto, CrearDeudaDto, ImportarBienesDto, InventarioDto, ResolverAvisoDto, RespuestaCatastroDto, SubirAdjuntoDto,
} from '../comun/dto.ts';
import { type Acceso, AccesoActual, Permitir } from '../comun/permisos.ts';
import { FasesService } from '../procesos/fases.service.ts';
import { AdjuntosService } from './adjuntos.service.ts';
import { MAX_BYTES } from './archivos.ts';
import { AvisosService } from './avisos.service.ts';
import { BienesService } from './bienes.service.ts';
import { CatastroService } from './catastro.service.ts';
import { ComentariosService } from './comentarios.service.ts';
import { PdfService } from './pdf.service.ts';

/** Quien participa con voz: todos menos quien observa. */
const ConVoz = () => Permitir('COORDINADOR', 'HEREDERO', 'REPRESENTANTE');

const ConArchivo = () => applyDecorators(
  UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: MAX_BYTES, files: 1, fields: 5 } })), ApiConsumes('multipart/form-data'), ApiBody({ type: SubirAdjuntoDto }),
);
const subida = (d: SubirAdjuntoDto, archivo?: Express.Multer.File) => {
  if (!archivo?.size) throw new BadRequestException('Falta el archivo');
  return { tipo: d.tipo, paraTodos: d.paraTodos === 'true', datos: archivo.buffer, nombre: archivo.originalname };
};

/** ProcesoGuard protege todas las rutas. Sin @Permitir, los cambios son solo de quien coordina. */
@Controller('procesos/:procesoId')
export class PatrimonioController {
  constructor(
    private readonly bienes: BienesService, private readonly adjuntos: AdjuntosService, private readonly comentarios: ComentariosService,
    private readonly catastro: CatastroService, private readonly fases: FasesService, private readonly avisos: AvisosService, private readonly pdf: PdfService,
  ) {}

  @Get('inventario') @ZodResponse({ type: InventarioDto })
  inventario(@AccesoActual() a: Acceso) {
    return this.bienes.inventario(a);
  }
  @Get('inventario/pdf')
  async enPdf(@AccesoActual() a: Acceso) {
    return new StreamableFile(await this.pdf.inventario(a), { type: 'application/pdf', disposition: 'attachment; filename="inventario.pdf"' });
  }
  @Post('inventario/confirmacion') @HttpCode(204) @Permitir('HEREDERO', 'REPRESENTANTE')
  confirmar(@AccesoActual() a: Acceso) {
    return this.comentarios.confirmar(a);
  }
  @Post('fase') @HttpCode(204)
  async cambiarFase(@AccesoActual() a: Acceso, @Body() d: CambiarFaseDto) {
    const { desde } = await this.fases.cambiar(a, d);
    if (d.a === 'INVENTARIO') await this.avisos.inventarioAbierto(a, desde !== 'BORRADOR');
  }

  @Post('bienes')
  crear(@AccesoActual() a: Acceso, @Body() d: CrearBienDto) {
    return this.bienes.crear(a, [d]);
  }
  @Post('bienes/importacion') @HttpCode(204)
  async importar(@AccesoActual() a: Acceso, @Body() d: ImportarBienesDto) {
    await this.bienes.crear(a, d.bienes);
  }
  @Put('bienes/:bienId') @HttpCode(204)
  cambiar(@AccesoActual() a: Acceso, @Param('bienId') id: string, @Body() d: CambiarBienDto) {
    return this.bienes.cambiar(a, id, d);
  }
  @Delete('bienes/:bienId') @HttpCode(204)
  eliminar(@AccesoActual() a: Acceso, @Param('bienId') id: string) {
    return this.bienes.eliminar(a, id);
  }

  @Post('deudas')
  crearDeuda(@AccesoActual() a: Acceso, @Body() d: CrearDeudaDto) {
    return this.bienes.crearDeuda(a, d);
  }
  @Patch('deudas/:deudaId') @HttpCode(204)
  cambiarDeuda(@AccesoActual() a: Acceso, @Param('deudaId') id: string, @Body() d: CambiarDeudaDto) {
    return this.bienes.cambiarDeuda(a, id, d);
  }
  @Delete('deudas/:deudaId') @HttpCode(204)
  eliminarDeuda(@AccesoActual() a: Acceso, @Param('deudaId') id: string) {
    return this.bienes.eliminarDeuda(a, id);
  }

  @Post('bienes/:bienId/adjuntos') @ConArchivo()
  subir(@AccesoActual() a: Acceso, @Param('bienId') bienId: string, @Body() d: SubirAdjuntoDto, @UploadedFile() archivo?: Express.Multer.File) {
    return this.adjuntos.subir(a, { bienId }, subida(d, archivo));
  }
  @Post('herencias/:herenciaId/documentos') @ConArchivo()
  subirDocumento(@AccesoActual() a: Acceso, @Param('herenciaId') herenciaId: string, @Body() d: SubirAdjuntoDto, @UploadedFile() archivo?: Express.Multer.File) {
    return this.adjuntos.subir(a, { herenciaId }, subida(d, archivo));
  }
  @Patch('adjuntos/:adjuntoId') @HttpCode(204)
  cambiarAdjunto(@AccesoActual() a: Acceso, @Param('adjuntoId') id: string, @Body() d: CambiarAdjuntoDto) {
    return this.adjuntos.cambiarVisibilidad(a, id, d.paraTodos);
  }
  /** Cada descarga comprueba el permiso: no hay enlaces que se puedan reenviar. */
  @Get('adjuntos/:adjuntoId')
  async leer(@AccesoActual() a: Acceso, @Param('adjuntoId') id: string) {
    const x = await this.adjuntos.leer(a, id);
    const nombre = encodeURIComponent(x.nombre).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
    return new StreamableFile(x.datos, { type: x.mime, length: x.datos.length, disposition: `${x.tipo === 'FOTO' ? 'inline' : 'attachment'}; filename*=UTF-8''${nombre}` });
  }
  @Delete('adjuntos/:adjuntoId') @HttpCode(204)
  eliminarAdjunto(@AccesoActual() a: Acceso, @Param('adjuntoId') id: string) {
    return this.adjuntos.eliminar(a, id);
  }

  @Post('bienes/:bienId/comentarios') @ConVoz()
  async comentar(@AccesoActual() a: Acceso, @Param('bienId') id: string, @Body() d: CrearComentarioDto) {
    const c = await this.comentarios.crear(a, id, d);
    if (d.tipo === 'VALOR_CUESTIONADO') await this.avisos.avisoCreado(a);
    return c;
  }
  @Post('avisos') @ConVoz()
  async avisar(@AccesoActual() a: Acceso, @Body() d: AvisarDeBienDto) {
    const c = await this.comentarios.bienQueFalta(a, d.texto);
    await this.avisos.avisoCreado(a);
    return c;
  }
  @Post('comentarios/:comentarioId/respuesta') @HttpCode(204)
  async resolver(@AccesoActual() a: Acceso, @Param('comentarioId') id: string, @Body() d: ResolverAvisoDto) {
    await this.comentarios.resolver(a, id, d.respuesta);
    await this.avisos.avisoResuelto(a, id);
  }
  @Delete('comentarios/:comentarioId') @HttpCode(204) @ConVoz()
  eliminarComentario(@AccesoActual() a: Acceso, @Param('comentarioId') id: string) {
    return this.comentarios.eliminar(a, id);
  }

  @Post('catastro/direccion') @HttpCode(200) @ZodResponse({ type: RespuestaCatastroDto })
  async porDireccion(@AccesoActual() a: Acceso, @Body() d: BuscarDireccionDto) {
    return { resultado: await this.catastro.porDireccion(a, d) };
  }
  @Post('catastro/referencia') @HttpCode(200) @ZodResponse({ type: RespuestaCatastroDto })
  async porReferencia(@AccesoActual() a: Acceso, @Body() d: BuscarReferenciaDto) {
    return { resultado: await this.catastro.porReferencia(a, d.referencia) };
  }
  @Post('catastro/punto') @HttpCode(200) @ZodResponse({ type: RespuestaCatastroDto })
  async porPunto(@AccesoActual() a: Acceso, @Body() d: BuscarPuntoDto) {
    return { resultado: await this.catastro.porPunto(a, d) };
  }
  @Post('bienes/:bienId/catastro') @HttpCode(200) @ZodResponse({ type: AvisosCatastroDto })
  completar(@AccesoActual() a: Acceso, @Param('bienId') id: string) {
    return this.catastro.completar(a, id);
  }
}
