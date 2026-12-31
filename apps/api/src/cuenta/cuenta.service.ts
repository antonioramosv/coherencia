import { ForbiddenException, GoneException, HttpException, Injectable } from '@nestjs/common';
import type { CambiarPerfil, HerenciaDeCuenta, SesionAbierta } from '@coherencia/comun';
import { Correo } from '../comun/correo.ts';
import { conflicto } from '../comun/errores.ts';
import { PrismaService, type Tx } from '../comun/prisma.service.ts';
import { dentroDe, huella, nuevoSecreto } from '../comun/secretos.ts';
import { administra, config } from '../config.ts';
import type { Participante, Proceso, Usuario } from '../generado/client.ts';
import { cerradas } from '../preferencias/reglas.ts';
import { registrar } from '../procesos/eventos.ts';
import { BorradoService } from './borrado.service.ts';
import { candidatosARelevo } from './reglas.ts';

const MINUTOS = 30;
const DIAS_PARA_ANULAR = 7;
const MAX_CORREOS = 3;
const NO_SIRVE = 'Este enlace ya no sirve.';

type Mia = Participante & { proceso: Proceso & { participantes: (Participante & { _count: { cuotas: number } })[] } };

/** Lo que cada persona puede hacer con su cuenta. Lo delicado se confirma desde el correo. */
@Injectable()
export class CuentaService {
  constructor(private readonly prisma: PrismaService, private readonly correo: Correo, private readonly borrado: BorradoService) {}

  /** El nombre también se corrige en las herencias donde participa. */
  async cambiar(u: Usuario, d: CambiarPerfil) {
    return this.prisma.$transaction(async (tx) => {
      if (d.nombre && d.nombre !== u.nombre) {
        const mias = (await tx.participante.findMany({ where: { usuarioId: u.id } })).filter((p) => p.nombre !== d.nombre);
        const otras = await tx.participante.findMany({ where: { procesoId: { in: mias.map((p) => p.procesoId) }, id: { notIn: mias.map((p) => p.id) } }, select: { nombre: true } });
        const repetido = otras.some((p) => p.nombre.toLocaleLowerCase('es') === d.nombre!.toLocaleLowerCase('es'));
        // Dos personas con el mismo nombre harían ambigua la historia de la herencia
        if (repetido) throw conflicto('NOMBRE_REPETIDO', 'En una de tus herencias ya hay alguien con ese nombre. Añade un apellido.');
        for (const p of mias) {
          await tx.participante.update({ where: { id: p.id }, data: { nombre: d.nombre, version: { increment: 1 } } });
          await registrar(tx, p.procesoId, p.id, 'PARTICIPANTE_CAMBIADO', { participanteId: p.id });
        }
      }
      return tx.usuario.update({ where: { id: u.id }, data: d });
    });
  }

  // --- Sesiones

  async sesiones(u: Usuario, actual: string): Promise<SesionAbierta[]> {
    const ss = await this.prisma.sesion.findMany({ where: { usuarioId: u.id, caducaEn: { gt: new Date() } }, orderBy: { usadaEn: 'desc' } });
    return ss.map((s) => ({ id: s.id, dispositivo: s.dispositivo, usadaEn: s.usadaEn.toISOString(), estaMisma: s.id === actual }));
  }

  async cerrarSesion(u: Usuario, id: string) {
    await this.prisma.sesion.deleteMany({ where: { id, usuarioId: u.id } });
  }

  async cerrarLasDemas(u: Usuario, actual: string) {
    await this.prisma.sesion.deleteMany({ where: { usuarioId: u.id, id: { not: actual } } });
  }

  // --- Correo

  /** Lo que se confirma desde el correo comparte la cuenta. */
  async limitar(u: Usuario) {
    if ((await this.prisma.confirmacion.count({ where: { usuarioId: u.id, creadoEn: { gt: dentroDe(-MINUTOS) } } })) >= MAX_CORREOS)
      throw new HttpException('Has pedido varios correos seguidos. Prueba dentro de media hora.', 429);
  }

