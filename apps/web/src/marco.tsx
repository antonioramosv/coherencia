import { type DetalleProceso, type Fase, FASES_ABIERTAS } from '@coherencia/comun';
import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useMatch, useParams } from 'react-router';
import { vistasDeAcuerdo } from './acuerdo/comun.tsx';
import { meToca } from './alegaciones/comun.tsx';
import { Buscar } from './armazon/Buscar.tsx';
import { Recorrido } from './armazon/Fases.tsx';
import { Herencia } from './armazon/Herencia.tsx';
import { MenuPersona } from './armazon/MenuPersona.tsx';
import { consultas, useEnUso } from './api.ts';
import { EnSeccion } from './componentes.tsx';
import { Campana } from './campana/Campana.tsx';
import { BarraDemo } from './demo/Demo.tsx';
import { PieLegal } from './cuenta/Legal.tsx';
import { Accesos, Apartados, useEnInicio } from './inicio/cabecera.tsx';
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
  simulador: 'M12 3a9 9 0 1 1-8.5 6M12 8a4 4 0 1 1-3.8 2.8M12 3v5M20.5 9l-4.7 1.7',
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
  const enInicio = useEnInicio();
  if (yo) usarIdioma(yo.idioma);
  return (
    <div className="flex min-h-dvh flex-col bg-verde">
      <a href="#contenido" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-papel focus:p-3">{t('app.saltar')}</a>
      <BarraDemo />
      <header className="relative z-40 bg-verde text-white lg:sticky lg:top-0 lg:h-(--alto-cabecera)">
        <div className="flex h-full items-center gap-x-1 px-4 py-1.5 sm:gap-x-2 lg:grid lg:grid-cols-[17rem_minmax(0,1fr)_auto] lg:gap-x-6 lg:py-0 lg:pr-10 lg:pl-9">
          <Link to="/" className="mr-auto inline-flex min-h-12 items-center gap-2.5 text-[1.5rem] font-bold lowercase tracking-tight text-white no-underline"><img src="/simbolo-claro.svg" alt="" className="size-8" /><span className="max-[24rem]:sr-only">{t('app.nombre')}</span></Link>
          <div className="hidden min-w-0 lg:block">{dentro && <Recorrido p={dentro} />}{enInicio && <Apartados />}</div>
          {yo && <div className="flex items-center gap-x-1 sm:gap-x-2">{dentro && <Buscar p={dentro} />}<Campana /><MenuPersona yo={yo} /></div>}
          {enInicio && <Accesos />}
        </div>
      </header>
      <Outlet />
    </div>
  );
};

/** Páginas que no son de un proceso. */
export const Pagina = ({ children }: { children?: ReactNode }) => (
  <div className="flex flex-1 flex-col bg-crudo lg:rounded-t-[2rem]">
    <main id="contenido" className="mx-auto w-full max-w-6xl flex-1 px-5 pt-8 pb-12 lg:pt-14 lg:pb-20"><div className="pagina">{children ?? <Outlet />}</div></main>
    <PieLegal />
  </div>
);

/** Una pantalla de un módulo. `a` puede llevar parámetros. */
type Seccion = { a: string; texto: string; avisos?: number; falta?: boolean };
type Modulo = { icono: keyof typeof TRAZOS; texto: string; avisosSon?: string; secciones: Seccion[] };

export const rutaDe = (p: DetalleProceso, s: Seccion) => `/procesos/${p.id}${s.a && `/${s.a}`}`;

