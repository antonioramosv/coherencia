import { BadRequestException, HttpException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Catastro, ErrorCatastro, type InmuebleResumen, type ResultadoReferencia } from '@coherencia/catastro';
import type { BuscarDireccion, DatosCatastro, InmuebleCatastro, ResultadoCatastro } from '@coherencia/comun';
import { conflicto } from '../comun/errores.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService } from '../comun/prisma.service.ts';
import type { Prisma } from '../generado/client.ts';
import { registrar } from '../procesos/eventos.ts';
import { FasesService } from '../procesos/fases.service.ts';
import { BienesService } from './bienes.service.ts';

const MAX_POR_HORA = 60;
const resumen = (i: InmuebleResumen): InmuebleCatastro => ({
  referencia: i.referencia, direccion: i.direccion, planta: i.planta, puerta: i.puerta, uso: i.uso, superficieM2: i.superficieConstruidaM2, anio: i.anioConstruccion,
});
const deReferencia = (r: ResultadoReferencia): ResultadoCatastro => ({
  tipo: 'INMUEBLES', coincideDetalle: true, inmuebles: (r.tipo === 'inmueble' ? [r.inmueble] : r.inmuebles).slice(0, 300).map(resumen),
});

@Injectable()
export class CatastroService {
  /** Una sola instancia: espacia las llamadas para que el Catastro no bloquee al servidor. */
  catastro = new Catastro();
  private readonly usos = new Map<string, { n: number; hasta: number }>();

  constructor(private readonly prisma: PrismaService, private readonly fases: FasesService, private readonly bienes: BienesService) {}

  /** La cola es común a todas las personas: nadie puede acapararla. */
  private limitar(a: Acceso) {
    const id = a.yo.usuarioId!;
    const ahora = Date.now();
    const v = this.usos.get(id);
    if (!v || v.hasta < ahora) this.usos.set(id, { n: 1, hasta: ahora + 3_600_000 });
    else if (++v.n > MAX_POR_HORA) throw new HttpException('Has hecho muchas búsquedas seguidas. Prueba dentro de un rato o rellena los datos a mano.', 429);
  }

  private async pedir<T>(a: Acceso, tarea: () => Promise<T>): Promise<T> {
    this.limitar(a);
    try {
      return await tarea();
    } catch (e) {
      if (!(e instanceof ErrorCatastro)) throw e;
      const cuerpo = { codigo: e.codigo.toUpperCase(), message: e.message };
      if (e.codigo === 'no_encontrado') throw new NotFoundException({ statusCode: 404, ...cuerpo });
      if (e.codigo === 'no_disponible' || e.codigo === 'respuesta_inesperada') throw new ServiceUnavailableException({ statusCode: 503, ...cuerpo });
      throw new BadRequestException({ statusCode: 400, ...cuerpo });
    }
  }

  porReferencia(a: Acceso, referencia: string) {
    return this.pedir(a, async () => deReferencia(await this.catastro.buscarPorReferencia(referencia)));
  }

  porDireccion(a: Acceso, d: BuscarDireccion): Promise<ResultadoCatastro> {
    return this.pedir(a, async () => {
      const r = await this.catastro.buscarPorDireccion(d);
      if (r.tipo === 'elegir_via') return { tipo: 'ELEGIR_VIA', vias: r.vias.slice(0, 40) };
      if (r.tipo === 'numero_inexistente') return { tipo: 'OTRO_NUMERO', numeros: [...new Set(r.cercanos.map((c) => c.numero))] };
      if (r.tipo === 'varios') return { tipo: 'INMUEBLES', coincideDetalle: r.coincideDetalle, inmuebles: r.inmuebles.slice(0, 300).map(resumen) };
      return deReferencia(r);
    });
  }

  porPunto(a: Acceso, punto: { lat: number; lon: number }): Promise<ResultadoCatastro> {
    return this.pedir(a, async () => {
      const ps = await this.catastro.buscarPorCoordenadas(punto);
      if (ps.length === 1 && ps[0].distanciaM === 0) return deReferencia(await this.catastro.buscarPorReferencia(ps[0].referenciaParcela));
      return { tipo: 'PARCELAS', parcelas: ps.slice(0, 10).map((p) => ({ referencia: p.referenciaParcela, direccion: p.direccion, distanciaM: p.distanciaM })) };
    });
  }

  /**
   * Trae datos y posición de un bien ya guardado. Se puede repetir: sustituye lo anterior.
   * La foto y el plano originales no se piden: la licencia del Catastro no permite difundirlos.
   */
  async completar(a: Acceso, bienId: string): Promise<{ avisos: string[] }> {
    const bien = await this.bienes.buscar(this.prisma, a, bienId);
    if (!bien.refCatastral) throw conflicto('SIN_REFERENCIA', 'Añade antes la referencia catastral.');
    const referencia = bien.refCatastral;
    const { r, sitio } = await this.pedir(a, async () => ({
      r: await this.catastro.buscarPorReferencia(referencia),
      sitio: await this.catastro.localizar(referencia).catch((e) => { if (e instanceof ErrorCatastro) return null; throw e; }),
    }));
    const i = r.tipo === 'inmueble' ? r.inmueble : null;
    const primero = i ?? (r.tipo === 'varios' ? r.inmuebles[0] : undefined);
    const datos: DatosCatastro = {
      direccion: primero?.direccion ?? '', uso: i?.uso ?? null, superficieM2: i?.superficieConstruidaM2 ?? null, parcelaM2: i?.parcela.superficieM2 ?? null,
      anio: i?.anioConstruccion ?? null, contorno: sitio?.contorno ?? null, enlace: i?.enlaceCatastro ?? null, consultadoEn: i?.consultadoEn ?? new Date().toISOString(),
    };
    await this.prisma.$transaction(async (tx) => {
      await this.fases.exigir(tx, a.proceso.id, 'BORRADOR', 'INVENTARIO');
      const b = await this.bienes.buscar(tx, a, bienId);
      if (b.refCatastral !== referencia) throw conflicto('CAMBIO_SIMULTANEO', 'La referencia ha cambiado mientras tanto. Prueba otra vez.');
      const contenido = datos as unknown as Prisma.InputJsonValue;
      await tx.datoExterno.upsert({
        where: { bienId_fuente: { bienId, fuente: 'CATASTRO' } },
        create: { bienId, fuente: 'CATASTRO', contenido, consultadoEn: new Date(datos.consultadoEn) },
        update: { contenido, consultadoEn: new Date(datos.consultadoEn) },
      });
      await tx.bien.update({
        where: { id: bienId },
        data: { version: { increment: 1 }, direccion: b.direccion ?? (datos.direccion || null), ...(sitio ? { lat: sitio.centro.lat, lon: sitio.centro.lon } : {}) },
      });
      await registrar(tx, a.proceso.id, a.yo.id, 'CATASTRO_CONSULTADO', { bienId, herencias: b.herencias.map((h) => h.herenciaId) });
    });
    return { avisos: sitio ? [] : ['No hemos podido situar el inmueble en el mapa. Puedes probar más tarde.'] };
  }
}
