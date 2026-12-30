import { Injectable, NotFoundException } from '@nestjs/common';
import { conflicto } from '../comun/errores.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService } from '../comun/prisma.service.ts';
import { registrar } from '../procesos/eventos.ts';
import { FasesService } from '../procesos/fases.service.ts';
import { Almacen } from './almacen.ts';
import { limpiarNombre, prepararDocumento, prepararFoto } from './archivos.ts';
import { BienesService } from './bienes.service.ts';

const MAX_POR_BIEN = 20;
export interface Subida {
  tipo: 'FOTO' | 'DOCUMENTO';
  nombre: string;
  paraTodos: boolean;
  datos: Uint8Array;
}

@Injectable()
export class AdjuntosService {
  constructor(private readonly prisma: PrismaService, private readonly fases: FasesService, private readonly bienes: BienesService, private readonly almacen: Almacen) {}

  async subir(a: Acceso, bienId: string, s: Omit<Subida, 'nombre'>, nombreOriginal: string) {
    // Primero se comprueba que el bien existe: preparar una imagen cuesta
    await this.bienes.buscar(this.prisma, a, bienId);
    const { datos, mime } = s.tipo === 'FOTO' ? { datos: await prepararFoto(s.datos), mime: 'image/jpeg' } : await prepararDocumento(s.datos);
    const clave = await this.almacen.guardar(datos);
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', 'INVENTARIO');
        const b = await this.bienes.buscar(tx, a, bienId);
        if (b.adjuntos.length >= MAX_POR_BIEN) throw conflicto('DEMASIADOS_ARCHIVOS', `Cada bien admite hasta ${MAX_POR_BIEN} archivos.`);
        const { id } = await tx.adjunto.create({
          data: { bienId, tipo: s.tipo, nombre: limpiarNombre(nombreOriginal), mime, bytes: datos.length, clave, paraTodos: s.paraTodos },
        });
        await registrar(tx, a.proceso.id, a.yo.id, s.tipo === 'FOTO' ? 'FOTO_ANADIDA' : 'DOCUMENTO_ANADIDO', { bienId, herencias: b.herencias.map((h) => h.herenciaId) }, !s.paraTodos);
        return { id };
      });
    } catch (e) {
      await this.bienes.borrarArchivos([clave]);
      throw e;
    }
  }

  private async buscar(a: Acceso, id: string) {
    const x = await this.prisma.adjunto.findFirst({ where: { id, bien: { procesoId: a.proceso.id }, ...(a.coordina ? {} : { paraTodos: true }) } });
    if (!x) throw new NotFoundException();
    await this.bienes.buscar(this.prisma, a, x.bienId);
    return x;
  }

  async leer(a: Acceso, id: string) {
    const x = await this.buscar(a, id);
    return { ...x, datos: await this.almacen.leer(x.clave) };
  }

  async eliminar(a: Acceso, id: string) {
    const x = await this.buscar(a, id);
    await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', 'INVENTARIO');
      const b = await this.bienes.buscar(tx, a, x.bienId);
      await tx.adjunto.deleteMany({ where: { id } });
      await registrar(tx, a.proceso.id, a.yo.id, 'ADJUNTO_ELIMINADO', { bienId: x.bienId, herencias: b.herencias.map((h) => h.herenciaId) }, !x.paraTodos);
    });
    await this.bienes.borrarArchivos([x.clave]);
  }
}
