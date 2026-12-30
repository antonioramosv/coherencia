import { Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { config } from '../config.ts';

export interface Mensaje {
  para: string;
  asunto: string;
  texto: string;
}

/** Los correos solo avisan y enlazan: nunca llevan importes, bienes, nombres de fallecidos ni preferencias. */
export abstract class Correo {
  private readonly log = new Logger('Correo');
  protected abstract entregar(m: Mensaje): Promise<void>;

  /** No espera a la entrega, para que la respuesta no revele si se envió algo. */
  enviar(m: Mensaje): void {
    // El error puede incluir la dirección: se registra solo su tipo
    this.entregar(m).catch((e: { code?: string }) => this.log.error(`No se pudo entregar un correo (${e?.code ?? 'desconocido'})`));
  }
}

@Injectable()
export class CorreoSmtp extends Correo {
  private transporte?: Transporter;
  protected async entregar(m: Mensaje) {
    this.transporte ??= createTransport(config.smtpUrl);
    await this.transporte.sendMail({ from: config.correoDe, to: m.para, subject: m.asunto, text: m.texto });
  }
}