/** A qué paso de la preparación lleva cada cosa que falta. */
export const PASO_DE = { FALTAN_HEREDEROS: 'personas', CUOTAS_NO_SUMAN_UNO: 'cuotas', HEREDERO_SIN_CUOTA: 'cuotas', HEREDERO_SIN_CONTACTO: 'personas', SIN_BIENES: 'bienes', CONDICIONES_CONTRADICTORIAS: 'voluntad' } as const;
const CON_ACUERDO: readonly Fase[] = ['RECLAMACIONES', 'ACEPTACION', 'PAUSADO', 'SIN_ACUERDO', 'CERRADO'];
/** Los módulos del menú, con sus pantallas: solo lo que ya existe en la fase actual. */
export const useModulos = (p: DetalleProceso): Modulo[] => {
  const dentro = p.abierto && p.fase !== 'BORRADOR';
  const conAcuerdo = p.hayPropuesta && CON_ACUERDO.includes(p.fase);
  const alegaciones = useQuery({ ...consultas.alegaciones(p.id), enabled: dentro }).data;
  const enUso = useEnUso();
  const sinLeer = useQuery({ ...consultas.sinLeer(p.id), enabled: dentro, refetchInterval: enUso && 60_000 }).data;
  const cierre = useQuery({ ...consultas.cierre(p.id), enabled: conAcuerdo }).data;
  const inv = useQuery({ ...consultas.inventario(p.id), enabled: p.abierto }).data;
  const coordina = p.miRol === 'COORDINADOR';
  const resumen: Modulo = { icono: 'resumen', texto: t('menu.resumen'), secciones: [{ a: '', texto: t('menu.resumen') }, ...(p.abierto ? [{ a: 'actividad', texto: t('actividad.titulo') }] : [])] };
  if (!p.abierto) return [resumen];
  if (p.fase === 'BORRADOR') {
    const faltan = new Set<string>(p.pendientes.map((x) => PASO_DE[x.codigo]));
    return [resumen, ...(['herencias', 'personas', 'cuotas', 'bienes', 'voluntad', 'revision'] as const).map((x): Modulo => {
      const a = `preparar/${x}`;
      const falta = faltan.has(x);
      return {
        icono: x === 'bienes' ? 'inventario' : x, texto: t(`paso.${x}`),
        secciones: x === 'bienes'
          ? [{ a, texto: t('pat.bienes'), falta }, { a: `${a}?ver=deudas`, texto: t('deudas.titulo') }, { a: 'documentos', texto: t('docs.titulo') }]
          : [{ a, texto: t(`paso.${x}`), falta }],
      };
    })];
  }
  const reparto: Seccion[] = [
    ...(p.fase === 'PROPUESTA' || p.hayPropuesta ? [{ a: 'propuesta', texto: t('fase.PROPUESTA'), falta: p.tePreguntan }] : []),
    ...(conAcuerdo ? [{ a: 'acuerdo', texto: t('acu.titulo'), falta: p.faltaTuRespuesta }] : []),
    ...(cierre && vistasDeAcuerdo(p, cierre).map((x) => ({ a: `acuerdo?ver=${x.id}`, texto: x.texto, avisos: x.avisos })) || []),
    ...(p.fase !== 'CERRADO' ? [{ a: 'simulador', texto: t('sim.titulo') }] : []),
  ];
  return [
    resumen,
    { icono: 'inventario', texto: t('pat.titulo'), secciones: [
      { a: 'patrimonio', texto: t('pat.bienes') },
      ...(coordina ? [{ a: 'patrimonio?ver=deudas', texto: t('deudas.titulo') }] : []),
      { a: 'documentos', texto: t('docs.titulo') },
      { a: 'voluntad', texto: t('paso.voluntad') },
      ...(coordina && FASES_ABIERTAS.some((f) => f === p.fase) ? [{ a: 'patrimonio?ver=cierre', texto: t('pat.cierre'), falta: p.fase === 'INVENTARIO' && !!inv?.pendientes.length }] : []),
    ] },
    ...(p.fase !== 'INVENTARIO' ? [{ icono: 'preferencias' as const, texto: t('fase.PREFERENCIAS'), secciones: [
      ...(p.misPreferencias ? [{ a: 'preferencias', texto: t('pref.mias'), falta: p.misPreferencias === 'PENDIENTES' }] : []),
      { a: 'preferencias/seguimiento', texto: t('pref.quien') },
    ] }] : []),
    // Con una sola pantalla, el módulo se llama como ella
    ...(reparto.length ? [{ icono: reparto.length > 1 ? 'propuesta' as const : 'simulador' as const, texto: reparto.length > 1 ? t('menu.reparto') : reparto[0].texto, secciones: reparto }] : []),
    { icono: 'alegaciones', texto: t('ale.titulo'), secciones: [{ a: 'alegaciones', texto: t('ale.titulo'), avisos: alegaciones?.filter(meToca).length }] },
    { icono: 'mensajes', texto: t('men.titulo'), avisosSon: t('men.sinLeer'), secciones: [{ a: 'mensajes', texto: t('men.titulo'), avisos: sinLeer?.total }] },
  ];
};

