import type { ReactNode } from 'react';

export type Tono = 'barro' | 'pizarra' | 'salvia' | 'ciruela' | 'dinero' | 'principal' | 'medio' | 'vacio';

/** Color de cada persona, según su posición en el reparto. */
export const tonoDe = (posicion: number): Tono => (['barro', 'pizarra', 'salvia', 'ciruela'] as const)[posicion % 4];

export interface Tramo {
  id: string;
  valor: number;
  tono: Tono;
}

const RADIO = 80;
const vuelta = (r: number) => 2 * Math.PI * r;

/** Arco desde `desde` hasta `hasta`, en vueltas, con una junta de `junta` unidades al final. */
const Arco = ({ r, desde, hasta, grosor, junta, tono }: { r: number; desde: number; hasta: number; grosor: number; junta: number; tono: Tono }) => {
  const largo = Math.max(1, (hasta - desde) * vuelta(r) - junta);
  return <circle className={`co-trazo-${tono}`} cx="100" cy="100" r={r} strokeWidth={grosor} strokeDasharray={`${largo} ${vuelta(r) - largo}`} strokeDashoffset={-desde * vuelta(r)} transform="rotate(-90 100 100)" />;
};

/**
 * Anillo de la identidad: la vuelta completa es `total` y cada tramo, su proporción.
 * `exceso` es lo que pasa de una vuelta: se dibuja por fuera, en el color del dinero.
 * Es un dibujo de apoyo: los datos van siempre también en texto. Con `descripcion` se anuncia como imagen.
 */
export const Anillo = ({ tramos, total, exceso = 0, grosor = 22, descripcion, children }: { tramos: Tramo[]; total?: number; exceso?: number; grosor?: number; descripcion?: string; children?: ReactNode }) => {
  const visibles = tramos.filter((x) => x.valor > 0);
  const suma = visibles.reduce((s, x) => s + x.valor, 0);
  const base = Math.max(total ?? suma, suma, 1);
  const juntas = visibles.length > 1 || suma < base ? 3 : 0;
  let desde = 0;
  return (
    <div className="co-anillo">
      <svg viewBox="0 0 200 200" {...(descripcion ? { role: 'img', 'aria-label': descripcion } : { 'aria-hidden': true })}>
        {suma < base && <circle className="co-trazo-vacio" cx="100" cy="100" r={RADIO} strokeWidth={grosor} />}
        {visibles.map((x) => {
          const inicio = desde;
          desde += x.valor / base;
          return <Arco key={x.id} r={RADIO} desde={inicio} hasta={desde} grosor={grosor} junta={juntas} tono={x.tono} />;
        })}
        {exceso > 0 && <Arco r={96} desde={0} hasta={Math.min(1, exceso / base)} grosor={6} junta={0} tono="dinero" />}
      </svg>
      {children && <div className="co-anillo-centro">{children}</div>}
    </div>
  );
};
