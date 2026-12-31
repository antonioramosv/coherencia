import type { Simulador } from '@coherencia/comun';
import type { Cuentas, Destinos } from '@coherencia/motor/simular';
import { tonoDe } from '@coherencia/ui';
import { type PointerEvent, type ReactNode, type Ref, useId } from 'react';
import { urlAdjunto } from '../api.ts';

export const [X, Y, R, GROSOR] = [320, 250, 170, 54];
export const VUELTA = 2 * Math.PI * R;
export const JUNTA = 6;
export const punto = (r: number, vueltas: number) => [X + r * Math.sin(2 * Math.PI * vueltas), Y - r * Math.cos(2 * Math.PI * vueltas)];
const suma = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

/** Qué trozo de la vuelta es la parte de cada persona. */
export const sectores = (personas: Cuentas['personas']) => {
  const total = Math.max(1, suma(personas.map((p) => Math.max(0, p.parteCent))));
  let desde = 0;
  return personas.map((p) => {
    const inicio = desde;
    desde += Math.max(0, p.parteCent) / total;
    return { id: p.id, desde: inicio, hasta: desde };
  });
};

/** De quién es el trozo que hay en ese punto de la pantalla. Fuera de la rueda, de nadie. */
export const personaEn = (svg: SVGSVGElement, personas: Cuentas['personas'], x: number, y: number) => {
  const m = svg.getScreenCTM();
  if (!m) return null;
  const p = new DOMPoint(x, y).matrixTransform(m.inverse());
  const [dx, dy] = [p.x - X, p.y - Y];
  if (Math.hypot(dx, dy) > R + GROSOR) return null;
  const vueltas = (Math.atan2(dx, -dy) / (2 * Math.PI) + 1) % 1;
  return sectores(personas).find((s) => vueltas >= s.desde && vueltas < s.hasta)?.id ?? null;
};

export const Arco = ({ r = R, desde, largo, grosor = GROSOR, clase, children }: { r?: number; desde: number; largo: number; grosor?: number; clase: string; children?: ReactNode }) => {
  const v = 2 * Math.PI * r;
  const l = Math.max(0, largo * v);
  return (
    <circle cx={X} cy={Y} r={r} fill="none" strokeWidth={grosor} strokeDasharray={`${l} ${v - l}`} strokeDashoffset={-desde * v} transform={`rotate(-90 ${X} ${Y})`}
      className={`transition-[stroke-dasharray,stroke-dashoffset,opacity] duration-500 ${l > 0 ? '' : 'opacity-0'} ${clase}`}>{children}</circle>
  );
};

/**
 * La herencia entera es una vuelta, y cada persona tiene un trozo del tamaño de su parte.
 * Los bienes lo van llenando. Lo que pasa de su parte va por fuera, en el color del dinero; al terminar, el dinero cierra lo que falta.
 */
