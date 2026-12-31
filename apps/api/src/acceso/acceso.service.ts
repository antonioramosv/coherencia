import { GoneException, Injectable, Logger } from '@nestjs/common';
import { conflicto } from '../comun/errores.ts';
import { Correo } from '../comun/correo.ts';
import { Limitar, LimiteService } from '../comun/limite.ts';
import { caducidad } from '../comun/permisos.ts';
import { nombreDispositivo } from './dispositivo.ts';
import { PrismaService, type Tx } from '../comun/prisma.service.ts';
import { dentroDe, huella, nuevoSecreto } from '../comun/secretos.ts';
import { config } from '../config.ts';
import type { Usuario } from '../generado/client.ts';
import { registrar } from '../procesos/eventos.ts';

const MINUTOS_ENLACE = 15;
const MAX_POR_CORREO = 3;
/** Todo lo que se puede intentar sin haber entrado, por red. */
export const LimitarAcceso = () => Limitar('acceso', 20, MINUTOS_ENLACE, 'Demasiados intentos. Prueba dentro de unos minutos.');

@Injectable()
export class AccesoService {
  private readonly log = new Logger('Acceso');
  constructor(private readonly prisma: PrismaService, private readonly correo: Correo, private readonly limites: LimiteService) {}

  /** Responde igual exista o no la cuenta, y también si se ha pedido demasiadas veces. */
  async pedirEnlace(email: string, invitacionId?: string) {
    const recientes = await this.prisma.enlaceAcceso.count({ where: { email, creadoEn: { gt: dentroDe(-MINUTOS_ENLACE) } } });
    if (recientes >= MAX_POR_CORREO) return;
    // Quien no tiene cuenta no puede gastar los correos que hacen falta a los demás. Las dos ramas hacen lo mismo y tardan igual
    const conocido = (await this.prisma.usuario.count({ where: { email } })) > 0 || !!invitacionId;
    if (!(await this.limites.cabe('enlaces', conocido ? 'conocidos' : 'nuevos', conocido ? Infinity : config.altasAlDia, 24 * 60))) return this.log.warn('Se ha llegado al máximo de altas de hoy');
    const secreto = nuevoSecreto();
    await this.prisma.enlaceAcceso.create({ data: { email, invitacionId, hash: huella(secreto), caducaEn: dentroDe(MINUTOS_ENLACE) } });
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
      const usuario = await tx.usuario.upsert({ where: { email: enlace.email }, update: {}, create: { email: enlace.email } });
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

  async salir(sesionId: string) {
    await this.prisma.sesion.deleteMany({ where: { id: sesionId } });
  }

  /** Quien abre la invitación confirma que el correo es suyo con un enlace de acceso normal. */
  async enlaceDeInvitacion(secreto: string) {
    const inv = await this.prisma.invitacion.findFirst({ where: { hash: huella(secreto), aceptadaEn: null, revocadaEn: null, caducaEn: { gt: new Date() } } });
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
      where: { ...cual, email: usuario.email, aceptadaEn: null, revocadaEn: null, caducaEn: { gt: new Date() } },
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