  async pedirCambioDeCorreo(u: Usuario, email: string) {
    if (email === u.email) throw conflicto('MISMO_CORREO', 'Ese ya es tu correo.');
    if (administra(u.email)) throw conflicto('ADMINISTRAS', 'Es un correo de administración: antes hay que cambiarlo en la configuración del servidor.');
    await this.limitar(u);
    const [secreto, anular] = [nuevoSecreto(), nuevoSecreto()];
    const ocupado = await this.prisma.usuario.count({ where: { email } });
    await this.prisma.confirmacion.create({
      data: {
        usuarioId: u.id, tipo: 'CORREO', hash: huella(secreto), caducaEn: dentroDe(MINUTOS),
        emailNuevo: email, emailAnterior: u.email, hashAnular: huella(anular), anulableHasta: dentroDe(DIAS_PARA_ANULAR * 24 * 60),
      },
    });
    // A quien pregunta no se le dice si el correo ya tiene cuenta; al dueño de ese correo, sí
    this.correo.enviar(ocupado
      ? { para: email, asunto: 'Ya tienes una cuenta en Coherencia', texto: `Hola:\n\nAlguien ha querido usar este correo en otra cuenta de Coherencia. No se ha cambiado nada.\n\nSi has sido tú, elimina antes la cuenta de este correo o elige otro.` }
      : { para: email, asunto: 'Confirma tu nuevo correo', boton: 'Confirmar', texto: `Hola:\n\nConfirma que quieres entrar en Coherencia con este correo:\n\n${config.appUrl}/cuenta/correo#${secreto}\n\nCaduca en ${MINUTOS} minutos. Si no lo has pedido, ignora este mensaje.` });
    this.correo.enviar({
      para: u.email, asunto: 'Han pedido cambiar tu correo', boton: 'Deshacer el cambio',
      texto: `Hola:\n\nHan pedido cambiar el correo de tu cuenta de Coherencia. Si has sido tú, no tienes que hacer nada.\n\nSi no has sido tú, deshazlo aquí. También se cerrarán todas las sesiones:\n\n${config.appUrl}/cuenta/deshacer#${anular}\n\nTienes ${DIAS_PARA_ANULAR} días.`,
    });
  }

  private async ponerCorreo(tx: Tx, usuarioId: string, email: string) {
    const antes = await tx.usuario.findUniqueOrThrow({ where: { id: usuarioId } });
    const mias = await tx.participante.findMany({ where: { usuarioId }, select: { procesoId: true } });
    if (await tx.usuario.count({ where: { email } })) throw conflicto('CORREO_OCUPADO', 'Ese correo ya tiene otra cuenta.');
    if (await tx.participante.count({ where: { procesoId: { in: mias.map((p) => p.procesoId) }, email, OR: [{ usuarioId: null }, { usuarioId: { not: usuarioId } }] } }))
      throw conflicto('CORREO_OCUPADO', 'Otra persona de una de tus herencias figura con ese correo. Habla con quien coordina.');
    await tx.usuario.update({ where: { id: usuarioId }, data: { email } });
    await tx.participante.updateMany({ where: { usuarioId }, data: { email, version: { increment: 1 } } });
    await tx.enlaceAcceso.deleteMany({ where: { email: antes.email } });
    await tx.correoAutorizado.deleteMany({ where: { email } });
  }

  async confirmarCorreo(u: Usuario, secreto: string) {
    await this.prisma.$transaction(async (tx) => {
      // Se comprueba antes de gastarlo
      if (await tx.confirmacion.count({ where: { hash: huella(secreto), tipo: 'CORREO', usuarioId: { not: u.id } } }))
        throw new ForbiddenException({ statusCode: 403, codigo: 'OTRA_CUENTA', message: 'Este enlace es de otra cuenta. Entra con la que pidió el cambio y vuelve a abrirlo.' });
      const c = await this.usar(tx, secreto, 'CORREO');
      await this.ponerCorreo(tx, c.usuarioId, c.emailNuevo!);
    });
  }

