import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  type Bien as BienSalida, type CambiarBien, type CambiarDeuda, type CrearBien, type CrearDeuda, type DatosCatastro, type Inventario, parteDe, sumarFracciones,
} from '@coherencia/comun';
import { calcularPartes } from '@coherencia/motor';
import { cent, netoDe, texto } from '../cifrado/valores.ts';
import { cambioSimultaneo, conflicto } from '../comun/errores.ts';
import { comprobarTope } from '../comun/topes.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService, type Tx } from '../comun/prisma.service.ts';
import type { Adjunto as AdjuntoGuardado, Prisma } from '../generado/client.ts';
import { registrar } from '../procesos/eventos.ts';
import { FasesService } from '../procesos/fases.service.ts';
import { aEntrada, fotografiar } from '../procesos/foto.ts';
import { Almacen } from './almacen.ts';
import { herenciasVisibles } from './visibilidad.ts';

const COMPLETO = {
  herencias: { orderBy: { creadoEn: 'asc' } },
  adjuntos: { orderBy: { creadoEn: 'asc' } },
  datosExternos: true,
} satisfies Prisma.BienInclude;
type BienCompleto = Prisma.BienGetPayload<{ include: typeof COMPLETO }>;

const dia = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;

const adjunto = (x: AdjuntoGuardado) => ({ id: x.id, tipo: x.tipo, nombre: x.nombre, mime: x.mime, bytes: x.bytes, paraTodos: x.paraTodos, creadoEn: x.creadoEn.toISOString() });
const salida = (b: BienCompleto, ve: Set<string>, coordina: boolean): BienSalida => {
  const herencias = b.herencias.filter((h) => ve.has(h.herenciaId)).map(({ herenciaId, num, den }) => ({ herenciaId, num, den }));
  // Lo reservado a coordinación no se enseña ni se insinúa
  const adjuntos = b.adjuntos.filter((x) => coordina || x.paraTodos);
  const conPapeles = b.categoria === 'INMUEBLE' || b.categoria === 'VEHICULO' || b.categoria === 'DINERO' || b.categoria === 'INVERSION';
  const catastro = b.datosExternos.find((d) => d.fuente === 'CATASTRO');
  return {
    id: b.id, categoria: b.categoria, nombre: b.nombre, descripcion: b.descripcion, origenValor: b.origenValor, refCatastral: b.refCatastral,
    direccion: b.direccion, lat: cent(b.lat), lon: cent(b.lon), version: b.version,
    destino: b.destino === 'COPROPIEDAD' ? 'REPARTIR' : b.destino,
    valorCent: cent(b.valorCent),
    cargaCent: Number(b.cargaCent),
    gravamenCent: Number(b.gravamenCent),
    fechaValor: dia(b.fechaValor),
    herencias,
    netoCent: b.valorCent === null ? null : parteDe(netoDe(b), sumarFracciones(herencias)),
    adjuntos: adjuntos.map(adjunto),
    catastro: catastro ? (JSON.parse(catastro.contenido) as DatosCatastro) : null,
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
        where: { procesoId: proceso.id, bien: { herencias: { some: { herenciaId: vistas } } } },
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
    for (const b of bienes) if (b.valorCent !== null) for (const h of b.herencias) if (ve.has(h.herenciaId)) sumar(h.herenciaId, parteDe(netoDe(b), h));
    for (const d of deudas) sumar(d.herenciaId, -Number(d.importeCent));
    const debeConfirmar = proceso.fase === 'INVENTARIO' && yo.rol !== 'OBSERVADOR' && !coordina;
    return {
      fase: proceso.fase,
      bienes: lista,
      deudas: deudas.map((d) => ({ ...d, importeCent: Number(d.importeCent) })),
      documentos: documentos.map((x) => ({ ...adjunto(x), herenciaId: x.herenciaId! })),
      comentarios: comentarios.map((c) => ({
        id: c.id, bienId: c.bienId, tipo: c.tipo, texto: c.texto, autor: c.autor.nombre, esMio: c.autorId === yo.id, creadoEn: c.creadoEn.toISOString(),
      })),
      totalCent: [...totales.values()].reduce((s, x) => s + x, 0),
      sinValor: bienes.filter((b) => b.valorCent === null).length,
      parteCent: cuotas.length ? await this.parte(proceso.id, cuotas) : null,
      debeConfirmar,
      confirmado: !!yo.inventarioVistoEn,
      versionCongelada: congelada._max.numero,
      pendientes: coordina ? await this.fases.pendientesDeInventario(this.prisma, proceso.id) : [],
    };
  }

  /** La misma cuenta que hará el reparto: sin legados aparte y con las donaciones descontadas. */
  private async parte(procesoId: string, cuotas: { participanteId: string }[]) {
    return Math.max(0, calcularPartes(aEntrada(await fotografiar(this.prisma, procesoId)))[cuotas[0].participanteId] ?? 0);
  }

  /** El bien, si está en este proceso y quien pregunta puede verlo. */
  async buscar(tx: Tx, a: Acceso, id: string) {
    const ve = await herenciasVisibles(tx, a);
    const b = await tx.bien.findFirst({ where: { id, procesoId: a.proceso.id, herencias: { some: { herenciaId: { in: [...ve] } } } }, include: COMPLETO });
    if (!b) throw new NotFoundException();
    return b;
  }

  private async comprobarHerencias(tx: Tx, a: Acceso, bienes: { herencias: { herenciaId: string }[] }[]) {
    const ids = [...new Set(bienes.flatMap((b) => b.herencias.map((h) => h.herenciaId)))];
    if ((await tx.herencia.count({ where: { id: { in: ids }, procesoId: a.proceso.id } })) !== ids.length) throw new BadRequestException('Esa herencia no es de este proceso');
    return ids;
  }

  private datos({ herencias: _, fechaValor, valorCent, ...d }: CrearBien) {
    const conValor = valorCent != null;
    return {
      ...d, valorCent: texto(valorCent), cargaCent: String(d.cargaCent), gravamenCent: String(d.gravamenCent), lat: texto(d.lat), lon: texto(d.lon),
      origenValor: conValor ? d.origenValor : null, fechaValor: conValor && fechaValor ? new Date(fechaValor) : null,
    };
  }

  async crear(a: Acceso, bienes: CrearBien[]): Promise<{ id: string }> {
    return this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', 'INVENTARIO');
      await comprobarTope('bienes', tx.bien.count({ where: { procesoId: a.proceso.id } }), bienes.length);
      const herencias = await this.comprobarHerencias(tx, a, bienes);
      let id = '';
      for (const b of bienes) {
        ({ id } = await tx.bien.create({ data: { ...this.datos(b), procesoId: a.proceso.id, herencias: { create: b.herencias } } }));
        await registrar(tx, a.proceso.id, a.yo.id, 'BIEN_CREADO', { bienId: id, herencias: b.herencias.map((h) => h.herenciaId) });
      }
      await this.fases.pedirNuevaConfirmacion(tx, herencias);
      return { id };
    }, { timeout: 30_000 });
  }

  async cambiar(a: Acceso, id: string, { version, ...d }: CambiarBien) {
    await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', 'INVENTARIO');
      const antes = await this.buscar(tx, a, id);
      const despues = await this.comprobarHerencias(tx, a, [d]);
      const datos = this.datos(d);
      const atado = await tx.condicion.count({ where: { bienes: { some: { bienId: id } }, ...(d.categoria === 'DINERO' ? {} : { herenciaId: { notIn: despues } }) } });
      if (atado) throw conflicto('TIENE_CONDICION', 'Una condición habla de este bien en esa herencia. Cámbiala antes.');
      const { count } = await tx.bien.updateMany({ where: { id, version }, data: { ...datos, version: { increment: 1 } } });
      if (!count) throw cambioSimultaneo();
      await tx.bienHerencia.deleteMany({ where: { bienId: id } });
      await tx.bienHerencia.createMany({ data: d.herencias.map((h) => ({ ...h, bienId: id })) });
      const herencias = [...new Set([...antes.herencias.map((h) => h.herenciaId), ...despues])];
      const cambiaValor = antes.valorCent !== datos.valorCent || antes.cargaCent !== datos.cargaCent || antes.gravamenCent !== datos.gravamenCent;
      await registrar(tx, a.proceso.id, a.yo.id, cambiaValor ? 'VALOR_CAMBIADO' : 'BIEN_CAMBIADO', { bienId: id, herencias });
      await this.fases.pedirNuevaConfirmacion(tx, herencias);
    });
  }

  async eliminar(a: Acceso, id: string) {
    const claves = await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', 'INVENTARIO');
      const b = await this.buscar(tx, a, id);
      if (await tx.alegacion.count({ where: { bienId: id, estado: { in: ['ABIERTA', 'EN_ACUERDO'] } } }))
        throw conflicto('ALEGACION_PENDIENTE', 'Hay una alegación pendiente sobre este bien. Resuélvela antes de eliminarlo.');
      if (await tx.condicionBien.count({ where: { bienId: id } })) throw conflicto('TIENE_CONDICION', 'Una condición habla de este bien. Elimínala o cámbiala antes.');
      const herencias = b.herencias.map((h) => h.herenciaId);
      await this.fases.pedirNuevaConfirmacion(tx, herencias);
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
      await comprobarTope('deudas', tx.deuda.count({ where: { herencia: { procesoId: a.proceso.id } } }));
      await this.comprobarHerencias(tx, a, [{ herencias: [d] }]);
      const { id } = await tx.deuda.create({ data: { ...d, importeCent: String(d.importeCent) } });
      await this.trasDeuda(tx, a, 'DEUDA_CREADA', d.herenciaId);
      return { id };
    });
  }
  async cambiarDeuda(a: Acceso, id: string, { version, ...d }: CambiarDeuda) {
    await this.prisma.$transaction(async (tx) => {
      const deuda = await this.deuda(tx, a, id);
      const { count } = await tx.deuda.updateMany({ where: { id, version }, data: { ...d, importeCent: String(d.importeCent), version: { increment: 1 } } });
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
    await this.fases.pedirNuevaConfirmacion(tx, [herenciaId]);
  }
}
