import { Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { config, esLocal } from '../config.ts';
import { enHtml } from './plantilla.ts';

export interface Mensaje {
  para: string;
  asunto: string;
  /** Un párrafo que solo lleva una dirección se convierte en el botón. */
  texto: string;
  /** Qué dice el botón. */
  boton?: string;
}

/** Los correos solo avisan y enlazan: nunca llevan importes, bienes, nombres de fallecidos ni preferencias. */
export abstract class Correo {
  private readonly log = new Logger('Correo');
  protected abstract entregar(m: Mensaje): Promise<void>;

  /** Espera a la entrega y dice si ha salido. */
  async entregado(m: Mensaje): Promise<boolean> {
    // El error puede incluir la dirección: se registra solo su tipo
    return this.entregar(m).then(() => true, (e: { code?: string }) => { this.log.error(`No se pudo entregar un correo (${e?.code ?? 'desconocido'})`); return false; });
  }

  /** No espera a la entrega, para que la respuesta no revele si se envió algo. */
  enviar(m: Mensaje): void {
    void this.entregado(m);
  }
}

/** Fuera de este ordenador, si el servidor de correo no ofrece una conexión cifrada no se envía nada. */
export const conTls = (smtp: string) => {
  const u = new URL(smtp);
  if (!esLocal(u)) {
    u.searchParams.delete('ignoreTLS');
    if (u.protocol === 'smtp:') u.searchParams.set('requireTLS', 'true');
  }
  return u.href;
};

@Injectable()
export class CorreoSmtp extends Correo {
  private transporte?: Transporter;
  protected async entregar(m: Mensaje) {
    // En la demo nadie ha dado su correo: lo que se escriba puede ser el de cualquiera
    if (config.esDemo) return;
    this.transporte ??= createTransport(conTls(config.smtpUrl));
    await this.transporte.sendMail({ from: config.correoDe, to: m.para, subject: m.asunto, text: m.texto, html: enHtml(m.asunto, m.texto, m.boton) });
  }
}
