import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { CambiarCuotas, CambiarHerencia, CrearHerencia, CrearProceso, DetalleProceso, Evento, ResumenProceso } from '@coherencia/comun';
import { cambioSimultaneo, conflicto } from '../comun/errores.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService } from '../comun/prisma.service.ts';
import type { Participante, Prisma, Proceso, Rol, Usuario } from '../generado/client.ts';
import { herenciasVisibles } from '../patrimonio/visibilidad.ts';
import { type DatosEvento, registrar } from './eventos.ts';
import { decidePor, preguntasPara } from '../propuesta/pendiente.ts';
import { contradicciones } from '../voluntad/revisar.ts';
import { fotografiar } from './foto.ts';
import { FasesService } from './fases.service.ts';

type Toca = Pick<ResumenProceso, 'misPreferencias' | 'hayPropuesta' | 'tePreguntan'>;
const NADA: Toca = { misPreferencias: null, hayPropuesta: false, tePreguntan: false };
const resumen = (p: Proceso, miRol: Rol, toca = NADA): ResumenProceso => ({
  id: p.id, nombre: p.nombre, fase: p.fase, plazoFase: p.plazoFase?.toISOString() ?? null, miRol, abierto: miRol === 'COORDINADOR' || p.fase !== 'BORRADOR', ...toca,
});
const conFecha = <T extends { fechaFallecimiento?: string | null }>({ fechaFallecimiento: f, ...h }: T) => ({
  ...h, fechaFallecimiento: f ? new Date(f) : f,
});

@Injectable()
export class ProcesosService {
  constructor(private readonly prisma: PrismaService, private readonly fases: FasesService) {}

  async mios(u: Usuario): Promise<ResumenProceso[]> {
    const ps = await this.prisma.participante.findMany({ where: { usuarioId: u.id }, include: { proceso: true }, orderBy: { proceso: { creadoEn: 'desc' } } });
    return Promise.all(ps.map(async (p) => resumen(p.proceso, p.rol, await this.toca(p.proceso, p))));
  }

  private async toca(p: Proceso, yo: Participante): Promise<Toca> {
    const [misPreferencias, publicadas, preguntas] = await Promise.all([
      this.misPreferencias(p, yo),
      p.fase === 'BORRADOR' ? 0 : this.prisma.propuesta.count({ where: { procesoId: p.id, publicadaEn: { not: null } } }),
      preguntasPara(this.prisma, p, yo.rol === 'OBSERVADOR' ? null : decidePor(yo)),
    ]);
    const persona = yo.representaAId ?? yo.id;
    return { misPreferencias, hayPropuesta: publicadas > 0, tePreguntan: preguntas.aportacion || preguntas.ofertas.some((o) => o.respuestas.some((r) => r.participanteId === persona && r.acepta === null)) };
  }

  /** Si a quien pregunta le toca responder, y si ya lo ha hecho. */
  async misPreferencias(p: Proceso, yo: { id: string; representaAId: string | null; interesPropio: boolean }) {
    if (p.fase !== 'PREFERENCIAS' || yo.interesPropio) return null;
    const r = (await this.fases.respuestas(this.prisma, p.id)).find((x) => x.id === (yo.representaAId ?? yo.id));
    return r ? (r.enviado ? 'ENVIADAS' : 'PENDIENTES') : null;
  }

  async crear(u: Usuario, d: CrearProceso): Promise<ResumenProceso> {
    return this.prisma.$transaction(async (tx) => {
      const p = await tx.proceso.create({ data: { nombre: d.nombre, herencias: { create: conFecha(d.herencia) } } });
      const yo = await tx.participante.create({
        data: { procesoId: p.id, usuarioId: u.id, nombre: d.miNombre, email: u.email, rol: 'COORDINADOR', estadoInvitacion: 'ACEPTADA' },
      });
      if (!u.nombre) await tx.usuario.update({ where: { id: u.id }, data: { nombre: d.miNombre } });
      await registrar(tx, p.id, yo.id, 'PROCESO_CREADO');
      return resumen(p, yo.rol);
    });
  }

  async detalle({ proceso, yo, coordina, abierto }: Acceso): Promise<DetalleProceso> {
    const base = { ...resumen(proceso, yo.rol, await this.toca(proceso, yo)), version: proceso.version };
    if (!abierto) return { ...base, herencias: [], participantes: [], pendientes: [] };
    const [herencias, participantes, bienes] = await Promise.all([

      this.prisma.herencia.findMany({ where: { procesoId: proceso.id }, include: { cuotas: { orderBy: { creadoEn: 'asc' } } }, orderBy: { creadoEn: 'asc' } }),
      this.prisma.participante.findMany({ where: { procesoId: proceso.id }, orderBy: { creadoEn: 'asc' } }),
      this.prisma.bien.count({ where: { procesoId: proceso.id } }),
    ]);
    const heredan = new Set(herencias.flatMap((h) => h.cuotas.map((c) => c.participanteId)));
    return {
      ...base,
      herencias: herencias.map((h) => ({ ...h, fechaFallecimiento: h.fechaFallecimiento?.toISOString().slice(0, 10) ?? null })),
      participantes: participantes.map((p) => ({ ...p, hereda: heredan.has(p.id), soyYo: p.id === yo.id, email: coordina || p.id === yo.id ? p.email : null })),
      pendientes: coordina && proceso.fase === 'BORRADOR' ? this.fases.pendientesDeBorrador(herencias, participantes, bienes, contradicciones(await fotografiar(this.prisma, proceso.id))) : [],
    };
  }

