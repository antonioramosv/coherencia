import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prueba } from '@coherencia/comun';
import { evaluarReparto, repartibles, type ResultadoReparto } from '@coherencia/motor';
import type { Vigente } from '../cierre/estado.ts';
import { conflicto } from '../comun/errores.ts';
import type { Acceso } from '../comun/permisos.ts';
import type { Tx } from '../comun/prisma.service.ts';
import { registrar } from '../procesos/eventos.ts';
import { FasesService } from '../procesos/fases.service.ts';
import type { Foto } from '../procesos/foto.ts';
import { json, leerGuardada, siguienteNumero } from './guardada.ts';
import * as vista from './vista.ts';

export type Cambio = { bienId: string; participanteId: string };

/**
 * Cambios que acuerdan las propias personas sobre la versión publicada: intercambios y puesta en común.
 * Ni el resultado ni lo que se puede hacer dependen de los límites o los «no lo quiero» de nadie:
 * probar no los descubre, y cada persona decide después si acepta.
 */
@Injectable()
export class CambiosService {
  constructor(private readonly fases: FasesService) {}

  guardada(tx: Tx, p: Vigente) {
    return leerGuardada(tx, p, p.inventarioVersion.contenido as unknown as Foto);
  }

  private evaluar(g: vista.Guardada, cambios: Cambio[]) {
    const { entrada } = g;
    const r = g.resultado as ResultadoReparto;
    const destinos = Object.fromEntries(r.asignaciones.filter((x) => !x.aparte && x.parte.num === x.parte.den).map((x) => [x.bienId, x.personaId]));
    const us = repartibles(entrada);
    const movidos = new Map<string, string>();
    for (const c of cambios) {
      const u = us.find((x) => x.bienesIds.includes(c.bienId));
      if (!u || !entrada.personas.some((x) => x.id === c.participanteId)) throw new NotFoundException();
      if (u.asignado) throw conflicto('DECIDIDO', 'Ese bien ya tiene destino y no se puede mover.');
      // Los que van juntos se mueven a la vez
      for (const id of u.bienesIds) {
        if ((movidos.get(id) ?? c.participanteId) !== c.participanteId) throw conflicto('VAN_JUNTOS', 'Hay bienes que deben ir a la misma persona.');
        movidos.set(id, c.participanteId);
      }
    }
    const e = evaluarReparto(entrada, { ...destinos, ...Object.fromEntries(movidos) }, { acordado: { enConjunto: !r.cuadraPorHerencia } });
    if (!('reparto' in e)) throw conflicto('SIN_REPARTO', 'No se puede evaluar ese cambio.');
    return { reparto: e.reparto, posible: e.publicable, movidos };
  }

  /** `personas`: a quién afecta. Sin ellas, todas. */
  async probar(tx: Tx, p: Vigente, cambios: Cambio[], ve: ReadonlySet<string>, personas?: string[]): Promise<Prueba> {
    const g = await this.guardada(tx, p);
    const { reparto, posible } = this.evaluar(g, cambios);
    const deEllas = (r: ResultadoReparto) => vista.personas(g, r, ve).filter((x) => !personas || personas.includes(x.participanteId));
    return { posible, antes: deEllas(g.resultado as ResultadoReparto), despues: deEllas(reparto) };
  }

  /** Publica una versión nueva y vuelve a abrir el plazo de alegaciones. */
  async publicar(tx: Tx, a: Acceso, p: Vigente, cambios: Cambio[], motivoAjuste: string) {
    const g = await this.guardada(tx, p);
    const { reparto, posible } = this.evaluar(g, cambios);
    if (!posible) throw conflicto('NO_POSIBLE', 'Ese cambio no se puede hacer: lo impide una condición o alguien no hereda ahí.');
    const { id } = await tx.propuesta.create({
      data: {
        procesoId: a.proceso.id, inventarioVersionId: p.inventarioVersionId, entrada: json(g.entrada), resultado: json(reparto), motivosDestino: json(g.motivosDestino),
        versionMotor: reparto.versionMotor, optimo: false, publicable: true, ajustada: true, motivoAjuste,
        numero: await siguienteNumero(tx, a.proceso.id), publicadaEn: new Date(), publicadaPorId: a.yo.id,
      },
    });
    await registrar(tx, a.proceso.id, a.yo.id, 'PROPUESTA_AJUSTADA_PUBLICADA');
    await this.fases.abrirAlegaciones(tx, a.proceso.id);
    return id;
  }
}
