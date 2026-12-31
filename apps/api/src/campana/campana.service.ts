import { Injectable } from '@nestjs/common';
import { FASES_DE_ACUERDO, ACCIONES_PRINCIPALES, type ACCIONES, type Alegacion, type AvisoPendiente, type Avisos, type Novedad } from '@coherencia/comun';
import { faltaPorResponder, leerCierre } from '../cierre/estado.ts';
import { AlegacionesService } from '../alegaciones/alegaciones.service.ts';
import type { Acceso } from '../comun/permisos.ts';
import { MensajesService } from '../mensajes/mensajes.service.ts';
import { PrismaService } from '../comun/prisma.service.ts';
import type { Usuario } from '../generado/client.ts';
import { FasesService } from '../procesos/fases.service.ts';
import { decidePor, preguntasPara } from '../propuesta/pendiente.ts';
import { ProcesosService } from '../procesos/procesos.service.ts';

const DIAS = 30;
const MAX_NOVEDADES = 15;
/** Lo que merece contarse. Las alegaciones van aparte, desde su historia. */
const CONTADAS: (typeof ACCIONES)[number][] = [
  'INVENTARIO_ABIERTO', 'INVENTARIO_REABIERTO', 'INVENTARIO_CONGELADO', 'INVENTARIO_CONGELADO_SIN_CONFIRMAR',
  'PREFERENCIAS_CERRADAS', 'PREFERENCIAS_CERRADAS_SIN_RESPUESTA', 'DESTINO_DECIDIDO',
  'BIEN_CREADO', 'BIEN_ELIMINADO', 'VALOR_CAMBIADO', 'DEUDA_CREADA', 'DEUDA_CAMBIADA', 'DEUDA_ELIMINADA', 'DOCUMENTO_ANADIDO',
  'CONDICION_CREADA', 'CONDICION_CAMBIADA', 'CONDICION_ELIMINADA', 'COMENTARIO_CREADO', 'RECUERDO_CREADO',
  'APORTACION_PEDIDA', 'PROPUESTA_PUBLICADA', 'PROPUESTA_AJUSTADA_PUBLICADA',
  'ACEPTACION_ABIERTA', 'ALEGACIONES_REABIERTAS', 'ENCUENTRO_CONVOCADO', 'ENCUENTRO_ANULADO', 'ENCUENTRO_TERMINADO', 'PROCESO_PAUSADO', 'PROCESO_RETOMADO', 'PROCESO_SIN_ACUERDO', 'PROCESO_CERRADO',
  'CUENTA_ELIMINADA', 'COORDINACION_CAMBIADA',
];
/** A los demás no les ayuda saber quién ha contestado ya, y puede sonar a presión. */
const CONTADAS_A_QUIEN_COORDINA: typeof CONTADAS = ['INVITACION_ACEPTADA', 'INVENTARIO_CONFIRMADO', 'PREFERENCIAS_ENVIADAS', 'COMPARTIR_CONFIRMADO', 'COMPARTIR_DESCARTADO', 'PROPUESTA_ACEPTADA'];
const breve = (x: Alegacion) => ({ id: x.id, asunto: x.asunto, sobre: x.sobre });

/**
 * Lo que espera una decisión de alguien y lo que ha cambiado, en todas sus herencias.
 * Se apoya en los servicios de cada módulo, así que nunca enseña más que sus pantallas.
 */
@Injectable()
export class CampanaService {
  constructor(private readonly prisma: PrismaService, private readonly procesos: ProcesosService, private readonly alegaciones: AlegacionesService, private readonly fases: FasesService, private readonly mensajes: MensajesService) {}

