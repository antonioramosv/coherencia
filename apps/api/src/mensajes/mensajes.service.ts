import { BadRequestException, HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { type AjustarConversacion, type Conversacion as Salida, type ConversacionAbierta, FASES_CON_MENSAJES, type Mensaje as MensajeSalida } from '@coherencia/comun';
import { documentoConversacion } from '@coherencia/documento';
import { conflicto } from '../comun/errores.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService, type Tx } from '../comun/prisma.service.ts';
import { type Conversacion, Prisma } from '../generado/client.ts';
import { herenciasVisibles } from '../patrimonio/visibilidad.ts';
import { FasesService } from '../procesos/fases.service.ts';

const POR_PAGINA = 50;
/** Freno a quien escribe sin parar, contando todas sus conversaciones del proceso. */
const MAX_SEGUIDOS = 30;
const VENTANA_MS = 10 * 60_000;
/** Entre dos correos de la misma conversación, aunque se haya leído. */
const ENTRE_CORREOS_MS = 30 * 60_000;

const PERSONA = { id: true, nombre: true, rol: true, representaAId: true, usuarioId: true, email: true } satisfies Prisma.ParticipanteSelect;
type Persona = Prisma.ParticipanteGetPayload<{ select: typeof PERSONA }>;
const CON_AUTOR = { autor: { select: { nombre: true } } } satisfies Prisma.MensajeInclude;
type ConAutor = Prisma.MensajeGetPayload<{ include: typeof CON_AUTOR }>;
/** Un grupo por herencia, o la conversación con otra persona. */
type Con = { tipo: 'GRUPO'; id: string; nombre: string } | { tipo: 'INDIVIDUAL'; id: string; nombre: string; otra: Persona };

const MOTIVOS = {
  FASE: 'En esta fase ya no se pueden enviar mensajes.',
  OBSERVA: 'Quien observa no puede enviar mensajes.',
  LA_BLOQUEE: 'Has bloqueado esta conversación. Desbloquéala para escribir.',
  NO_RECIBE: 'Esta persona no recibe mensajes individuales tuyos.',
  SIN_ACCESO: 'Esta persona no puede recibir mensajes: no ha entrado en la app o eliminó su cuenta.',
} as const;

/**
 * Mensajes de un proceso. Una conversación individual solo la leen sus dos personas: nadie más sabe que existe,
 * tampoco quien coordina, así que no deja ningún evento.
 */
@Injectable()
export class MensajesService {
  constructor(private readonly prisma: PrismaService, private readonly fases: FasesService) {}

  /** Lo que no es suyo no existe. */
  private async buscar(tx: Tx, a: Acceso, id: string): Promise<Con> {
    if ((await herenciasVisibles(tx, a)).has(id)) return { tipo: 'GRUPO', id, nombre: (await tx.herencia.findUniqueOrThrow({ where: { id }, select: { nombre: true } })).nombre };
    const otra = id === a.yo.id ? null : await tx.participante.findFirst({ where: { id, procesoId: a.proceso.id }, select: PERSONA });
    if (!otra) throw new NotFoundException();
    const con: Con = { tipo: 'INDIVIDUAL', id, nombre: otra.nombre, otra };
    // Con quien observa no hay conversación, salvo que se escribieran cuando tenía otro papel
    if ((a.yo.rol === 'OBSERVADOR' || otra.rol === 'OBSERVADOR') && !(await tx.mensaje.count({ where: this.donde(a, con) }))) throw new NotFoundException();
    return con;
  }
  /** Lo que se escribió con quien usaba antes ese acceso y eliminó su cuenta no lo lee quien llega después. */
  private donde(a: Acceso, c: Con): Prisma.MensajeWhereInput {
    if (c.tipo === 'GRUPO') return { procesoId: a.proceso.id, herenciaId: c.id };
    return { procesoId: a.proceso.id, OR: [{ autorId: a.yo.id, destinatarioId: c.id }, { autorId: c.id, destinatarioId: a.yo.id }], ...(a.yo.accesoDesde ? { creadoEn: { gte: a.yo.accesoDesde } } : {}) };
  }
  private estadoDe(tx: Tx, participanteId: string, c: { tipo: Con['tipo']; id: string }) {
    return tx.conversacion.findFirst({ where: { participanteId, ...(c.tipo === 'GRUPO' ? { herenciaId: c.id } : { otroId: c.id }) } });
  }
  private guardar(tx: Tx, participanteId: string, c: { tipo: Con['tipo']; id: string }, d: Pick<Prisma.ConversacionUncheckedCreateInput, 'leidoHasta' | 'leidoEn' | 'avisadoEn' | 'silenciada' | 'bloqueada'>) {
    const clave = c.tipo === 'GRUPO' ? { herenciaId: c.id } : { otroId: c.id };
    const where = c.tipo === 'GRUPO' ? { participanteId_herenciaId: { participanteId, herenciaId: c.id } } : { participanteId_otroId: { participanteId, otroId: c.id } };
    return tx.conversacion.upsert({ where, create: { participanteId, ...clave, ...d }, update: d });
  }

  private impedimento(a: Acceso, c: Con, bloqueada: boolean, meBloquea: boolean): Salida['impedimento'] {
    if (!FASES_CON_MENSAJES.includes(a.proceso.fase)) return 'FASE';
    if (a.yo.rol === 'OBSERVADOR') return 'OBSERVA';
    if (c.tipo === 'GRUPO') return null;
    if (!c.otra.usuarioId || c.otra.rol === 'OBSERVADOR') return 'SIN_ACCESO';
    return bloqueada ? 'LA_BLOQUEE' : meBloquea ? 'NO_RECIBE' : null;
  }
  private mensaje = (a: Acceso, m: ConAutor): MensajeSalida => ({ id: m.id, autorId: m.autorId, autor: m.autor.nombre, esMio: m.autorId === a.yo.id, texto: m.texto, creadoEn: m.creadoEn.toISOString() });

  /** Por conversación con mensajes: cuántos sin leer y el último. */
  private async resumen(a: Acceso, visibles: Set<string>) {
    const yo = Prisma.sql`${a.yo.id}::uuid`;
    const filas = await this.prisma.$queryRaw<{ con: string; sin_leer: number; ultimo: bigint; silenciada: boolean }[]>`
      SELECT x.con, count(*) FILTER (WHERE x.autor_id <> ${yo} AND x.n > coalesce(c.leido_hasta, 0))::int AS sin_leer, max(x.n) AS ultimo, coalesce(bool_or(c.silenciada), false) AS silenciada
      FROM (
        SELECT m.n, m.autor_id, m.herencia_id, coalesce(m.herencia_id, CASE WHEN m.autor_id = ${yo} THEN m.destinatario_id ELSE m.autor_id END) AS con
        FROM mensaje m
        WHERE m.proceso_id = ${a.proceso.id}::uuid AND (m.herencia_id = ANY(${[...visibles]}::uuid[]) OR (m.herencia_id IS NULL AND m.creado_en >= ${a.yo.accesoDesde ?? new Date(0)} AND (m.autor_id = ${yo} OR m.destinatario_id = ${yo})))
      ) x
      LEFT JOIN conversacion c ON c.participante_id = ${yo} AND (CASE WHEN x.herencia_id IS NULL THEN c.otro_id ELSE c.herencia_id END) = x.con
      GROUP BY x.con`;
    return new Map(filas.map((f) => [f.con, f]));
  }

  async sinLeer(a: Acceso) {
    const filas = await this.resumen(a, await herenciasVisibles(this.prisma, a));
    return { total: [...filas.values()].reduce((s, f) => s + (f.silenciada ? 0 : f.sin_leer), 0) };
  }

  /** Los grupos y todas las personas a las que se puede escribir, aunque no haya mensajes. Primero, lo más reciente. */
  async lista(a: Acceso): Promise<Salida[]> {
    const visibles = await herenciasVisibles(this.prisma, a);
    const [filas, herencias, personas, estados, bloqueos] = await Promise.all([
      this.resumen(a, visibles),
      this.prisma.herencia.findMany({ where: { id: { in: [...visibles] } }, select: { id: true, nombre: true }, orderBy: { creadoEn: 'asc' } }),
      this.prisma.participante.findMany({ where: { procesoId: a.proceso.id, id: { not: a.yo.id } }, select: PERSONA, orderBy: { creadoEn: 'asc' } }),
      this.prisma.conversacion.findMany({ where: { participanteId: a.yo.id } }),
      this.prisma.conversacion.findMany({ where: { otroId: a.yo.id, bloqueada: true }, select: { participanteId: true } }),
    ]);
    const ultimos = await this.prisma.mensaje.findMany({ where: { n: { in: [...filas.values()].map((f) => f.ultimo) } }, include: CON_AUTOR });
    const porN = new Map(ultimos.map((m) => [m.n, m]));
    const conVoz = (p: { rol: string }) => p.rol !== 'OBSERVADOR';
    const todas: Con[] = [
      ...herencias.map((h) => ({ tipo: 'GRUPO' as const, ...h })),
      ...personas.filter((p) => filas.has(p.id) || (conVoz(a.yo) && conVoz(p) && p.usuarioId)).map((otra) => ({ tipo: 'INDIVIDUAL' as const, id: otra.id, nombre: otra.nombre, otra })),
    ];
    const orden = (c: Con) => Number(filas.get(c.id)?.ultimo ?? 0);
    return todas.sort((x, y) => orden(y) - orden(x)).map((c) => {
      const e = estados.find((x) => (x.herenciaId ?? x.otroId) === c.id);
      const f = filas.get(c.id);
      const m = f && porN.get(f.ultimo);
      return {
        id: c.id, tipo: c.tipo, nombre: c.nombre, sinLeer: f?.sin_leer ?? 0, silenciada: !!e?.silenciada, bloqueada: !!e?.bloqueada,
        impedimento: this.impedimento(a, c, !!e?.bloqueada, bloqueos.some((b) => b.participanteId === c.id)),
        ultimo: m ? this.mensaje(a, m) : null,
      };
    });
  }

  /** Quién lee un grupo. Es la misma regla que `herenciasVisibles`, vista desde la herencia. */
  private async lectores(tx: Tx, a: Acceso, herenciaId: string): Promise<Persona[]> {
    const deHerencia = { where: { herenciaId }, select: { participanteId: true } };
    const [personas, cuotas, necesarias] = await Promise.all([
      tx.participante.findMany({ where: { procesoId: a.proceso.id }, select: PERSONA, orderBy: { creadoEn: 'asc' } }),
      tx.cuota.findMany(deHerencia),
      tx.conformidadNecesaria.findMany(deHerencia),
    ]);
    const afectadas = new Set([...cuotas, ...necesarias].map((c) => c.participanteId));
    return personas.filter((p) => p.rol === 'COORDINADOR' || p.rol === 'OBSERVADOR' || afectadas.has(p.representaAId ?? p.id));
  }

  async ver(a: Acceso, id: string, antes?: string): Promise<ConversacionAbierta> {
    const c = await this.buscar(this.prisma, a, id);
    const donde = this.donde(a, c);
    const desde = antes && (await this.prisma.mensaje.findFirst({ where: { AND: [donde, { id: antes }] }, select: { n: true } }));
    if (antes && !desde) throw new NotFoundException();
    const [mio, suyo, ms, lectores] = await Promise.all([
      this.estadoDe(this.prisma, a.yo.id, c),
      c.tipo === 'INDIVIDUAL' ? this.estadoDe(this.prisma, c.id, { tipo: c.tipo, id: a.yo.id }) : null,
      this.prisma.mensaje.findMany({ where: desde ? { AND: [donde, { n: { lt: desde.n } }] } : donde, include: CON_AUTOR, orderBy: { n: 'desc' }, take: POR_PAGINA + 1 }),
      c.tipo === 'GRUPO' ? this.lectores(this.prisma, a, c.id) : [c.otra],
    ]);
    return {
      id: c.id, tipo: c.tipo, nombre: c.nombre, silenciada: !!mio?.silenciada, bloqueada: !!mio?.bloqueada, impedimento: this.impedimento(a, c, !!mio?.bloqueada, !!suyo?.bloqueada),
      laLeen: lectores.filter((p) => p.id !== a.yo.id).map((p) => p.nombre),
      mensajes: ms.slice(0, POR_PAGINA).reverse().map((m) => this.mensaje(a, m)),
      hayAnteriores: ms.length > POR_PAGINA,
    };
  }

  /** Devuelve los correos a los que hay que avisar. */
  async escribir(a: Acceso, id: string, texto: string) {
    return this.prisma.$transaction(async (tx) => {
      // Con el proceso bloqueado, los mensajes llegan en orden y la fase o un bloqueo no cambian a la vez
      await this.fases.exigir(tx, a.proceso.id, ...FASES_CON_MENSAJES);
      const c = await this.buscar(tx, a, id);
      const mio = c.tipo === 'INDIVIDUAL' && (await this.estadoDe(tx, a.yo.id, c));
      const suyo = c.tipo === 'INDIVIDUAL' && (await this.estadoDe(tx, c.id, { tipo: c.tipo, id: a.yo.id }));
      const no = this.impedimento(a, c, !!mio && mio.bloqueada, !!suyo && suyo.bloqueada);
      // La fase ya la ha comprobado `exigir` con el dato actual
      if (no && no !== 'FASE') throw conflicto(no, MOTIVOS[no]);
      if ((await tx.mensaje.count({ where: { autorId: a.yo.id, creadoEn: { gte: new Date(Date.now() - VENTANA_MS) } } })) >= MAX_SEGUIDOS)
        throw new HttpException('Has enviado muchos mensajes seguidos. Espera unos minutos.', 429);
      const m = await tx.mensaje.create({ data: { procesoId: a.proceso.id, autorId: a.yo.id, texto, ...(c.tipo === 'GRUPO' ? { herenciaId: c.id } : { destinatarioId: c.id }) } });
      const para = c.tipo === 'GRUPO' ? (await this.lectores(tx, a, c.id)).filter((p) => p.id !== a.yo.id) : [c.otra];
      const correos: { email: string; conversacionId: string }[] = [];
      for (const p of para) {
        const suya = { tipo: c.tipo, id: c.tipo === 'GRUPO' ? c.id : a.yo.id };
        if (!p.usuarioId || !p.email || !this.tocaCorreo(await this.estadoDe(tx, p.id, suya))) continue;
        await this.guardar(tx, p.id, suya, { avisadoEn: new Date() });
        correos.push({ email: p.email, conversacionId: suya.id });
      }
      return { id: m.id, correos };
    });
  }
  /** Un correo por conversación hasta que se lea, y nunca dos en media hora. */
  private tocaCorreo(e: Conversacion | null) {
    if (!e?.avisadoEn) return !e?.silenciada;
    return !e.silenciada && !!e.leidoEn && e.leidoEn > e.avisadoEn && Date.now() - e.avisadoEn.getTime() > ENTRE_CORREOS_MS;
  }

  async leer(a: Acceso, id: string, hasta: string) {
    await this.prisma.$transaction(async (tx) => {
      const c = await this.buscar(tx, a, id);
      const m = await tx.mensaje.findFirst({ where: { AND: [this.donde(a, c), { id: hasta }] }, select: { n: true } });
      if (!m) throw new NotFoundException();
      const e = await this.guardar(tx, a.yo.id, c, { leidoEn: new Date() });
      // Otra pestaña puede haber leído más
      await tx.conversacion.updateMany({ where: { id: e.id, leidoHasta: { lt: m.n } }, data: { leidoHasta: m.n } });
    });
  }

  async ajustar(a: Acceso, id: string, d: AjustarConversacion) {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM proceso WHERE id = ${a.proceso.id}::uuid FOR UPDATE`;
      const c = await this.buscar(tx, a, id);
      if (c.tipo === 'GRUPO' && d.bloqueada !== undefined) throw new BadRequestException('Un grupo no se puede bloquear');
      await this.guardar(tx, a.yo.id, c, d);
    });
  }

  async pdf(a: Acceso, id: string): Promise<Uint8Array> {
    const c = await this.buscar(this.prisma, a, id);
    const [ms, lectores] = await Promise.all([
      this.prisma.mensaje.findMany({ where: this.donde(a, c), include: CON_AUTOR, orderBy: { n: 'asc' } }),
      c.tipo === 'GRUPO' ? this.lectores(this.prisma, a, c.id) : [a.yo, c.otra],
    ]);
    return documentoConversacion({ proceso: a.proceso.nombre, nombre: c.nombre, tipo: c.tipo, personas: lectores.map((p) => p.nombre), generadoEl: new Date().toISOString(), mensajes: ms.map((m) => this.mensaje(a, m)) });
  }
}
