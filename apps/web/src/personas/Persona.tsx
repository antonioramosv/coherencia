import type { DetalleProceso } from '@coherencia/comun';
import type { ReactNode } from 'react';

type Participante = DetalleProceso['participantes'][number];
/** Los mismos cuatro tonos y el mismo orden que los anillos del reparto. */
const FONDOS = ['bg-[#f1ddd3] text-[#6b3820]', 'bg-[#d9e4ee] text-[#2c4a65]', 'bg-[#dde7d6] text-[#38512a]', 'bg-[#ecdbe8] text-[#5f3556]'];
const SIN_PARTE = 'bg-[#e6e0ee] text-verde';
const iniciales = (nombre: string) => {
  const xs = nombre.trim().split(/\s+/);
  return ((xs[0]?.[0] ?? '') + (xs.length > 1 ? (xs.at(-1)![0] ?? '') : '')).toUpperCase();
};
/** La foto de una persona o, si no tiene, sus iniciales. Acompaña siempre a su nombre, así que no se anuncia. */
export const Retrato = ({ nombre, url, fondo = SIN_PARTE, className = 'size-11 text-[1.05rem]' }: { fondo?: string; nombre: string; url?: string | null; className?: string }) =>
  url
    ? <img src={url} alt="" className={`shrink-0 rounded-full bg-linea object-cover ${className}`} />
    : <span aria-hidden="true" className={`inline-grid shrink-0 place-items-center rounded-full font-bold ${fondo} ${className}`}>{iniciales(nombre)}</span>;

export const urlFoto = (procesoId: string, x?: Pick<Participante, 'id' | 'foto'>) => x?.foto && `/api/procesos/${procesoId}/participantes/${x.id}/foto?v=${x.foto}`;

/** Busca por identificador o, donde la API solo da el nombre, por él: no se repiten dentro de una herencia. */
export const RetratoDe = ({ p, id, nombre, className }: { p: DetalleProceso; id?: string; nombre?: string | null; className?: string }) => {
  const x = p.participantes.find((y) => (id ? y.id === id : y.nombre === nombre));
  const i = p.participantes.filter((y) => y.hereda).findIndex((y) => y === x);
  return <Retrato fondo={i < 0 ? undefined : FONDOS[i % FONDOS.length]} nombre={x?.nombre ?? nombre ?? ''} url={urlFoto(p.id, x)} className={className} />;
};

export const Persona = ({ p, id, nombre, children }: { p: DetalleProceso; id?: string; nombre: string; children?: ReactNode }) => (
  <span className="flex min-w-0 items-center gap-3">
    <RetratoDe p={p} id={id} nombre={nombre} />
    <span className="min-w-0 wrap-anywhere"><strong>{nombre}</strong>{children}</span>
  </span>
);