  async de(u: Usuario): Promise<Avisos> {
    const hasta = new Date();
    const mios = await this.prisma.participante.findMany({
      where: { usuarioId: u.id }, include: { proceso: true, invitaciones: { where: { aceptadaEn: { not: null } }, orderBy: { aceptadaEn: 'desc' }, take: 1 } },
    });
    const todo = await Promise.all(mios.map(async ({ proceso, invitaciones, ...yo }) => {
      const coordina = yo.rol === 'COORDINADOR';
      const a: Acceso = { proceso, yo, coordina, abierto: coordina || proceso.fase !== 'BORRADOR' };
      const deEste = { id: proceso.id, nombre: proceso.nombre };
      const oferta: AvisoPendiente[] = proceso.relevoId === yo.id ? [{ tipo: 'COORDINACION_OFRECIDA', proceso: deEste, alegacion: null, plazo: null }] : [];
      if (!a.abierto) return { pendientes: oferta, novedades: [], mensajes: [] };
      const xs = await this.alegaciones.lista(a);
      const desde = new Date(Math.max(hasta.getTime() - DIAS * 86_400_000, (invitaciones[0]?.aceptadaEn ?? yo.creadoEn).getTime()));
      const { total } = proceso.fase === 'BORRADOR' ? { total: 0 } : await this.mensajes.sinLeer(a);
      return { mensajes: total ? [{ proceso: deEste, sinLeer: total }] : [], pendientes: [...oferta, ...(await this.pendientes(a, deEste, xs))], novedades: await this.novedades(a, deEste, xs, desde, u.novedadesVistasEn) };
    }));
    const plazo = (x: AvisoPendiente) => x.plazo ?? '9';
    return {
      pendientes: todo.flatMap((x) => x.pendientes).sort((x, y) => plazo(x).localeCompare(plazo(y))),
      novedades: todo.flatMap((x) => x.novedades).sort((x, y) => y.creadoEn.localeCompare(x.creadoEn)).slice(0, MAX_NOVEDADES),
      mensajes: todo.flatMap((x) => x.mensajes),
      hasta: hasta.toISOString(),
    };
  }

  /** Nunca retrocede ni se adelanta a lo que ha podido ver. */
  async vistos(u: Usuario, hasta: string) {
    const d = new Date(Math.min(new Date(hasta).getTime(), Date.now()));
    await this.prisma.usuario.updateMany({ where: { id: u.id, OR: [{ novedadesVistasEn: null }, { novedadesVistasEn: { lt: d } }] }, data: { novedadesVistasEn: d } });
  }

  private async pendientes(a: Acceso, proceso: Novedad['proceso'], xs: Alegacion[]): Promise<AvisoPendiente[]> {
    const { fase, plazoFase } = a.proceso;
    const deFase = (tipo: AvisoPendiente['tipo'], plazo = plazoFase?.toISOString() ?? null): AvisoPendiente => ({ tipo, proceso, alegacion: null, plazo });
    const salida: AvisoPendiente[] = xs.flatMap((x) => {
      const tipo = ACCIONES_PRINCIPALES.find((k) => x.puedo.includes(k));
      return tipo ? [{ tipo, proceso, alegacion: breve(x), plazo: tipo === 'RESPONDER_ACUERDO' ? x.acuerdos.find((k) => k.estado === 'ABIERTO')!.plazo : null }] : [];
    });
    const toca = await this.toca(a);
    // Subir la aportación es voluntario y no consta quién lo ha mirado: es una novedad, no algo pendiente
    if (toca.faltaCompartir) salida.push(deFase('RESPONDER_COMPARTIR', null));
    if (fase === 'PROPUESTA' && a.coordina) salida.push(deFase('PREPARAR_PROPUESTA', null));
    const falta = await faltaPorResponder(this.prisma, a.proceso, a.yo.rol === 'OBSERVADOR' ? null : decidePor(a.yo));
    if (falta.propuesta) salida.push(deFase('RESPONDER_PROPUESTA'));
    if (falta.intercambio) salida.push(deFase('RESPONDER_INTERCAMBIO', null));
    if (a.coordina && FASES_DE_ACUERDO.some((f) => f === fase)) {
      const [c, bloqueantes] = await Promise.all([leerCierre(this.prisma, a.proceso), this.fases.alegacionesPendientes(this.prisma, a.proceso.id)]);
      const acordados = c.propuesta && (await this.prisma.intercambio.count({ where: { propuestaId: c.propuesta.id, estado: 'ACEPTADO' } }));
      if (acordados) salida.push(deFase('INCORPORAR_INTERCAMBIOS', null));
      else if (c.propuesta && !bloqueantes.length) {
        // Antes de que venza el plazo todavía se puede alegar
        if (fase === 'RECLAMACIONES' && plazoFase && plazoFase <= new Date()) salida.push(deFase('PEDIR_ACEPTACION', null));
        if (fase === 'ACEPTACION' && c.herencias.every((h) => h.cumplida)) salida.push(deFase('CERRAR_REPARTO', null));
      }
    }
    if (fase === 'INVENTARIO') {
      if (!a.coordina && a.yo.rol !== 'OBSERVADOR' && !a.yo.inventarioVistoEn) salida.push(deFase('CONFIRMAR_INVENTARIO'));
      if (a.coordina && !(await this.fases.pendientesDeInventario(this.prisma, a.proceso.id)).length) salida.push(deFase('CERRAR_INVENTARIO', null));
    }
    if (fase === 'PREFERENCIAS') {
      if (toca.misPreferencias === 'PENDIENTES') salida.push(deFase('ELEGIR_PREFERENCIAS'));
      if (a.coordina && !(await this.fases.alegacionesPendientes(this.prisma, a.proceso.id)).length && (await this.fases.respuestas(this.prisma, a.proceso.id)).every((x) => x.enviado || x.sePuedeSeguir))
        salida.push(deFase('CERRAR_PREFERENCIAS', null));
    }
    return salida;
  }