  /** Desde el correo anterior: recupera la cuenta y echa a quien estuviera dentro. */
  async anularCorreo(secreto: string) {
    await this.prisma.$transaction(async (tx) => {
      const donde = { hashAnular: huella(secreto), anulableHasta: { gt: new Date() } };
      const c = await tx.confirmacion.findFirst({ where: donde });
      if (!c || !(await tx.confirmacion.updateMany({ where: donde, data: { anulableHasta: null } })).count) throw new GoneException(NO_SIRVE);
      // Lo que se pidió después deja de valer. Lo anterior no: podría ser el dueño legítimo quien aún deba deshacerlo
      await tx.confirmacion.updateMany({ where: { usuarioId: c.usuarioId, creadoEn: { gte: c.creadoEn } }, data: { anulableHasta: null, caducaEn: new Date(0) } });
      const u = await tx.usuario.findUniqueOrThrow({ where: { id: c.usuarioId } });
      if (u.email !== c.emailAnterior) {
        // Si entró con su correo de siempre después del cambio, se creó una cuenta vacía que ahora estorba
        await tx.usuario.deleteMany({ where: { email: c.emailAnterior!, participantes: { none: {} } } });
        await this.ponerCorreo(tx, u.id, c.emailAnterior!);
      }
      await tx.sesion.deleteMany({ where: { usuarioId: u.id } });
    });
  }

  /** Marcar y comprobar a la vez impide usar dos veces el mismo enlace. */
  async usar(tx: Tx, secreto: string, tipo: 'CORREO' | 'ELIMINAR' | 'ADMINISTRAR') {
    const hash = huella(secreto);
    const { count } = await tx.confirmacion.updateMany({ where: { hash, tipo, usadaEn: null, caducaEn: { gt: new Date() } }, data: { usadaEn: new Date() } });
    if (!count) throw new GoneException(NO_SIRVE);
    return tx.confirmacion.findUniqueOrThrow({ where: { hash } });
  }

  // --- Eliminar

  private mias(tx: Tx, usuarioId: string): Promise<Mia[]> {
    return tx.participante.findMany({
      where: { usuarioId },
      include: { proceso: { include: { participantes: { include: { _count: { select: { cuotas: true } } }, orderBy: { creadoEn: 'asc' } } } } },
      orderBy: { proceso: { creadoEn: 'desc' } },
    });
  }

  private alEliminar(p: Mia): HerenciaDeCuenta['alEliminar'] {
    if (p.rol !== 'COORDINADOR') return 'SIGUE';
    return p.proceso.participantes.some((x) => x.id !== p.id && x.usuarioId) ? 'RELEVO' : 'BORRAR';
  }

  async herencias(u: Usuario): Promise<HerenciaDeCuenta[]> {
    return Promise.all((await this.mias(this.prisma, u.id)).map(async (p) => {
      const coordino = p.rol === 'COORDINADOR';
      const persona = ({ id, nombre }: { id: string; nombre: string }) => ({ id, nombre });
      const ofrecidaA = coordino ? p.proceso.participantes.find((x) => x.id === p.proceso.relevoId) : undefined;
      return {
        id: p.procesoId, nombre: p.proceso.nombre, coordino, alEliminar: this.alEliminar(p),
        ofrecidaA: ofrecidaA ? persona(ofrecidaA) : null,
        meLaOfrecen: p.proceso.relevoId === p.id,
        candidatos: coordino ? (await candidatosARelevo(this.prisma, p.proceso)).map(persona) : [],
      };
    }));
  }

  /** Con el correo recién cambiado se espera: así nadie que haya entrado en la cuenta de otro puede eliminarla. */
  private async comprobarQuePuede(tx: Tx, usuarioId: string) {
    if (await tx.confirmacion.count({ where: { usuarioId, tipo: 'CORREO', usadaEn: { not: null }, anulableHasta: { gt: new Date() } } }))
      throw conflicto('CORREO_RECIENTE', `Has cambiado de correo hace menos de ${DIAS_PARA_ANULAR} días. Por seguridad, espera a que pasen.`);
    const mias = await this.mias(tx, usuarioId);
    if (mias.some((p) => this.alEliminar(p) === 'RELEVO')) throw conflicto('COORDINAS', 'Antes, otra persona tiene que coordinar tus herencias.');
    return mias;
  }

