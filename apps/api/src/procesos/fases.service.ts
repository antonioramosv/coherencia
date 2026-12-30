import { Injectable } from '@nestjs/common';
import { type Pendiente, sumanUno } from '@coherencia/comun';
import { conflicto } from '../comun/errores.ts';
import type { Tx } from '../comun/prisma.service.ts';
import type { Cuota, Fase, Herencia, Participante } from '../generado/client.ts';

/**
 * Único lugar que puede cambiar `fase`. Las transiciones llegan con el inventario (Hito 3);
 * de momento comprueba la fase y lo que falta para salir de borrador.
 */
@Injectable()
export class FasesService {
  /** Bloquea el proceso hasta el final de la transacción: la fase no puede cambiar a mitad de un cambio. */
  async exigir(tx: Tx, procesoId: string, ...fases: Fase[]) {
    const [p] = await tx.$queryRaw<{ fase: Fase }[]>`SELECT fase::text AS fase FROM proceso WHERE id = ${procesoId}::uuid FOR UPDATE`;
    if (!fases.includes(p.fase)) throw conflicto('FASE', 'Esto ya no se puede cambiar en la fase actual.');
  }

  pendientesDeBorrador(herencias: (Herencia & { cuotas: Cuota[] })[], participantes: Participante[]): Pendiente[] {
    const conCuota = new Set(herencias.flatMap((h) => h.cuotas.map((c) => c.participanteId)));
    const representados = new Set(participantes.map((p) => p.representaAId));
    const herederos = participantes.filter((p) => p.rol === 'HEREDERO');
    return [
      ...(conCuota.size < 2 ? [{ codigo: 'FALTAN_HEREDEROS' as const }] : []),
      ...herencias.filter((h) => !sumanUno(h.cuotas)).map((h) => ({ codigo: 'CUOTAS_NO_SUMAN_UNO' as const, herenciaId: h.id })),
      ...herederos.filter((p) => !conCuota.has(p.id)).map((p) => ({ codigo: 'HEREDERO_SIN_CUOTA' as const, participanteId: p.id })),
      ...herederos.filter((p) => !p.email && !representados.has(p.id)).map((p) => ({ codigo: 'HEREDERO_SIN_CONTACTO' as const, participanteId: p.id })),
    ];
  }
}
