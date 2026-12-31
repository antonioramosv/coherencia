import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  type Bien as BienSalida, type CambiarBien, type CambiarDeuda, type CrearBien, type CrearDeuda, type DatosCatastro, type Inventario, parteDe, sumarFracciones,
} from '@coherencia/comun';
import { cambioSimultaneo, conflicto } from '../comun/errores.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService, type Tx } from '../comun/prisma.service.ts';
import type { Adjunto as AdjuntoGuardado, Prisma } from '../generado/client.ts';
import { registrar } from '../procesos/eventos.ts';
import { FasesService } from '../procesos/fases.service.ts';
import { Almacen } from './almacen.ts';
import { herenciasVisibles } from './visibilidad.ts';

const COMPLETO = {
  herencias: { orderBy: { creadoEn: 'asc' } },
  adjuntos: { orderBy: { creadoEn: 'asc' } },
  datosExternos: true,
} satisfies Prisma.BienInclude;
type BienCompleto = Prisma.BienGetPayload<{ include: typeof COMPLETO }>;

const dia = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
const AVISOS = ['BIEN_QUE_FALTA', 'VALOR_CUESTIONADO', 'CONDICION_CUESTIONADA'];

const adjunto = (x: AdjuntoGuardado) => ({ id: x.id, tipo: x.tipo, nombre: x.nombre, mime: x.mime, bytes: x.bytes, paraTodos: x.paraTodos, creadoEn: x.creadoEn.toISOString() });
const salida = (b: BienCompleto, ve: Set<string>, coordina: boolean): BienSalida => {
  const herencias = b.herencias.filter((h) => ve.has(h.herenciaId)).map(({ herenciaId, num, den }) => ({ herenciaId, num, den }));
  // Lo reservado a coordinación no se enseña ni se insinúa
  const adjuntos = b.adjuntos.filter((x) => coordina || x.paraTodos);
  const conPapeles = b.categoria === 'INMUEBLE' || b.categoria === 'VEHICULO' || b.categoria === 'DINERO' || b.categoria === 'INVERSION';
  return {
    id: b.id, categoria: b.categoria, nombre: b.nombre, descripcion: b.descripcion, origenValor: b.origenValor, refCatastral: b.refCatastral,
    direccion: b.direccion, lat: b.lat, lon: b.lon, version: b.version,
    destino: b.destino === 'COPROPIEDAD' ? 'REPARTIR' : b.destino,
    valorCent: b.valorCent === null ? null : Number(b.valorCent),
    cargaCent: Number(b.cargaCent),
    fechaValor: dia(b.fechaValor),
    herencias,
    netoCent: b.valorCent === null ? null : parteDe(Number(b.valorCent - b.cargaCent), sumarFracciones(herencias)),
    adjuntos: adjuntos.map(adjunto),
    catastro: (b.datosExternos.find((d) => d.fuente === 'CATASTRO')?.contenido as DatosCatastro | undefined) ?? null,
    faltas: coordina
      ? [
          ...(b.valorCent === null ? ['VALOR' as const] : []),
          ...(b.categoria === 'INMUEBLE' && !b.refCatastral && !b.direccion ? ['IDENTIFICAR' as const] : []),
          ...(!['DINERO', 'INVERSION'].includes(b.categoria) && !b.adjuntos.some((x) => x.tipo === 'FOTO') ? ['FOTO' as const] : []),
          ...(conPapeles && !b.adjuntos.some((x) => x.tipo === 'DOCUMENTO') ? ['DOCUMENTO' as const] : []),
        ]
      : [],
  };
};

@Injectable()
export class BienesService {
  private readonly log = new Logger('Archivos');
  constructor(private readonly prisma: PrismaService, private readonly fases: FasesService, private readonly almacen: Almacen) {}

