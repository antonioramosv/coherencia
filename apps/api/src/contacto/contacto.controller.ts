import { Body, Controller, HttpCode, HttpException, Post, ServiceUnavailableException } from '@nestjs/common';
import type { MotivoContacto } from '@coherencia/comun';
import { Correo } from '../comun/correo.ts';
import { ContactarDto } from '../comun/dto.ts';
import { Limitar, LimiteService } from '../comun/limite.ts';
import { Publico } from '../comun/permisos.ts';
import { config } from '../config.ts';

/** Entre todos y al día: el resto de los correos del plan gratuito hace falta para entrar. */
const AL_DIA = 50;
const ASUNTO: Record<MotivoContacto, string> = { INVITACION: 'Solicitud de invitación', DEMO: 'Solicitud de la demo', CONSULTA: 'Consulta' };

/** Escribir al responsable sin conocer su correo. Ninguna respuesta lo incluye, y el mensaje no se guarda ni se registra. */
@Controller('contacto')
export class ContactoController {
  constructor(private readonly correo: Correo, private readonly limites: LimiteService) {}

  @Publico() @Limitar('contacto', 5, 60, 'Has enviado varios mensajes seguidos. Prueba dentro de una hora.') @Post() @HttpCode(204)
  async escribir(@Body() { motivo, nombre, email, mensaje }: ContactarDto) {
    const noSale = () => new ServiceUnavailableException('No se ha podido enviar el mensaje. Prueba más tarde.');
    if (!config.contacto) throw noSale();
    if (!(await this.limites.cabe('contacto', 'todos', AL_DIA, 24 * 60))) throw new HttpException('Hoy no se admiten más mensajes. Prueba mañana.', 429);
    const enviado = await this.correo.entregado({
      para: config.contacto, asunto: `${ASUNTO[motivo]} · Coherencia`, responderA: email, desdeDemo: true,
      texto: `${ASUNTO[motivo]} desde el formulario de contacto.\n\nNombre: ${nombre.replace(/\s+/g, ' ')}\n\nCorreo, sin comprobar: ${email}${mensaje && `\n\nMensaje:\n\n${mensaje}`}`,
    });
    if (!enviado) throw noSale();
  }
}
