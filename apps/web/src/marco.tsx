import type { DetalleProceso, Fase } from '@coherencia/comun';
import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useMatch, useParams } from 'react-router';
import { meToca } from './alegaciones/comun.tsx';
import { Buscar } from './armazon/Buscar.tsx';
import { Recorrido } from './armazon/Fases.tsx';
import { Herencia } from './armazon/Herencia.tsx';
import { MenuPersona } from './armazon/MenuPersona.tsx';
import { consultas, useEnUso } from './api.ts';
import { Campana } from './campana/Campana.tsx';
import { PieLegal } from './cuenta/Legal.tsx';
import { t, usarIdioma } from './textos/index.ts';

const TRAZOS = {
  resumen: 'M4 11.5 12 4l8 7.5M6 10v10h12V10M10 20v-6h4v6',
  herencias: 'M5 4h11l3 3v13H5zM9 10h6M9 14h6',
  personas: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.6 2.4-6 6-6s6 2.4 6 6M16 4.5a3.5 3.5 0 0 1 0 6.5M17.5 14.3c2.2.7 3.5 2.8 3.5 5.7',
  cuotas: 'M12 3a9 9 0 1 0 9 9h-9zM15 3.5A9 9 0 0 1 20.5 9H15z',
  inventario: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  documentos: 'M3 6h6l2 2.5h10V19H3z',
  voluntad: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h3',
  preferencias: 'M12 20S4 15 4 9a4 4 0 0 1 8-1.5A4 4 0 0 1 20 9c0 6-8 11-8 11z',
  propuesta: 'M12 3v18M5 7h14M5 7l-3 7h6zM19 7l-3 7h6zM8 21h8',
  alegaciones: 'M4 5h16v11h-9l-4 4v-4H4zM8 9.5h8M8 12.5h5',
  mensajes: 'M3.5 6h17v12.5h-17zM4 7l8 6.5L20 7',
  actividad: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 7v5l3.5 2',
  acuerdo: 'M3 12.5 7 16.5 15 8M11 15.5l1.5 1L21 8',
  revision: 'M4 12.5 9.5 18 20 6.5',
};
export const Icono = ({ de }: { de: keyof typeof TRAZOS }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 shrink-0 fill-none stroke-current" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={TRAZOS[de]} /></svg>
);

/** Cabecera de toda la app. Dentro de una herencia lleva también su recorrido. */
export const Marco = () => {
  const yo = useQuery(consultas.yo).data;
  const procesoId = useMatch('/procesos/:procesoId/*')?.params.procesoId;
  const p = useQuery({ ...consultas.proceso(procesoId ?? ''), enabled: !!yo && !!procesoId }).data;
  const dentro = procesoId ? p : undefined;
  if (yo) usarIdioma(yo.idioma);
  return (
    <div className="flex min-h-dvh flex-col bg-verde">
      <a href="#contenido" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-papel focus:p-3">{t('app.saltar')}</a>
      <header className="relative z-40 bg-verde text-white lg:sticky lg:top-0 lg:h-(--alto-cabecera)">
        <div className="flex h-full items-center gap-x-1 px-4 py-1.5 sm:gap-x-2 lg:grid lg:grid-cols-[17rem_minmax(0,1fr)_auto] lg:gap-x-4 lg:py-0 lg:pr-6 lg:pl-7">
          <Link to="/" className="mr-auto inline-flex min-h-12 items-center gap-2.5 text-[1.5rem] font-bold lowercase tracking-tight text-white no-underline"><img src="/simbolo-claro.svg" alt="" className="size-8" /><span className="max-[24rem]:sr-only">{t('app.nombre')}</span></Link>
          <div className="hidden min-w-0 lg:block">{dentro && <Recorrido p={dentro} />}</div>
          {yo && <div className="flex items-center gap-x-1 sm:gap-x-2">{dentro && <Buscar p={dentro} />}<Campana /><MenuPersona yo={yo} /></div>}
        </div>
      </header>
      <Outlet />
    </div>
  );
};

/** Páginas que no son de un proceso. */
export const Pagina = () => (
  <div className="flex flex-1 flex-col bg-crudo lg:rounded-t-[1.75rem]">
    <main id="contenido" className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 lg:py-12"><Outlet /></main>
    <PieLegal />
  </div>
);