  async inventario(a: Acceso): Promise<Inventario> {
    const { proceso, yo, coordina } = a;
    const ve = await herenciasVisibles(this.prisma, a);
    const vistas = { in: [...ve] };
    const [bienes, deudas, documentos, comentarios, cuotas, congelada] = await Promise.all([
      this.prisma.bien.findMany({ where: { procesoId: proceso.id, herencias: { some: { herenciaId: vistas } } }, include: COMPLETO, orderBy: { creadoEn: 'asc' } }),
      this.prisma.deuda.findMany({ where: { herenciaId: vistas }, orderBy: { creadoEn: 'asc' } }),
      this.prisma.adjunto.findMany({ where: { herenciaId: vistas, ...(coordina ? {} : { paraTodos: true }) }, orderBy: { creadoEn: 'asc' } }),
      this.prisma.comentario.findMany({
        where: {
          procesoId: proceso.id,
          OR: [
            { bien: { herencias: { some: { herenciaId: vistas } } } },
            // Puede hablar de una herencia que otros no ven: solo lo leen su autor y quien coordina
            { bienId: null, ...(coordina ? {} : { autorId: yo.id }) },
          ],
        },
        include: { autor: { select: { nombre: true } } },
        orderBy: { creadoEn: 'asc' },
      }),
      this.prisma.cuota.findMany({ where: { herenciaId: vistas, participanteId: yo.representaAId ?? yo.id } }),
      this.prisma.inventarioVersion.aggregate({ where: { procesoId: proceso.id }, _max: { numero: true } }),
    ]);
    const lista = bienes.map((b) => salida(b, ve, coordina));
    // Por herencia, para aplicar cada cuota a lo suyo
    const totales = new Map([...ve].map((h) => [h, 0]));
    const sumar = (h: string, c: number) => totales.set(h, totales.get(h)! + c);
    for (const b of bienes) if (b.valorCent !== null) for (const h of b.herencias) if (ve.has(h.herenciaId)) sumar(h.herenciaId, parteDe(Number(b.valorCent - b.cargaCent), h));
    for (const d of deudas) sumar(d.herenciaId, -Number(d.importeCent));
    const debeConfirmar = proceso.fase === 'INVENTARIO' && yo.rol !== 'OBSERVADOR' && !coordina;
    return {
      fase: proceso.fase,
      bienes: lista,
      deudas: deudas.map((d) => ({ ...d, importeCent: Number(d.importeCent) })),
      documentos: documentos.map((x) => ({ ...adjunto(x), herenciaId: x.herenciaId! })),
      comentarios: comentarios.map((c) => ({
        id: c.id, bienId: c.bienId, tipo: c.tipo as Inventario['comentarios'][0]['tipo'], texto: c.texto, autor: c.autor.nombre, esMio: c.autorId === yo.id,
        abierto: AVISOS.includes(c.tipo) && !c.resueltoEn, respuesta: c.respuesta, creadoEn: c.creadoEn.toISOString(),
      })),
      totalCent: [...totales.values()].reduce((s, x) => s + x, 0),
      sinValor: bienes.filter((b) => b.valorCent === null).length,
      parteCent: cuotas.length ? cuotas.reduce((s, c) => s + parteDe(totales.get(c.herenciaId)!, c), 0) : null,
      debeConfirmar,
      confirmado: !!yo.inventarioVistoEn,
      versionCongelada: congelada._max.numero,
      pendientes: coordina ? await this.fases.pendientesDeInventario(this.prisma, proceso.id) : [],
    };
  }

  /** El bien, si está en este proceso y quien pregunta puede verlo. */
  async buscar(tx: Tx, a: Acceso, id: string) {
    const ve = await herenciasVisibles(tx, a);
    const b = await tx.bien.findFirst({ where: { id, procesoId: a.proceso.id, herencias: { some: { herenciaId: { in: [...ve] } } } }, include: COMPLETO });
    if (!b) throw new NotFoundException();
    return b;
  }

  /** Quien ya confirmó debe volver a mirar si cambia algo de lo que vio. */
  private async pedirNuevaConfirmacion(tx: Tx, herencias: string[]) {
    const afectados = await tx.cuota.findMany({ where: { herenciaId: { in: herencias } }, select: { participanteId: true } });
    const ids = afectados.map((c) => c.participanteId);
    await tx.participante.updateMany({ where: { inventarioVistoEn: { not: null }, OR: [{ id: { in: ids } }, { representaAId: { in: ids } }] }, data: { inventarioVistoEn: null } });
  }

  private async comprobarHerencias(tx: Tx, a: Acceso, bienes: { herencias: { herenciaId: string }[] }[]) {
    const ids = [...new Set(bienes.flatMap((b) => b.herencias.map((h) => h.herenciaId)))];
    if ((await tx.herencia.count({ where: { id: { in: ids }, procesoId: a.proceso.id } })) !== ids.length) throw new BadRequestException('Esa herencia no es de este proceso');
    return ids;
  }

  private datos({ herencias: _, fechaValor, valorCent, ...d }: CrearBien) {
    const conValor = valorCent != null;
    return { ...d, valorCent: valorCent ?? null, origenValor: conValor ? d.origenValor : null, fechaValor: conValor && fechaValor ? new Date(fechaValor) : null };
  }

