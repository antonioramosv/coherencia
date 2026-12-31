import { type Bien, type DetalleProceso, euros, type Inventario } from '@coherencia/comun';
import type { Tono } from '@coherencia/ui';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { urlAdjunto } from '../api.ts';
import { Miniatura } from '../patrimonio/Miniatura.tsx';
import { t } from '../textos/index.ts';

const GRUPO = (c: Bien['categoria']) => (c === 'INMUEBLE' ? 0 : c === 'INVERSION' || c === 'DINERO' ? 2 : 1);
const TONO: Tono[] = ['principal', 'barro', 'dinero'];
const R = 80;
const VUELTA = 2 * Math.PI * R;
const CABEN = 7;
const foto = (p: DetalleProceso, b: Bien) => { const x = b.adjuntos.find((y) => y.tipo === 'FOTO'); return x && urlAdjunto(p.id, x.id); };
const porcentaje = (parte: number) => new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: parte < 0.01 ? 1 : 0 }).format(parte);

/**
 * Todo el patrimonio de un vistazo. Señalar un tramo o su nombre lo enseña en el centro, y pulsarlo abre su ficha.
 * El dibujo es para el ratón: con teclado o lector de pantalla, lo mismo está en la lista.
 */
export const Rueda = ({ p, inv }: { p: DetalleProceso; inv: Inventario }) => {
  const [activo, setActivo] = useState<string | null>(null);
  const ir = useNavigate();
  const bienes = inv.bienes.toSorted((a, b) => GRUPO(a.categoria) - GRUPO(b.categoria) || (b.netoCent ?? 0) - (a.netoCent ?? 0));
  const conValor = bienes.filter((b) => (b.netoCent ?? 0) > 0);
  const suma = conValor.reduce((s, b) => s + b.netoCent!, 0);
  const mayores = bienes.toSorted((a, b) => (b.netoCent ?? 0) - (a.netoCent ?? 0)).slice(0, CABEN);
  const visto = bienes.find((b) => b.id === activo);
  const ficha = (b: Bien) => `/procesos/${p.id}/bienes/${b.id}`;
  const suelta = () => setActivo(null);
  let desde = 0;
  return (
    <section className="grid items-center gap-x-10 gap-y-6 rounded-2xl border border-linea bg-white p-5 md:grid-cols-[minmax(15rem,21rem)_minmax(0,1fr)] lg:p-7">
      <div className="relative mx-auto grid aspect-square w-full max-w-84 place-items-center" onPointerLeave={suelta}>
        <svg viewBox="0 0 200 200" aria-hidden="true" className="absolute inset-0 size-full fill-none">
          {suma === 0 && <circle className="co-trazo-vacio" cx="100" cy="100" r={R} strokeWidth="20" />}
          {conValor.map((b) => {
            const inicio = desde;
            const parte = b.netoCent! / suma;
            desde += parte;
            const largo = Math.max(1.5, parte * VUELTA - (conValor.length > 1 ? 2.5 : 0));
            return (
              <circle key={b.id} cx="100" cy="100" r={R} strokeWidth={b.id === activo ? 29 : 20} strokeDasharray={`${largo} ${VUELTA - largo}`} strokeDashoffset={-inicio * VUELTA} transform="rotate(-90 100 100)"
                className={`cursor-pointer transition-[stroke-width,opacity] duration-200 [pointer-events:stroke] co-trazo-${TONO[GRUPO(b.categoria)]} ${activo && b.id !== activo ? 'opacity-35' : ''}`}
                onPointerEnter={() => setActivo(b.id)} onClick={() => ir(ficha(b))} />
            );
          })}
        </svg>
        <div className="pointer-events-none relative grid w-[58%] justify-items-center text-center leading-tight">
          {visto ? (
            <>
              <span className="mb-2 w-24"><Miniatura foto={foto(p, visto)} categoria={visto.categoria} /></span>
              <strong className="line-clamp-2 wrap-anywhere">{visto.nombre}</strong>
              <span className="text-base text-suave">{visto.netoCent === null ? t('pat.faltaValor') : `${euros(visto.netoCent)}${suma && visto.netoCent > 0 ? ` · ${porcentaje(visto.netoCent / suma)}` : ''}`}</span>
            </>
          ) : (
            <>
              <span className="text-suave">{t('proceso.paraRepartir')}</span>
              <strong className="text-[1.9rem] tracking-tight whitespace-nowrap">{euros(inv.totalCent)}</strong>
              {inv.parteCent != null && <span className="mt-2 border-t border-linea pt-2 text-suave">{t('proceso.tuParte')} <strong className="block text-[1.25rem] text-tinta">{euros(inv.parteCent)}</strong></span>}
            </>
          )}
        </div>
      </div>
      <div className="min-w-0">
        <h2>{bienes.length === 1 ? t('proceso.bienes1') : t('proceso.bienesN', { n: bienes.length })}</h2>
        <ul className="mt-2" onPointerLeave={suelta}>
          {mayores.map((b) => (
            <li key={b.id}>
              <Link to={ficha(b)} onPointerEnter={() => setActivo(b.id)} onFocus={() => setActivo(b.id)} onBlur={suelta} className={`-mx-3 flex min-h-12 items-center gap-3 rounded-lg px-3 py-1.5 no-underline ${b.id === activo ? 'bg-verde-claro' : ''}`}>
                <i className={`co-punto co-fondo-${TONO[GRUPO(b.categoria)]}`} aria-hidden="true" />
                <span className="min-w-0 flex-1 wrap-anywhere">{b.nombre}</span>
                <span className="font-semibold whitespace-nowrap">{b.netoCent === null ? '—' : euros(b.netoCent)}</span>
              </Link>
            </li>
          ))}
        </ul>
        {bienes.length > CABEN && <p className="mt-2"><Link to={`/procesos/${p.id}/patrimonio`} className="inline-flex min-h-12 items-center underline underline-offset-4">{t('proceso.verTodos', { n: bienes.length })}</Link></p>}
      </div>
    </section>
  );
};
