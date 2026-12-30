import { mcm, sumanUno } from './dinero.js';
import type { Entrada, Fraccion } from './tipos.js';

export class EntradaInvalida extends Error {
  constructor(readonly problemas: string[]) {
    super(`Entrada no válida: ${problemas.join('; ')}`);
    this.name = 'EntradaInvalida';
  }
}

/** 10.000 millones de euros. Mantiene todas las sumas dentro de los enteros exactos. */
const MAXIMO = 1e12;
/** Tope del denominador común de las copropiedades, para que los puntos sigan siendo exactos. */
const MAX_DENOMINADOR = 10_000n;

export const validar = (e: Entrada): void => {
  const mal: string[] = [];
  const exige = (ok: boolean, texto: string) => {
    if (!ok) mal.push(texto);
  };
  const importe = (n: number, donde: string) =>
    exige(Number.isSafeInteger(n) && n >= 0 && n <= MAXIMO, `${donde}: importe en céntimos enteros, de 0 a ${MAXIMO}`);
  const fraccion = (f: Fraccion, donde: string) => {
    const ok = Number.isSafeInteger(f.num) && Number.isSafeInteger(f.den) && f.num > 0 && f.den > 0;
    exige(ok, `${donde}: fracción no válida`);
    return ok;
  };
  const fracciones = (fs: Fraccion[], donde: string) => {
    if (fs.map((f) => fraccion(f, donde)).every(Boolean)) exige(sumanUno(fs), `${donde}: no suma exactamente 1`);
  };
  const unicos = (ids: string[], donde: string) => exige(new Set(ids).size === ids.length, `${donde}: hay repetidos`);

  const personas = new Set(e.personas.map((p) => p.id));
  const bienes = new Set(e.bienes.map((b) => b.id));
  const herencias = new Set(e.herencias.map((h) => h.id));
  const existe = (s: Set<string>, id: string, donde: string) => exige(s.has(id), `${donde}: «${id}» no existe`);

  exige(e.personas.length > 0, 'hace falta al menos una persona');
  exige(e.herencias.length > 0, 'hace falta al menos una herencia');
  unicos(e.personas.map((p) => p.id), 'personas');
  unicos(e.bienes.map((b) => b.id), 'bienes');
  unicos(e.herencias.map((h) => h.id), 'herencias');

  for (const h of e.herencias) {
    const d = `herencia ${h.id}`;
    importe(h.dineroCent, `${d}, dinero`);
    importe(h.deudasCent, `${d}, deudas`);
    fracciones(h.cuotas, `${d}, cuotas`);
    unicos(h.cuotas.map((c) => c.personaId), `${d}, cuotas`);
    h.cuotas.forEach((c) => existe(personas, c.personaId, `${d}, cuotas`));
  }
  for (const x of e.donaciones ?? []) {
    const d = `donación a ${x.personaId}`;
    existe(personas, x.personaId, 'donación');
    importe(x.valorHoyCent, `${d}, valor de hoy`);
    exige(typeof x.dispensa === 'boolean', `${d}: hay que indicar si hubo dispensa`);
    exige(x.donantes.length === 1 || x.donantes.length === 2, `${d}: uno o dos donantes`);
    const ids = x.donantes.filter((id) => id !== null);
    exige(ids.length > 0, `${d}: ningún donante tiene su herencia en el proceso`);
    unicos(ids, `${d}, donantes`);
    for (const id of ids) {
      existe(herencias, id, d);
      const h = e.herencias.find((y) => y.id === id);
      exige(!h || h.cuotas.some((c) => c.personaId === x.personaId), `${d}: no tiene cuota en la herencia ${id}`);
    }
  }
  for (const p of e.personas) {
    const d = `persona ${p.id}`;
    importe(p.aportacionMaxCent, `${d}, aportación máxima`);
    exige(e.herencias.some((h) => h.cuotas.some((c) => c.personaId === p.id)), `${d}: no tiene cuota en ninguna herencia`);
    const pts = Object.entries(p.puntos);
    pts.forEach(([id, n]) => {
      existe(bienes, id, `${d}, puntos`);
      exige(Number.isInteger(n) && n >= 0 && n <= 100, `${d}: los puntos de «${id}» no son un entero de 0 a 100`);
      exige(!(n > 0 && p.noQuiere?.includes(id)), `${d}: da puntos a «${id}», que no quiere`);
    });
    const total = pts.reduce((s, [, n]) => s + n, 0);
    exige(total === 0 || total === 100, `${d}: los puntos suman ${total} y deben sumar 100 o 0`);
    p.noQuiere?.forEach((id) => existe(bienes, id, `${d}, no quiere`));
    p.compartiria?.forEach((id) => {
      existe(bienes, id, `${d}, compartiría`);
      exige(!p.noQuiere?.includes(id), `${d}: compartiría «${id}», que no quiere`);
    });
  }
  for (const b of e.bienes) {
    const d = `bien ${b.id}`;
    importe(b.valorCent, `${d}, valor`);
    importe(b.cargaCent ?? 0, `${d}, carga`);
    importe(b.gravamenCent ?? 0, `${d}, gravamen`);
    fracciones(b.herencias, `${d}, herencias`);
    unicos(b.herencias.map((h) => h.herenciaId), `${d}, herencias`);
    b.herencias.forEach((h) => existe(herencias, h.herenciaId, d));
    exige((b.destino === 'copropiedad') === !!b.copropiedad, `${d}: las partes van solo con destino «copropiedad»`);
    if (b.copropiedad) {
      const c = b.copropiedad;
      exige(c.length > 1, `${d}: la copropiedad es de dos personas o más`);
      fracciones(c, `${d}, copropiedad`);
      unicos(c.map((x) => x.personaId), `${d}, copropiedad`);
      c.forEach((x) => existe(personas, x.personaId, `${d}, copropiedad`));
    }
  }
  for (const r of [...(e.obligatorias ?? []), ...(e.exclusiones ?? [])]) {
    existe(bienes, r.bienId, 'condición');
    existe(personas, r.personaId, 'condición');
  }
  for (const o of e.obligatorias ?? [])
    exige(!o.pagaCarga || o.aparte !== false, `condición sobre ${o.bienId}: «pagaCarga» solo se aplica si el bien va aparte`);
  const partes = e.bienes.flatMap((b) => b.copropiedad ?? []).filter((c) => Number.isSafeInteger(c.den) && c.den > 0);
  exige(partes.reduce((d, c) => mcm(d, BigInt(c.den)), 1n) <= MAX_DENOMINADOR, 'copropiedad: fracciones demasiado pequeñas');
  const agrupados = (e.grupos ?? []).flat();
  agrupados.forEach((id) => existe(bienes, id, 'grupo'));
  unicos(agrupados, 'grupos');

  if (mal.length) throw new EntradaInvalida([...new Set(mal)]);
};
