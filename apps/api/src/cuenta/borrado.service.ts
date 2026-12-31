import { Injectable, Logger } from '@nestjs/common';
import type { Tx } from '../comun/prisma.service.ts';
import { Almacen } from '../patrimonio/almacen.ts';

/** Único lugar que borra un proceso entero, con su registro y sus alegaciones. */
@Injectable()
export class BorradoService {
  private readonly log = new Logger('Borrado');
  constructor(private readonly almacen: Almacen) {}

  /** Devuelve los archivos que hay que quitar con `quitarArchivos` cuando la transacción haya terminado bien. */
  async borrarProceso(tx: Tx, procesoId: string): Promise<string[]> {
    // Los disparadores solo dejan borrar la historia de este proceso, y solo hasta el final de la transacción
    await tx.$executeRaw`SELECT set_config('coherencia.borrar_proceso', ${procesoId}, true)`;
    const deEste = { procesoId };
    const adjuntos = { OR: [{ bien: deEste }, { herencia: deEste }, { alegacion: deEste }] };
    const claves = (await tx.adjunto.findMany({ where: adjuntos, select: { clave: true } })).map((x) => x.clave);
    await tx.adjunto.deleteMany({ where: adjuntos });
    await tx.aceptacion.deleteMany({ where: deEste });
    await tx.intercambio.deleteMany({ where: { propuesta: deEste } });
    await tx.encuentro.deleteMany({ where: deEste });
    await tx.acuerdoParte.deleteMany({ where: { acuerdo: { alegacion: deEste } } });
    await tx.acuerdo.deleteMany({ where: { alegacion: deEste } });
    await tx.alegacionPaso.deleteMany({ where: { alegacion: deEste } });
    await tx.alegacion.deleteMany({ where: deEste });
    await tx.evento.deleteMany({ where: deEste });
    await tx.mensaje.deleteMany({ where: deEste });
    await tx.conversacion.deleteMany({ where: { participante: deEste } });
    await tx.propuesta.deleteMany({ where: deEste });
    await tx.ofertaCompartir.deleteMany({ where: { inventarioVersion: deEste } });
    await tx.decisionBien.deleteMany({ where: { inventarioVersion: deEste } });
    await tx.recordatorio.deleteMany({ where: { inventarioVersion: deEste } });
    await tx.envioPreferencias.deleteMany({ where: { inventarioVersion: deEste } });
    await tx.inventarioVersion.deleteMany({ where: deEste });
    await tx.condicion.deleteMany({ where: deEste });
    await tx.comentario.deleteMany({ where: deEste });
    await tx.bien.deleteMany({ where: deEste });
    await tx.deuda.deleteMany({ where: { herencia: deEste } });
    await tx.herencia.deleteMany({ where: deEste });
    await tx.participante.updateMany({ where: deEste, data: { representaAId: null } });
    await tx.participante.deleteMany({ where: deEste });
    await tx.proceso.delete({ where: { id: procesoId } });
    await tx.$executeRaw`SELECT set_config('coherencia.borrar_proceso', '', true)`;
    return claves;
  }

  async quitarArchivos(claves: string[]) {
    const r = await Promise.allSettled(claves.map((c) => this.almacen.borrar(c)));
    const fallos = r.filter((x) => x.status === 'rejected').length;
    if (fallos) this.log.error(`Quedan ${fallos} archivos sin borrar`);
  }
}
