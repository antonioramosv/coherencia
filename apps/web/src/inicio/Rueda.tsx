import type { Cuentas, Destinos } from '@coherencia/motor/simular';
import { tonoDe } from '@coherencia/ui';
import { type ReactNode, useId } from 'react';
import { Arco, JUNTA, punto, R, sectores, VUELTA } from '../simulador/Rueda.tsx';
import { BIENES, DINERO, ELIGE, PERSONAS, TOTAL } from './ejemplo.ts';

type Tramo = { id: string; desde: number; largo: number };
const JUNTO = JUNTA / VUELTA;

/** Cada bien ocupa lo que vale. El dinero va al final, en tres tramos seguidos: los que después recibe cada persona. */
const porBienes = () => {
  let desde = 0;
  const bienes = BIENES.map((b): Tramo => {
    const largo = b.cent / TOTAL;
    desde += largo;
    return { id: b.id, desde: desde - largo, largo };
  });
  const dinero = PERSONAS.map((id, i): Tramo => ({ id, desde: desde + (i * DINERO) / TOTAL / 3, largo: DINERO / TOTAL / 3 }));
  return { bienes, dinero, exceso: PERSONAS.map((id): Tramo => ({ id, desde: 0, largo: 0 })) };
};
/** Un tercio para cada persona, con sus bienes y lo que falta en dinero. Lo que pasa de su parte va por fuera. */
const porPersonas = (c: Cuentas, destinos: Destinos) => {
  const bienes: Tramo[] = [];
  const dinero: Tramo[] = [];
  const exceso: Tramo[] = [];
  sectores(c.personas).forEach((s, i) => {
    const p = c.personas[i];
    const util = s.hasta - s.desde - JUNTO;
    const escala = util / Math.max(p.parteCent, p.valorBienesCent);
    let desde = s.desde + JUNTO / 2;
    for (const b of BIENES.filter((x) => destinos[x.id] === p.id)) {
      bienes.push({ id: b.id, desde, largo: b.cent * escala });
      desde += b.cent * escala;
    }
    dinero.push({ id: p.id, desde, largo: c.pendientes ? 0 : s.hasta - JUNTO / 2 - desde });
    exceso.push({ id: p.id, desde: s.desde + JUNTO / 2, largo: Math.min(util, (Math.max(0, -p.saldoCent) * util) / p.parteCent) });
  });
  return { bienes, dinero, exceso };
};

/** La misma rueda del simulador, que pasa de los bienes a las personas según la fase. */
export const Rueda = ({ vista, cuentas, destinos, children }: { vista: 'bienes' | 'preferencias' | 'personas'; cuentas: Cuentas; destinos: Destinos; children: ReactNode }) => {
  const recorte = useId();
  const personas = vista === 'personas';
  const { bienes, dinero, exceso } = personas ? porPersonas(cuentas, destinos) : porBienes();
  const fino = 1.5 / VUELTA;
  const apagado = (id: string) => vista === 'preferencias' && !(id in ELIGE);
  const color = (id: string) => (personas ? `co-trazo-${tonoDe(PERSONAS.indexOf(destinos[id]))}` : vista === 'preferencias' && !apagado(id) ? 'co-trazo-barro' : 'stroke-verde');
  return (
    <div className="relative mx-auto w-full">
      <svg viewBox="104 34 432 432" aria-hidden="true" className="block w-full overflow-visible">
        <clipPath id={recorte}><circle r="23" /></clipPath>
        {PERSONAS.map((id, i) => <Arco key={id} desde={i / 3 + JUNTO / 2} largo={1 / 3 - JUNTO} clase={personas ? 'stroke-verde-claro' : 'opacity-0'} />)}
        {dinero.map((x) => <Arco key={x.id} desde={x.desde} largo={x.largo && x.largo + (personas ? 0 : fino)} clase={`co-trazo-dinero ${vista === 'preferencias' ? 'opacity-20' : ''}`} />)}
        {BIENES.map((b) => {
          const x = bienes.find((y) => y.id === b.id);
          return <Arco key={b.id} desde={x?.desde ?? 0} largo={x ? Math.max(fino, x.largo - fino) : 0} clase={`${x ? color(b.id) : ''} ${apagado(b.id) ? 'opacity-20' : ''}`} />;
        })}
        {exceso.map((x) => <Arco key={x.id} r={R + 38} grosor={9} desde={x.desde} largo={x.largo} clase="co-trazo-dinero" />)}
        {bienes.filter((x) => x.largo * VUELTA > 44).map((x) => {
          const [cx, cy] = punto(R, x.desde + x.largo / 2);
          return (
            <g key={x.id} style={{ transform: `translate(${cx}px, ${cy}px)` }} className={`transition-[transform,opacity] duration-500 ${apagado(x.id) ? 'opacity-30' : ''}`}>
              <circle r="25" className="fill-white" />
              <image href={BIENES.find((b) => b.id === x.id)!.foto} x="-23" y="-23" width="46" height="46" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${recorte})`} />
            </g>
          );
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-items-center"><div className="grid w-[46%] justify-items-center text-center leading-tight">{children}</div></div>
    </div>
  );
};
