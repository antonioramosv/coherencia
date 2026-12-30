import { Cliente, type OpcionesCliente } from './cliente.js';
import { interpretarVia, mismoDetalle, normalizarTexto, resolverProvincia, viaExacta } from './direccion.js';
import { ErrorCatastro } from './errores.js';
import { limpiarJpeg } from './foto.js';
import { dibujarPlano, encuadrar, leerContorno } from './geometria.js';
import { codigoError, detallar, esquemas, lanzarSiError, leer, listar, numerosCercanos } from './interpretar.js';
import { normalizarReferencia } from './referencia.js';
import type {
  Direccion,
  Ficha,
  Inmueble,
  Localizacion,
  Municipio,
  ParcelaCercana,
  Plano,
  Punto,
  ResultadoDireccion,
  ResultadoReferencia,
  Via,
} from './tipos.js';
import type { z } from 'zod';

const SEDE = 'https://ovc.catastro.meh.es';
const CALLEJERO = `${SEDE}/OVCServWeb/OVCWcfCallejero/COVCCallejero.svc/json`;
const COORDENADAS = `${SEDE}/OVCServWeb/OVCWcfCallejero/COVCCoordenadas.svc/json`;
const FOTO = `${SEDE}/OVCServWeb/OVCWcfLibres/OVCFotoFachada.svc/RecuperarFotoFachadaGet`;
const PLANO = `${SEDE}/Cartografia/WMS/ServidorWMS.aspx`;
const PARCELAS = `${SEDE}/INSPIRE/wfsCP.aspx`;

function construirUrl(base: string, parametros: Record<string, string | number>): string {
  const consulta = Object.entries(parametros).map(([k, v]) => `${k}=${encodeURIComponent(v)}`);
  return `${base}?${consulta.join('&')}`;
}

/** Consulta de datos públicos del Catastro. Conviene una sola instancia por servidor. */
export class Catastro {
  readonly #cliente: Cliente;

  constructor(opciones?: OpcionesCliente) {
    this.#cliente = new Cliente(opciones);
  }

