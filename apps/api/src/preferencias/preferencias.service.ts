import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  calcularPuntos, cupoDe, FASES_DE_PROPUESTA, type DecidirSinInteres, type GuardarPreferencias, type Nivel, type MisPreferencias, type PreferenciasRecibidas, type SeguimientoPreferencias, type SinInteres,
} from '@coherencia/comun';
import { calcularPartes, type Entrada, repartibles } from '@coherencia/motor';
import { esSi, siNo } from '../cifrado/valores.ts';
import { cambioSimultaneo, conflicto } from '../comun/errores.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService, type Tx } from '../comun/prisma.service.ts';
import type { Fase, Preferencia } from '../generado/client.ts';
import { AvisosService } from '../patrimonio/avisos.service.ts';
import { registrar } from '../procesos/eventos.ts';
import { FasesService } from '../procesos/fases.service.ts';
import { aEntrada, type Foto, leerFoto, type Respuesta } from '../procesos/foto.ts';
import { cerradas, puedeLeerlas, sePuedeRecordar } from './reglas.ts';

const NO_SON_TUYAS = 'Las preferencias de otras personas no se pueden ver.';

/** Lo que cambia el reparto y no está ni en el inventario ni en las respuestas. */
export type EntradaCompleta = { version: { id: string; foto: Foto }; entrada: Entrada; faltanDecisiones: boolean; motivosDestino: Record<string, string> };

/** En el orden del inventario: la base de datos no garantiza ninguno. Lo que ya no se puede elegir se omite. */
const enOrden = <T extends { bienId: string }>(bienes: { id: string }[], elecciones: T[] = []) => bienes.flatMap((b) => elecciones.filter((x) => x.bienId === b.id));

const eleccion = ({ bienId, nivel, puntos, compartiria, motivo, motivoCompartido }: Preferencia) => ({ bienId, nivel: nivel as Nivel, puntos: Number(puntos), compartiria: esSi(compartiria), motivo, motivoCompartido });

/**
 * Único lugar que lee o escribe preferencias. Todo lo que sale de aquí es de quien pregunta,
 * salvo lo que permite `puedeLeerlas` y, con la fase cerrada, qué bienes no quiere nadie.
 */
@Injectable()
export class PreferenciasService {
  constructor(private readonly prisma: PrismaService, private readonly fases: FasesService, private readonly avisos: AvisosService) {}

  /** Por quién responde. Rechaza a quien no hereda y a quien representa con intereses propios. */
  async persona(tx: Tx, { yo }: Acceso) {
    const p = await tx.participante.findFirst({ where: { id: yo.representaAId ?? yo.id, cuotas: { some: {} } }, select: { id: true, nombre: true, accesoDesde: true } });
    if (!p) throw new ForbiddenException(NO_SON_TUYAS);
    if (yo.interesPropio)
      throw new ForbiddenException({ statusCode: 403, codigo: 'INTERES_PROPIO', message: `Tienes intereses propios en este reparto, así que no puedes decidir por ${p.nombre}. Hace falta otro representante.` });
    return p;
  }

  private async fase(tx: Tx, procesoId: string): Promise<Fase> {
    return (await tx.proceso.findUniqueOrThrow({ where: { id: procesoId }, select: { fase: true } })).fase;
  }

  async congelado(tx: Tx, procesoId: string) {
    const v = await tx.inventarioVersion.findFirst({ where: { procesoId }, orderBy: { numero: 'desc' } });
    return v && { id: v.id, foto: leerFoto(v) };
  }

  /** Bienes que esta persona puede pedir. */
  private pedibles(foto: Foto, personaId: string) {
    const ids = new Set(repartibles(aEntrada(foto)).filter((u) => !u.asignado && u.candidatos.includes(personaId)).flatMap((u) => u.bienesIds));
    return foto.bienes.filter((b) => ids.has(b.id));
  }

