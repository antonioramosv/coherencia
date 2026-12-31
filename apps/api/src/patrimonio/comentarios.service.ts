import { Injectable, NotFoundException } from '@nestjs/common';
import type { CrearComentario } from '@coherencia/comun';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService } from '../comun/prisma.service.ts';
import { registrar } from '../procesos/eventos.ts';
import { FasesService } from '../procesos/fases.service.ts';
import { BienesService } from './bienes.service.ts';

const ACCION = { COMENTARIO: 'COMENTARIO_CREADO', RECUERDO: 'RECUERDO_CREADO' } as const;

@Injectable()
export class ComentariosService {
  constructor(private readonly prisma: PrismaService, private readonly fases: FasesService, private readonly bienes: BienesService) {}

  async crear(a: Acceso, bienId: string, d: CrearComentario) {
    return this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', 'INVENTARIO');
      const b = await this.bienes.buscar(tx, a, bienId);
      const { id } = await tx.comentario.create({ data: { ...d, bienId, procesoId: a.proceso.id, autorId: a.yo.id } });
      await registrar(tx, a.proceso.id, a.yo.id, ACCION[d.tipo], { bienId, herencias: b.herencias.map((h) => h.herenciaId) });
      return { id };
    });
  }

  /** Cada persona puede retirar lo suyo. */
  async eliminar(a: Acceso, id: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', 'INVENTARIO');
      const c = await tx.comentario.findFirst({ where: { id, procesoId: a.proceso.id, autorId: a.yo.id }, include: { bien: { include: { herencias: true } } } });
      if (!c) throw new NotFoundException();
      await tx.comentario.delete({ where: { id } });
      await registrar(tx, a.proceso.id, a.yo.id, 'COMENTARIO_ELIMINADO', { bienId: c.bienId, herencias: c.bien.herencias.map((h) => h.herenciaId) });
    });
  }

  async confirmar(a: Acceso) {
    await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'INVENTARIO');
      const { count } = await tx.participante.updateMany({ where: { id: a.yo.id, inventarioVistoEn: null }, data: { inventarioVistoEn: new Date() } });
      if (count) await registrar(tx, a.proceso.id, a.yo.id, 'INVENTARIO_CONFIRMADO');
    });
  }
}