  async #json<T extends z.ZodType>(esquema: T, base: string, parametros: Record<string, string | number>): Promise<z.infer<T>> {
    const url = construirUrl(base, parametros);
    const texto = await this.#cliente.texto(url, 'json');
    try {
      return leer(esquema, texto);
    } catch (error) {
      this.#cliente.olvidar(url);
      throw error;
    }
  }

  #fecha(): string {
    return new Date(this.#cliente.ahora()).toISOString();
  }

  async buscarMunicipios(provincia: string, texto = ''): Promise<Municipio[]> {
    const r = await this.#json(esquemas.municipios, `${CALLEJERO}/ObtenerMunicipios`, {
      Provincia: resolverProvincia(provincia),
      Municipio: normalizarTexto(texto),
    });
    if (codigoError(r) === '7') return [];
    lanzarSiError(r);
    return (r.municipiero?.muni ?? []).map((m) => ({ nombre: m.nm }));
  }

  /** Vías que contienen el texto. Las que coinciden con el tipo escrito van primero. */
  async buscarVias(provincia: string, municipio: string, texto: string): Promise<Via[]> {
    const { tipo, nombre } = interpretarVia(texto);
    if (!nombre) throw new ErrorCatastro('direccion_incompleta', 'Escribe el nombre de la calle.');
    const r = await this.#json(esquemas.vias, `${CALLEJERO}/ObtenerCallejero`, {
      Provincia: resolverProvincia(provincia),
      Municipio: normalizarTexto(municipio),
      TipoVia: '',
      NomVia: nombre,
    });
    if (codigoError(r) === '33') return [];
    lanzarSiError(r);
    const vias = (r.callejero?.calle ?? []).map((c) => ({ tipo: c.dir.tv, nombre: c.dir.nv }));
    return [...vias.filter((v) => v.tipo === tipo), ...vias.filter((v) => v.tipo !== tipo)];
  }

  /** Con 20 caracteres devuelve el inmueble. Con 14, la lista de la parcela si hay más de uno. */
  async buscarPorReferencia(referencia: string): Promise<ResultadoReferencia> {
    const r = await this.#json(esquemas.inmuebles, `${CALLEJERO}/Consulta_DNPRC`, { RefCat: normalizarReferencia(referencia) });
    lanzarSiError(r);
    const inmueble = detallar(r, this.#fecha());
    if (inmueble) return { tipo: 'inmueble', inmueble };
    return { tipo: 'varios', inmuebles: listar(r) };
  }

  async buscarPorDireccion(d: Direccion): Promise<ResultadoDireccion> {
    const numero = String(d.numero).trim();
    if (!/^\d{1,4}$/.test(numero)) throw new ErrorCatastro('direccion_incompleta', 'Escribe el número de la calle solo con cifras.');

    let via: Via;
    if (typeof d.via === 'string') {
      const vias = await this.buscarVias(d.provincia, d.municipio, d.via);
      if (vias.length === 0) {
        throw new ErrorCatastro('no_encontrado', 'El Catastro no encuentra esa calle. Prueba con otra forma de escribirla.');
      }
      const exacta = viaExacta(vias, interpretarVia(d.via));
      if (!exacta) return { tipo: 'elegir_via', vias };
      via = exacta;
    } else {
      via = d.via;
    }

    // La planta y la puerta se filtran aquí: el Catastro exige escribirlas igual que él.
    const r = await this.#json(esquemas.inmuebles, `${CALLEJERO}/Consulta_DNPLOC`, {
      Provincia: resolverProvincia(d.provincia),
      Municipio: normalizarTexto(d.municipio),
      Sigla: via.tipo,
      Calle: via.nombre,
      Numero: numero,
      Bloque: '',
      Escalera: '',
      Planta: '',
      Puerta: '',
    });
    if (codigoError(r) === '43') return { tipo: 'numero_inexistente', cercanos: numerosCercanos(r) };
    lanzarSiError(r);
    const inmueble = detallar(r, this.#fecha());
    if (inmueble) return { tipo: 'inmueble', inmueble };

    const todos = listar(r);
    const coinciden = todos.filter(
      (i) =>
        mismoDetalle(d.bloque, i.bloque) &&
        mismoDetalle(d.escalera, i.escalera) &&
        mismoDetalle(d.planta, i.planta) &&
        mismoDetalle(d.puerta, i.puerta),
    );
    if (coinciden.length === 1) return this.buscarPorReferencia(coinciden[0]!.referencia) as Promise<{ tipo: 'inmueble'; inmueble: Inmueble }>;
    if (coinciden.length === 0) return { tipo: 'varios', inmuebles: todos, coincideDetalle: false };
    return { tipo: 'varios', inmuebles: coinciden, coincideDetalle: true };
  }

  /** Parcela en un punto del mapa. Si cae en la calle, las que haya cerca, de menor a mayor distancia. */
  async buscarPorCoordenadas({ lat, lon }: Punto): Promise<ParcelaCercana[]> {
    if (!(lat >= 27 && lat <= 44.5 && lon >= -18.5 && lon <= 5)) {
      throw new ErrorCatastro('fuera_de_cobertura', 'Ese punto queda fuera de la zona que cubre el Catastro.');
    }
    const punto = { CoorX: lon.toFixed(6), CoorY: lat.toFixed(6), SRS: 'EPSG:4326' };
    const exacta = await this.#json(esquemas.coordenadas, `${COORDENADAS}/Consulta_RCCOOR`, punto);
    const coord = exacta.coordenadas?.coord ?? [];
    if (coord.length > 0) {
      return coord.map((c) => ({ referenciaParcela: c.pc.pc1 + c.pc.pc2, direccion: c.ldt ?? '', distanciaM: 0 }));
    }
    if (codigoError(exacta) !== '16') lanzarSiError(exacta);
    const cerca = await this.#json(esquemas.distancias, `${COORDENADAS}/Consulta_RCCOOR_Distancia`, punto);
    if (codigoError(cerca) !== '16') lanzarSiError(cerca);
    return (cerca.coordenadas_distancias?.coordd ?? [])
      .flatMap((c) => c.lpcd ?? [])
      .map((p) => ({
        referenciaParcela: p.pc.pc1 + p.pc.pc2,
        direccion: p.ldt ?? '',
        distanciaM: Number((p.dis ?? '0').replace(',', '.')),
      }))
      .sort((a, b) => a.distanciaM - b.distanciaM);
  }

  /** Centro de la parcela y, si está publicado, su contorno. */
  async localizar(referencia: string): Promise<Localizacion> {
    const parcela = normalizarReferencia(referencia).slice(0, 14);
    const r = await this.#json(esquemas.coordenadas, `${COORDENADAS}/Consulta_CPMRC`, {
      Provincia: '',
      Municipio: '',
      SRS: 'EPSG:4326',
      RefCat: parcela,
    });
    lanzarSiError(r);
    const geo = r.coordenadas?.coord[0]?.geo;
    const centro = { lat: Number(geo?.ycen || NaN), lon: Number(geo?.xcen || NaN) };
    if (!Number.isFinite(centro.lat) || !Number.isFinite(centro.lon)) {
      throw new ErrorCatastro('no_encontrado', 'El Catastro no tiene la posición de este inmueble.');
    }
    const gml = await this.#cliente
      .texto(
        construirUrl(PARCELAS, {
          service: 'wfs',
          version: 2,
          request: 'getfeature',
          STOREDQUERIE_ID: 'GetParcel',
          refcat: parcela,
          srsname: 'EPSG:4326',
        }),
        'xml',
      )
      .catch(() => '');
    return { referenciaParcela: parcela, centro, contorno: leerContorno(gml) };
  }

  async obtenerPlano(localizacion: Localizacion, { ancho = 800, alto = 600 } = {}): Promise<Plano> {
    const caja = encuadrar(localizacion, ancho, alto);
    const { tipo, bytes } = await this.#cliente.pedir(
      construirUrl(PLANO, {
        SERVICE: 'WMS',
        VERSION: '1.1.1',
        REQUEST: 'GetMap',
        SRS: 'EPSG:3857',
        BBOX: caja.map((n) => n.toFixed(2)).join(','),
        WIDTH: ancho,
        HEIGHT: alto,
        LAYERS: 'Catastro',
        STYLES: '',
        FORMAT: 'image/png',
      }),
    );
    if (!tipo.includes('image/png')) throw new ErrorCatastro('respuesta_inesperada', 'El Catastro no ha podido dibujar el plano.');
    return { png: bytes, svg: dibujarPlano(bytes, localizacion.contorno, caja, ancho, alto), ancho, alto };
  }

  /** JPEG sin metadatos, o null si el Catastro no tiene foto de esa parcela. */
  async obtenerFotoFachada(referencia: string): Promise<Uint8Array | null> {
    const parcela = normalizarReferencia(referencia).slice(0, 14);
    const { bytes } = await this.#cliente.pedir(construirUrl(FOTO, { ReferenciaCatastral: parcela }));
    return limpiarJpeg(bytes);
  }

  /** Datos, posición, plano y foto. Solo falla si fallan los datos; del resto se avisa. */
  async obtenerFicha(referencia: string): Promise<Ficha> {
    const resultado = await this.buscarPorReferencia(referencia);
    const avisos: string[] = [];
    const intentar = async <T>(tarea: () => Promise<T | null>, aviso: string): Promise<T | null> => {
      const valor = await tarea().catch(() => null);
      if (valor === null) avisos.push(aviso);
      return valor;
    };
    const localizacion = await intentar(() => this.localizar(referencia), 'No hemos podido situar el inmueble en el mapa.');
    const plano = localizacion && (await intentar(() => this.obtenerPlano(localizacion), 'No hemos podido traer el plano de la parcela.'));
    const fotoFachada = await intentar(() => this.obtenerFotoFachada(referencia), 'El Catastro no nos ha dado una foto de la fachada. Puedes añadir una tuya.');
    return { resultado, localizacion, plano, fotoFachada, avisos };
  }
}