  async pedirEliminar(u: Usuario) {
    await this.comprobarQuePuede(this.prisma, u.id);
    await this.limitar(u);
    const secreto = nuevoSecreto();
    await this.prisma.confirmacion.create({ data: { usuarioId: u.id, tipo: 'ELIMINAR', hash: huella(secreto), caducaEn: dentroDe(MINUTOS) } });
    this.correo.enviar({
      para: u.email, asunto: 'Confirma que quieres eliminar tu cuenta', boton: 'Eliminar mi cuenta',
      texto: `Hola:\n\nElimina tu cuenta de Coherencia desde este enlace:\n\n${config.appUrl}/cuenta/eliminar#${secreto}\n\nNo se puede deshacer. Caduca en ${MINUTOS} minutos. Si no lo has pedido, ignora este mensaje y cierra las sesiones que no conozcas.`,
    });
  }

  async eliminar(secreto: string) {
    await this.borrarCuenta(async (tx) => (await this.usar(tx, secreto, 'ELIMINAR')).usuarioId);
  }

  /** Único lugar que elimina una cuenta. `cual` comprueba que se puede y dice de quién es, en la misma transacción. */
  async borrarCuenta(cual: (tx: Tx) => Promise<string>) {
    const { claves, avisar, email } = await this.prisma.$transaction(async (tx) => {
      const usuarioId = await cual(tx);
      // Nadie entra, cambia de fase ni recibe la coordinación mientras tanto
      await tx.$queryRaw`SELECT p.id FROM proceso p JOIN participante x ON x.proceso_id = p.id WHERE x.usuario_id = ${usuarioId}::uuid ORDER BY p.id FOR UPDATE OF p, x`;
      const claves: string[] = [];
      const avisar: string[] = [];
      for (const p of await this.comprobarQuePuede(tx, usuarioId)) {
        if (this.alEliminar(p) === 'BORRAR') claves.push(...(await this.borrado.borrarProceso(tx, p.procesoId)));
        else {
          await this.salirDe(tx, p);
          avisar.push(...p.proceso.participantes.flatMap((x) => (x.rol === 'COORDINADOR' && x.usuarioId && x.email ? [x.email] : [])));
        }
      }
      const { email, fotoClave } = await tx.usuario.delete({ where: { id: usuarioId } });
      if (fotoClave) claves.push(fotoClave);
      await tx.enlaceAcceso.deleteMany({ where: { email } });
      return { claves, avisar, email };
    });
    await this.borrado.quitarArchivos(claves);
    for (const para of new Set(avisar))
      this.correo.enviar({ para, asunto: 'Una persona ha eliminado su cuenta', texto: `Hola:\n\nUna persona de una herencia que coordinas ha eliminado su cuenta. Conserva su parte, y puedes volver a invitarla.\n\n${config.appUrl}\n` });
    return { email };
  }

  /** Sigue heredando y su historia se conserva. Desaparecen el acceso, el correo y lo que ya no hace falta. */
  private async salirDe(tx: Tx, p: Mia) {
    const ultima = await tx.inventarioVersion.findFirst({ where: { procesoId: p.procesoId }, orderBy: { numero: 'desc' }, select: { id: true } });
    // Con la fase cerrada, la propuesta se apoya en lo enviado. Antes, o de un inventario anterior, no sirve a nadie
    const seUsa = cerradas(p.proceso.fase) && ultima ? { NOT: { inventarioVersionId: ultima.id, enviadoEn: { not: null } } } : {};
    await tx.envioPreferencias.deleteMany({ where: { participanteId: p.id, ...seUsa } });
    await tx.preferencia.updateMany({ where: { envio: { participanteId: p.id }, motivoCompartido: false }, data: { motivo: null } });
    await tx.comentario.deleteMany({ where: { autorId: p.id } });
    await tx.invitacion.deleteMany({ where: { participanteId: p.id } });
    await tx.proceso.updateMany({ where: { relevoId: p.id }, data: { relevoId: null } });
    await tx.participante.update({ where: { id: p.id }, data: { usuarioId: null, email: null, accesoDesde: new Date(), estadoInvitacion: 'SIN_INVITAR', version: { increment: 1 } } });
    await registrar(tx, p.procesoId, p.id, 'CUENTA_ELIMINADA', { participanteId: p.id });
  }
}
