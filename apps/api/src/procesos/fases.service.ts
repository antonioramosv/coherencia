import { Injectable } from '@nestjs/common';
import { type CambiarFase, DIAS_PARA_ALEGAR, FASES_ABIERTAS, FASES_DE_PROPUESTA, type Inventario, type Pendiente, sumanUno } from '@coherencia/comun';
import { bloquea, CON_HERENCIAS, conInteres } from '../alegaciones/reglas.ts';
import { leerCierre, propuestaVigente } from '../cierre/estado.ts';
import { fechaDeBorrado } from '../conservacion/plazos.ts';
import { conflicto } from '../comun/errores.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService, type Tx } from '../comun/prisma.service.ts';
import type { ConformidadNecesaria, Cuota, Fase, Herencia, Participante } from '../generado/client.ts';
import { sePuedeSeguirSin } from '../preferencias/reglas.ts';
import { contradicciones } from '../voluntad/revisar.ts';
import { registrar } from './eventos.ts';
import { fotografiar } from './foto.ts';

/**
 * Único lugar que puede cambiar `fase`. Cada transición comprueba sus condiciones
 * y escribe su evento en la misma transacción.
 */
@Injectable()
export class FasesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Bloquea el proceso hasta el final de la transacción: la fase no puede cambiar a mitad de un cambio. */
  async exigir(tx: Tx, procesoId: string, ...fases: Fase[]) {
    const [p] = await tx.$queryRaw<{ fase: Fase }[]>`SELECT fase::text AS fase FROM proceso WHERE id = ${procesoId}::uuid FOR UPDATE`;
    if (!fases.includes(p.fase)) throw conflicto('FASE', 'Esto ya no se puede cambiar en la fase actual.');
  }

  pendientesDeBorrador(herencias: (Herencia & { cuotas: Cuota[]; necesarias: ConformidadNecesaria[] })[], participantes: Participante[], bienes: number, choques: string[]): Pendiente[] {
    const conCuota = new Set(herencias.flatMap((h) => h.cuotas.map((c) => c.participanteId)));
    const necesarias = new Set(herencias.flatMap((h) => h.necesarias.map((n) => n.participanteId)));
    const representados = new Set(participantes.map((p) => p.representaAId));
    const herederos = participantes.filter((p) => p.rol === 'HEREDERO');
    return [
      ...(conCuota.size < 2 ? [{ codigo: 'FALTAN_HEREDEROS' as const }] : []),
      ...herencias.filter((h) => !sumanUno(h.cuotas)).map((h) => ({ codigo: 'CUOTAS_NO_SUMAN_UNO' as const, herenciaId: h.id })),
      ...herederos.filter((p) => !conCuota.has(p.id) && !necesarias.has(p.id)).map((p) => ({ codigo: 'HEREDERO_SIN_CUOTA' as const, participanteId: p.id })),
      ...(bienes ? [] : [{ codigo: 'SIN_BIENES' as const }]),
      ...herederos.filter((p) => !p.email && !representados.has(p.id)).map((p) => ({ codigo: 'HEREDERO_SIN_CONTACTO' as const, participanteId: p.id })),
      ...choques.map((mensaje) => ({ codigo: 'CONDICIONES_CONTRADICTORIAS' as const, mensaje })),
    ];
  }

  /** Alegaciones que impiden pasar de fase, de cualquiera. Toda transición hacia delante debe comprobarlo. */
  async alegacionesPendientes(tx: Tx, procesoId: string) {
    const [xs, personas] = await Promise.all([
      tx.alegacion.findMany({ where: { procesoId, estado: { not: 'RETIRADA' } }, select: { id: true, bienId: true, estado: true, porAplicar: true, herencias: true } }),
      tx.participante.findMany({ where: { procesoId }, include: CON_HERENCIAS }),
    ]);
    return xs.filter((x) => bloquea(x, conInteres(personas, x.herencias)));
  }

  /** Lo que falta para pasar a preferencias. Las confirmaciones se pueden saltar con un motivo. */
  async pendientesDeInventario(tx: Tx, procesoId: string): Promise<Inventario['pendientes']> {
    const [foto, sinValor, alegaciones, participantes, usufructos] = await Promise.all([
      fotografiar(tx, procesoId),
      tx.bien.findMany({ where: { procesoId, valorCent: null }, select: { id: true } }),
      this.alegacionesPendientes(tx, procesoId),
      tx.participante.findMany({ where: { procesoId }, include: { _count: { select: { cuotas: true, necesariaEn: true } } } }),
      tx.bien.findMany({ where: { procesoId, condiciones: { some: { condicion: { tipo: 'USUFRUCTO' } } } }, select: { id: true, gravamenCent: true } }),
    ]);
    const vistoPor = new Set(participantes.filter((p) => p.inventarioVistoEn).flatMap((p) => [p.id, p.representaAId]));
    const cuenta = (p: (typeof participantes)[number]) => p._count.cuotas + p._count.necesariaEn > 0;
    return [
      ...(foto.bienes.length ? [] : [{ codigo: 'SIN_BIENES' as const }]),
      ...sinValor.map((b) => ({ codigo: 'BIEN_SIN_VALOR' as const, bienId: b.id })),
      ...alegaciones.map((x) => ({ codigo: 'ALEGACION_PENDIENTE' as const, alegacionId: x.id, ...(x.bienId ? { bienId: x.bienId } : {}) })),
      ...contradicciones(foto).map((mensaje) => ({ codigo: 'CONDICIONES_CONTRADICTORIAS' as const, mensaje })),
      ...usufructos.filter((b) => !Number(b.gravamenCent)).map((b) => ({ codigo: 'USUFRUCTO_SIN_VALOR' as const, bienId: b.id })),
      // El inventario sirve en cualquier sitio; el reparto, solo donde se conocen las reglas
      ...foto.herencias.filter((h) => h.territorio !== 'COMUN' && h.territorio !== 'GALICIA').map((h) => ({ codigo: 'TERRITORIO_SIN_REPARTO' as const, herenciaId: h.id })),
      // Nadie puede decidir por alguien contra quien tiene intereses propios
      ...participantes
        .filter((p) => cuenta(p) && !p.email)
        .filter((p) => !participantes.some((r) => r.representaAId === p.id && !r.interesPropio))
        .map((p) => ({ codigo: 'REPRESENTANTE_CON_INTERES' as const, participanteId: p.id })),
      // Quien coordina ha preparado el inventario: no tiene que confirmarse a sí mismo
      ...participantes
        .filter((p) => cuenta(p) && p.rol !== 'COORDINADOR' && !vistoPor.has(p.id))
        .map((p) => ({ codigo: 'SIN_CONFIRMAR' as const, participanteId: p.id })),
    ];
  }

  /** Quien ya confirmó debe volver a mirar si cambia algo de lo que vio. */
  async pedirNuevaConfirmacion(tx: Tx, herencias: string[]) {
    const donde = { where: { herenciaId: { in: herencias } }, select: { participanteId: true } };
    const ids = (await Promise.all([tx.cuota.findMany(donde), tx.conformidadNecesaria.findMany(donde)])).flat().map((c) => c.participanteId);
    await tx.participante.updateMany({ where: { inventarioVistoEn: { not: null }, OR: [{ id: { in: ids } }, { representaAId: { in: ids } }] }, data: { inventarioVistoEn: null } });
  }

  /** Quién tiene que decir qué le gustaría, y si ya lo ha hecho. Nunca qué ha respondido. */
  async respuestas(tx: Tx, procesoId: string) {
    const v = await tx.inventarioVersion.findFirst({ where: { procesoId }, orderBy: { numero: 'desc' }, select: { id: true } });
    const ps = await tx.participante.findMany({
      where: { procesoId, cuotas: { some: {} } },
      select: {
        id: true, rol: true,
        envios: { where: { inventarioVersionId: v?.id, enviadoEn: { not: null } }, select: { id: true } },
        recordatorios: { where: { inventarioVersionId: v?.id }, select: { creadoEn: true }, orderBy: { creadoEn: 'asc' } },
      },
      orderBy: { creadoEn: 'asc' },
    });
    return ps.map((p) => {
      const recordatorios = p.recordatorios.map((r) => r.creadoEn);
      const coordina = p.rol === 'COORDINADOR';
      // Quien coordina y hereda no puede seguir sin su propia respuesta
      return { id: p.id, coordina, enviado: p.envios.length > 0, recordatorios, sePuedeSeguir: !coordina && sePuedeSeguirSin(recordatorios) };
    });
  }

  async cambiar(a: Acceso, d: CambiarFase) {
    return this.prisma.$transaction(async (tx) => {
      const id = a.proceso.id;
      await this.exigir(tx, id, 'BORRADOR', ...FASES_ABIERTAS);
      const { fase } = await tx.proceso.findUniqueOrThrow({ where: { id }, select: { fase: true } });
      const plazoFase = new Date(Date.now() + d.plazoDias * 86_400_000);
      const poner = (siguiente: Fase) => tx.proceso.update({ where: { id }, data: { fase: siguiente, plazoFase, notaFase: null, version: { increment: 1 } } });

      if (fase === 'BORRADOR' && d.a === 'INVENTARIO') {
        const [herencias, participantes, bienes] = await Promise.all([
          tx.herencia.findMany({ where: { procesoId: id }, include: { cuotas: true, necesarias: true } }),
          tx.participante.findMany({ where: { procesoId: id } }),
          tx.bien.count({ where: { procesoId: id } }),
        ]);
        if (this.pendientesDeBorrador(herencias, participantes, bienes, contradicciones(await fotografiar(tx, id))).length) throw conflicto('FALTAN_DATOS', 'Todavía faltan datos para abrir el inventario.');
        await poner('INVENTARIO');
        await registrar(tx, id, a.yo.id, 'INVENTARIO_ABIERTO');
      } else if (fase === 'INVENTARIO' && d.a === 'PREFERENCIAS') {
        const pendientes = await this.pendientesDeInventario(tx, id);
        if (pendientes.some((p) => p.codigo !== 'SIN_CONFIRMAR')) throw conflicto('FALTAN_DATOS', 'Quedan cosas por resolver antes de cerrar el inventario.');
        const sinConfirmar = pendientes.length > 0;
        if (sinConfirmar && !d.motivo) throw conflicto('SIN_CONFIRMAR', 'Hay personas que no han confirmado. Para seguir, indica el motivo.');
        await this.congelar(tx, id, sinConfirmar ? d.motivo! : null);
        await poner('PREFERENCIAS');
        await registrar(tx, id, a.yo.id, sinConfirmar ? 'INVENTARIO_CONGELADO_SIN_CONFIRMAR' : 'INVENTARIO_CONGELADO');
      } else if (fase === 'PREFERENCIAS' && d.a === 'PROPUESTA') {
        if ((await this.alegacionesPendientes(tx, id)).length) throw conflicto('FALTAN_DATOS', 'Quedan alegaciones pendientes.');
        const faltan = (await this.respuestas(tx, id)).filter((p) => !p.enviado);
        if (faltan.some((p) => p.coordina)) throw conflicto('FALTAS_TU', 'Antes de cerrar la fase, envía tus preferencias.');
        if (faltan.some((p) => !p.sePuedeSeguir)) throw conflicto('FALTAN_RESPUESTAS', 'Falta alguien por responder. Puedes seguir sin esa persona si la has avisado dos veces y han pasado tres días.');
        await poner('PROPUESTA');
        await registrar(tx, id, a.yo.id, faltan.length ? 'PREFERENCIAS_CERRADAS_SIN_RESPUESTA' : 'PREFERENCIAS_CERRADAS');
      } else if ((fase === 'RECLAMACIONES' || fase === 'PROPUESTA') && d.a === 'ACEPTACION') {
        if (!(await propuestaVigente(tx, { id, fase }))) throw conflicto('SIN_PROPUESTA', 'Antes hay que publicar una propuesta.');
        if ((await this.alegacionesPendientes(tx, id)).length) throw conflicto('FALTAN_DATOS', 'Quedan alegaciones pendientes.');
        await poner('ACEPTACION');
        await registrar(tx, id, a.yo.id, 'ACEPTACION_ABIERTA');
      } else if (fase === 'ACEPTACION' && d.a === 'RECLAMACIONES') {
        await poner('RECLAMACIONES');
        await registrar(tx, id, a.yo.id, 'ALEGACIONES_REABIERTAS');
      } else if (fase !== 'BORRADOR' && (d.a === 'PAUSADO' || d.a === 'SIN_ACUERDO')) {
        if (!d.motivo) throw conflicto('FALTA_MOTIVO', 'Explica el motivo. Lo leerán todas las personas.');
        await tx.proceso.update({ where: { id }, data: { fase: d.a, fasePrevia: fase, plazoFase: null, notaFase: d.motivo, version: { increment: 1 } } });
        await registrar(tx, id, a.yo.id, d.a === 'PAUSADO' ? 'PROCESO_PAUSADO' : 'PROCESO_SIN_ACUERDO');
      } else if ((fase === 'PREFERENCIAS' || FASES_DE_PROPUESTA.some((f) => f === fase)) && d.a === 'INVENTARIO') {
        await poner('INVENTARIO');
        // Lo publicado se conserva; el borrador ya no sirve
        await tx.propuesta.deleteMany({ where: { procesoId: id, publicadaEn: null } });
        await registrar(tx, id, a.yo.id, 'INVENTARIO_REABIERTO');
      } else throw conflicto('FASE', 'No se puede pasar a esa fase desde la actual.');
      return { desde: fase, a: d.a };
    });
  }

  /** Cada versión nueva abre otro plazo para alegar. Quien publica escribe el evento, en la misma transacción. */
  async abrirAlegaciones(tx: Tx, procesoId: string) {
    await this.exigir(tx, procesoId, ...FASES_DE_PROPUESTA);
    await tx.proceso.update({ where: { id: procesoId }, data: { fase: 'RECLAMACIONES', plazoFase: new Date(Date.now() + DIAS_PARA_ALEGAR * 86_400_000), notaFase: null, version: { increment: 1 } } });
  }

  /** Vuelve a donde estaba antes de la pausa o de terminar sin acuerdo, con un plazo nuevo. */
  async retomar(a: Acceso, plazoDias: number) {
    await this.prisma.$transaction(async (tx) => {
      const id = a.proceso.id;
      await this.exigir(tx, id, 'PAUSADO', 'SIN_ACUERDO');
      const { fasePrevia } = await tx.proceso.findUniqueOrThrow({ where: { id }, select: { fasePrevia: true } });
      await tx.proceso.update({ where: { id }, data: { fase: fasePrevia!, fasePrevia: null, plazoFase: new Date(Date.now() + plazoDias * 86_400_000), notaFase: null, version: { increment: 1 } } });
      await registrar(tx, id, a.yo.id, 'PROCESO_RETOMADO');
    });
  }

  /** El final. `comprobar` prepara el documento: si algo no cuadra, no se cierra. */
  async cerrar(a: Acceso, confirmacion: string | null, comprobar: (tx: Tx) => Promise<unknown>) {
    await this.prisma.$transaction(async (tx) => {
      const id = a.proceso.id;
      await this.exigir(tx, id, 'ACEPTACION');
      if ((await this.alegacionesPendientes(tx, id)).length) throw conflicto('FALTAN_DATOS', 'Quedan alegaciones pendientes.');
      const c = await leerCierre(tx, await tx.proceso.findUniqueOrThrow({ where: { id } }));
      if (!c.propuesta || c.herencias.some((h) => !h.cumplida)) throw conflicto('FALTA_ACUERDO', 'Todavía no se cumple la regla de cierre.');
      if (!confirmacion && c.herencias.some((h) => h.pideConfirmacion)) throw conflicto('FALTA_CONFIRMACION', 'Indica qué ha confirmado quien decide el reparto.');
      const { conservarMeses } = await tx.proceso.findUniqueOrThrow({ where: { id }, select: { conservarMeses: true } });
      const cerradoEn = new Date();
      await tx.proceso.update({ where: { id }, data: { fase: 'CERRADO', cerradoEn, borrarEl: fechaDeBorrado(cerradoEn, conservarMeses), plazoFase: null, notaFase: confirmacion, version: { increment: 1 } } });
      await registrar(tx, id, a.yo.id, 'PROCESO_CERRADO');
      await comprobar(tx);
    }, { timeout: 30_000 });
  }

  /** Copia completa del inventario: lo que se decida después se apoya en ella, no en los datos vivos. */
  private async congelar(tx: Tx, procesoId: string, motivoSinConfirmar: string | null) {
    const contenido = JSON.stringify(await fotografiar(tx, procesoId));
    const ultima = await tx.inventarioVersion.aggregate({ where: { procesoId }, _max: { numero: true } });
    await tx.inventarioVersion.create({ data: { procesoId, numero: (ultima._max.numero ?? 0) + 1, contenido, motivoSinConfirmar } });
  }
}
