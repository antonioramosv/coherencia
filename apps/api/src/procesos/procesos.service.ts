import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { type CambiarCuotas, type CambiarHerencia, type CambiarNecesarias, type CrearHerencia, type CrearProceso, type DetalleProceso, type Evento, pideQuienDecide, problemaDeRegla, type ProcesoEnLista, type ResumenProceso } from '@coherencia/comun';
import { cent } from '../cifrado/valores.ts';
import { cambioSimultaneo, conflicto } from '../comun/errores.ts';
import { comprobarTope } from '../comun/topes.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService } from '../comun/prisma.service.ts';
import type { Participante, Prisma, Proceso, Rol, Usuario } from '../generado/client.ts';
import { herenciasVisibles } from '../patrimonio/visibilidad.ts';
import { type DatosEvento, registrar } from './eventos.ts';
import { faltaPorResponder } from '../cierre/estado.ts';
import { versionDeFoto } from '../cuenta/retrato.service.ts';
import { decidePor, preguntasPara } from '../propuesta/pendiente.ts';
import { contradicciones } from '../voluntad/revisar.ts';
import { fotografiar } from './foto.ts';
import { FasesService } from './fases.service.ts';

type Toca = Pick<ResumenProceso, 'misPreferencias' | 'hayPropuesta' | 'tePreguntan' | 'faltaTuRespuesta'>;
const NADA: Toca = { misPreferencias: null, hayPropuesta: false, tePreguntan: false, faltaTuRespuesta: false };
const resumen = (p: Proceso, miRol: Rol, toca = NADA): ResumenProceso => ({
  id: p.id, nombre: p.nombre, fase: p.fase, plazoFase: p.plazoFase?.toISOString() ?? null, miRol, abierto: miRol === 'COORDINADOR' || p.fase !== 'BORRADOR', ...toca,
});
type Regla = Parameters<typeof problemaDeRegla>[0];
/** La regla de cierre tiene que valer para esa herencia. Deja a nulo quién decide si la regla no lo pide. */
const conRegla = (d: Regla) => {
  const problema = problemaDeRegla(d);
  if (problema) throw new BadRequestException(problema);
  return { regla: d.regla, reglaDecide: pideQuienDecide(d.regla) ? d.reglaDecide! : null };
};
const conFecha = <T extends { fechaFallecimiento?: string | null }>({ fechaFallecimiento: f, ...h }: T) => ({
  ...h, fechaFallecimiento: f ? new Date(f) : f,
});

@Injectable()
export class ProcesosService {
  constructor(private readonly prisma: PrismaService, private readonly fases: FasesService) {}

  async mios(u: Usuario): Promise<ProcesoEnLista[]> {
    const ps = await this.prisma.participante.findMany({ where: { usuarioId: u.id }, include: { proceso: true }, orderBy: { proceso: { creadoEn: 'desc' } } });
    return Promise.all(ps.map(async (p) => {
      const [toca, fotos] = await Promise.all([this.toca(p.proceso, p), this.fotos(p.proceso, p)]);
      return { ...resumen(p.proceso, p.rol, toca), fotos };
    }));
  }

  /** Las de los bienes más valiosos, una por bien y con las mismas reglas que el inventario. */
  private async fotos(proceso: Proceso, yo: Participante): Promise<string[]> {
    const coordina = yo.rol === 'COORDINADOR';
    if (!coordina && proceso.fase === 'BORRADOR') return [];
    const ve = await herenciasVisibles(this.prisma, { proceso, yo });
    const foto = { tipo: 'FOTO' as const, ...(coordina ? {} : { paraTodos: true }) };
    const bienes = await this.prisma.bien.findMany({
      where: { procesoId: proceso.id, herencias: { some: { herenciaId: { in: [...ve] } } }, adjuntos: { some: foto } },
      select: { valorCent: true, adjuntos: { where: foto, orderBy: { creadoEn: 'asc' }, take: 1, select: { id: true } } }, orderBy: { creadoEn: 'asc' },
    });
    // El valor está cifrado: la base de datos no puede ordenar por él
    const valor = (b: { valorCent: string | null }) => cent(b.valorCent) ?? -1;
    return bienes.sort((a, b) => valor(b) - valor(a)).slice(0, 4).map((b) => b.adjuntos[0].id);
  }

  private async toca(p: Proceso, yo: Participante): Promise<Toca> {
    const persona = yo.rol === 'OBSERVADOR' ? null : decidePor(yo);
    const [misPreferencias, publicadas, preguntas, falta] = await Promise.all([
      this.misPreferencias(p, yo),
      p.fase === 'BORRADOR' ? 0 : this.prisma.propuesta.count({ where: { procesoId: p.id, publicadaEn: { not: null } } }),
      preguntasPara(this.prisma, p, persona),
      faltaPorResponder(this.prisma, p, persona),
    ]);
    return { misPreferencias, hayPropuesta: publicadas > 0, tePreguntan: preguntas.faltaAportacion || preguntas.faltaCompartir, faltaTuRespuesta: falta.propuesta || falta.intercambio };
  }

  /** Si a quien pregunta le toca responder, y si ya lo ha hecho. */
  async misPreferencias(p: Proceso, yo: { id: string; representaAId: string | null; interesPropio: boolean }) {
    if (p.fase !== 'PREFERENCIAS' || yo.interesPropio) return null;
    const r = (await this.fases.respuestas(this.prisma, p.id)).find((x) => x.id === (yo.representaAId ?? yo.id));
    return r ? (r.enviado ? 'ENVIADAS' : 'PENDIENTES') : null;
  }

