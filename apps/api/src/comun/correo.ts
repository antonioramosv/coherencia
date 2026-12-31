import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { waitUntil } from '@vercel/functions';
import { config, esLocal } from '../config.ts';
import { enDemo } from './contexto.ts';
import { enHtml } from './plantilla.ts';

export interface Mensaje {
  para: string;
  asunto: string;
  /** Un párrafo que solo lleva una dirección se convierte en el botón. */
  texto: string;
  /** Qué dice el botón. */
  boton?: string;
  /** A quién llega la respuesta. */
  responderA?: string;
  /** Sale también desde una demo. Solo si quien visita no elige a quién llega. */
  desdeDemo?: boolean;
}

/** Los correos solo avisan y enlazan: nunca llevan importes, bienes, nombres de fallecidos ni preferencias. */
export abstract class Correo {
  private readonly log = new Logger('Correo');
  protected abstract entregar(m: Mensaje): Promise<void>;

  /** Espera a la entrega y dice si ha salido. */
  async entregado(m: Mensaje): Promise<boolean> {
    // En la demo se puede escribir el correo de cualquiera: no sale ninguno
    if (enDemo() && !m.desdeDemo) return true;
    // El error puede incluir la dirección: se registra solo su tipo
    return this.entregar(m).then(() => true, (e: { code?: string }) => { this.log.error(`No se pudo entregar un correo (${e?.code ?? 'desconocido'})`); return false; });
  }

  /** No espera a la entrega, para que la respuesta no revele si se envió algo. */
  enviar(m: Mensaje): void {
    // En Vercel, lo que siga en marcha tras responder se detiene si no se avisa. Fuera no hace nada
    waitUntil(this.entregado(m));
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

/**
 * Mientras el dominio no esté autenticado, Brevo pone su propio remitente, pero deja el nuestro en la respuesta
 * y en el identificador si no se indican. Ese remitente es el correo de quien administra, que no se enseña a nadie.
 */
export const sinRemitente = (appUrl: string) => {
  const { hostname } = new URL(appUrl);
  return { replyTo: `Coherencia <no-responder@${hostname}>`, messageId: `<${randomUUID()}@${hostname}>` };
};

@Injectable()
export class CorreoSmtp extends Correo {
  private transporte?: Transporter;
  protected async entregar(m: Mensaje) {
    // Los personajes de una demo no tienen buzón
    if (/@[0-9a-f]{8}\.vidal\.example$/.test(m.para)) return;
    this.transporte ??= createTransport({ url: conTls(config.smtpUrl), auth: config.smtpAcceso });
    const oculto = sinRemitente(config.appUrl);
    await this.transporte.sendMail({ ...oculto, from: config.correoDe, to: m.para, replyTo: m.responderA ?? oculto.replyTo, subject: m.asunto, text: m.texto, html: enHtml(m.asunto, m.texto, m.boton) });
  }
}
