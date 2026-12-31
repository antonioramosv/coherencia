import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, StreamableFile } from '@nestjs/common';
import { ZodResponse } from '../comun/respuesta.ts';
import { AjustarConversacionDto, ConversacionAbiertaDto, ConversacionDto, EscribirMensajeDto, MarcarLeidoDto, SinLeerDto, VerMensajesDto } from '../comun/dto.ts';
import { LimitarPdf } from '../comun/limite.ts';
import { type Acceso, AccesoActual, ConVoz, Permitir } from '../comun/permisos.ts';
import { AvisosService } from '../patrimonio/avisos.service.ts';
import { MensajesService } from './mensajes.service.ts';

const TodasLasPersonas = () => Permitir('COORDINADOR', 'HEREDERO', 'REPRESENTANTE', 'OBSERVADOR');

/** `conversacionId` es el de la herencia, si es su grupo, o el de la otra persona. */
@Controller('procesos/:procesoId/mensajes')
export class MensajesController {
  constructor(private readonly mensajes: MensajesService, private readonly avisos: AvisosService) {}

  @Get() @ZodResponse({ type: [ConversacionDto] })
  lista(@AccesoActual() a: Acceso) {
    return this.mensajes.lista(a);
  }
  /** Para el menú y los avisos. No cuenta las conversaciones silenciadas. */
  @Get('sin-leer') @ZodResponse({ type: SinLeerDto })
  sinLeer(@AccesoActual() a: Acceso) {
    return this.mensajes.sinLeer(a);
  }
  @Get(':conversacionId') @ZodResponse({ type: ConversacionAbiertaDto })
  ver(@AccesoActual() a: Acceso, @Param('conversacionId') id: string, @Query() q: VerMensajesDto) {
    return this.mensajes.ver(a, id, q.antes);
  }
  @LimitarPdf() @Get(':conversacionId/pdf')
  async pdf(@AccesoActual() a: Acceso, @Param('conversacionId') id: string) {
    return new StreamableFile(await this.mensajes.pdf(a, id), { type: 'application/pdf', disposition: 'attachment; filename="mensajes.pdf"' });
  }
  @Post(':conversacionId') @ConVoz()
  async escribir(@AccesoActual() a: Acceso, @Param('conversacionId') id: string, @Body() d: EscribirMensajeDto) {
    const { correos, ...r } = await this.mensajes.escribir(a, id, d.texto);
    for (const c of correos) this.avisos.enviar(a.proceso.id, [c.email], 'MENSAJE', `/mensajes/${c.conversacionId}`);
    return r;
  }
  @Post(':conversacionId/lectura') @HttpCode(204) @TodasLasPersonas()
  leer(@AccesoActual() a: Acceso, @Param('conversacionId') id: string, @Body() d: MarcarLeidoDto) {
    return this.mensajes.leer(a, id, d.hasta);
  }
  @Put(':conversacionId/ajustes') @HttpCode(204) @TodasLasPersonas()
  ajustar(@AccesoActual() a: Acceso, @Param('conversacionId') id: string, @Body() d: AjustarConversacionDto) {
    return this.mensajes.ajustar(a, id, d);
  }
}