/** Qué pantalla está abierta. La dirección más larga que encaja; una ficha pertenece a los bienes. */
const useAbierta = (p: DetalleProceso, modulos: Modulo[]) => {
  const { pathname, search } = useLocation();
  const ver = new URLSearchParams(search).get('ver');
  const resto = pathname.slice(`/procesos/${p.id}`.length).replace(/^\//, '').replace(/\/$/, '');
  const donde = resto.startsWith('bienes/') ? (p.fase === 'BORRADOR' ? 'preparar/bienes' : 'patrimonio') : resto;
  const encaja = (a: string) => {
    const [ruta, q] = a.split('?ver=');
    if (q ? q !== ver || ruta !== donde : ruta !== donde && !(ruta && donde.startsWith(`${ruta}/`))) return -1;
    return a.length;
  };
  const todas = modulos.flatMap((m) => m.secciones.map((s) => ({ m, s, n: encaja(s.a) })));
  return todas.reduce<(typeof todas)[number] | undefined>((mejor, x) => (x.n > (mejor?.n ?? -1) ? x : mejor), undefined);
};

const Avisos = ({ n, son }: { n: number; son?: string }) => <span className="min-w-7 rounded-full bg-[#9a5637] px-2 text-center text-base font-bold text-white">{n}<span className="sr-only"> {son ?? t('menu.esperan')}</span></span>;
const Falta = () => <span className="size-2.5 rounded-full bg-acento"><span className="sr-only">{t('menu.falta')}</span></span>;

const Entrada = ({ p, m, abierto }: { p: DetalleProceso; m: Modulo; abierto: boolean }) => {
  const avisos = m.secciones.reduce((s, x) => s + (x.avisos ?? 0), 0);
  return (
    <Link to={rutaDe(p, m.secciones[0])} aria-current={abierto ? 'page' : undefined} className={`flex min-h-14 items-center gap-4 px-4 py-2 no-underline max-lg:rounded-xl ${abierto ? 'solapa bg-crudo font-semibold text-verde' : 'rounded-l-2xl text-white hover:bg-white/10'}`}>
      <Icono de={m.icono} />
      <span className="flex-1">{m.texto}</span>
      <span className="flex items-center lg:mr-4">{avisos > 0 ? <Avisos n={avisos} son={m.avisosSon} /> : m.secciones.some((x) => x.falta) && <Falta />}</span>
    </Link>
  );
};

/** Forma una pieza con la cabecera. El módulo abierto se une a la página, como la solapa de una carpeta. */
const Menu = ({ p, modulos, actual }: { p: DetalleProceso; modulos: Modulo[]; actual?: Modulo }) => {
  const { pathname, search } = useLocation();
  const [abierto, setAbierto] = useState(false);
  useEffect(() => setAbierto(false), [pathname, search]);
  return (
    <div className="text-white lg:w-76 lg:shrink-0">
      <div className="lg:sticky lg:top-(--alto-cabecera) lg:max-h-[calc(100dvh-var(--alto-cabecera))] lg:overflow-y-auto lg:pb-8 lg:pl-6">
        <div className="flex items-center gap-3 px-2 pb-4 lg:block lg:pt-3 lg:pr-6 lg:pb-8 lg:pl-0">
          <div className="min-w-0 flex-1"><Herencia p={p} /></div>
          <button type="button" aria-expanded={abierto} aria-controls="menu" onClick={() => setAbierto(!abierto)} className="mr-2 min-h-12 cursor-pointer rounded-lg border-2 border-white/60 px-4 font-semibold lg:hidden">{t(abierto ? 'menu.cerrar' : 'menu.abrir')}</button>
        </div>
        <nav id="menu" aria-label={p.nombre} className={`${abierto ? '' : 'hidden'} px-2.5 pb-4 lg:block lg:p-0 lg:pb-4`}>
          <ul className="grid gap-1.5">{modulos.map((m) => <li key={m.secciones[0].a}><Entrada p={p} m={m} abierto={m === actual} /></li>)}</ul>
        </nav>
      </div>
    </div>
  );
};

/** Las pantallas de un mismo módulo. Con una sola no hay nada que elegir. */
const Secciones = ({ p, m, actual }: { p: DetalleProceso; m: Modulo; actual: Seccion }) => m.secciones.length > 1 && (
  <nav aria-label={t('menu.secciones', { modulo: m.texto })} className="secciones mb-9 border-b border-linea lg:mb-11">
    <ul className="-mb-px flex flex-wrap gap-x-8">
      {m.secciones.map((s) => (
        <li key={s.a}>
          <Link to={rutaDe(p, s)} aria-current={s === actual ? 'page' : undefined} className={`inline-flex min-h-13 items-center gap-2.5 border-b-3 no-underline ${s === actual ? 'border-verde font-semibold' : 'border-transparent text-suave hover:border-linea hover:text-verde'}`}>
            {s.texto}{!!s.avisos && <Avisos n={s.avisos} />}{s.falta && <Falta />}
          </Link>
        </li>
      ))}
    </ul>
  </nav>
);

const Dentro = ({ p }: { p: DetalleProceso }) => {
  const modulos = useModulos(p);
  const actual = useAbierta(p, modulos);
  return (
    <>
      <Menu p={p} modulos={modulos} actual={actual?.m} />
      <EnSeccion value={actual && actual.m.secciones.length > 1 ? actual.s.texto : undefined}>
      <Hoja>{actual && <Secciones p={p} m={actual.m} actual={actual.s} />}</Hoja>
      </EnSeccion>
    </>
  );
};
const Hoja = ({ children }: { children?: ReactNode }) => (
  <div className="flex min-w-0 flex-1 flex-col bg-crudo lg:rounded-tl-[2rem]">
    <main id="contenido" className="mx-auto w-full max-w-[82rem] flex-1 px-5 pt-5 pb-12 lg:px-14 lg:pt-7 lg:pb-20">{children}<div className="pagina first:lg:pt-6"><Outlet /></div></main>
    <PieLegal className="max-w-[82rem] lg:px-14" />
  </div>
);

/** Todo lo de un proceso: menú con sus módulos a la izquierda; en el móvil, plegado arriba. */
export const MarcoProceso = () => {
  const { procesoId = '' } = useParams();
  const p = useQuery(consultas.proceso(procesoId)).data;
  return <div className="flex flex-1 flex-col lg:flex-row">{p ? <Dentro p={p} /> : <Hoja />}</div>;
};

/** Dos maneras de ver lo mismo. Van en la dirección, para poder volver a ellas. */
export const Vistas = ({ etiqueta, actual, vistas }: { etiqueta: string; actual: string; vistas: { id: string; texto: string }[] }) => (
  <nav aria-label={etiqueta}>
    <ul className="inline-flex flex-wrap gap-1 rounded-xl bg-verde-claro p-1">
      {vistas.map((v) => (
        <li key={v.id}><Link to={v.id ? `?ver=${v.id}` : '?'} replace aria-current={v.id === actual ? 'page' : undefined} className={`inline-flex min-h-11 items-center rounded-lg px-5 no-underline ${v.id === actual ? 'bg-white font-semibold shadow-sm' : 'text-tinta hover:bg-white/60'}`}>{v.texto}</Link></li>
      ))}
    </ul>
  </nav>
);
