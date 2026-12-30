import modulo from 'highs';

export interface Termino {
  coef: number;
  v: string;
}
export interface Fila {
  terminos: Termino[];
  op: '<=' | '>=' | '=';
  valor: number;
}
export interface Modelo {
  sentido: 'Maximize' | 'Minimize';
  objetivo: Termino[];
  filas: Fila[];
  binarias: string[];
  libres?: string[];
}
export interface Solucion {
  estado: 'optima' | 'imposible' | 'cortada';
  valores: Map<string, number>;
}
export type Resolver = (m: Modelo) => Solucion;

interface Highs {
  solve(lp: string, opciones: Record<string, unknown>): { Status: string; Columns: Record<string, { Primal?: number }> };
}
// Los tipos del paquete no reconocen su exportación por defecto con módulos ES de Node
const cargarHighs = modulo as unknown as () => Promise<Highs>;
let highs: Promise<Highs> | undefined;

const texto = (ts: Termino[]): string => {
  const utiles = ts.filter((t) => t.coef !== 0);
  // El formato LP limita la longitud de las líneas
  return utiles.map((t, n) => `${t.coef < 0 ? '-' : '+'} ${Math.abs(t.coef)} ${t.v}${n % 8 === 7 ? '\n' : ''}`).join(' ');
};

const aLP = (m: Modelo): string => {
  const objetivo = texto(m.objetivo) || `+ 0 ${m.binarias[0] ?? 'cero'}`;
  const filas = m.filas.map((f, n) => ` c${n}: ${texto(f.terminos) || '+ 0 cero'} ${f.op} ${f.valor}`);
  return [
    m.sentido, ` obj: ${objetivo}`, 'Subject To', ...filas, ' c: cero = 0',
    'Bounds', ...(m.libres ?? []).map((v) => ` ${v} free`),
    ...(m.binarias.length ? ['Binary', ...m.binarias.map((v) => ` ${v}`)] : []), 'End',
  ].join('\n');
};

/** Todos los pasos comparten el mismo tope de tiempo. */
export const crearResolver = async (limiteSegundos: number, maxNodos: number): Promise<Resolver> => {
  highs ??= cargarHighs();
  const h = await highs;
  const fin = performance.now() + limiteSegundos * 1000;
  return (m) => {
    const quedan = (fin - performance.now()) / 1000;
    if (quedan <= 0) return { estado: 'cortada', valores: new Map() };
    const r = h.solve(aLP(m), {
      output_flag: false,
      random_seed: 0,
      time_limit: quedan,
      mip_max_nodes: maxNodos,
      mip_rel_gap: 0,
      mip_abs_gap: 1e-6,
      mip_feasibility_tolerance: 1e-9,
      primal_feasibility_tolerance: 1e-9,
    });
    const estado = r.Status === 'Optimal' ? 'optima' : r.Status === 'Infeasible' ? 'imposible' : 'cortada';
    const valores = new Map<string, number>();
    for (const [v, c] of Object.entries(r.Columns))
      if (c.Primal !== undefined) valores.set(v, c.Primal);
    return { estado, valores };
  };
};
