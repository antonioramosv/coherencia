import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, StreamableFile } from '@nestjs/common';
import { ZodResponse } from '../comun/respuesta.ts';
import { AlegacionesService } from '../alegaciones/alegaciones.service.ts';
import {
  CerrarDto, CierreDto, ConvocarEncuentroDto, ProbarCambiosDto, ProponerIntercambioDto, PruebaDto, ResponderIntercambioDto, ResponderPropuestaDto, RetomarDto, TerminarEncuentroDto,
} from '../comun/dto.ts';
import { Limitar, LimitarPdf } from '../comun/limite.ts';
import { type Acceso, AccesoActual, ConVoz } from '../comun/permisos.ts';
import { AvisosService } from '../patrimonio/avisos.service.ts';
import { FasesService } from '../procesos/fases.service.ts';
import { CierreService } from './cierre.service.ts';
import { DocumentoService } from './documento.service.ts';
import { EncuentrosService } from './encuentros.service.ts';
import { IntercambiosService } from './intercambios.service.ts';

/** De la propuesta publicada al final. Sin @ConVoz, los cambios son solo de quien coordina. */
@Controller('procesos/:procesoId/cierre')
export class CierreController {
  constructor(
    private readonly cierre: CierreService, private readonly intercambios: IntercambiosService, private readonly encuentros: EncuentrosService, private readonly documento: DocumentoService,
    private readonly fases: FasesService, private readonly avisos: AvisosService, private readonly alegaciones: AlegacionesService,
  ) {}

  @Get() @ZodResponse({ type: CierreDto })
  ver(@AccesoActual() a: Acceso) {
    return this.cierre.ver(a);
  }
  @LimitarPdf() @Get('documento')
  async enPdf(@AccesoActual() a: Acceso) {
    return new StreamableFile(await this.documento.descargar(a), { type: 'application/pdf', disposition: 'attachment; filename="reparto.pdf"' });
  }
  @Post() @HttpCode(204)
  async cerrar(@AccesoActual() a: Acceso, @Body() d: CerrarDto) {
    await this.cierre.cerrar(a, d.confirmacion ?? null);
    await this.avisos.aLasDemas(a, 'CERRADO');
  }
  @Post('retomar') @HttpCode(204)
  async retomar(@AccesoActual() a: Acceso, @Body() d: RetomarDto) {
    await this.fases.retomar(a, d.plazoDias);
    await this.avisos.aLasDemas(a, 'RETOMADO', '');
  }
  @Put('respuesta') @HttpCode(204) @ConVoz()
  async responder(@AccesoActual() a: Acceso, @Body() d: ResponderPropuestaDto) {
    const alegacionId = await this.cierre.responder(a, d);
    if (alegacionId) this.avisos.enviar(a.proceso.id, await this.alegaciones.destinatarios(a, alegacionId, d.paraTodos ? 'todos' : 'coordina'), 'PRESENTADA', `/alegaciones/${alegacionId}`);
  }

  @Limitar('pruebas', 300, 60) @Post('intercambios/prueba') @HttpCode(200) @ConVoz() @ZodResponse({ type: PruebaDto, status: 200 })
  probarIntercambio(@AccesoActual() a: Acceso, @Body() d: ProponerIntercambioDto) {
    return this.intercambios.probar(a, d);
  }
  @Limitar('intercambios', 30, 60) @Post('intercambios') @ConVoz()
  async proponer(@AccesoActual() a: Acceso, @Body() d: ProponerIntercambioDto) {
    const { id, conId } = await this.intercambios.proponer(a, d);
    await this.avisos.aPersonas(a, [conId], 'INTERCAMBIO');
    return { id };
  }
  @Put('intercambios/:intercambioId') @HttpCode(204) @ConVoz()
  async responderIntercambio(@AccesoActual() a: Acceso, @Param('intercambioId') id: string, @Body() d: ResponderIntercambioDto) {
    await this.avisos.aPersonas(a, [await this.intercambios.responder(a, id, d.acepta)], 'INTERCAMBIO_RESPONDIDO');
    if (d.acepta) await this.avisos.aQuienCoordina(a, 'INTERCAMBIO_ACORDADO');
  }
  @Delete('intercambios/:intercambioId') @HttpCode(204) @ConVoz()
  retirar(@AccesoActual() a: Acceso, @Param('intercambioId') id: string) {
    return this.intercambios.retirar(a, id);
  }
  @Post('intercambios/incorporar') @HttpCode(204)
  async incorporar(@AccesoActual() a: Acceso) {
    await this.intercambios.incorporar(a);
    await this.avisos.aTodos(a, 'PROPUESTA');
  }

  @Limitar('encuentros', 20, 60) @Post('encuentros')
  async convocar(@AccesoActual() a: Acceso, @Body() d: ConvocarEncuentroDto) {
    const r = await this.encuentros.convocar(a, d);
    await this.avisos.aLasDemas(a, 'ENCUENTRO');
    return r;
  }
  @Limitar('pruebas', 300, 60) @Post('encuentros/prueba') @ZodResponse({ type: PruebaDto, status: 200 }) @HttpCode(200)
  probar(@AccesoActual() a: Acceso, @Body() d: ProbarCambiosDto) {
    return this.encuentros.probar(a, d.cambios);
  }
  @Delete('encuentros/:encuentroId') @HttpCode(204)
  async anular(@AccesoActual() a: Acceso, @Param('encuentroId') id: string) {
    await this.encuentros.anular(a, id);
    await this.avisos.aLasDemas(a, 'ENCUENTRO_ANULADO');
  }
  @Limitar('encuentros', 20, 60) @Post('encuentros/:encuentroId/resumen') @HttpCode(204)
  async terminar(@AccesoActual() a: Acceso, @Param('encuentroId') id: string, @Body() d: TerminarEncuentroDto) {
    await this.encuentros.terminar(a, id, d);
    await this.avisos.aLasDemas(a, 'ENCUENTRO_TERMINADO');
    if (d.cambios.length) await this.avisos.aTodos(a, 'PROPUESTA');
  }
}
