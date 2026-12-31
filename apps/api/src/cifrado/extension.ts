import type { Prisma } from '../generado/client.ts';
import { CIFRADOS } from './campos.ts';
import type { Cifrado } from './cifrado.ts';

type Obj = Record<string, unknown>;
export interface Modelos {
  models: Record<string, { fields: { name: string; kind: string; type: string }[] }>;
}
const esObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x) && !(x instanceof Date) && !(x instanceof Uint8Array);
const cada = (x: unknown, f: (y: unknown) => unknown) => (Array.isArray(x) ? x.map(f) : f(x));
const mapear = (o: Obj, f: (k: string, v: unknown) => unknown): Obj => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(k, v)]));

/**
 * Cifra al escribir y descifra al leer, en cualquier consulta de Prisma y a cualquier profundidad.
 * El resto del código trabaja con los datos en claro. Una consulta con SQL directo no pasa por aquí.
 */
export const traductor = (cifrado: Cifrado, { models }: Modelos) => {
  const relaciones = new Map(Object.entries(models).map(([m, { fields }]) => [m, new Map(fields.filter((f) => f.kind === 'object').map((f) => [f.name, f.type]))]));
  const modo = (m: string, k: string) => CIFRADOS[m as Prisma.ModelName]?.[k];
  const relacion = (m: string, k: string) => relaciones.get(m)!.get(k);

  const valor = (m: string, k: string, v: unknown) => {
    if (v === null || v === undefined) return v;
    if (typeof v !== 'string') throw new Error(`${m}.${k} se guarda cifrado: hay que escribirlo como texto`);
    return cifrado.cifrar(v, `${m}.${k}`, modo(m, k)!);
  };

  /** Lo que se escribe. */
  const datos = (m: string, x: unknown): unknown => cada(x, (d) => (!esObj(d) ? d : mapear(d, (k, v) => {
    const r = relacion(m, k);
    if (r) return esObj(v) ? anidado(r, v) : v;
    return modo(m, k) ? (esObj(v) && 'set' in v ? { set: valor(m, k, v.set) } : valor(m, k, v)) : v;
  })));
  const anidado = (m: string, o: Obj) => mapear(o, (op, x) => cada(x, (y) => {
    if (!esObj(y)) return y;
    if (op === 'create') return datos(m, y);
    if (op === 'createMany') return { ...y, data: datos(m, y.data) };
    if (op === 'connect' || op === 'disconnect' || op === 'set' || op === 'delete' || op === 'deleteMany') return donde(m, y);
    // update admite los datos directamente o con su filtro
    if (op === 'update' && !('data' in y)) return datos(m, y);
    return partes(m, y);
  }));

  /** Un filtro. Lo cifrado al azar solo se puede comparar con nulo; un correo, también por igualdad. */
  const donde = (m: string, x: unknown): unknown => cada(x, (w) => (!esObj(w) ? w : mapear(w, (k, v) => {
    if (k === 'AND' || k === 'OR' || k === 'NOT') return donde(m, v);
    const r = relacion(m, k);
    if (r) {
      if (!esObj(v)) return v;
      return ['some', 'every', 'none', 'is', 'isNot'].some((q) => q in v) ? mapear(v, (_, y) => donde(r, y)) : donde(r, v);
    }
    if (modo(m, k)) return comparacion(m, k, v);
    // Clave única de varios campos
    return k.includes('_') && esObj(v) ? donde(m, v) : v;
  })));
  const comparacion = (m: string, k: string, v: unknown): unknown => {
    if (v === null || v === undefined) return v;
    if (esObj(v)) return mapear(v, (op, y) => {
      if (!['equals', 'not', 'in', 'notIn'].includes(op)) throw new Error(`${m}.${k} está cifrado: no admite «${op}»`);
      return Array.isArray(y) ? y.map((z) => comparacion(m, k, z)) : comparacion(m, k, y);
    });
    if (modo(m, k) !== 'FIJO') throw new Error(`${m}.${k} está cifrado: no se puede buscar por él`);
    return valor(m, k, v);
  };
  const orden = (m: string, x: unknown): unknown => cada(x, (o) => (!esObj(o) ? o : mapear(o, (k, v) => {
    if (modo(m, k)) throw new Error(`${m}.${k} está cifrado: no se puede ordenar por él`);
    const r = relacion(m, k);
    return r ? orden(r, v) : v;
  })));

  /** Argumentos de una consulta o de una relación incluida en ella. */
  const partes = (m: string, a: Obj): Obj => mapear(a, (k, v) => {
    if (k === 'where' || k === 'cursor') return donde(m, v);
    if (k === 'data' || k === 'create' || k === 'update') return datos(m, v);
    if (k === 'orderBy') return orden(m, v);
    if ((k === 'include' || k === 'select') && esObj(v))
      return mapear(v, (c, y) => {
        if (c === '_count' && esObj(y) && esObj(y.select)) return { select: mapear(y.select, (n, z) => (esObj(z) ? partes(relacion(m, n)!, z) : z)) };
        const r = relacion(m, c);
        return r && esObj(y) ? partes(r, y) : y;
      });
    return v;
  });

  const resultado = (m: string, x: unknown): unknown => cada(x, (fila) => (!esObj(fila) ? fila : mapear(fila, (k, v) => {
    const r = relacion(m, k);
    if (r) return resultado(r, v);
    const como = modo(m, k);
    return como && typeof v === 'string' ? cifrado.descifrar(v, `${m}.${k}`, como) : v;
  })));

  return { partes, resultado };
};
