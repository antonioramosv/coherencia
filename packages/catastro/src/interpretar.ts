import { z } from 'zod';
import { ErrorCatastro } from './errores.js';
import type { Inmueble, InmuebleResumen } from './tipos.js';

const errorSede = z.object({ cod: z.string(), des: z.string() });
const lerr = z.union([z.array(errorSede), z.object({ err: z.array(errorSede) }).transform((e) => e.err)]).optional();
const pc = z.object({ pc1: z.string(), pc2: z.string() });
const rc = pc.extend({ car: z.string(), cc1: z.string(), cc2: z.string() });
const texto = z.string().optional();

const detalle = z.object({ bq: texto, es: texto, pt: texto, pu: texto });
const lourb = z.object({
  dir: z.object({ tv: texto, nv: texto, pnp: texto, plp: texto }).optional(),
  loint: detalle.optional(),
  dp: texto,
});
const lorus = z.object({
  cpp: z.object({ cpo: texto, cpa: texto }).optional(),
  npa: texto,
});
const dt = z.object({
  np: texto,
  nm: texto,
  locs: z
    .object({
      lous: z.object({ lourb: lourb.optional() }).optional(),
      lors: z.object({ lorus: lorus.optional(), lourb: lourb.optional() }).optional(),
    })
    .optional(),
});
const debi = z.object({ luso: texto, sfc: texto, cpt: texto, ant: texto }).optional();

const bico = z.object({
  bi: z.object({ idbi: z.object({ cn: texto, rc }), dt, ldt: texto, debi }),
  finca: z
    .object({
      ltp: texto,
      dff: z.object({ ss: texto }).optional(),
      infgraf: z.object({ igraf: texto }).optional(),
    })
    .optional(),
  lcons: z
    .array(
      z.object({
        lcd: z.string(),
        dt: z.object({ lourb: z.object({ loint: detalle.optional() }).optional() }).optional(),
        dfcons: z.object({ stl: texto }).optional(),
        dvcons: z.object({ dtip: texto }).optional(),
      }),
    )
    .optional(),
  lspr: z.array(z.object({ dspr: z.object({ dcc: texto, ssp: texto }).optional() })).optional(),
});
const numero = z.object({ pc, num: z.object({ pnp: texto, plp: texto }) });

const inmuebles = z.object({
  bico: bico.optional(),
  lrcdnp: z.object({ rcdnp: z.array(z.object({ rc, dt, debi })) }).optional(),
  numerero: z.object({ nump: z.array(numero) }).optional(),
  lerr,
});

const municipios = z.object({ municipiero: z.object({ muni: z.array(z.object({ nm: z.string() })) }).optional(), lerr });
const vias = z.object({
  callejero: z.object({ calle: z.array(z.object({ dir: z.object({ tv: z.string(), nv: z.string() }) })) }).optional(),
  lerr,
});
const coordenadas = z.object({
  coordenadas: z
    .object({
      coord: z.array(z.object({ pc, geo: z.object({ xcen: z.string(), ycen: z.string() }), ldt: texto })),
    })
    .optional(),
  lerr,
});
const distancias = z.object({
  coordenadas_distancias: z
    .object({
      coordd: z.array(z.object({ lpcd: z.array(z.object({ pc, ldt: texto, dis: texto })).optional() })),
    })
    .optional(),
  lerr,
});

export const esquemas = { inmuebles, municipios, vias, coordenadas, distancias };

/** Quita la envoltura ("consulta_dnprcResult") y valida lo que se va a usar. */
export function leer<T extends z.ZodType>(esquema: T, json: string): z.infer<T> {
  try {
    const raiz: unknown = JSON.parse(json);
    return esquema.parse(Object.values(raiz as object)[0]);
  } catch (causa) {
    throw new ErrorCatastro(
      'respuesta_inesperada',
      'No hemos entendido la respuesta del Catastro. Puedes añadir el inmueble a mano.',
      { cause: causa },
    );
  }
}

const NO_EXISTE: Record<string, string> = {
  '5': 'El Catastro no tiene ningún inmueble con esos datos. Si está en el País Vasco o Navarra, hay que añadirlo a mano.',
  '9': 'El Catastro no tiene esa referencia. Si el inmueble está en el País Vasco o Navarra, hay que añadirlo a mano.',
  '16': 'No hay ninguna parcela en ese punto. Si está en el País Vasco o Navarra, hay que añadirla a mano.',
  '22': 'El Catastro no encuentra ese municipio. Elígelo de la lista.',
  '33': 'El Catastro no encuentra esa calle. Prueba con otra forma de escribirla.',
  '43': 'Ese número no existe en la calle.',
};