  async mias(a: Acceso): Promise<MisPreferencias> {
    const persona = await this.persona(this.prisma, a);
    const v = await this.congelado(this.prisma, a.proceso.id);
    if (!v || !(a.proceso.fase === 'PREFERENCIAS' || cerradas(a.proceso.fase))) throw conflicto('FASE', 'Todavía no se pueden elegir preferencias.');
    const bienes = this.pedibles(v.foto, persona.id);
    const ids = new Set(bienes.map((b) => b.id));
    const [envios, fotos, coordinaYHereda] = await Promise.all([
      this.prisma.envioPreferencias.findMany({ where: { participanteId: persona.id, creadoEn: { gte: persona.accesoDesde ?? new Date(0) } }, include: { preferencias: { orderBy: { bien: { creadoEn: 'asc' } } } }, orderBy: { inventarioVersion: { numero: 'desc' } }, take: 1 }),
      this.prisma.adjunto.findMany({ where: { bienId: { in: [...ids] }, tipo: 'FOTO', paraTodos: true }, orderBy: { creadoEn: 'asc' }, select: { id: true, bienId: true } }),
      this.prisma.participante.count({ where: { procesoId: a.proceso.id, rol: 'COORDINADOR', cuotas: { some: {} } } }),
    ]);
    const envio = envios.at(0);
    const actual = envio?.inventarioVersionId === v.id;
    return {
      abierta: a.proceso.fase === 'PREFERENCIAS',
      enNombreDe: a.yo.representaAId ? persona.nombre : null,
      bienes: bienes.map((b) => ({ id: b.id, nombre: b.nombre, categoria: b.categoria, valorCent: b.valorCent - b.cargaCent - b.gravamenCent, fotoId: fotos.find((f) => f.bienId === b.id)?.id ?? null })),
      parteCent: Math.max(0, calcularPartes(aEntrada(v.foto))[persona.id] ?? 0),
      cupo: cupoDe(bienes.length),
      aportacionMaxCent: Number(envio?.aportacionMaxCent ?? 0),
      elecciones: enOrden(bienes, envio?.preferencias).map(eleccion),
      version: actual ? envio.version : null,
      enviadoEn: actual ? (envio.enviadoEn?.toISOString() ?? null) : null,
      recuperadas: !!envio && !actual,
      lasVeraQuienCoordina: !coordinaYHereda,
    };
  }

