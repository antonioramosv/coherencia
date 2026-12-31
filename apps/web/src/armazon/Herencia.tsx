import type { DetalleProceso } from '@coherencia/comun';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { consultas } from '../api.ts';
import { Avance, LINEA } from '../componentes.tsx';
import { fecha, t } from '../textos/index.ts';
import { useDesplegable } from './desplegable.ts';

/** En qué herencia estamos, en qué fase y hasta cuándo. Con varias, permite pasar de una a otra. */
export const Herencia = ({ p }: { p: DetalleProceso }) => {
  const otras = useQuery(consultas.procesos).data?.filter((x) => x.id !== p.id) ?? [];
  const { abierto, caja, boton } = useDesplegable();
  const plazo = p.plazoFase && t('fase.hasta', { fecha: fecha(p.plazoFase).replace(/ de \d{4}$/, '') });
  // Con sitio, la fase ya está en la cabecera
  const arriba = LINEA.includes(p.fase);
  const dentro = <>
    <span className="block text-[1.15rem] leading-snug font-bold wrap-anywhere">{p.nombre}</span>
    <span className={`block text-base text-[#d6ccdf] ${arriba ? 'xl:hidden' : ''}`}>{[t(`fase.${p.fase}`), plazo].filter(Boolean).join(' · ')}</span>
    {arriba && plazo && <span className="hidden text-base text-[#d6ccdf] first-letter:uppercase xl:block">{plazo}</span>}
  </>;
  return (
    <div {...caja} className="relative min-w-0">
      {otras.length ? (
        <button {...boton} aria-controls="otras-herencias" className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left hover:bg-white/10">
          <span className="min-w-0">{dentro}</span>
          <span className="sr-only">{t('menu.otras')}</span>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 shrink-0 fill-none stroke-current" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m8 9.5 4-4 4 4M8 14.5l4 4 4-4" /></svg>
        </button>
      ) : <div className="px-3 py-2">{dentro}</div>}
      <div className="px-3"><div className="mt-1 xl:hidden"><Avance fase={p.fase} claro /></div></div>
      <div id="otras-herencias" hidden={!abierto} className="absolute top-full left-0 z-[1100] mt-1 max-h-[60dvh] w-[min(22rem,calc(100vw-2.5rem))] lg:w-full overflow-y-auto rounded-xl border border-linea bg-white py-2 text-tinta shadow-xl">
        <ul>
          {abierto && otras.map((x) => (
            <li key={x.id}><Link to={`/procesos/${x.id}`} className="block min-h-12 px-5 py-2 no-underline hover:bg-verde-claro"><span className="block font-semibold wrap-anywhere">{x.nombre}</span><span className="block text-base text-suave">{t(`fase.${x.fase}`)}</span></Link></li>
          ))}
          <li className="mt-2 border-t border-linea pt-2"><Link to="/nueva" className="flex min-h-12 items-center px-5 no-underline hover:bg-verde-claro">{t('lista.nueva')}</Link></li>
        </ul>
      </div>
    </div>
  );
};