type Modulo = { a: string; icono: keyof typeof TRAZOS; texto: string; grupo?: 'bienes' | 'reparto' | 'entre'; avisos?: number; avisosSon?: string; falta?: boolean };
/** A qué paso de la preparación lleva cada cosa que falta. */
export const PASO_DE = { FALTAN_HEREDEROS: 'personas', CUOTAS_NO_SUMAN_UNO: 'cuotas', HEREDERO_SIN_CUOTA: 'cuotas', HEREDERO_SIN_CONTACTO: 'personas', SIN_BIENES: 'bienes', CONDICIONES_CONTRADICTORIAS: 'voluntad' } as const;

const CON_ACUERDO: readonly Fase[] = ['RECLAMACIONES', 'ACEPTACION', 'PAUSADO', 'SIN_ACUERDO', 'CERRADO'];
export const useModulos = (p: DetalleProceso): Modulo[] => {
  const alegaciones = useQuery({ ...consultas.alegaciones(p.id), enabled: p.abierto && p.fase !== 'BORRADOR' }).data;
  const enUso = useEnUso();
  const sinLeer = useQuery({ ...consultas.sinLeer(p.id), enabled: p.abierto && p.fase !== 'BORRADOR', refetchInterval: enUso && 60_000 }).data;
  const resumen: Modulo = { a: '', icono: 'resumen', texto: t('menu.resumen') };
  if (!p.abierto) return [resumen];
  if (p.fase === 'BORRADOR') {
    const faltan = new Set<string>(p.pendientes.map((x) => PASO_DE[x.codigo]));
    return [resumen, ...(['herencias', 'personas', 'cuotas', 'bienes', 'voluntad', 'revision'] as const).map((x) => ({
      a: `preparar/${x}`, icono: x === 'bienes' ? 'inventario' as const : x, texto: t(`paso.${x}`), falta: faltan.has(x),
    })), { a: 'documentos', icono: 'documentos', texto: t('docs.titulo') }, { a: 'actividad', icono: 'actividad', texto: t('actividad.titulo') }];
  }
  const conPreferencias = !['INVENTARIO'].includes(p.fase);
  return [
    resumen,
    { a: 'patrimonio', grupo: 'bienes', icono: 'inventario', texto: t('paso.bienes') },
    { a: 'documentos', grupo: 'bienes', icono: 'documentos', texto: t('docs.titulo') },
    { a: 'voluntad', grupo: 'bienes', icono: 'voluntad', texto: t('paso.voluntad') },
    ...(conPreferencias ? [{ grupo: 'reparto' as const, a: p.misPreferencias ? 'preferencias' : 'preferencias/seguimiento', icono: 'preferencias' as const, texto: t('fase.PREFERENCIAS'), falta: p.misPreferencias === 'PENDIENTES' }] : []),
    ...(conPreferencias && p.misPreferencias ? [{ grupo: 'reparto' as const, a: 'preferencias/seguimiento', icono: 'personas' as const, texto: t('pref.quien') }] : []),
    ...(p.fase === 'PROPUESTA' || p.hayPropuesta ? [{ grupo: 'reparto' as const, a: 'propuesta', icono: 'propuesta' as const, texto: t('fase.PROPUESTA'), falta: p.tePreguntan }] : []),
    ...(p.hayPropuesta && CON_ACUERDO.includes(p.fase) ? [{ grupo: 'reparto' as const, a: 'acuerdo', icono: 'acuerdo' as const, texto: t('acu.titulo'), falta: p.faltaTuRespuesta }] : []),
    { grupo: 'entre', a: 'alegaciones', icono: 'alegaciones', texto: t('ale.titulo'), avisos: alegaciones?.filter(meToca).length },
    { grupo: 'entre', a: 'mensajes', icono: 'mensajes', texto: t('men.titulo'), avisos: sinLeer?.total, avisosSon: t('men.sinLeer') },
    { grupo: 'entre', a: 'actividad', icono: 'actividad', texto: t('actividad.titulo') },
  ];
};

