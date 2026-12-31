import type { DetalleProceso, Fase } from '@coherencia/comun';
import { Link } from 'react-router';
import { LINEA } from '../componentes.tsx';
import { t } from '../textos/index.ts';

/** Dónde se ve lo de cada fase. Sin destino si todavía no hay nada que ver. */
const destinoDe = (p: DetalleProceso, f: Fase): string | null => {
  switch (f) {
    case 'BORRADOR': return p.fase === 'BORRADOR' ? '/preparar/revision' : '';
    case 'INVENTARIO': return '/patrimonio';
    case 'PREFERENCIAS': return p.misPreferencias ? '/preferencias' : '/preferencias/seguimiento';
    case 'PROPUESTA': return '/propuesta';
    case 'RECLAMACIONES': return '/alegaciones';
    default: return p.hayPropuesta ? '/acuerdo' : null;
  }
};

/** El recorrido entero, en la cabecera. Lo ya alcanzado lleva a su módulo. */
export const Recorrido = ({ p }: { p: DetalleProceso }) => {
  const n = LINEA.indexOf(p.fase);
  if (n < 0) return null;
  return (
    <nav aria-label={t('fase.linea')} className="hidden min-w-0 xl:block">
      <ol className="mx-auto flex max-w-[60rem]">
        {LINEA.map((f, i) => {
          const a = i <= n && p.abierto ? destinoDe(p, f) : null;
          const hecha = i < n;
          const actual = i === n;
          const clase = `group flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-lg text-base leading-none no-underline ${actual ? 'font-bold text-white' : hecha ? 'text-[#e4dcec]' : 'text-[#b9adc6]'}`;
          const dentro = <>
            <span aria-hidden="true" className={`relative z-1 grid size-5 place-items-center rounded-full border-2 ${actual ? 'border-white bg-acento ring-4 ring-white/20' : hecha ? 'border-acento bg-acento' : 'border-[#8b7c9d] bg-verde'}`}>
              {hecha && <svg viewBox="0 0 24 24" className="size-3.5 fill-none stroke-verde" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5 10 17.5 19.5 7" /></svg>}
            </span>
            <span className="whitespace-nowrap group-hover:underline group-hover:underline-offset-4">{t(f === 'BORRADOR' ? 'fase.preparacion' : `fase.${f}`)}</span>
          </>;
          return (
            <li key={f} aria-current={actual ? 'step' : undefined} className="relative flex-1">
              {i > 0 && <span aria-hidden="true" className={`absolute top-[1.36rem] right-1/2 h-0.5 w-full -translate-y-1/2 ${i <= n ? 'bg-acento' : 'bg-[#5b4a6e]'}`} />}
              {a === null ? <span className={`${clase} pointer-events-none`}>{dentro}</span> : <Link to={`/procesos/${p.id}${a}`} className={clase}>{dentro}</Link>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
