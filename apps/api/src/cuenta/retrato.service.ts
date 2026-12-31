import { Injectable, NotFoundException } from '@nestjs/common';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService } from '../comun/prisma.service.ts';
import type { Usuario } from '../generado/client.ts';
import { Almacen } from '../patrimonio/almacen.ts';
import { prepararRetrato } from '../patrimonio/archivos.ts';
import { BorradoService } from './borrado.service.ts';

/** Cambia con cada foto, para que el navegador no enseñe la anterior. No sirve para pedirla. */
export const versionDeFoto = (clave: string | null | undefined) => clave?.slice(0, 8) ?? null;

/** La foto de cada persona. La ven quienes participan en alguna de sus herencias. */
@Injectable()
export class RetratoService {
  constructor(private readonly prisma: PrismaService, private readonly almacen: Almacen, private readonly borrado: BorradoService) {}

  private async cambiar(u: Usuario, fotoClave: string | null) {
    const anterior = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM usuario WHERE id = ${u.id}::uuid FOR UPDATE`;
      const antes = await tx.usuario.findUniqueOrThrow({ where: { id: u.id } });
      await tx.usuario.update({ where: { id: u.id }, data: { fotoClave } });
      return antes.fotoClave;
    });
    if (anterior) await this.borrado.quitarArchivos([anterior]);
  }

  async poner(u: Usuario, datos: Uint8Array) {
    const clave = await this.almacen.guardar(await prepararRetrato(datos));
    try {
      await this.cambiar(u, clave);
    } catch (e) {
      await this.borrado.quitarArchivos([clave]);
      throw e;
    }
  }

  quitar(u: Usuario) {
    return this.cambiar(u, null);
  }

  private leer(clave?: string | null) {
    if (!clave) throw new NotFoundException();
    return this.almacen.leer(clave);
  }

  mia(u: Usuario) {
    return this.leer(u.fotoClave);
  }

  async de(a: Acceso, participanteId: string) {
    // En borrador, quien no coordina todavía no sabe quién participa
    if (!a.abierto) throw new NotFoundException();
    const p = await this.prisma.participante.findFirst({ where: { id: participanteId, procesoId: a.proceso.id }, include: { usuario: { select: { fotoClave: true } } } });
    return this.leer(p?.usuario?.fotoClave);
  }
}
