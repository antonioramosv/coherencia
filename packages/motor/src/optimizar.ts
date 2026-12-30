import type { Fila, Modelo, Resolver, Termino } from './lineal.js';
import { comparar, evaluar, suma, valorEquilibrado, type Evaluacion, type Problema } from './preparar.js';

export interface Reparto {
  destino: number[];
  e: Evaluacion;
}
export type Busqueda = { tipo: 'encontrado'; reparto: Reparto; optimo: boolean } | { tipo: 'imposible' } | { tipo: 'cortada' };

const x = (i: number, n: number) => `x${i}_${n}`;
/** Holgura para comparar enteros con un solucionador de coma flotante. */
const MEDIO = 0.5;

export const optimizar = (p: Problema, resolver: Resolver): Busqueda => {
  const personas = p.personas.map((_, i) => i);
  const unidades = p.unidades.map((_, n) => n);
  const puede = p.alcanzable;
  const binarias = unidades.flatMap((n) => personas.filter((i) => puede[i][n]).map((i) => x(i, n)));
  const filas: Fila[] = unidades.map((n) => ({
    terminos: personas.filter((i) => puede[i][n]).map((i) => ({ coef: 1, v: x(i, n) })),
    op: '=',
    valor: 1,
  }));
  const libres: string[] = [];
  const terminos = (i: number, coef: (n: number) => number): Termino[] =>
    unidades.filter((n) => puede[i][n]).map((n) => ({ coef: coef(n), v: x(i, n) }));
  const valorDe = (i: number) => terminos(i, (n) => p.unidades[n].valor);
  const fijo = p.fijoValor.map(suma);
  for (const i of personas) filas.push({ terminos: valorDe(i), op: '<=', valor: p.limite[i] - fijo[i] });

  const leer = (valores: Map<string, number>): number[] | null => {
    const d = unidades.map((n) => personas.findIndex((i) => puede[i][n] && (valores.get(x(i, n)) ?? 0) > MEDIO));
    return d.includes(-1) ? null : d;
  };

  let mejor: Reparto | null = null;
  let imposible = false;
  /** Resuelve un paso. Devuelve true si quedó demostrado y comprobado con enteros. */
  const paso = (sentido: Modelo['sentido'], objetivo: Termino[], exacto: (e: Evaluacion) => number, holgura = MEDIO): boolean => {
    for (let intento = 0; intento < 20; intento++) {
      const s = resolver({ sentido, objetivo, filas, binarias, libres });
      if (s.estado === 'imposible') {
        imposible = !mejor;
        return false;
      }
      const destino = leer(s.valores);
      if (!destino) return false;
      const e = evaluar(p, destino);
      if (!e.cumple) {
        // El solucionador rozó un límite: se descarta esta combinación exacta y se repite
        filas.push({ terminos: destino.map((i, n) => ({ coef: 1, v: x(i, n) })), op: '<=', valor: destino.length - 1 });
        continue;
      }
      const nuevo = { destino, e };
      const anterior: Reparto | null = mejor;
      const mejora = !anterior || comparar(nuevo, anterior) < 0;
      if (mejora) mejor = nuevo;
      const signo = sentido === 'Maximize' ? 1 : -1;
      return s.estado === 'optima' && (mejora || signo * (exacto(e) - exacto(anterior!.e)) >= -holgura);
    }
    return false;
  };

  const terminar = (optimo: boolean): Busqueda =>
    mejor ? { tipo: 'encontrado', reparto: mejor, optimo } : { tipo: imposible ? 'imposible' : 'cortada' };

  // 1. Mínimo en cadena: maximizar la suma de las k satisfacciones más bajas, para k = 1, 2...
  const cuentan = personas.filter((i) => p.factor[i] > 0);
  const relativa = (i: number) => terminos(i, (n) => p.unidades[n].puntos[i] * p.factor[i]);
  const relativaFija = (i: number) => p.fijoPuntos[i] * p.factor[i];
  for (let k = 1; k <= cuentan.length; k++) {
    let objetivo: Termino[];
    let constante = 0;
    if (k === cuentan.length) {
      objetivo = cuentan.flatMap(relativa);
      constante = suma(cuentan.map(relativaFija));
    } else {
      const t = `t${k}`;
      libres.push(t);
      objetivo = [{ coef: k, v: t }];
      for (const i of cuentan) {
        const d = `d${k}_${i}`;
        const fila: Fila = { terminos: [...relativa(i), { coef: -1, v: t }], op: '>=', valor: -relativaFija(i) };
        if (k > 1) {
          objetivo.push({ coef: -1, v: d });
          fila.terminos.push({ coef: 1, v: d });
        }
        filas.push(fila);
      }
    }
    const exacto = (e: Evaluacion) => suma(e.aproximadas.slice(0, k));
    // El margen evita que el redondeo de los factores rompa un empate real
    const holgura = MEDIO + 2 * k * p.errorFactor;
    if (!paso('Maximize', objetivo, exacto, holgura)) return terminar(false);
    filas.push({ terminos: objetivo, op: '>=', valor: exacto(mejor!.e) - constante - holgura });
  }

  // 2. Más puntos en total
  const puntos = personas.flatMap((i) => terminos(i, (n) => p.unidades[n].puntos[i]));
  if (!paso('Maximize', puntos, (e) => e.sumaPuntos)) return terminar(false);
  filas.push({ terminos: puntos, op: '>=', valor: mejor!.e.sumaPuntos - suma(p.fijoPuntos) - MEDIO });

  // 3. Menos aportaciones
  const aporta: Termino[] = personas.map((i) => ({ coef: 1, v: `a${i}` }));
  for (const i of personas)
    filas.push({ terminos: [...valorDe(i), { coef: -1, v: `a${i}` }], op: '<=', valor: p.parteTotal[i] - fijo[i] });
  if (mejor!.e.aportaciones > 0 && !paso('Minimize', aporta, (e) => e.aportaciones)) return terminar(false);
  filas.push({ terminos: aporta, op: '<=', valor: mejor!.e.aportaciones + MEDIO });

  // 4. Equilibrio entre bienes y dinero
  const equilibrado = valorEquilibrado(p);
  if (equilibrado) {
    const desvio: Termino[] = personas.map((i) => ({ coef: 1, v: `e${i}` }));
    for (const i of personas) {
      const objetivo = equilibrado[i] - fijo[i];
      filas.push({ terminos: [...valorDe(i), { coef: -1, v: `e${i}` }], op: '<=', valor: objetivo });
      filas.push({ terminos: [...valorDe(i), { coef: 1, v: `e${i}` }], op: '>=', valor: objetivo });
    }
    if (mejor!.e.desequilibrio > 0 && !paso('Minimize', desvio, (e) => e.desequilibrio)) return terminar(false);
    filas.push({ terminos: desvio, op: '<=', valor: mejor!.e.desequilibrio + MEDIO });
  }

  // 5. Desempate por identificador, en bloques para no usar coeficientes enormes
  const base = personas.length;
  const tamano = Math.max(1, Math.floor(Math.log(1e6) / Math.log(Math.max(2, base))));
  for (let desde = 0; desde < unidades.length; desde += tamano) {
    const bloque = unidades.slice(desde, desde + tamano);
    const orden = bloque.flatMap((n, k) =>
      personas.filter((i) => puede[i][n]).map((i) => ({ coef: i * base ** (bloque.length - 1 - k), v: x(i, n) })),
    );
    const exacto = () => suma(bloque.map((n, k) => mejor!.destino[n] * base ** (bloque.length - 1 - k)));
    if (exacto() > 0 && !paso('Minimize', orden, () => 0)) return terminar(false);
    for (const n of bloque) filas.push({ terminos: [{ coef: 1, v: x(mejor!.destino[n], n) }], op: '=', valor: 1 });
  }
  return terminar(true);
};