const Entrada = ({ p, m }: { p: DetalleProceso; m: Modulo }) => {
  const { pathname } = useLocation();
  return (
    <NavLink end={m.a === '' || m.a === 'preferencias'} to={`/procesos/${p.id}${m.a && `/${m.a}`}`} className={({ isActive }) => `flex min-h-12 items-center gap-3 px-3 py-1.5 no-underline max-lg:rounded-lg ${isActive || (m.a === 'patrimonio' && pathname.includes('/bienes/')) ? 'solapa bg-crudo font-semibold text-verde' : 'rounded-l-xl text-white hover:bg-white/10'}`}>
      <Icono de={m.icono} />
      {m.texto}
      {!!m.avisos && <span className="mr-2 ml-auto min-w-7 rounded-full bg-[#9a5637] px-2 text-center text-base font-bold text-white">{m.avisos}<span className="sr-only"> {m.avisosSon ?? t('menu.esperan')}</span></span>}
      {m.falta && <span className="mr-4 ml-auto size-2.5 rounded-full bg-acento"><span className="sr-only">{t('menu.falta')}</span></span>}
    </NavLink>
  );
};

/** Forma una pieza con la cabecera. El módulo abierto se une a la página, como la solapa de una carpeta. */
const Menu = ({ p }: { p: DetalleProceso }) => {
  const { pathname } = useLocation();
  const [abierto, setAbierto] = useState(false);
  useEffect(() => setAbierto(false), [pathname]);
  const modulos = useModulos(p);
  const grupos = [undefined, 'bienes', 'reparto', 'entre'] as const;
  return (
    <div className="text-white lg:w-72 lg:shrink-0">
      <div className="lg:sticky lg:top-(--alto-cabecera) lg:max-h-[calc(100dvh-var(--alto-cabecera))] lg:overflow-y-auto lg:pb-6 lg:pl-4">
        <div className="flex items-center gap-3 px-2 pb-3 lg:block lg:pt-1 lg:pr-4 lg:pl-0">
          <div className="min-w-0 flex-1"><Herencia p={p} /></div>
          <button type="button" aria-expanded={abierto} aria-controls="menu" onClick={() => setAbierto(!abierto)} className="mr-2 min-h-12 cursor-pointer rounded-lg border-2 border-white/60 px-4 font-semibold lg:hidden">{t(abierto ? 'menu.cerrar' : 'menu.abrir')}</button>
        </div>
        <nav id="menu" aria-label={p.nombre} className={`${abierto ? '' : 'hidden'} px-2.5 pb-4 lg:block lg:p-0`}>
          {grupos.map((g) => {
            const suyos = modulos.filter((m) => m.grupo === g);
            return suyos.length > 0 && (
              <div key={g ?? ''} role={g && 'group'} aria-labelledby={g && `menu-${g}`}>
                {g && <p id={`menu-${g}`} className="px-3 pt-3 pb-1 text-base text-[#c3b7cf]">{t(`menu.${g}`)}</p>}
                <ul className="grid gap-0.5">{suyos.map((m) => <li key={m.a}><Entrada p={p} m={m} /></li>)}</ul>
              </div>
            );
          })}
        </nav>
      </div>
    </div>
  );
};

/** Todo lo de un proceso: menú con sus módulos a la izquierda; en el móvil, plegado arriba. */
export const MarcoProceso = () => {
  const { procesoId = '' } = useParams();
  const p = useQuery(consultas.proceso(procesoId)).data;
  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      {p && <Menu p={p} />}
      <div className="flex min-w-0 flex-1 flex-col bg-crudo lg:rounded-tl-[1.75rem]">
        <main id="contenido" className="w-full max-w-[86rem] flex-1 has-[[data-ancho]]:max-w-none px-5 py-7 lg:px-10 lg:py-8"><Outlet /></main>
        <PieLegal />
      </div>
    </div>
  );
};

/** Vistas de un mismo módulo. Van en la dirección, para poder volver a ellas. */
export const Pestanas = ({ etiqueta, actual, vistas }: { etiqueta: string; actual: string; vistas: { id: string; texto: ReactNode }[] }) => (
  <nav aria-label={etiqueta} className="border-b border-linea">
    <ul className="-mb-px flex flex-wrap gap-x-7">
      {vistas.map((v) => (
        <li key={v.id}>
          <Link to={v.id ? `?ver=${v.id}` : '?'} replace aria-current={v.id === actual ? 'page' : undefined} className={`inline-flex min-h-12 items-center gap-2 border-b-4 no-underline ${v.id === actual ? 'border-verde font-semibold' : 'border-transparent text-suave hover:border-linea'}`}>{v.texto}</Link>
        </li>
      ))}
    </ul>
  </nav>
);