  async crear(u: Usuario, d: CrearProceso): Promise<ResumenProceso> {
    if (!u.creaHerencias) throw new ForbiddenException({ statusCode: 403, codigo: 'NO_CREA', message: 'Tu cuenta no puede empezar herencias nuevas.' });
    return this.prisma.$transaction(async (tx) => {
      const p = await tx.proceso.create({ data: { nombre: d.nombre, conservarMeses: d.conservarMeses, herencias: { create: { ...conFecha(d.herencia), ...conRegla({ regla: 'ACUERDO_DE_TODOS', ...d.herencia }) } } } });
      const yo = await tx.participante.create({
        data: { procesoId: p.id, usuarioId: u.id, nombre: d.miNombre, email: u.email, rol: 'COORDINADOR', estadoInvitacion: 'ACEPTADA' },
      });
      if (!u.nombre) await tx.usuario.update({ where: { id: u.id }, data: { nombre: d.miNombre } });
      await registrar(tx, p.id, yo.id, 'PROCESO_CREADO');
      return resumen(p, yo.rol);
    });
  }

  async detalle({ proceso, yo, coordina, abierto }: Acceso): Promise<DetalleProceso> {
    const base = { ...resumen(proceso, yo.rol, await this.toca(proceso, yo)), version: proceso.version, conservarMeses: proceso.conservarMeses, borrarEl: proceso.borrarEl?.toISOString() ?? null };
    if (!abierto) return { ...base, herencias: [], participantes: [], pendientes: [] };
    const [herencias, participantes, bienes] = await Promise.all([

      this.prisma.herencia.findMany({ where: { procesoId: proceso.id }, include: { cuotas: { orderBy: { creadoEn: 'asc' } }, necesarias: true }, orderBy: { creadoEn: 'asc' } }),
      this.prisma.participante.findMany({ where: { procesoId: proceso.id }, include: { usuario: { select: { fotoClave: true } } }, orderBy: { creadoEn: 'asc' } }),
      this.prisma.bien.count({ where: { procesoId: proceso.id } }),
    ]);
    const heredan = new Set(herencias.flatMap((h) => h.cuotas.map((c) => c.participanteId)));
    return {
      ...base,
      herencias: herencias.map((h) => ({ ...h, fechaFallecimiento: h.fechaFallecimiento?.toISOString().slice(0, 10) ?? null, necesarias: h.necesarias.map((n) => n.participanteId) })),
      participantes: participantes.map((p) => ({ ...p, hereda: heredan.has(p.id), soyYo: p.id === yo.id, foto: versionDeFoto(p.usuario?.fotoClave), email: coordina || p.id === yo.id ? p.email : null })),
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
      await comprobarTope('herencias', tx.herencia.count({ where: { procesoId: a.proceso.id } }));
      const { id } = await tx.herencia.create({ data: { ...conFecha(d), ...conRegla({ regla: 'ACUERDO_DE_TODOS', ...d }), procesoId: a.proceso.id } });
      await registrar(tx, a.proceso.id, a.yo.id, 'HERENCIA_CREADA', { herenciaId: id });
      return { id };
    });
  }

  async cambiarHerencia(a: Acceso, id: string, { version, ...d }: CambiarHerencia) {
    await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', 'INVENTARIO');
      const donde = { id, procesoId: a.proceso.id };
      const antes = await tx.herencia.findFirst({ where: donde });
      if (!antes) throw new NotFoundException();
      const definidos = Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined));
      const { count } = await tx.herencia.updateMany({ where: { ...donde, version }, data: { ...conFecha(d), ...conRegla({ ...antes, ...definidos }), version: { increment: 1 } } });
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
      // Quien hereda ya cuenta por su cuota
      await tx.conformidadNecesaria.deleteMany({ where: { herenciaId, participanteId: { in: cuotas.map((c) => c.participanteId) } } });
      await registrar(tx, a.proceso.id, a.yo.id, 'CUOTAS_CAMBIADAS', { herenciaId });
    });
  }

  async cambiarNecesarias(a: Acceso, herenciaId: string, { version, participantes }: CambiarNecesarias) {
    await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR');
      const donde = { id: herenciaId, procesoId: a.proceso.id };
      if (!(await tx.herencia.count({ where: donde }))) throw new NotFoundException();
      const validos = await tx.participante.count({
        where: { id: { in: participantes }, procesoId: a.proceso.id, rol: { in: ['HEREDERO', 'COORDINADOR'] }, cuotas: { none: { herenciaId } } },
      });
      if (validos !== participantes.length) throw new BadRequestException('Solo se indica de personas sin cuota en esta herencia');
      const { count } = await tx.herencia.updateMany({ where: { ...donde, version }, data: { version: { increment: 1 } } });
      if (!count) throw cambioSimultaneo();
      await tx.conformidadNecesaria.deleteMany({ where: { herenciaId } });
      await tx.conformidadNecesaria.createMany({ data: participantes.map((participanteId) => ({ herenciaId, participanteId })) });
      await registrar(tx, a.proceso.id, a.yo.id, 'ACUERDO_NECESARIO_CAMBIADO', { herenciaId });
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
