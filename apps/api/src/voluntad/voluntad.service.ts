import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { CambiarCondicion, CrearCondicion, Voluntad } from '@coherencia/comun';
import { cent, texto } from '../cifrado/valores.ts';
import { cambioSimultaneo } from '../comun/errores.ts';
import { comprobarTope } from '../comun/topes.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService, type Tx } from '../comun/prisma.service.ts';
import { herenciasVisibles } from '../patrimonio/visibilidad.ts';
import { registrar } from '../procesos/eventos.ts';
import { FasesService } from '../procesos/fases.service.ts';
import { fotografiar } from '../procesos/foto.ts';
import { contradicciones } from './revisar.ts';

/** Condiciones del testamento y donaciones. Las introduce quien coordina y las ven todas las personas afectadas. */
@Injectable()
export class VoluntadService {
  constructor(private readonly prisma: PrismaService, private readonly fases: FasesService) {}

  async ver(a: Acceso): Promise<Voluntad> {
    const ve = [...(await herenciasVisibles(this.prisma, a))];
    const cs = await this.prisma.condicion.findMany({
      // También lo que se refiere a quien pregunta, aunque no herede en esa herencia
      where: { procesoId: a.proceso.id, OR: [{ herenciaId: { in: ve } }, { otraHerenciaId: { in: ve } }, { participanteId: a.yo.representaAId ?? a.yo.id }] },
      include: { bienes: { include: { bien: { select: { id: true, nombre: true } } } }, introducidaPor: { select: { nombre: true } } },
      orderBy: { creadoEn: 'asc' },
    });
    return {
      condiciones: cs.map((c) => ({
        id: c.id, herenciaId: c.herenciaId, tipo: c.tipo, bienes: c.bienes.map((b) => b.bien), participanteId: c.participanteId, aparte: c.aparte, pagaCarga: c.pagaCarga,
        importeCent: cent(c.importeCent), dispensa: c.dispensa, otroDonante: c.dosDonantes ? { herenciaId: c.otraHerenciaId } : null,
        titular: c.titular, clausula: c.clausula, introducidaPor: c.introducidaPor.nombre, creadoEn: c.creadoEn.toISOString(), version: c.version,
      })),
      contradicciones: a.coordina ? contradicciones(await fotografiar(this.prisma, a.proceso.id)) : [],
    };
  }

  /** Comprueba que todo sea de este proceso y separa los bienes. */
  private async datos(tx: Tx, a: Acceso, { bienes, otroDonante, ...d }: CrearCondicion) {
    const procesoId = a.proceso.id;
    const herencias = [...new Set([d.herenciaId, ...(otroDonante?.herenciaId ? [otroDonante.herenciaId] : [])])];
    const [hs, bs, p] = await Promise.all([
      tx.herencia.count({ where: { id: { in: herencias }, procesoId } }),
      tx.bien.count({ where: { id: { in: bienes }, procesoId, categoria: { not: 'DINERO' }, herencias: { some: { herenciaId: d.herenciaId } } } }),
      d.participanteId ? tx.participante.count({ where: { id: d.participanteId, procesoId, rol: { in: ['HEREDERO', 'COORDINADOR'] } } }) : 1,
    ]);
    if (hs !== herencias.length || bs !== bienes.length || !p) throw new BadRequestException('La condición se refiere a algo que no es de esa herencia');
    return { bienes: bienes.map((bienId) => ({ bienId })), herencias, datos: { ...d, importeCent: texto(d.importeCent), dosDonantes: !!otroDonante, otraHerenciaId: otroDonante?.herenciaId ?? null } };
  }

  private async tras(tx: Tx, a: Acceso, accion: 'CONDICION_CREADA' | 'CONDICION_CAMBIADA' | 'CONDICION_ELIMINADA', herencias: string[]) {
    await registrar(tx, a.proceso.id, a.yo.id, accion, { herenciaId: herencias[0], herencias });
    await this.fases.pedirNuevaConfirmacion(tx, herencias);
  }

  private async buscar(tx: Tx, a: Acceso, id: string) {
    await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', 'INVENTARIO');
    const c = await tx.condicion.findFirst({ where: { id, procesoId: a.proceso.id } });
    if (!c) throw new NotFoundException();
    return [c.herenciaId, ...(c.otraHerenciaId ? [c.otraHerenciaId] : [])];
  }

  async crear(a: Acceso, d: CrearCondicion) {
    return this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', 'INVENTARIO');
      await comprobarTope('condiciones', tx.condicion.count({ where: { procesoId: a.proceso.id } }));
      const { bienes, herencias, datos } = await this.datos(tx, a, d);
      const { id } = await tx.condicion.create({ data: { ...datos, procesoId: a.proceso.id, introducidaPorId: a.yo.id, bienes: { create: bienes } } });
      await this.tras(tx, a, 'CONDICION_CREADA', herencias);
      return { id };
    });
  }

  async cambiar(a: Acceso, id: string, { version, ...d }: CambiarCondicion) {
    await this.prisma.$transaction(async (tx) => {
      const antes = await this.buscar(tx, a, id);
      const { bienes, herencias, datos } = await this.datos(tx, a, d);
      const { count } = await tx.condicion.updateMany({
        where: { id, version },
        // Lo que no se envía se vacía: la condición llega completa
        data: { ...datos, participanteId: d.participanteId ?? null, aparte: d.aparte ?? null, dispensa: d.dispensa ?? null, titular: d.titular ?? null, version: { increment: 1 } },
      });
      if (!count) throw cambioSimultaneo();
      await tx.condicionBien.deleteMany({ where: { condicionId: id } });
      await tx.condicionBien.createMany({ data: bienes.map((b) => ({ ...b, condicionId: id })) });
      await this.tras(tx, a, 'CONDICION_CAMBIADA', [...new Set([...herencias, ...antes])]);
    });
  }

  async eliminar(a: Acceso, id: string) {
    await this.prisma.$transaction(async (tx) => {
      const herencias = await this.buscar(tx, a, id);
      await tx.condicion.delete({ where: { id } });
      await this.tras(tx, a, 'CONDICION_ELIMINADA', herencias);
    });
  }
}
