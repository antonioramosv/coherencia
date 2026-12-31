import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { conflicto } from '../comun/errores.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService, type Tx } from '../comun/prisma.service.ts';
import { registrar } from '../procesos/eventos.ts';
import { FasesService } from '../procesos/fases.service.ts';
import { Almacen } from './almacen.ts';
import { comprobarEspacio, limpiarNombre, prepararDocumento, prepararFoto } from './archivos.ts';
import { BienesService } from './bienes.service.ts';
import { herenciasVisibles } from './visibilidad.ts';

const MAX_ARCHIVOS = 20;
/** Uno de los dos. */
type Lugar = { bienId?: string | null; herenciaId?: string | null };
export interface Subida {
  tipo: 'FOTO' | 'DOCUMENTO';
  nombre: string;
  paraTodos: boolean;
  datos: Uint8Array;
}

@Injectable()
export class AdjuntosService {
  constructor(private readonly prisma: PrismaService, private readonly fases: FasesService, private readonly bienes: BienesService, private readonly almacen: Almacen) {}

  /** Comprueba que quien pregunta ve ese bien o esa herencia. */
  private async comprobar(tx: Tx, a: Acceso, { bienId, herenciaId }: Lugar) {
    if (bienId) {
      const b = await this.bienes.buscar(tx, a, bienId);
      return { archivos: b.adjuntos.length, evento: { bienId, herencias: b.herencias.map((h) => h.herenciaId) } };
    }
    if (!herenciaId || !(await herenciasVisibles(tx, a)).has(herenciaId)) throw new NotFoundException();
    return { archivos: await tx.adjunto.count({ where: { herenciaId } }), evento: { herenciaId, herencias: [herenciaId] } };
  }

  async subir(a: Acceso, lugar: Lugar, s: Subida) {
    // Primero se comprueba que el sitio existe: preparar una imagen cuesta
    await this.comprobar(this.prisma, a, lugar);
    if (lugar.herenciaId && s.tipo !== 'DOCUMENTO') throw new BadRequestException('Una herencia solo admite documentos');
    const { datos, mime } = s.tipo === 'FOTO' ? { datos: await prepararFoto(s.datos), mime: 'image/jpeg' } : await prepararDocumento(s.datos);
    const clave = await this.almacen.guardar(datos);
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', 'INVENTARIO');
        const { archivos, evento } = await this.comprobar(tx, a, lugar);
        if (archivos >= MAX_ARCHIVOS) throw conflicto('DEMASIADOS_ARCHIVOS', `Aquí caben hasta ${MAX_ARCHIVOS} archivos.`);
        await comprobarEspacio(tx, a.proceso.id, datos.length);
        const { id } = await tx.adjunto.create({ data: { ...lugar, tipo: s.tipo, nombre: limpiarNombre(s.nombre), mime, bytes: datos.length, clave, paraTodos: s.paraTodos } });
        await registrar(tx, a.proceso.id, a.yo.id, s.tipo === 'FOTO' ? 'FOTO_ANADIDA' : 'DOCUMENTO_ANADIDO', evento, !s.paraTodos);
        return { id };
      });
    } catch (e) {
      await this.bienes.borrarArchivos([clave]);
      throw e;
    }
  }

  private async buscar(tx: Tx, a: Acceso, id: string) {
    const x = await tx.adjunto.findFirst({ where: { id, OR: [{ bien: { procesoId: a.proceso.id } }, { herencia: { procesoId: a.proceso.id } }], ...(a.coordina ? {} : { paraTodos: true }) } });
    if (!x) throw new NotFoundException();
    return { x, ...(await this.comprobar(tx, a, x)) };
  }

  async leer(a: Acceso, id: string) {
    const { x } = await this.buscar(this.prisma, a, id);
    return { ...x, datos: await this.almacen.leer(x.clave) };
  }

  async eliminar(a: Acceso, id: string) {
    const clave = await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', 'INVENTARIO');
      const { x, evento } = await this.buscar(tx, a, id);
      await tx.adjunto.delete({ where: { id } });
      await registrar(tx, a.proceso.id, a.yo.id, 'ADJUNTO_ELIMINADO', evento, !x.paraTodos);
      return x.clave;
    });
    await this.bienes.borrarArchivos([clave]);
  }

  /** Cambia quién ve un archivo sin tener que volver a subirlo. */
  async cambiarVisibilidad(a: Acceso, id: string, paraTodos: boolean) {
    await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', 'INVENTARIO');
      const { x, evento } = await this.buscar(tx, a, id);
      if (x.paraTodos === paraTodos) return;
      await tx.adjunto.update({ where: { id }, data: { paraTodos } });
      await registrar(tx, a.proceso.id, a.yo.id, 'VISIBILIDAD_CAMBIADA', evento, true);
    });
  }
}