export function codigoError(r: { lerr?: { cod: string }[] | undefined }): string | null {
  return r.lerr?.[0]?.cod ?? null;
}

export function lanzarSiError(r: { lerr?: { cod: string; des: string }[] | undefined }): void {
  const error = r.lerr?.[0];
  if (!error) return;
  const conocido = NO_EXISTE[error.cod];
  if (conocido) throw new ErrorCatastro('no_encontrado', conocido);
  throw new ErrorCatastro('respuesta_inesperada', 'El Catastro no ha podido hacer la consulta. Revisa los datos.', {
    cause: `${error.cod}: ${error.des}`,
  });
}

const entero = (t: string | undefined): number | null => (t && /^\d+$/.test(t) ? Number(t) : null);
const unir = (...partes: (string | null | undefined | false)[]): string => partes.filter(Boolean).join(' ');

function resumir(r: { rc: z.infer<typeof rc>; dt: z.infer<typeof dt>; debi?: z.infer<typeof debi> }, ldt?: string): InmuebleResumen {
  const urbana = r.dt.locs?.lous?.lourb ?? r.dt.locs?.lors?.lourb;
  const rustica = r.dt.locs?.lors?.lorus;
  const interior = urbana?.loint;
  const [bloque, escalera, planta, puerta] = [interior?.bq, interior?.es, interior?.pt, interior?.pu].map((t) => t ?? null);
  const calle = urbana?.dir;
  const compuesta = unir(
    unir(calle?.tv, calle?.nv, unir(calle?.pnp !== '0' && calle?.pnp, calle?.plp)),
    !calle && rustica?.cpp && `Polígono ${rustica.cpp.cpo} Parcela ${rustica.cpp.cpa}`,
    !calle && rustica?.npa,
    bloque && `Bl:${bloque}`,
    escalera && `Es:${escalera}`,
    planta && `Pl:${planta}`,
    puerta && `Pt:${puerta}`,
    urbana?.dp,
    r.dt.nm,
    r.dt.np && `(${r.dt.np})`,
  );
  const parcela = r.rc.pc1 + r.rc.pc2;
  return {
    referencia: parcela + r.rc.car + r.rc.cc1 + r.rc.cc2,
    referenciaParcela: parcela,
    direccion: ldt ?? compuesta,
    provincia: r.dt.np ?? '',
    municipio: r.dt.nm ?? '',
    codigoPostal: urbana?.dp ?? null,
    bloque: bloque!,
    escalera: escalera!,
    planta: planta!,
    puerta: puerta!,
    uso: r.debi?.luso ?? null,
    superficieConstruidaM2: entero(r.debi?.sfc),
    anioConstruccion: entero(r.debi?.ant),
  };
}

type Inmuebles = z.infer<typeof inmuebles>;

export function listar(r: Inmuebles): InmuebleResumen[] {
  return (r.lrcdnp?.rcdnp ?? []).map((i) => resumir(i));
}

export function detallar(r: Inmuebles, consultadoEn: string): Inmueble | null {
  if (!r.bico) return null;
  const { bi, finca, lcons, lspr } = r.bico;
  return {
    ...resumir({ rc: bi.idbi.rc, dt: bi.dt, debi: bi.debi }, bi.ldt),
    clase: bi.idbi.cn === 'UR' ? 'urbano' : bi.idbi.cn === 'RU' ? 'rustico' : 'otro',
    participacion: bi.debi?.cpt?.replace(',', '.') ?? null,
    parcela: { descripcion: finca?.ltp ?? null, superficieM2: entero(finca?.dff?.ss) },
    construcciones: (lcons ?? []).map((c) => ({
      uso: c.lcd,
      tipo: c.dvcons?.dtip ?? null,
      planta: c.dt?.lourb?.loint?.pt ?? null,
      puerta: c.dt?.lourb?.loint?.pu ?? null,
      superficieM2: entero(c.dfcons?.stl),
    })),
    cultivos: (lspr ?? []).map((c) => ({ descripcion: c.dspr?.dcc ?? '', superficieM2: entero(c.dspr?.ssp) })),
    enlaceCatastro: finca?.infgraf?.igraf ?? null,
    origen: 'Dirección General del Catastro',
    consultadoEn,
  };
}

export function numerosCercanos(r: Inmuebles): { numero: string; referenciaParcela: string }[] {
  const vistos = new Map<string, { numero: string; referenciaParcela: string }>();
  for (const n of r.numerero?.nump ?? []) {
    const cercano = { numero: unir(n.num.pnp, n.num.plp), referenciaParcela: n.pc.pc1 + n.pc.pc2 };
    vistos.set(`${cercano.numero}|${cercano.referenciaParcela}`, cercano);
  }
  return [...vistos.values()];
}
