import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { type Cierre, FASES_DE_ACUERDO, type ResponderPropuesta } from '@coherencia/comun';
import { AlegacionesService } from '../alegaciones/alegaciones.service.ts';
import { cambioSimultaneo } from '../comun/errores.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService } from '../comun/prisma.service.ts';
import { herenciasVisibles } from '../patrimonio/visibilidad.ts';
import { registrar } from '../procesos/eventos.ts';
import { FasesService } from '../procesos/fases.service.ts';
import type { Foto } from '../procesos/foto.ts';
import { CambiosService } from '../propuesta/cambios.service.ts';
import { decidePor } from '../propuesta/pendiente.ts';
import * as vista from '../propuesta/vista.ts';
import { DocumentoService } from './documento.service.ts';
import { EncuentrosService } from './encuentros.service.ts';
import { leerCierre } from './estado.ts';
import { IntercambiosService } from './intercambios.service.ts';

/** Respuestas a la propuesta y todo lo que lleva al cierre. */
@Injectable()
export class CierreService {
  constructor(
    private readonly prisma: PrismaService, private readonly fases: FasesService, private readonly alegaciones: AlegacionesService, private readonly cambios: CambiosService,
    private readonly intercambios: IntercambiosService, private readonly encuentros: EncuentrosService, private readonly documento: DocumentoService,
  ) {}

  async ver(a: Acceso): Promise<Cierre> {
    const tx = this.prisma;
    const { fase } = a.proceso;
    const deAcuerdo = FASES_DE_ACUERDO.some((f) => f === fase);
    const [c, ve, bloqueantes, encuentros] = await Promise.all([leerCierre(tx, a.proceso), herenciasVisibles(tx, a), this.fases.alegacionesPendientes(tx, a.proceso.id), this.encuentros.lista(a)]);
    const herencias = c.herencias.filter((h) => ve.has(h.id));
    const persona = a.yo.rol === 'OBSERVADOR' ? null : decidePor(a.yo);
    const mia = persona && herencias.some((h) => h.personas.includes(persona)) ? c.ultima.get(persona) : null;
    const p = c.propuesta;
    // Quien no coordina no sabe quién falta: nadie debe sentirse señalado mientras decide
    const nombra = a.coordina || fase === 'CERRADO';
    return {
      numero: p?.numero ?? null,
      herencias: herencias.map((h) => ({ id: h.id, nombre: h.nombre, regla: h.regla, decide: h.reglaDecide, necesarias: h.necesarias, aceptan: h.aceptan, cumplida: fase === 'CERRADO' || (!!p && h.cumplida), pideConfirmacion: h.pideConfirmacion })),
      personas: nombra && p ? c.personas.filter((x) => herencias.some((h) => h.personas.includes(x.id))).map((x) => {
        const r = c.ultima.get(x.id);
        return { participanteId: x.id, nombre: x.nombre, sinCuota: !herencias.some((h) => h.cuotas.some((q) => q.participanteId === x.id)), decision: r?.decision ?? null, fecha: r?.creadoEn.toISOString() ?? null };
      }) : [],
      mia: persona && mia !== null ? {
        participanteId: persona, enNombreDe: a.yo.representaAId ? c.personas.find((x) => x.id === persona)!.nombre : null,
        puedeResponder: fase === 'ACEPTACION' && !!p,
        decision: mia?.decision ?? null, fecha: mia?.creadoEn.toISOString() ?? null, conformes: mia?.conformes ?? [], alegacionId: mia?.alegacionId ?? null,
      } : null,
      alegacionesPendientes: a.coordina ? bloqueantes.length : 0,
      puedePedirAceptacion: a.coordina && fase === 'RECLAMACIONES' && !!p && !bloqueantes.length,
      puedeCerrar: a.coordina && fase === 'ACEPTACION' && !!p && !bloqueantes.length && c.herencias.every((h) => h.cumplida),
      nota: a.proceso.notaFase,
      hayDocumento: ve.size === c.herencias.length && this.documento.hay(a.proceso, c),
      intercambios: deAcuerdo && p ? await this.intercambios.lista(a, p, ve) : [],
      encuentros: encuentros.filter((x) => x.terminado || deAcuerdo),
      temas: deAcuerdo && p ? [
        ...(await this.alegaciones.lista(a)).filter((x) => x.abierta && x.estado !== 'RESUELTA' && x.estado !== 'RETIRADA').map((x) => ({ tipo: 'ALEGACION' as const, id: x.id, nombre: x.sobre })),
        ...vista.fuera(await this.cambios.guardada(tx, p), ve).map((x) => ({ tipo: 'FUERA' as const, id: x.id, nombre: x.nombre })),
      ] : [],
    };
  }

  /** Cada persona responde por sí misma, y puede cambiar de opinión hasta el cierre. Devuelve la alegación, si la hay. */
  async responder(a: Acceso, d: ResponderPropuesta): Promise<string | null> {
    return this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'ACEPTACION');
      const persona = decidePor(a.yo);
      const c = await leerCierre(tx, a.proceso);
      const suyas = c.herencias.filter((h) => h.personas.includes(persona ?? ''));
      if (!persona || !suyas.length) throw new ForbiddenException('En esta propuesta no hace falta tu acuerdo');
      if (!c.propuesta || c.propuesta.numero !== d.numero) throw cambioSimultaneo();
      const bienes = (c.propuesta.inventarioVersion.contenido as unknown as Foto).bienes.filter((b) => b.herencias.some((x) => suyas.some((h) => h.id === x.herenciaId)));
      const conformes = d.decision === 'ACEPTA' ? [] : [...new Set(d.conformes)];
      if (conformes.some((x) => x.startsWith('DESTINO:') && !bienes.some((b) => x === `DESTINO:${b.id}`))) throw new BadRequestException('Hay un bien que no está en la propuesta');
      const alegacionId = d.decision === 'ALEGA' ? await this.alegaciones.crearSobreReparto(tx, a, suyas, d.motivo!, d.paraTodos) : null;
      await tx.aceptacion.create({ data: { procesoId: a.proceso.id, propuestaId: c.propuesta.id, participanteId: persona, respondidoPorId: a.yo.id, decision: d.decision, conformes, alegacionId } });
      if (d.decision === 'ACEPTA') await registrar(tx, a.proceso.id, a.yo.id, 'PROPUESTA_ACEPTADA', { participanteId: persona }, true);
      return alegacionId;
    });
  }

  async cerrar(a: Acceso, confirmacion: string | null) {
    await this.fases.cerrar(a, confirmacion, (tx) => this.documento.generar(tx, a));
  }
}