export const Rueda = ({ ref, procesoId, base, bienes, cuentas: c, destinos, nombres, sobre, resaltada, alAgarrar, children }: {
  ref: Ref<SVGSVGElement>; procesoId: string; base: Simulador['base']; bienes: Map<string, Simulador['bienes'][number]>; cuentas: Cuentas; destinos: Destinos;
  nombres: Map<string, string>; sobre: string | null; resaltada: string | null; alAgarrar: (id: string, e: PointerEvent) => void; children: ReactNode;
}) => {
  const recorte = useId();
  const junta = JUNTA / VUELTA;
  const trozos = sectores(c.personas);
  const tono = (id: string) => tonoDe(c.personas.findIndex((p) => p.id === id));
  // Dónde empieza y cuánto ocupa cada bien colocado
  const puestos = new Map<string, { desde: number; largo: number }>();
  const huecos = trozos.map((s, i) => {
    const p = c.personas[i];
    const util = Math.max(0, s.hasta - s.desde - junta);
    const suyas = base.unidades.filter((u) => destinos[u.id] === p.id).map((u) => ({ id: u.id, valor: Math.max(0, suma(u.valorCent)) }));
    // Si supera su parte, todo se encoge para que se siga viendo
    const escala = util / Math.max(1, p.parteCent, suma(suyas.map((u) => u.valor)));
    let desde = s.desde + junta / 2;
    for (const u of suyas) {
      puestos.set(u.id, { desde, largo: u.valor * escala });
      desde += u.valor * escala;
    }
    return { id: p.id, desde, largo: s.desde + junta / 2 + util - desde, exceso: Math.min(util, (Math.max(0, -p.saldoCent) * util) / Math.max(1, p.parteCent)) };
  });
  return (
    <div className="relative mx-auto max-w-[33rem] max-sm:overflow-hidden xl:max-w-[clamp(20rem,calc((100dvh-32rem)*1.28),33rem)]">
      <div className="max-sm:-mx-[22%]">
        <svg ref={ref} viewBox="0 0 640 500" aria-hidden="true" className="block w-full overflow-visible select-none">
          <clipPath id={recorte}><circle r="23" /></clipPath>
          {trozos.map((s) => <Arco key={s.id} desde={s.desde + junta / 2} largo={s.hasta - s.desde - junta} clase={sobre === s.id ? 'stroke-verde-medio' : 'stroke-verde-claro'} />)}
          {huecos.map((h) => <Arco key={h.id} desde={h.desde} largo={c.pendientes ? 0 : h.largo} clase="co-trazo-dinero" />)}
          {base.unidades.map((u) => {
            const x = puestos.get(u.id) ?? { desde: 0, largo: 0 };
            // Una línea blanca entre bienes
            const fino = 1.5 / VUELTA;
            return <Arco key={u.id} desde={x.desde} largo={x.largo && Math.max(fino, x.largo - fino)} clase={`${puestos.has(u.id) ? `co-trazo-${tono(destinos[u.id])}` : ''} ${resaltada && resaltada !== u.id ? 'opacity-40' : ''}`} />;
          })}
          {huecos.map((h, i) => <Arco key={h.id} r={R + 38} grosor={9} desde={trozos[i].desde + junta / 2} largo={h.exceso} clase="co-trazo-dinero" />)}
          {base.unidades.filter((u) => (puestos.get(u.id)?.largo ?? 0) * VUELTA > 44).map((u) => {
            const { desde, largo } = puestos.get(u.id)!;
            const [x, y] = punto(R, desde + largo / 2);
            const b = bienes.get(u.bienesIds[0])!;
            return (
              <g key={u.id} style={{ transform: `translate(${x}px, ${y}px)` }} onPointerDown={(e) => { if (!u.asignada) alAgarrar(u.id, e); }}
                className={`transition-[transform,opacity] duration-500 ${resaltada && resaltada !== u.id ? 'opacity-40' : ''} ${u.asignada ? '' : 'cursor-grab touch-none'}`}>
                <title>{u.bienesIds.map((id) => bienes.get(id)!.nombre).join(', ')}</title>
                <circle r="25" className="fill-white" />
                {b.fotoId
                  ? <image href={urlAdjunto(procesoId, b.fotoId)} x="-23" y="-23" width="46" height="46" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${recorte})`} />
                  : <text textAnchor="middle" dy=".35em" className="fill-tinta text-[1.1rem] font-bold">{b.nombre.slice(0, 1)}</text>}
              </g>
            );
          })}
          {trozos.filter((s) => s.hasta > s.desde).map((s) => {
            const mitad = (s.desde + s.hasta) / 2;
            const [x, y] = punto(R + 56, mitad);
            const lado = Math.sin(2 * Math.PI * mitad);
            const nombre = nombres.get(s.id)!.split(' ')[0];
            return <text key={s.id} x={x} y={y} dy=".35em" textAnchor={Math.abs(lado) < 0.2 ? 'middle' : lado > 0 ? 'start' : 'end'} className="fill-tinta text-[1.15rem] xl:text-[1.5rem] font-bold max-sm:hidden">{nombre.length > 9 ? `${nombre.slice(0, 8)}…` : nombre}</text>;
          })}
        </svg>
      </div>
      <div className="pointer-events-none absolute inset-0 grid place-items-center"><div className="grid w-[34%] justify-items-center text-center leading-tight max-sm:w-[46%]">{children}</div></div>
    </div>
  );
};