  async guardar(a: Acceso, d: GuardarPreferencias) {
    await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'PREFERENCIAS');
      const persona = await this.persona(tx, a);
      const v = (await this.congelado(tx, a.proceso.id))!;
      const ids = this.pedibles(v.foto, persona.id).map((b) => b.id);
      if (d.bienes.some((b) => !ids.includes(b.bienId))) throw new BadRequestException('Hay un bien que no se puede elegir');
      const cupo = cupoDe(ids.length);
      if (d.enviar && d.bienes.filter((b) => b.nivel === 'MUCHO').length > cupo)
        throw conflicto('CUPO', `Solo puedes marcar ${cupo === 1 ? 'un bien' : `${cupo} bienes`} como «Me importa mucho».`);
      const donde = { participanteId: persona.id, inventarioVersionId: v.id };
      // Lo que respondió quien usaba antes ese acceso no se enseña, y se sustituye
      if (persona.accesoDesde) await tx.envioPreferencias.deleteMany({ where: { ...donde, creadoEn: { lt: persona.accesoDesde } } });
      const antes = await tx.envioPreferencias.findUnique({ where: { participanteId_inventarioVersionId: donde } });
      if ((antes?.version ?? null) !== d.version) throw cambioSimultaneo();
      // Lo enviado sigue valiendo hasta que se envíe otra cosa
      if (antes?.enviadoEn && !d.enviar) throw conflicto('YA_ENVIADAS', 'Ya las enviaste. Los cambios cuentan cuando las vuelvas a enviar.');
      const puntos = calcularPuntos(ids, Object.fromEntries(d.bienes.map((b) => [b.bienId, b.nivel])));
      const datos = { aportacionMaxCent: String(d.aportacionMaxCent), ...(d.enviar ? { enviadoEn: new Date() } : {}) };
      const preferencias = d.bienes.map((b) => ({
        bienId: b.bienId, nivel: b.nivel, puntos: String(puntos[b.bienId]), compartiria: siNo(b.compartiria), motivo: b.motivo || null, motivoCompartido: !!b.motivo && b.motivoCompartido,
      }));
      if (antes) {
        await tx.preferencia.deleteMany({ where: { envioId: antes.id } });
        await tx.envioPreferencias.update({ where: { id: antes.id }, data: { ...datos, version: { increment: 1 }, preferencias: { createMany: { data: preferencias } } } });
      } else await tx.envioPreferencias.create({ data: { ...datos, participanteId: persona.id, inventarioVersionId: v.id, preferencias: { createMany: { data: preferencias } } } });
      // Solo la primera vez: que alguien las cambie no es cosa de los demás
      if (d.enviar && !antes?.enviadoEn) await registrar(tx, a.proceso.id, a.yo.id, 'PREFERENCIAS_ENVIADAS', { participanteId: persona.id });
    });
  }

  async seguimiento(a: Acceso): Promise<SeguimientoPreferencias> {
    const abierta = a.proceso.fase === 'PREFERENCIAS';
    if (!abierta && !cerradas(a.proceso.fase)) return { personas: [], puedeCerrar: false, alegacionesPendientes: false };
    const [personas, alegaciones] = await Promise.all([this.fases.respuestas(this.prisma, a.proceso.id), a.coordina && abierta ? this.fases.alegacionesPendientes(this.prisma, a.proceso.id) : []]);
    return {
      personas: personas.map((p) => ({
        participanteId: p.id,
        enviado: p.enviado,
        recordatorios: a.coordina ? p.recordatorios.length : null,
        ultimoRecordatorio: a.coordina ? (p.recordatorios.at(-1)?.toISOString() ?? null) : null,
        sePuedeRecordar: a.coordina && abierta && !p.enviado && !p.coordina && sePuedeRecordar(p.recordatorios),
      })),
      puedeCerrar: a.coordina && abierta && !alegaciones.length && personas.every((p) => p.enviado || p.sePuedeSeguir),
      alegacionesPendientes: alegaciones.length > 0,
    };
  }

  /** Avisa a quien falta, o solo a una persona. Vale también para quien no llegó a aceptar la invitación. */
  async recordar(a: Acceso, participanteId?: string | null) {
    const ids = await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'PREFERENCIAS');
      const v = (await this.congelado(tx, a.proceso.id))!;
      const personas = await this.fases.respuestas(tx, a.proceso.id);
      if (participanteId && !personas.some((p) => p.id === participanteId)) throw new NotFoundException();
      const faltan = personas.filter((p) => (!participanteId || p.id === participanteId) && !p.enviado && !p.coordina && sePuedeRecordar(p.recordatorios)).map((p) => p.id);
      if (!faltan.length) throw conflicto('NADIE_A_QUIEN_AVISAR', 'Ya han respondido o se les avisó hace menos de tres días.');
      await tx.recordatorio.createMany({ data: faltan.map((id) => ({ participanteId: id, inventarioVersionId: v.id })) });
      for (const id of faltan) await registrar(tx, a.proceso.id, a.yo.id, 'RECORDATORIO_ENVIADO', { participanteId: id }, true);
      return faltan;
    });
    await this.avisos.recordarPreferencias(a, ids);
  }

  private async exigirCerradas(tx: Tx, a: Acceso) {
    if (!a.coordina || !cerradas(await this.fase(tx, a.proceso.id))) throw new ForbiddenException(NO_SON_TUYAS);
  }

  async recibidas(a: Acceso): Promise<PreferenciasRecibidas> {
    const hereda = (await this.prisma.cuota.count({ where: { participanteId: a.yo.id } })) > 0;
    if (!puedeLeerlas({ fase: a.proceso.fase, coordina: a.coordina, hereda })) throw new ForbiddenException(NO_SON_TUYAS);
    const v = (await this.congelado(this.prisma, a.proceso.id))!;
    const envios = await this.enviadas(this.prisma, v.id);
    const nombre = new Map(v.foto.bienes.map((b) => [b.id, b.nombre]));
    return {
      personas: v.foto.personas.map((p) => {
        const e = envios.find((x) => x.participanteId === p.id);
        return {
          participanteId: p.id, enviado: !!e, aportacionMaxCent: Number(e?.aportacionMaxCent ?? 0),
          elecciones: enOrden(v.foto.bienes, e?.preferencias).map((x) => ({ ...eleccion(x), bien: nombre.get(x.bienId) ?? '' })),
        };
      }),
    };
  }

  private enviadas(tx: Tx, inventarioVersionId: string) {
    return tx.envioPreferencias.findMany({ where: { inventarioVersionId, enviadoEn: { not: null } }, include: { preferencias: { orderBy: { bien: { creadoEn: 'asc' } } } } });
  }

  /** Lo que el motor necesita de cada persona. No sale por la API. */
  private async respuestas(tx: Tx, inventarioVersionId: string): Promise<Map<string, Respuesta>> {
    return new Map((await this.enviadas(tx, inventarioVersionId)).map((e) => [e.participanteId, {
      aportacionMaxCent: Number(e.aportacionMaxCent),
      puntos: Object.fromEntries(e.preferencias.map((p) => [p.bienId, Number(p.puntos)] as const).filter((x) => x[1])),
      noQuiere: e.preferencias.filter((p) => p.nivel === 'NO').map((p) => p.bienId),
      compartiria: e.preferencias.filter((p) => esSi(p.compartiria)).map((p) => p.bienId),
    }]));
  }

  /**
   * Entrada del motor con las preferencias dentro: no sale por la API.
   * Lo que nadie quiere se vende mientras no se decida otra cosa.
   */
  async entrada(tx: Tx, procesoId: string, preferirConjunto: boolean): Promise<EntradaCompleta> {
    const version = (await this.congelado(tx, procesoId))!;
    const base = aEntrada(version.foto, await this.respuestas(tx, version.id));
    const [decisiones, ofertas] = await Promise.all([
      tx.decisionBien.findMany({ where: { inventarioVersionId: version.id } }),
      tx.ofertaCompartir.findMany({ where: { inventarioVersionId: version.id, estado: 'CONFIRMADA' }, include: { respuestas: { orderBy: { participanteId: 'asc' } } } }),
    ]);
    const sinDestino = repartibles(base).filter((u) => u.sinDestino);
    const decision = new Map(decisiones.map((d) => [d.bienId, d]));
    const oferta = new Map(ofertas.map((o) => [o.bienId, o]));
    const alaVenta = new Set(sinDestino.filter((u) => !u.noVender).flatMap((u) => u.bienesIds));
    const bienes = base.bienes.map((b): Entrada['bienes'][number] => {
      if (b.destino !== 'repartir') return b;
      const d = decision.get(b.id);
      if (d) return d.destino === 'ASIGNAR' ? b : { ...b, destino: d.destino === 'VENDER' ? 'vender' : 'donar' };
      if (alaVenta.has(b.id)) return { ...b, destino: 'vender' };
      const o = oferta.get(b.id);
      return o ? { ...b, destino: 'copropiedad', copropiedad: o.respuestas.map((r) => ({ personaId: r.participanteId, num: r.num, den: r.den })) } : b;
    });
    const seReparte = new Set(bienes.filter((b) => b.destino === 'repartir').map((b) => b.id));
    return {
      version,
      entrada: {
        ...base, bienes, preferirConjunto,
        obligatorias: [
          ...base.obligatorias!,
          ...decisiones.filter((d) => d.destino === 'ASIGNAR').map((d) => ({ bienId: d.bienId, personaId: d.participanteId!, motivo: d.motivo, aparte: false, decidida: true })),
        ],
        grupos: base.grupos!.map((g) => g.filter((x) => seReparte.has(x))).filter((g) => g.length > 1),
      },
      faltanDecisiones: sinDestino.some((u) => u.noVender && u.bienesIds.some((x) => !decision.has(x))),
      motivosDestino: Object.fromEntries(decisiones.map((d) => [d.bienId, d.motivo])),
    };
  }

  /** Motivos que sus autores quisieron compartir. Se enseñan con la propuesta publicada. */
  async motivosCompartidos(tx: Tx, inventarioVersionId: string) {
    return (await this.enviadas(tx, inventarioVersionId)).flatMap((e) =>
      e.preferencias.filter((p) => p.motivoCompartido && p.motivo).map((p) => ({ participanteId: e.participanteId, bienId: p.bienId, texto: p.motivo! })));
  }

  /** Lo que puede aportar la persona por la que responde quien pregunta. */
  async aportacion(tx: Tx, personaId: string, inventarioVersionId: string) {
    const e = await tx.envioPreferencias.findUnique({ where: { participanteId_inventarioVersionId: { participanteId: personaId, inventarioVersionId } } });
    return e?.enviadoEn ? Number(e.aportacionMaxCent) : 0;
  }
  /** Con la fase cerrada solo se puede subir, y solo si quien coordina lo ha pedido a todas las personas. */
  async subirAportacion(tx: Tx, personaId: string, inventarioVersionId: string, aportacionMaxCent: number) {
    if (aportacionMaxCent < (await this.aportacion(tx, personaId, inventarioVersionId))) throw conflicto('APORTACION_MENOR', 'Ahora solo puedes indicar una cantidad mayor.');
    const donde = { participanteId: personaId, inventarioVersionId };
    const antes = await tx.envioPreferencias.findUnique({ where: { participanteId_inventarioVersionId: donde } });
    // Un borrador que no llegó a enviar no cuenta como respuesta
    if (antes && !antes.enviadoEn) await tx.preferencia.deleteMany({ where: { envioId: antes.id } });
    await tx.envioPreferencias.upsert({
      where: { participanteId_inventarioVersionId: donde },
      create: { ...donde, aportacionMaxCent: String(aportacionMaxCent), enviadoEn: new Date() },
      update: { aportacionMaxCent: String(aportacionMaxCent), enviadoEn: antes?.enviadoEn ?? new Date(), version: { increment: 1 } },
    });
  }

  /** Lo verán todos en la propuesta, así que también lo ve quien coordina y hereda. */
  async sinInteres(a: Acceso): Promise<SinInteres> {
    await this.exigirCerradas(this.prisma, a);
    const v = (await this.congelado(this.prisma, a.proceso.id))!;
    const decisiones = await this.prisma.decisionBien.findMany({ where: { inventarioVersionId: v.id } });
    // También lo que se decidió vender para que hubiera reparto: se puede cambiar
    const us = repartibles(aEntrada(v.foto, await this.respuestas(this.prisma, v.id))).filter((u) => u.sinDestino || decisiones.some((d) => u.bienesIds.includes(d.bienId)));
    return {
      bienes: us.map((u) => {
        const d = decisiones.find((x) => u.bienesIds.includes(x.bienId));
        return {
          bienes: v.foto.bienes.filter((b) => u.bienesIds.includes(b.id)).map(({ id, nombre }) => ({ id, nombre })),
          sePuedeVender: !u.noVender, candidatos: u.sinDestino ? u.candidatos : [],
          decision: d ? { destino: d.destino, participanteId: d.participanteId, motivo: d.motivo } : null,
        };
      }),
    };
  }

  /** `vendibles`: bienes que hay que poder vender para que exista un reparto, aunque alguien los quiera. */
  async decidir(a: Acceso, bienId: string, d: DecidirSinInteres | null, vendibles: ReadonlySet<string>) {
    await this.prisma.$transaction(async (tx) => {
      await this.exigirCerradas(tx, a);
      await this.fases.exigir(tx, a.proceso.id, ...FASES_DE_PROPUESTA);
      const v = (await this.congelado(tx, a.proceso.id))!;
      const u = repartibles(aEntrada(v.foto, await this.respuestas(tx, v.id))).find((x) => x.bienesIds.includes(bienId));
      const antes = await tx.decisionBien.count({ where: { inventarioVersionId: v.id, bienId } });
      if (!u || !(u.sinDestino || antes || (d?.destino === 'VENDER' && vendibles.has(bienId)))) throw new NotFoundException();
      if (!d) {
        await tx.decisionBien.deleteMany({ where: { inventarioVersionId: v.id, bienId: { in: u.bienesIds } } });
        for (const id of u.bienesIds) await registrar(tx, a.proceso.id, a.yo.id, 'DESTINO_DECIDIDO', { bienId: id }, true);
        return;
      }
      // Lo que alguien quiere solo se puede vender: si se pudiera asignar, se saltaría el reparto
      if (!u.sinDestino && d.destino !== 'VENDER') throw conflicto('SOLO_VENDER', 'Alguien quiere este bien: se puede vender o volver al reparto.');
      if (d.destino === 'VENDER' && u.noVender) throw conflicto('NO_SE_PUEDE_VENDER', 'Una condición impide venderlo.');
      if (d.participanteId && !u.candidatos.includes(d.participanteId)) throw new BadRequestException('Esa persona no puede recibirlo');
      const datos = { destino: d.destino, participanteId: d.participanteId ?? null, motivo: d.motivo, decididoPorId: a.yo.id };
      for (const id of u.bienesIds) {
        await tx.decisionBien.upsert({ where: { inventarioVersionId_bienId: { inventarioVersionId: v.id, bienId: id } }, create: { ...datos, inventarioVersionId: v.id, bienId: id }, update: datos });
        await registrar(tx, a.proceso.id, a.yo.id, 'DESTINO_DECIDIDO', { bienId: id }, true);
      }
    });
  }
}
