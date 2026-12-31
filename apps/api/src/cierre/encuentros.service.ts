import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { type ConvocarEncuentro, type Encuentro as Salida, FASES_DE_ACUERDO, type Prueba, type TerminarEncuentro } from '@coherencia/comun';
import { conflicto } from '../comun/errores.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService, type Tx } from '../comun/prisma.service.ts';
import { herenciasVisibles } from '../patrimonio/visibilidad.ts';
import { registrar } from '../procesos/eventos.ts';
import { FasesService } from '../procesos/fases.service.ts';
import { type Cambio, CambiosService } from '../propuesta/cambios.service.ts';
import { propuestaVigente } from './estado.ts';

const dia = (f: Date) => new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeZone: 'Europe/Madrid' }).format(f);

/** Puesta en común: voluntaria, y siempre queda un resumen. Nadie acepta nada en ella: se acepta después, cada uno por su cuenta. */
@Injectable()
export class EncuentrosService {
  constructor(private readonly prisma: PrismaService, private readonly fases: FasesService, private readonly cambios: CambiosService) {}

  async lista(a: Acceso): Promise<Salida[]> {
    const [xs, personas] = await Promise.all([
      this.prisma.encuentro.findMany({ where: { procesoId: a.proceso.id }, include: { propuesta: { select: { numero: true } } }, orderBy: { fecha: 'desc' } }),
      this.prisma.participante.findMany({ where: { procesoId: a.proceso.id }, select: { id: true, nombre: true }, orderBy: { creadoEn: 'asc' } }),
    ]);
    return xs.map((x) => ({
      id: x.id, fecha: x.fecha.toISOString(), lugar: x.lugar, terminado: !!x.terminadoEn, resumen: x.resumen,
      asistentes: personas.filter((p) => x.asistentes.includes(p.id)).map((p) => p.nombre), propuesta: x.propuesta?.numero ?? null,
    }));
  }

  private async convocado(tx: Tx, a: Acceso, id: string) {
    await this.fases.exigir(tx, a.proceso.id, ...FASES_DE_ACUERDO);
    const x = await tx.encuentro.findFirst({ where: { id, procesoId: a.proceso.id } });
    if (!x) throw new NotFoundException();
    if (x.terminadoEn) throw conflicto('NO_AHORA', 'Esta puesta en común ya terminó.');
    return x;
  }

  async convocar(a: Acceso, { fecha, lugar }: ConvocarEncuentro) {
    return this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, ...FASES_DE_ACUERDO);
      if (await tx.encuentro.count({ where: { procesoId: a.proceso.id, terminadoEn: null } })) throw conflicto('YA_HAY_UNA', 'Ya hay una puesta en común convocada.');
      const { id } = await tx.encuentro.create({ data: { procesoId: a.proceso.id, fecha: new Date(fecha), lugar } });
      await registrar(tx, a.proceso.id, a.yo.id, 'ENCUENTRO_CONVOCADO');
      return { id };
    });
  }

  async anular(a: Acceso, id: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.convocado(tx, a, id);
      await tx.encuentro.delete({ where: { id } });
      await registrar(tx, a.proceso.id, a.yo.id, 'ENCUENTRO_ANULADO');
    });
  }

  /** Para verlo juntos: solo bienes y dinero, que ya son de todos. */
  async probar(a: Acceso, cambios: Cambio[]): Promise<Prueba> {
    const p = await propuestaVigente(this.prisma, a.proceso);
    if (!p) throw conflicto('SIN_PROPUESTA', 'Ahora no hay una propuesta vigente.');
    return this.cambios.probar(this.prisma, p, cambios, await herenciasVisibles(this.prisma, a));
  }

  async terminar(a: Acceso, id: string, d: TerminarEncuentro) {
    await this.prisma.$transaction(async (tx) => {
      const x = await this.convocado(tx, a, id);
      if ((await tx.participante.count({ where: { id: { in: d.asistentes }, procesoId: a.proceso.id } })) !== new Set(d.asistentes).size) throw new BadRequestException('Hay asistentes que no participan');
      let propuestaId: string | null = null;
      if (d.cambios.length) {
        const p = await propuestaVigente(tx, a.proceso);
        if (!p) throw conflicto('SIN_PROPUESTA', 'Ahora no hay una propuesta vigente.');
        propuestaId = await this.cambios.publicar(tx, a, p, d.cambios, `Se acordó en la puesta en común del ${dia(x.fecha)}.`);
      }
      await tx.encuentro.update({ where: { id }, data: { resumen: d.resumen, asistentes: d.asistentes, terminadoEn: new Date(), propuestaId } });
      await registrar(tx, a.proceso.id, a.yo.id, 'ENCUENTRO_TERMINADO');
    });
  }
}