  async crear(a: Acceso, bienes: CrearBien[]): Promise<{ id: string }> {
    return this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', 'INVENTARIO');
      const herencias = await this.comprobarHerencias(tx, a, bienes);
      let id = '';
      for (const b of bienes) {
        ({ id } = await tx.bien.create({ data: { ...this.datos(b), procesoId: a.proceso.id, herencias: { create: b.herencias } } }));
        await registrar(tx, a.proceso.id, a.yo.id, 'BIEN_CREADO', { bienId: id, herencias: b.herencias.map((h) => h.herenciaId) });
      }
      await this.pedirNuevaConfirmacion(tx, herencias);
      return { id };
    }, { timeout: 30_000 });
  }

  async cambiar(a: Acceso, id: string, { version, ...d }: CambiarBien) {
    await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', 'INVENTARIO');
      const antes = await this.buscar(tx, a, id);
      const despues = await this.comprobarHerencias(tx, a, [d]);
      const datos = this.datos(d);
      const { count } = await tx.bien.updateMany({ where: { id, version }, data: { ...datos, version: { increment: 1 } } });
      if (!count) throw cambioSimultaneo();
      await tx.bienHerencia.deleteMany({ where: { bienId: id } });
      await tx.bienHerencia.createMany({ data: d.herencias.map((h) => ({ ...h, bienId: id })) });
      const herencias = [...new Set([...antes.herencias.map((h) => h.herenciaId), ...despues])];
      const cambiaValor = Number(antes.valorCent ?? -1) !== (datos.valorCent ?? -1) || Number(antes.cargaCent) !== d.cargaCent;
      await registrar(tx, a.proceso.id, a.yo.id, cambiaValor ? 'VALOR_CAMBIADO' : 'BIEN_CAMBIADO', { bienId: id, herencias });
      await this.pedirNuevaConfirmacion(tx, herencias);
    });
  }

  async eliminar(a: Acceso, id: string) {
    const claves = await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', 'INVENTARIO');
      const b = await this.buscar(tx, a, id);
      if (await tx.comentario.count({ where: { bienId: id, tipo: { in: ['VALOR_CUESTIONADO', 'CONDICION_CUESTIONADA'] }, resueltoEn: null } }))
        throw conflicto('AVISO_ABIERTO', 'Responde antes al aviso que hay sobre este bien.');
      const herencias = b.herencias.map((h) => h.herenciaId);
      await this.pedirNuevaConfirmacion(tx, herencias);
      await tx.bien.delete({ where: { id } });
      await registrar(tx, a.proceso.id, a.yo.id, 'BIEN_ELIMINADO', { bienId: id, herencias });
      return b.adjuntos.map((x) => x.clave);
    });
    await this.borrarArchivos(claves);
  }

  /** Después de la transacción. Un archivo que quede suelto no se puede alcanzar desde la API. */
  async borrarArchivos(claves: string[]) {
    for (const c of claves) await this.almacen.borrar(c).catch(() => this.log.error('No se pudo borrar un archivo'));
  }

  async crearDeuda(a: Acceso, d: CrearDeuda) {
    return this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', 'INVENTARIO');
      await this.comprobarHerencias(tx, a, [{ herencias: [d] }]);
      const { id } = await tx.deuda.create({ data: d });
      await this.trasDeuda(tx, a, 'DEUDA_CREADA', d.herenciaId);
      return { id };
    });
  }
  async cambiarDeuda(a: Acceso, id: string, { version, ...d }: CambiarDeuda) {
    await this.prisma.$transaction(async (tx) => {
      const deuda = await this.deuda(tx, a, id);
      const { count } = await tx.deuda.updateMany({ where: { id, version }, data: { ...d, version: { increment: 1 } } });
      if (!count) throw cambioSimultaneo();
      await this.trasDeuda(tx, a, 'DEUDA_CAMBIADA', deuda.herenciaId);
    });
  }
  async eliminarDeuda(a: Acceso, id: string) {
    await this.prisma.$transaction(async (tx) => {
      const deuda = await this.deuda(tx, a, id);
      await tx.deuda.delete({ where: { id } });
      await this.trasDeuda(tx, a, 'DEUDA_ELIMINADA', deuda.herenciaId);
    });
  }
  private async deuda(tx: Tx, a: Acceso, id: string) {
    await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', 'INVENTARIO');
    const d = await tx.deuda.findFirst({ where: { id, herencia: { procesoId: a.proceso.id } } });
    if (!d) throw new NotFoundException();
    return d;
  }
  private async trasDeuda(tx: Tx, a: Acceso, accion: 'DEUDA_CREADA' | 'DEUDA_CAMBIADA' | 'DEUDA_ELIMINADA', herenciaId: string) {
    await registrar(tx, a.proceso.id, a.yo.id, accion, { herenciaId, herencias: [herenciaId] });
    await this.pedirNuevaConfirmacion(tx, [herenciaId]);
  }
}