export interface Falta {
  total: number;
  porPersona: number[];
}

/**
 * Importe mínimo que falta para que exista un reparto, sin mirar preferencias.
 * `quienes` limita quién puede aumentar su aportación; `sin` retira una unidad.
 */
export const faltaMinima = (
  p: Problema,
  resolver: Resolver,
  { quienes, sin }: { quienes?: number[]; sin?: number } = {},
): Falta | 'imposible' | 'cortada' => {
  const personas = p.personas.map((_, i) => i);
  const unidades = p.unidades.map((_, n) => n).filter((n) => n !== sin);
  const pares = unidades.flatMap((n) => personas.filter((i) => p.unidades[n].permitida[i]).map((i) => ({ i, n })));
  const aumentan = quienes ?? personas;
  const filas: Fila[] = unidades.map((n) => ({
    terminos: pares.filter((q) => q.n === n).map((q) => ({ coef: 1, v: x(q.i, q.n) })),
    op: '=',
    valor: 1,
  }));
  for (const i of personas) {
    const terminos: Termino[] = pares.filter((q) => q.i === i).map((q) => ({ coef: p.unidades[q.n].valor, v: x(i, q.n) }));
    if (aumentan.includes(i)) terminos.push({ coef: -1, v: `f${i}` });
    filas.push({ terminos, op: '<=', valor: p.limite[i] - suma(p.fijoValor[i]) });
  }
  const s = resolver({
    sentido: 'Minimize',
    objetivo: aumentan.map((i) => ({ coef: 1, v: `f${i}` })),
    filas,
    binarias: pares.map((q) => x(q.i, q.n)),
  });
  if (s.estado !== 'optima') return s.estado;
  const valor = p.fijoValor.map(suma);
  for (const { i, n } of pares) if ((s.valores.get(x(i, n)) ?? 0) > MEDIO) valor[i] += p.unidades[n].valor;
  const porPersona = valor.map((v, i) => Math.max(0, v - p.limite[i]));
  if (porPersona.some((f, i) => f > 0 && !aumentan.includes(i))) return 'cortada';
  return { total: suma(porPersona), porPersona };
};
