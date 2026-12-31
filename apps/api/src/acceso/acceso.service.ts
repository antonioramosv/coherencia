import { GoneException, Injectable, Logger } from '@nestjs/common';
import { conflicto } from '../comun/errores.ts';
import { Correo, type Mensaje } from '../comun/correo.ts';
import { Limitar, LimiteService } from '../comun/limite.ts';
import { caducidad } from '../comun/permisos.ts';
import { nombreDispositivo } from './dispositivo.ts';
import { PrismaService, type Tx } from '../comun/prisma.service.ts';
import { dentroDe, huella, nuevoSecreto } from '../comun/secretos.ts';
import { config } from '../config.ts';
import type { Usuario } from '../generado/client.ts';
import { invitacionViva, tienePermiso } from './registro.ts';
import { registrar } from '../procesos/eventos.ts';

const MINUTOS_ENLACE = 15;
const MAX_POR_CORREO = 3;
/** Todo lo que se puede intentar sin haber entrado, por red. */
export const LimitarAcceso = () => Limitar('acceso', 20, MINUTOS_ENLACE, 'Demasiados intentos. Prueba dentro de unos minutos.');

const pedir = (que: string) => (config.contacto ? `\n\n${que}, responde a este mensaje o escribe a ${config.contacto}.` : '');
const sinAcceso = (para: string): Mensaje => ({
  para, asunto: 'Tu acceso a Coherencia', responderA: config.contacto,
  texto: `Hola:\n\nSe ha pedido entrar en Coherencia con este correo, que todavía no tiene acceso: por ahora el registro es solo por invitación.${pedir('Para solicitar una invitación y conseguir acceso anticipado')}\n\nSi no has sido tú, puedes ignorar este mensaje.`,
});
const suspendida = (para: string): Mensaje => ({
  para, asunto: 'Tu cuenta está suspendida', responderA: config.contacto,
  texto: `Hola:\n\nTu cuenta de Coherencia está suspendida y no puedes entrar. Tus datos y tus herencias se conservan.${pedir('Si crees que es un error')}`,
});

@Injectable()
export class AccesoService {
  private readonly log = new Logger('Acceso');
  constructor(private readonly prisma: PrismaService, private readonly correo: Correo, private readonly limites: LimiteService) {}

  /**
   * Responde igual exista o no la cuenta, y también si se ha pedido demasiadas veces o ese correo no puede registrarse.
   * Qué ha pasado solo lo sabe quien lee ese correo: decirlo en la pantalla dejaría averiguar quién está en un reparto.
   */
  async pedirEnlace(email: string, invitacionId?: string) {
    const pedidos = await this.prisma.enlaceAcceso.findMany({ where: { email, creadoEn: { gt: dentroDe(-24 * 60) } }, select: { creadoEn: true } });
    if (pedidos.filter((x) => x.creadoEn > dentroDe(-MINUTOS_ENLACE)).length >= MAX_POR_CORREO) return;
    const [usuario, { permitido }] = await Promise.all([this.prisma.usuario.findUnique({ where: { email } }), tienePermiso(this.prisma, email)]);
    // Quien no tiene cuenta ni permiso no puede gastar los correos que hacen falta a los demás
    const conocido = !!usuario || permitido || !!invitacionId;
    const cabe = await this.limites.cabe('enlaces', conocido ? 'conocidos' : 'nuevos', conocido ? Infinity : config.altasAlDia, 24 * 60);
    const entra = cabe && !usuario?.suspendidaEn && (conocido || config.registroAbierto);
    const secreto = nuevoSecreto();
    // Se guarda también si no va a entrar, ya caducado: así todos los casos tardan lo mismo
    await this.prisma.enlaceAcceso.create({ data: { email, invitacionId, hash: huella(secreto), caducaEn: dentroDe(entra ? MINUTOS_ENLACE : 0) } });
    if (!cabe) return this.log.warn('Se ha llegado al máximo de altas de hoy');
    if (!entra) {
      // La negativa, como mucho una vez al día
      if (!pedidos.length) this.correo.enviar(usuario ? suspendida(email) : sinAcceso(email));
      return;
    }
    this.correo.enviar({
      para: email,
      asunto: 'Tu enlace para entrar en Coherencia', boton: 'Entrar',
      // El secreto va tras # para que no llegue a los registros del servidor
      texto: `Hola:\n\nEntra en Coherencia con este enlace:\n\n${config.appUrl}/entrar/confirmar#${secreto}\n\nSirve una sola vez y caduca en ${MINUTOS_ENLACE} minutos. Si no lo has pedido, puedes ignorar este mensaje.`,
    });
  }

