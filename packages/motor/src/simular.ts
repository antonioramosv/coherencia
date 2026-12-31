import { repartirImporte } from './dinero.js';
import { alcanceDe, debeClase, porId, preparar, suma } from './preparar.js';
import type { Centimos, Entrada } from './tipos.js';

/**
 * Simulador: las cuentas de un reparto a medio hacer, con las mismas reglas que el definitivo.
 * No lleva puntos ni límites, y no usa el solucionador: `cuentas` y `completar` se ejecutan en el navegador.
 */
export interface BaseSimulacion {
  /** Por persona y herencia. */
  personas: { id: string; parteCent: Centimos[] }[];
  /** Por herencia: con las ventas ya decididas y sin las deudas. */
  dineroCent: Centimos[];
  bloques: number[][];
  clases: number[][];
  unidades: UnidadSimulada[];
}
/** Un bien, o varios que van juntos. */
export interface UnidadSimulada {
  id: string;
  bienesIds: string[];
  /** Por herencia, sin cargas. */
  valorCent: Centimos[];
  /** Quiénes pueden recibirla según las condiciones. */
  candidatos: string[];
  /** Ya tiene destinatario por una condición. */
  asignada: boolean;
  noVender: boolean;
}
export const VENTA = 'VENTA';
/** Unidad → persona o VENTA. Lo que no está, queda por repartir. */
export type Destinos = Readonly<Record<string, string>>;

/** Con varias herencias, solo lo que corresponde a las visibles. */
export const baseDeSimulacion = (e: Entrada, visibles: ReadonlySet<string>): BaseSimulacion => {
  const p = preparar({ ...e, personas: e.personas.map(({ id, nombre }) => ({ id, nombre, aportacionMaxCent: 0, puntos: {} })) });
  const ks = p.herencias.flatMap((h, k) => (visibles.has(h.id) ? [k] : []));
  const herencias = ks.map((k) => p.herencias[k]);
  const is = p.personas.flatMap((x, i) => (herencias.some((h) => h.cuotas.some((c) => c.personaId === x.id)) ? [i] : []));
  const personas = is.map((i) => p.personas[i]);
  return {
    personas: is.map((i) => ({ id: p.personas[i].id, parteCent: ks.map((k) => p.parte[i][k]) })),
    dineroCent: ks.map((k) => p.dinero[k]),
    ...alcanceDe(personas, herencias, true),
    unidades: p.unidades.filter((u) => u.bienes.some((b) => b.herencias.some((h) => visibles.has(h.herenciaId)))).map((u) => ({
      id: u.bienes[0].id, bienesIds: u.bienes.map((b) => b.id), valorCent: ks.map((k) => u.valorPorHerencia[k]),
      candidatos: personas.filter((_, n) => u.permitida[is[n]]).map((x) => x.id), asignada: u.obligatoria, noVender: u.noVender,
    })),
  };
};

export interface Cuentas {
  personas: {
    id: string;
    parteCent: Centimos;
    valorBienesCent: Centimos;
    /** Lo que le falta para llegar a su parte. Negativo si la supera. */
    saldoCent: Centimos;
    /** Dinero que tendría que poner. Puede ser más que lo que supera su parte (ML-5). */
    aportaCent: Centimos;
  }[];
  /** Dinero de las herencias, con lo que se vende. */
  dineroCent: Centimos;
  porRepartirCent: Centimos;
  /** Unidades sin destino. */
  pendientes: number;
  /** Alguien recibe de más en una herencia y de menos en otra. */
  compensa: boolean;
}

const valida = (u: UnidadSimulada, d: string | undefined) => d !== undefined && (d === VENTA ? !u.asignada && !u.noVender : u.candidatos.includes(d));

/** Las que ya decide una condición van siempre a su sitio; un destino que no es posible no cuenta. */
export const destinosValidos = (b: BaseSimulacion, d: Destinos): Destinos =>
  Object.fromEntries(b.unidades.flatMap((u) => {
    const x = u.asignada ? u.candidatos[0] : d[u.id];
    return valida(u, x) ? [[u.id, x]] : [];
  }));

const valoresDe = (b: BaseSimulacion, d: Destinos) => {
  const puesto = new Map(b.personas.map((p, i) => [p.id, i]));
  const valor = b.personas.map((p) => p.parteCent.map(() => 0));
  for (const u of b.unidades) {
    const i = puesto.get(d[u.id]);
    if (i !== undefined) u.valorCent.forEach((v, k) => (valor[i][k] += v));
  }
  return valor;
};

const aportaciones = (b: BaseSimulacion, valor: Centimos[][]): Centimos[] => {
  const parte = b.personas.map((p) => p.parteCent);
  const aporta = valor.map((v, i) => Math.max(0, suma(v) - suma(parte[i])));
  for (const clase of b.clases) {
    // Igual que en el reparto: lo que no se compensa dentro de la clase hay que ponerlo
    const falta = debeClase({ bloques: b.bloques, parte }, clase, valor) - suma(clase.map((i) => aporta[i]));
    if (falta > 0) aporta[clase[0]] += falta;
  }
  return aporta;
};

