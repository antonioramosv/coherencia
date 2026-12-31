import { Injectable } from '@nestjs/common';
import { type CambiarFase, type Inventario, type Pendiente, sumanUno } from '@coherencia/comun';
import { bloquea, conInteres } from '../alegaciones/reglas.ts';
import { conflicto } from '../comun/errores.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService, type Tx } from '../comun/prisma.service.ts';
import type { Cuota, Fase, Herencia, Participante, Prisma } from '../generado/client.ts';
import { registrar } from './eventos.ts';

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

  pendientesDeBorrador(herencias: (Herencia & { cuotas: Cuota[] })[], participantes: Participante[], bienes: number): Pendiente[] {
    const conCuota = new Set(herencias.flatMap((h) => h.cuotas.map((c) => c.participanteId)));
    const representados = new Set(participantes.map((p) => p.representaAId));
    const herederos = participantes.filter((p) => p.rol === 'HEREDERO');
    return [
      ...(conCuota.size < 2 ? [{ codigo: 'FALTAN_HEREDEROS' as const }] : []),
      ...herencias.filter((h) => !sumanUno(h.cuotas)).map((h) => ({ codigo: 'CUOTAS_NO_SUMAN_UNO' as const, herenciaId: h.id })),
      ...herederos.filter((p) => !conCuota.has(p.id)).map((p) => ({ codigo: 'HEREDERO_SIN_CUOTA' as const, participanteId: p.id })),
      ...(bienes ? [] : [{ codigo: 'SIN_BIENES' as const }]),
      ...herederos.filter((p) => !p.email && !representados.has(p.id)).map((p) => ({ codigo: 'HEREDERO_SIN_CONTACTO' as const, participanteId: p.id })),
    ];
  }

  /** Alegaciones que impiden pasar de fase, de cualquiera. Toda transición hacia delante debe comprobarlo. */
  async alegacionesPendientes(tx: Tx, procesoId: string) {
    const [xs, personas] = await Promise.all([
      tx.alegacion.findMany({ where: { procesoId, estado: { not: 'RETIRADA' } }, select: { id: true, bienId: true, estado: true, porAplicar: true, herencias: true } }),
      tx.participante.findMany({ where: { procesoId }, include: { cuotas: { select: { herenciaId: true } } } }),
    ]);
    return xs.filter((x) => bloquea(x, conInteres(personas, x.herencias)));
  }

  /** Lo que falta para pasar a preferencias. Las confirmaciones se pueden saltar con un motivo. */
  async pendientesDeInventario(tx: Tx, procesoId: string): Promise<Inventario['pendientes']> {
    const [bienes, sinValor, alegaciones, participantes] = await Promise.all([
      tx.bien.count({ where: { procesoId } }),
      tx.bien.findMany({ where: { procesoId, valorCent: null }, select: { id: true } }),
      this.alegacionesPendientes(tx, procesoId),
      tx.participante.findMany({ where: { procesoId }, include: { _count: { select: { cuotas: true } } } }),
    ]);
    const vistoPor = new Set(participantes.filter((p) => p.inventarioVistoEn).flatMap((p) => [p.id, p.representaAId]));
    return [
      ...(bienes ? [] : [{ codigo: 'SIN_BIENES' as const }]),
      ...sinValor.map((b) => ({ codigo: 'BIEN_SIN_VALOR' as const, bienId: b.id })),
      ...alegaciones.map((x) => ({ codigo: 'ALEGACION_PENDIENTE' as const, alegacionId: x.id, ...(x.bienId ? { bienId: x.bienId } : {}) })),
      // Quien coordina ha preparado el inventario: no tiene que confirmarse a sí mismo
      ...participantes
        .filter((p) => p._count.cuotas && p.rol !== 'COORDINADOR' && !vistoPor.has(p.id))
        .map((p) => ({ codigo: 'SIN_CONFIRMAR' as const, participanteId: p.id })),
    ];
  }

  async cambiar(a: Acceso, d: CambiarFase) {
    return this.prisma.$transaction(async (tx) => {
      const id = a.proceso.id;
      await this.exigir(tx, id, 'BORRADOR', 'INVENTARIO', 'PREFERENCIAS');
      const { fase } = await tx.proceso.findUniqueOrThrow({ where: { id }, select: { fase: true } });
      const plazoFase = new Date(Date.now() + d.plazoDias * 86_400_000);
      const poner = (siguiente: Fase) => tx.proceso.update({ where: { id }, data: { fase: siguiente, plazoFase, version: { increment: 1 } } });

      if (fase === 'BORRADOR' && d.a === 'INVENTARIO') {
        const [herencias, participantes, bienes] = await Promise.all([
          tx.herencia.findMany({ where: { procesoId: id }, include: { cuotas: true } }),
          tx.participante.findMany({ where: { procesoId: id } }),
          tx.bien.count({ where: { procesoId: id } }),
        ]);
        if (this.pendientesDeBorrador(herencias, participantes, bienes).length) throw conflicto('FALTAN_DATOS', 'Todavía faltan datos para abrir el inventario.');
        await poner('INVENTARIO');
        await registrar(tx, id, a.yo.id, 'INVENTARIO_ABIERTO');
      } else if (fase === 'INVENTARIO' && d.a === 'PREFERENCIAS') {
        const pendientes = await this.pendientesDeInventario(tx, id);
        if (pendientes.some((p) => p.codigo !== 'SIN_CONFIRMAR')) throw conflicto('FALTAN_DATOS', 'Quedan alegaciones pendientes o bienes sin valor.');
        const sinConfirmar = pendientes.length > 0;
        if (sinConfirmar && !d.motivo) throw conflicto('SIN_CONFIRMAR', 'Hay personas que no han confirmado. Para seguir, indica el motivo.');
        await this.congelar(tx, id, sinConfirmar ? d.motivo! : null);
        await poner('PREFERENCIAS');
        await registrar(tx, id, a.yo.id, sinConfirmar ? 'INVENTARIO_CONGELADO_SIN_CONFIRMAR' : 'INVENTARIO_CONGELADO');
      } else if (fase === 'PREFERENCIAS' && d.a === 'INVENTARIO') {
        await poner('INVENTARIO');
        await registrar(tx, id, a.yo.id, 'INVENTARIO_REABIERTO');
      } else throw conflicto('FASE', 'No se puede pasar a esa fase desde la actual.');
      return { desde: fase, a: d.a };
    });
  }

  /** Copia completa del inventario: lo que se decida después se apoya en ella, no en los datos vivos. */
  private async congelar(tx: Tx, procesoId: string, motivoSinConfirmar: string | null) {
    const [herencias, bienes, ultima] = await Promise.all([
      tx.herencia.findMany({ where: { procesoId }, include: { cuotas: true, deudas: true }, orderBy: { creadoEn: 'asc' } }),
      tx.bien.findMany({ where: { procesoId }, include: { herencias: true }, orderBy: { creadoEn: 'asc' } }),
      tx.inventarioVersion.aggregate({ where: { procesoId }, _max: { numero: true } }),
    ]);
    const contenido = {
      herencias: herencias.map((h) => ({
        id: h.id, nombre: h.nombre,
        cuotas: h.cuotas.map((c) => ({ participanteId: c.participanteId, num: c.num, den: c.den })),
        deudas: h.deudas.map((d) => ({ concepto: d.concepto, importeCent: Number(d.importeCent) })),
      })),
      bienes: bienes.map((b) => ({
        id: b.id, categoria: b.categoria, nombre: b.nombre, descripcion: b.descripcion, valorCent: Number(b.valorCent), cargaCent: Number(b.cargaCent),
        origenValor: b.origenValor, fechaValor: b.fechaValor?.toISOString().slice(0, 10) ?? null, destino: b.destino,
        herencias: b.herencias.map((h) => ({ herenciaId: h.herenciaId, num: h.num, den: h.den })),
      })),
    } satisfies Prisma.InputJsonValue;
    await tx.inventarioVersion.create({ data: { procesoId, numero: (ultima._max.numero ?? 0) + 1, contenido, motivoSinConfirmar } });
  }
}