  async entrar(secreto: string, recordar = true, agente?: string): Promise<{ sesion: string; procesoId: string | null }> {
    return this.prisma.$transaction(async (tx) => {
      const hash = huella(secreto);
      // Marcar y comprobar a la vez impide usar dos veces el mismo enlace
      const { count } = await tx.enlaceAcceso.updateMany({ where: { hash, usadoEn: null, caducaEn: { gt: new Date() } }, data: { usadoEn: new Date() } });
      if (!count) throw new GoneException('Este enlace ya no sirve. Pide uno nuevo.');
      const enlace = await tx.enlaceAcceso.findUniqueOrThrow({ where: { hash } });
      const usuario = await this.cuentaDe(tx, enlace.email);
      const procesoId = enlace.invitacionId ? await this.aceptar(tx, { id: enlace.invitacionId }, usuario) : null;
      const sesion = nuevoSecreto();
      await tx.sesion.create({ data: { hash: huella(sesion), usuarioId: usuario.id, recordar, dispositivo: nombreDispositivo(agente), caducaEn: caducidad(recordar) } });
      // Lo caducado ya no sirve para nada: no se guarda
      await tx.sesion.deleteMany({ where: { caducaEn: { lt: new Date() } } });
      await tx.enlaceAcceso.deleteMany({ where: { caducaEn: { lt: dentroDe(-24 * 60) } } });
      await tx.limite.deleteMany({ where: { hasta: { lt: new Date() } } });
      return { sesion, procesoId };
    });
  }

  /** La suya o, si puede registrarse, una nueva. Se comprueba otra vez: el permiso pudo retirarse después de enviar el enlace. */
  private async cuentaDe(tx: Tx, email: string): Promise<Usuario> {
    const usuario = await tx.usuario.findUnique({ where: { email } });
    if (usuario && !usuario.suspendidaEn) return usuario;
    const { permitido, autorizadoId } = await tienePermiso(tx, email);
    if (usuario || !(permitido || config.registroAbierto)) throw new GoneException('Este enlace ya no sirve.');
    // El permiso se gasta: si más adelante elimina su cuenta, no queda su correo guardado
    await tx.correoAutorizado.deleteMany({ where: { email } });
    return tx.usuario.upsert({ where: { email }, update: {}, create: { id: autorizadoId, email } });
  }

  async salir(sesionId: string) {
    await this.prisma.sesion.deleteMany({ where: { id: sesionId } });
  }

  /** Quien abre la invitación confirma que el correo es suyo con un enlace de acceso normal. */
  async enlaceDeInvitacion(secreto: string) {
    const inv = await this.prisma.invitacion.findFirst({ where: { hash: huella(secreto), ...invitacionViva() } });
    if (!inv) throw new GoneException('Esta invitación ya no sirve. Pide otra a quien coordina.');
    await this.pedirEnlace(inv.email, inv.id);
  }

  async aceptarConSesion(secreto: string, usuario: Usuario) {
    const procesoId = await this.prisma.$transaction((tx) => this.aceptar(tx, { hash: huella(secreto) }, usuario));
    if (!procesoId) throw new GoneException('Esta invitación no sirve para tu correo o ha caducado.');
    return { procesoId };
  }

  private async aceptar(tx: Tx, cual: { id: string } | { hash: string }, usuario: Usuario): Promise<string | null> {
    // La invitación solo vale para el correo al que se envió
    const { count } = await tx.invitacion.updateMany({
      where: { ...cual, email: usuario.email, ...invitacionViva() },
      data: { aceptadaEn: new Date() },
    });
    if (!count) return null;
    const { participante } = await tx.invitacion.findUniqueOrThrow({ where: cual as { id: string }, include: { participante: true } });
    if (await tx.participante.findUnique({ where: { procesoId_usuarioId: { procesoId: participante.procesoId, usuarioId: usuario.id } } }))
      throw conflicto('YA_PARTICIPAS', 'Ya participas en este proceso.');
    await tx.participante.update({
      where: { id: participante.id },
      data: { usuarioId: usuario.id, estadoInvitacion: 'ACEPTADA', version: { increment: 1 } },
    });
    if (!usuario.nombre) await tx.usuario.update({ where: { id: usuario.id }, data: { nombre: participante.nombre } });
    await registrar(tx, participante.procesoId, participante.id, 'INVITACION_ACEPTADA', { participanteId: participante.id });
    return participante.procesoId;
  }
}