export const cuentas = (b: BaseSimulacion, destinos: Destinos): Cuentas => {
  const d = destinosValidos(b, destinos);
  const valor = valoresDe(b, d);
  const aporta = aportaciones(b, valor);
  const de = (us: UnidadSimulada[]) => suma(us.map((u) => suma(u.valorCent)));
  const sueltas = b.unidades.filter((u) => !(u.id in d));
  const personas = b.personas.map((p, i) => {
    const [parteCent, valorBienesCent] = [suma(p.parteCent), suma(valor[i])];
    return { id: p.id, parteCent, valorBienesCent, saldoCent: parteCent - valorBienesCent, aportaCent: aporta[i] };
  });
  const dineroCent = suma(b.dineroCent) + de(b.unidades.filter((u) => d[u.id] === VENTA));
  const porRepartirCent = de(sueltas);
  const saldos = suma(personas.map((p) => p.saldoCent));
  if (!Number.isSafeInteger(saldos) || saldos !== dineroCent + porRepartirCent)
    throw new Error(`Los saldos suman ${saldos}, y hay ${dineroCent} en dinero y ${porRepartirCent} por repartir`);
  return {
    personas, dineroCent, porRepartirCent, pendientes: sueltas.length,
    compensa: b.personas.some((p, i) => suma(p.parteCent.map((x, k) => Math.max(0, valor[i][k] - x))) > Math.max(0, valor[i].reduce((s, v, k) => s + v - p.parteCent[k], 0))),
  };
};

/**
 * Da destino a lo que falta mirando solo el valor: primero, que haya que poner el menor dinero posible;
 * después, que cada persona reciba una proporción parecida de bienes y dinero. Es una aproximación rápida,
 * no el reparto óptimo, y no mueve lo que ya está colocado. Devuelve los pasos en orden.
 */
export const completar = (b: BaseSimulacion, destinos: Destinos): { id: string; a: string }[] => {
  const d = destinosValidos(b, destinos);
  const neto = (u: UnidadSimulada) => suma(u.valorCent);
  const libres = b.unidades.filter((u) => !(u.id in d) && u.candidatos.length).sort((x, y) => neto(y) - neto(x) || porId(x.id, y.id));
  if (!libres.length) return [];
  const orden = b.personas.map((_, i) => i).sort((x, y) => porId(b.personas[x].id, b.personas[y].id));
  const valor = valoresDe(b, d);
  const parte = b.personas.map((p) => suma(p.parteCent));
  const total = suma(parte);
  const enBienes = suma(b.unidades.filter((u) => d[u.id] !== VENTA && (u.id in d || u.candidatos.length)).map(neto));
  const meta = total > 0 && parte.every((x) => x >= 0) ? repartirImporte(enBienes, parte.map((num) => ({ num, den: total }))) : parte;
  const poner = (u: UnidadSimulada, i: number, signo: 1 | -1) => u.valorCent.forEach((v, k) => (valor[i][k] += signo * v));
  const nota = () => [suma(aportaciones(b, valor)), suma(valor.map((v, i) => Math.abs(suma(v) - meta[i])))];
  const mejor = (x: number[], y: number[]) => x[0] < y[0] || (x[0] === y[0] && x[1] < y[1]);
  const puede = libres.map((u) => orden.filter((i) => u.candidatos.includes(b.personas[i].id)));

  // De mayor a menor valor, a quien más le falta para llegar a su parte de bienes
  const de = libres.map((u, n) => {
    const i = puede[n].reduce((x, y) => (meta[y] - suma(valor[y]) > meta[x] - suma(valor[x]) ? y : x));
    poner(u, i, 1);
    return i;
  });
  // Después, mover una o cambiar dos mientras mejore
  let actual = nota();
  let intentos = 60_000;
  for (let sigue = true; sigue && intentos > 0; ) {
    sigue = false;
    const probar = (cambios: [number, number][]) => {
      intentos--;
      const antes = cambios.map(([n]) => de[n]);
      const mover = (n: number, i: number) => { poner(libres[n], de[n], -1); poner(libres[n], i, 1); de[n] = i; };
      cambios.forEach(([n, i]) => mover(n, i));
      const x = nota();
      if (mejor(x, actual)) { actual = x; sigue = true; } else cambios.forEach(([n], j) => mover(n, antes[j]));
    };
    for (let n = 0; n < libres.length; n++) {
      for (const i of puede[n]) if (i !== de[n] && intentos > 0) probar([[n, i]]);
      for (let m = n + 1; m < libres.length && intentos > 0; m++)
        if (de[n] !== de[m] && puede[n].includes(de[m]) && puede[m].includes(de[n])) probar([[n, de[m]], [m, de[n]]]);
    }
  }
  return libres.map((u, n) => ({ id: u.id, a: b.personas[de[n]].id }));
};
