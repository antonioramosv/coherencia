import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AnotacionAdmin, Autorizados, AutorizarCorreos, CambiarCuenta, CuentaAdmin, EnlaceDemo, InvitacionesAdmin } from '@coherencia/comun';
import { invitacionViva } from '../acceso/registro.ts';
import { Correo } from '../comun/correo.ts';
import { conflicto } from '../comun/errores.ts';
import { PrismaService, type Tx } from '../comun/prisma.service.ts';
import { dentroDe, huella, nuevoSecreto } from '../comun/secretos.ts';
import { administra, config } from '../config.ts';
import { CuentaService } from '../cuenta/cuenta.service.ts';
import type { AccionAdmin, Usuario } from '../generado/client.ts';

const MINUTOS_ENLACE = 15;
const MINUTOS_ABIERTO = 60;
const DIAS_DEMO = 30;
const anotar = (tx: Tx, u: Usuario, accion: AccionAdmin, sobreId?: string) => tx.registroAdmin.create({ data: { actorId: u.id, accion, sobreId } });
const escribir = () => (config.contacto ? ` Si crees que es un error, escribe a ${config.contacto}.` : '');

/** Cuentas, permisos e invitaciones. No lee nada del contenido de las herencias. Todo cambio queda en RegistroAdmin. */
@Injectable()
export class AdministracionService {
  constructor(private readonly prisma: PrismaService, private readonly correo: Correo, private readonly cuenta: CuentaService) {}

  // --- Abrir el panel

  async pedirConfirmacion(u: Usuario) {
    await this.cuenta.limitar(u);
    const secreto = nuevoSecreto();
    await this.prisma.confirmacion.create({ data: { usuarioId: u.id, tipo: 'ADMINISTRAR', hash: huella(secreto), caducaEn: dentroDe(MINUTOS_ENLACE) } });
    this.correo.enviar({
      para: u.email, asunto: 'Abrir la administración de Coherencia', boton: 'Abrir la administración',
      texto: `Hola:\n\nConfirma que quieres abrir el panel de administración. Usa el mismo navegador donde lo has pedido:\n\n${config.appUrl}/admin/confirmar#${secreto}\n\nCaduca en ${MINUTOS_ENLACE} minutos. Si no lo has pedido, alguien está usando tu sesión: cierra todas desde ${config.appUrl}/cuenta`,
    });
  }

  /** Vale solo para la sesión que lo abre, y solo si es de quien lo pidió. */
  async abrir(u: Usuario, sesionId: string, secreto: string) {
    await this.prisma.$transaction(async (tx) => {
      if ((await this.cuenta.usar(tx, secreto, 'ADMINISTRAR')).usuarioId !== u.id) throw new ForbiddenException();
      await tx.sesion.update({ where: { id: sesionId }, data: { adminHasta: dentroDe(MINUTOS_ABIERTO) } });
      await anotar(tx, u, 'PANEL_ABIERTO');
    });
  }

  // --- Cuentas

  async cuentas(): Promise<CuentaAdmin[]> {
    const us = await this.prisma.usuario.findMany({
      where: { demoId: null }, // Los personajes de una demo no son cuentas de nadie
      include: { sesiones: { where: { caducaEn: { gt: new Date() } }, select: { usadaEn: true }, orderBy: { usadaEn: 'desc' } }, participantes: { select: { rol: true } } },
      orderBy: { creadoEn: 'desc' },
    });
    return us.map((u) => {
      const coordina = u.participantes.filter((p) => p.rol === 'COORDINADOR').length;
      return {
        id: u.id, email: u.email, nombre: u.nombre, creadaEn: u.creadoEn.toISOString(), usadaEn: u.sesiones[0]?.usadaEn.toISOString() ?? null,
        sesiones: u.sesiones.length, coordina, participa: u.participantes.length - coordina,
        administra: administra(u.email), creaHerencias: u.creaHerencias, suspendidaEn: u.suspendidaEn?.toISOString() ?? null,
      };
    });
  }

  /** Quien administra se define en la configuración: desde aquí no se le puede quitar nada, tampoco a sí misma. */
  private async ajena(tx: Tx, id: string) {
    await tx.$queryRaw`SELECT id FROM usuario WHERE id = ${id}::uuid FOR UPDATE`;
    const u = await tx.usuario.findUnique({ where: { id } });
    if (!u) throw new NotFoundException();
    if (administra(u.email)) throw conflicto('ADMINISTRA', 'Es una cuenta de administración. Se cambia en la configuración del servidor.');
    return u;
  }