  async cambiar(a: Acceso, { nombre, version }: { nombre: string; version: number }) {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.proceso.updateMany({ where: { id: a.proceso.id, version }, data: { nombre, version: { increment: 1 } } });
      if (!count) throw cambioSimultaneo();
      await registrar(tx, a.proceso.id, a.yo.id, 'PROCESO_CAMBIADO');
    });
  }

  async crearHerencia(a: Acceso, d: CrearHerencia) {
    return this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR');
      const { id } = await tx.herencia.create({ data: { ...conFecha(d), procesoId: a.proceso.id } });
      await registrar(tx, a.proceso.id, a.yo.id, 'HERENCIA_CREADA', { herenciaId: id });
      return { id };
    });
  }

  async cambiarHerencia(a: Acceso, id: string, { version, ...d }: CambiarHerencia) {
    await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', 'INVENTARIO');
      const donde = { id, procesoId: a.proceso.id };
      if (!(await tx.herencia.count({ where: donde }))) throw new NotFoundException();
      const { count } = await tx.herencia.updateMany({ where: { ...donde, version }, data: { ...conFecha(d), version: { increment: 1 } } });
      if (!count) throw cambioSimultaneo();
      await registrar(tx, a.proceso.id, a.yo.id, 'HERENCIA_CAMBIADA', { herenciaId: id });
      await this.fases.pedirNuevaConfirmacion(tx, [id]);
    });
  }

  async eliminarHerencia(a: Acceso, id: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR');
      const ids = (await tx.herencia.findMany({ where: { procesoId: a.proceso.id }, select: { id: true } })).map((h) => h.id);
      if (!ids.includes(id)) throw new NotFoundException();
      if (ids.length === 1) throw conflicto('ULTIMA_HERENCIA', 'Hace falta al menos una herencia.');
      if (await tx.herencia.count({ where: { id, OR: [{ bienes: { some: {} } }, { deudas: { some: {} } }, { documentos: { some: {} } }, { condiciones: { some: {} } }, { otrasDonaciones: { some: {} } }] } }))
        throw conflicto('TIENE_BIENES', 'Elimina o mueve antes sus bienes, deudas, documentos y condiciones.');
      await tx.herencia.delete({ where: { id } });
      await registrar(tx, a.proceso.id, a.yo.id, 'HERENCIA_ELIMINADA', { herenciaId: id });
    });
  }

  /** Sustituye todas las cuotas de una herencia. Pueden no sumar 1 mientras es borrador. */
  async cambiarCuotas(a: Acceso, herenciaId: string, { version, cuotas }: CambiarCuotas) {
    await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR');
      const donde = { id: herenciaId, procesoId: a.proceso.id };
      if (!(await tx.herencia.count({ where: donde }))) throw new NotFoundException();
      const validos = await tx.participante.count({
        where: { id: { in: cuotas.map((c) => c.participanteId) }, procesoId: a.proceso.id, rol: { in: ['HEREDERO', 'COORDINADOR'] } },
      });
      if (validos !== cuotas.length) throw new BadRequestException('Solo pueden tener cuota los herederos y quien coordina');
      const { count } = await tx.herencia.updateMany({ where: { ...donde, version }, data: { version: { increment: 1 } } });
      if (!count) throw cambioSimultaneo();
      await tx.cuota.deleteMany({ where: { herenciaId } });
      await tx.cuota.createMany({ data: cuotas.map((c) => ({ ...c, herenciaId })) });
      await registrar(tx, a.proceso.id, a.yo.id, 'CUOTAS_CAMBIADAS', { herenciaId });
    });
  }

  async actividad(a: Acceso, filtro: Prisma.EventoWhereInput = {}): Promise<Evento[]> {
    const { proceso, coordina, yo } = a;
    const ve = await herenciasVisibles(this.prisma, a);
    const [eventos, participantes, herencias, bienes] = await Promise.all([
      this.prisma.evento.findMany({
        where: { procesoId: proceso.id, ...(!coordina ? { visibilidad: 'TODOS' } : yo.coordinaDesde ? { OR: [{ visibilidad: 'TODOS' }, { creadoEn: { gte: yo.coordinaDesde } }] } : {}), AND: filtro }, orderBy: { creadoEn: 'desc' }, take: 500,
      }),
      this.prisma.participante.findMany({ where: { procesoId: proceso.id }, select: { id: true, nombre: true } }),
      this.prisma.herencia.findMany({ where: { procesoId: proceso.id }, select: { id: true, nombre: true } }),
      this.prisma.bien.findMany({ where: { procesoId: proceso.id }, select: { id: true, nombre: true } }),
    ]);
    const nombres = new Map([...participantes, ...herencias, ...bienes].map((x) => [x.id, x.nombre]));
    const visible = (d: DatosEvento) => coordina || !d.herencias || d.herencias.some((h) => ve.has(h));
    return eventos.filter((e) => visible(e.datos as DatosEvento)).slice(0, 200).map((e) => {
      const d = e.datos as DatosEvento;
      return {
        id: e.id,
        accion: e.accion as Evento['accion'],
        creadoEn: e.creadoEn.toISOString(),
        actor: nombres.get(e.actorId ?? '') ?? null,
        sobre: nombres.get(d.bienId ?? d.participanteId ?? d.herenciaId ?? '') ?? null,
        bienId: d.bienId && nombres.has(d.bienId) ? d.bienId : null,
      };
    });
  }
}