  private async toca({ proceso, yo }: Acceso) {
    const persona = yo.rol === 'OBSERVADOR' ? null : decidePor(yo);
    const [misPreferencias, { faltaCompartir }] = await Promise.all([
      this.procesos.misPreferencias(proceso, yo),
      preguntasPara(this.prisma, proceso, persona),
    ]);
    return { misPreferencias, faltaCompartir };
  }

  private async novedades(a: Acceso, proceso: Novedad['proceso'], xs: Alegacion[], desde: Date, vistas: Date | null): Promise<Novedad[]> {
    const [apertura, mios] = await Promise.all([
      this.prisma.evento.findFirst({ where: { procesoId: a.proceso.id, accion: 'INVENTARIO_ABIERTO' }, orderBy: { creadoEn: 'asc' } }),
      this.prisma.alegacionPaso.findMany({ where: { autorId: a.yo.id, alegacion: { procesoId: a.proceso.id } }, select: { id: true } }),
    ]);
    // Lo que se preparó en borrador ya estaba cuando los demás entraron
    const inicio = !a.coordina && apertura && apertura.creadoEn > desde ? apertura.creadoEn : desde;
    const nueva = (creadoEn: string) => !vistas || new Date(creadoEn) > vistas;
    const propios = new Set(mios.map((x) => x.id));
    const deAlegaciones = xs.flatMap((x): Novedad[] => {
      // Lo que ya está entre lo pendiente no se repite
      if (ACCIONES_PRINCIPALES.some((k) => x.puedo.includes(k))) return [];
      const paso = x.pasos.findLast((k) => !propios.has(k.id));
      if (!paso && x.esMia) return [];
      const creadoEn = paso?.creadoEn ?? x.creadoEn;
      if (new Date(creadoEn) < inicio) return [];
      return [{
        id: paso?.id ?? x.id, proceso, creadoEn, nueva: nueva(creadoEn), actor: paso?.autor ?? x.autor, accion: null, sobre: null, bienId: null,
        alegacion: breve(x), paso: paso?.tipo ?? null, resultado: paso?.resultado ?? null,
      }];
    });
    const eventos = await this.procesos.actividad(a, { accion: { in: a.coordina ? [...CONTADAS, ...CONTADAS_A_QUIEN_COORDINA] : CONTADAS }, creadoEn: { gte: inicio }, OR: [{ actorId: null }, { actorId: { not: a.yo.id } }] });
    return [
      ...deAlegaciones,
      ...eventos.slice(0, MAX_NOVEDADES).map((x): Novedad => ({ ...x, proceso, nueva: nueva(x.creadoEn), alegacion: null, paso: null, resultado: null })),
    ];
  }
}
