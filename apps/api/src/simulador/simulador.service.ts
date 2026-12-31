import { Injectable } from '@nestjs/common';
import type { Simulador } from '@coherencia/comun';
import { baseDeSimulacion } from '@coherencia/motor';
import { conflicto } from '../comun/errores.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService } from '../comun/prisma.service.ts';
import { herenciasVisibles } from '../patrimonio/visibilidad.ts';
import { aEntrada, fotografiar } from '../procesos/foto.ts';

/**
 * Los datos de partida del simulador. No lee preferencias, límites ni decisiones sobre lo que nadie quiere,
 * y las simulaciones no llegan nunca al servidor.
 */
@Injectable()
export class SimuladorService {
  constructor(private readonly prisma: PrismaService) {}

  async base(a: Acceso): Promise<Simulador> {
    if (a.proceso.fase === 'BORRADOR') throw conflicto('FASE', 'El simulador se puede usar cuando se abre el inventario.');
    const procesoId = a.proceso.id;
    const [ve, foto, filas] = await Promise.all([
      herenciasVisibles(this.prisma, a),
      fotografiar(this.prisma, procesoId),
      this.prisma.bien.findMany({
        where: { procesoId, categoria: { not: 'DINERO' } },
        select: { id: true, valorCent: true, adjuntos: { where: { tipo: 'FOTO', paraTodos: true }, orderBy: { creadoEn: 'asc' }, take: 1, select: { id: true } } },
      }),
    ]);
    const fila = new Map(filas.map((x) => [x.id, x]));
    const bienes = foto.bienes.filter((b) => b.categoria !== 'DINERO' && b.herencias.some((h) => ve.has(h.herenciaId)));
    const entrada = aEntrada(foto);
    const base = baseDeSimulacion(entrada, ve);
    // En el orden del inventario y de las personas, que es el de toda la app
    const puesto = new Map([...foto.personas, ...bienes].map((x, i) => [x.id, i]));
    base.unidades.sort((x, y) => puesto.get(x.id)! - puesto.get(y.id)!);
    const repartidos = new Set(base.unidades.flatMap((u) => u.bienesIds));
    return {
      base,
      bienes: bienes.map((b) => ({ id: b.id, nombre: b.nombre, categoria: b.categoria, fotoId: fila.get(b.id)?.adjuntos[0]?.id ?? null, sinValor: fila.get(b.id)?.valorCent == null })),
      fuera: bienes.filter((b) => !repartidos.has(b.id)).map((b) => {
        const o = entrada.obligatorias!.find((x) => x.bienId === b.id && x.aparte);
        return { bienId: b.id, destino: o ? 'APARTE' as const : b.destino === 'DONAR' ? 'DONAR' as const : 'VENDER' as const, participanteId: o?.personaId ?? null };
      }),
    };
  }
}