  async cambiar(yo: Usuario, id: string, { creaHerencias, suspendida }: CambiarCuenta) {
    const correo = await this.prisma.$transaction(async (tx) => {
      const u = await this.ajena(tx, id);
      if (creaHerencias !== undefined && creaHerencias !== u.creaHerencias) {
        await tx.usuario.update({ where: { id }, data: { creaHerencias } });
        await anotar(tx, yo, creaHerencias ? 'CREAR_PERMITIDO' : 'CREAR_RETIRADO', id);
      }
      if (suspendida === undefined || suspendida === !!u.suspendidaEn) return null;
      await tx.usuario.update({ where: { id }, data: { suspendidaEn: suspendida ? new Date() : null } });
      if (suspendida) await tx.sesion.deleteMany({ where: { usuarioId: id } });
      await anotar(tx, yo, suspendida ? 'CUENTA_SUSPENDIDA' : 'CUENTA_REACTIVADA', id);
      return u.email;
    });
    if (!correo) return;
    this.correo.enviar(suspendida
      ? { para: correo, asunto: 'Tu cuenta está suspendida', texto: `Hola:\n\nTu cuenta de Coherencia está suspendida y no puedes entrar. Tus datos y tus herencias se conservan.${escribir()}`, responderA: config.contacto }
      : { para: correo, asunto: 'Tu cuenta vuelve a estar activa', boton: 'Entrar', texto: `Hola:\n\nYa puedes volver a entrar en Coherencia:\n\n${config.appUrl}/entrar` });
  }

  async cerrarSesiones(yo: Usuario, id: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.ajena(tx, id);
      if ((await tx.sesion.deleteMany({ where: { usuarioId: id } })).count) await anotar(tx, yo, 'SESIONES_CERRADAS', id);
    });
  }

  /** Con las mismas condiciones que si lo hiciera la persona: no puede dejar una herencia compartida sin coordinación. */
  async eliminar(yo: Usuario, id: string) {
    const { email } = await this.cuenta.borrarCuenta(async (tx) => {
      await this.ajena(tx, id);
      await anotar(tx, yo, 'CUENTA_ELIMINADA', id);
      return id;
    });
    this.correo.enviar({ para: email, asunto: 'Tu cuenta se ha eliminado', texto: `Hola:\n\nTu cuenta de Coherencia se ha eliminado desde la administración.${escribir()}`, responderA: config.contacto });
  }

  // --- Invitaciones

  async invitaciones(): Promise<InvitacionesAdmin> {
    const [autorizados, invitaciones] = await Promise.all([
      this.prisma.correoAutorizado.findMany({ orderBy: { creadoEn: 'desc' } }),
      this.prisma.invitacion.findMany({ where: invitacionViva(), select: { email: true, caducaEn: true }, orderBy: { caducaEn: 'asc' } }),
    ]);
    const conCuenta = new Set((await this.prisma.usuario.findMany({ where: { email: { in: invitaciones.map((i) => i.email) } }, select: { email: true } })).map((u) => u.email));
    // Si a alguien le han invitado a varias, cuenta la que caduca más tarde
    const deHerencias = new Map(invitaciones.filter((i) => !conCuenta.has(i.email)).map((i) => [i.email, i.caducaEn]));
    return {
      limitado: !config.registroAbierto,
      autorizados: autorizados.map((a) => ({ id: a.id, email: a.email, creadoEn: a.creadoEn.toISOString(), avisadoEn: a.avisadoEn?.toISOString() ?? null })),
      deHerencias: [...deHerencias].map(([email, caducaEn]) => ({ email, caducaEn: caducaEn.toISOString() })),
    };
  }

  private invitar(para: string) {
    this.correo.enviar({
      para, asunto: 'Tienes acceso a Coherencia', boton: 'Crear mi cuenta', responderA: config.contacto,
      texto: `Hola:\n\nYa puedes crear tu cuenta en Coherencia, una aplicación para repartir una herencia por fases. Usa este mismo correo:\n\n${config.appUrl}/registro\n\nSi no lo esperabas, puedes ignorar este mensaje. Cómo usamos tu correo: ${config.appUrl}/privacidad`,
    });
  }

  async autorizar(yo: Usuario, { emails, avisar }: AutorizarCorreos): Promise<Autorizados> {
    const unicos = [...new Set(emails)];
    const nuevos = await this.prisma.$transaction(async (tx) => {
      const donde = { where: { email: { in: unicos } }, select: { email: true } };
      const ya = new Set([...(await tx.usuario.findMany(donde)), ...(await tx.correoAutorizado.findMany(donde))].map((x) => x.email));
      const nuevos = unicos.filter((x) => !ya.has(x));
      for (const email of nuevos) {
        const { id } = await tx.correoAutorizado.create({ data: { email, avisadoEn: avisar ? new Date() : null } });
        await anotar(tx, yo, avisar ? 'CORREO_INVITADO' : 'CORREO_AUTORIZADO', id);
      }
      return nuevos;
    });
    if (avisar) nuevos.forEach((x) => this.invitar(x));
    return { nuevos: nuevos.length, repetidos: unicos.length - nuevos.length };
  }

  async avisar(yo: Usuario, id: string) {
    const email = await this.prisma.$transaction(async (tx) => {
      const a = await tx.correoAutorizado.findUnique({ where: { id } });
      if (!a) throw new NotFoundException();
      if (a.avisadoEn && a.avisadoEn > dentroDe(-1)) throw conflicto('RECIEN_ENVIADA', 'La invitación se acaba de enviar. Espera un minuto.');
      await tx.correoAutorizado.update({ where: { id }, data: { avisadoEn: new Date() } });
      await anotar(tx, yo, 'CORREO_INVITADO', id);
      return a.email;
    });
    this.invitar(email);
  }

  async retirar(yo: Usuario, id: string) {
    await this.prisma.$transaction(async (tx) => {
      if (!(await tx.correoAutorizado.deleteMany({ where: { id } })).count) throw new NotFoundException();
      await anotar(tx, yo, 'CORREO_RETIRADO', id);
    });
  }

  // --- Demo

  async enlacesDemo(): Promise<EnlaceDemo[]> {
    const xs = await this.prisma.enlaceDemo.findMany({ orderBy: { creadoEn: 'desc' } });
    return xs.map((x) => ({
      id: x.id, nota: x.nota, url: `${config.appUrl}/demo#${x.secreto}`, creadoEn: x.creadoEn.toISOString(),
      caducaEn: x.caducaEn.toISOString(), usos: x.usos, usadoEn: x.usadoEn?.toISOString() ?? null,
    }));
  }

  async crearEnlaceDemo(yo: Usuario, nota: string) {
    const secreto = nuevoSecreto();
    await this.prisma.$transaction(async (tx) => {
      const { id } = await tx.enlaceDemo.create({ data: { nota, secreto, hash: huella(secreto), caducaEn: dentroDe(DIAS_DEMO * 24 * 60) } });
      await anotar(tx, yo, 'DEMO_CREADA', id);
    });
  }

  async anularEnlaceDemo(yo: Usuario, id: string) {
    await this.prisma.$transaction(async (tx) => {
      if (!(await tx.enlaceDemo.deleteMany({ where: { id } })).count) throw new NotFoundException();
      await anotar(tx, yo, 'DEMO_ANULADA', id);
    });
  }

  // --- Registro

  async registro(): Promise<AnotacionAdmin[]> {
    const xs = await this.prisma.registroAdmin.findMany({ orderBy: { creadoEn: 'desc' }, take: 200 });
    const where = { id: { in: xs.flatMap((x) => [x.actorId, x.sobreId ?? x.actorId]) } };
    const correos = new Map([
      ...(await this.prisma.correoAutorizado.findMany({ where })).map((x) => [x.id, x.email] as const),
      ...(await this.prisma.usuario.findMany({ where, select: { id: true, email: true } })).map((x) => [x.id, x.email] as const),
      ...(await this.prisma.enlaceDemo.findMany({ where })).map((x) => [x.id, x.nota] as const),
    ]);
    return xs.map((x) => ({
      id: x.id, accion: x.accion, creadoEn: x.creadoEn.toISOString(), actor: correos.get(x.actorId) ?? null,
      sobre: correos.get(x.sobreId ?? '') ?? null, haySobre: !!x.sobreId,
    }));
  }
}
