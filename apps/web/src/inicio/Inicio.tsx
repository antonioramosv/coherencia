import { euros } from '@coherencia/comun';
import { cuentas, type Destinos, VENTA } from '@coherencia/motor/simular';
import { tonoDe } from '@coherencia/ui';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Boton, Enlace } from '../componentes.tsx';
import { PieLegal } from '../cuenta/Legal.tsx';
import { Opcion } from '../simulador/Simulador.tsx';
import { type Clave, t } from '../textos/index.ts';
import { Anillo } from './Anillo.tsx';
import { ACORDADO, APORTA_ANA, BASE, BIENES, DINERO, ELIGE, PERSONAS, PROPUESTA, TOTAL } from './ejemplo.ts';
import { Rueda } from './Rueda.tsx';

const FASES = ['inventario', 'preferencias', 'propuesta', 'alegaciones', 'acuerdo'] as const;
const NOMBRE: Record<(typeof FASES)[number], Clave> = { inventario: 'fase.INVENTARIO', preferencias: 'fase.PREFERENCIAS', propuesta: 'fase.PROPUESTA', alegaciones: 'fase.RECLAMACIONES', acuerdo: 'inicio.acuerdo' };
const SIMULADOR = FASES.length;
const lista = (xs: string[]) => new Intl.ListFormat('es').format(xs);

const Foto = ({ de, className = 'h-14 w-18' }: { de: string; className?: string }) => <img src={BIENES.find((b) => b.id === de)!.foto} alt="" loading="lazy" className={`${className} shrink-0 rounded-lg object-cover`} />;
const Punto = ({ de }: { de: string }) => <span aria-hidden="true" className={`co-punto co-fondo-${tonoDe(PERSONAS.indexOf(de))}`} />;
const Ficha = ({ titulo, children }: { titulo: ReactNode; children: ReactNode }) => (
  <div className="grid gap-4 rounded-2xl bg-papel p-5 sm:p-6"><p className="font-semibold">{titulo}</p>{children}</div>
);

const Inventario = () => (
  <ul className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
    {BIENES.map((b) => <li key={b.id} className="leading-tight"><Foto de={b.id} className="mb-2 aspect-[4/3] w-full" /><strong className="block">{b.id}</strong><span className="text-suave">{euros(b.cent)}</span></li>)}
    <li className="col-span-full flex items-center gap-2 border-t border-linea pt-4"><span aria-hidden="true" className="co-punto co-fondo-dinero" /><strong>{t('sim.dinero')}</strong><span className="text-suave">{euros(DINERO)}</span></li>
  </ul>
);
const Preferencias = () => (
  <Ficha titulo={t('inicio.preferenciasDe')}>
    <ul className="grid gap-3">
      {Object.entries(ELIGE).map(([id, nivel]) => <li key={id} className="flex items-center gap-4"><Foto de={id} /><strong className="flex-1">{id}</strong><span>{t(nivel)}</span></li>)}
    </ul>
    <p className="flex justify-between gap-4 border-t border-linea pt-4"><span>{t('inicio.maxima')}</span><strong>{euros(APORTA_ANA)}</strong></p>
  </Ficha>
);
const Propuesta = () => (
  <ul className="grid gap-3">
    {PERSONAS.map((x) => (
      <li key={x} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-papel px-5 py-4">
        <span className="flex min-w-24 items-center gap-2 font-semibold"><Punto de={x} />{x}</span>
        <span className="flex gap-2">{BIENES.filter((b) => PROPUESTA[b.id] === x).map((b) => <Foto key={b.id} de={b.id} />)}</span>
        <span className="text-suave">{lista(BIENES.filter((b) => PROPUESTA[b.id] === x).map((b, i) => (i ? b.id.toLowerCase() : b.id)))}</span>
      </li>
    ))}
  </ul>
);
const Alegaciones = () => (
  <Ficha titulo={t('inicio.intercambio')}>
    <ul className="grid gap-4 sm:grid-cols-2">
      {([['Carla', 'Piano'], ['Bruno', 'Reloj']] as const).map(([quien, que]) => (
        <li key={quien} className="flex items-center gap-4"><Foto de={que} /><span className="leading-tight"><span className="flex items-center gap-2 text-suave"><Punto de={quien} />{t('inicio.entrega', { nombre: quien })}</span><strong>{que}</strong></span></li>
      ))}
    </ul>
    <p className="border-t border-linea pt-4">{t('inicio.aceptado')}</p>
  </Ficha>
);
const Acuerdo = () => (
  <ul className="divide-y divide-linea rounded-2xl bg-papel px-5 sm:px-6">
    {PERSONAS.map((x) => (
      <li key={x} className="flex items-center gap-2 py-4"><Punto de={x} /><strong className="flex-1">{x}</strong>{t('inicio.acepta')}
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 fill-none stroke-current" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5 10 17.5 19 7" /></svg>
      </li>
    ))}
  </ul>
);
const CONTENIDO = { inventario: Inventario, preferencias: Preferencias, propuesta: Propuesta, alegaciones: Alegaciones, acuerdo: Acuerdo };

const Cuentas = ({ c }: { c: ReturnType<typeof cuentas> }) => (
  <ul aria-label={t('sim.cuentas')} className="grid grid-cols-3 gap-2">
    {c.personas.map((x) => (
      <li key={x.id} className="leading-tight sm:px-3">
        <span className="flex items-center gap-1.5 font-semibold"><Punto de={x.id} />{x.id}</span>
        <span className="text-base text-suave">{t(x.aportaCent ? 'prop.aporta' : c.pendientes ? 'sim.leFaltan' : 'prop.recibe')}</span>
        <strong className="block tracking-tight whitespace-nowrap max-sm:text-base">{euros(x.aportaCent || x.saldoCent)}</strong>
      </li>
    ))}
  </ul>
);

/** La fase que cruza la línea de lectura. Con la rueda fija arriba, en el móvil esa línea queda más abajo. */
const usePaso = () => {
  const caja = useRef<HTMLDivElement>(null);
  const [paso, setPaso] = useState(0);
  useEffect(() => {
    const mirar = new IntersectionObserver((xs) => {
      const x = xs.find((y) => y.isIntersecting);
      if (x) setPaso(Number((x.target as HTMLElement).dataset.paso));
    }, { rootMargin: '-60% 0px -40% 0px' });
    caja.current!.querySelectorAll('[data-paso]').forEach((x) => mirar.observe(x));
    return () => mirar.disconnect();
  }, []);
  return { caja, paso, setPaso };
};

const Recorrido = () => {
  const { caja, paso, setPaso } = usePaso();
  const [simulado, setSimulado] = useState<Destinos>({});
  const destinos = paso === SIMULADOR ? simulado : paso === 2 ? PROPUESTA : ACORDADO;
  const c = useMemo(() => cuentas(BASE, destinos), [destinos]);
  const aportan = c.personas.filter((x) => x.aportaCent > 0);
  const personas = paso >= 2;
  const mover = (x: Destinos) => { setPaso(SIMULADOR); setSimulado(x); };
  const [arriba, grande, abajo] =
    paso === 0 ? [t('inicio.patrimonio'), euros(TOTAL), t('inicio.resumen', { n: BIENES.length })]
    : paso === 1 ? ['', t('inicio.privado'), t('inicio.soloAna')]
    : paso === 4 ? [t('inicio.aceptan'), t('inicio.aceptanN', { n: PERSONAS.length }), '']
    : c.pendientes ? [t('sim.porRepartir'), euros(c.porRepartirCent), c.pendientes === 1 ? t('sim.queda1') : t('sim.quedan', { n: c.pendientes })]
    : aportan.length ? [t('sim.paraCuadrar'), euros(aportan.reduce((s, x) => s + x.aportaCent, 0)), t(aportan.length === 1 ? 'sim.pone' : 'sim.ponen', { nombres: lista(aportan.map((x) => x.id)) })]
    : ['', t('sim.cuadra'), t('sim.nadiePone')];
  const titulo = 'text-[1.7rem] sm:text-[2rem]';
  const bloque = 'grid content-center gap-6 py-10 lg:min-h-[78vh] lg:py-16';
  return (
    <div ref={caja} className="grid gap-x-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,29rem)] xl:gap-x-28">
      <div className="z-10 -mx-5 bg-crudo px-5 py-3 [@media(min-height:40rem)]:sticky [@media(min-height:40rem)]:top-0 lg:top-(--alto-cabecera)! lg:order-2 lg:mx-0 lg:grid lg:h-[calc(100dvh-var(--alto-cabecera))] lg:content-center lg:px-0">
        <div className="mx-auto w-full max-w-56 sm:max-w-72 lg:max-w-[min(29rem,calc(100dvh-16rem))]">
          <Rueda vista={personas ? 'personas' : paso ? 'preferencias' : 'bienes'} cuentas={c} destinos={destinos}>
            <div role="status" aria-live={paso === SIMULADOR ? 'polite' : 'off'} className="contents">
              <p className="text-suave max-lg:text-base max-sm:sr-only">{arriba}</p>
              <p className="text-[1.25rem] font-bold tracking-tight whitespace-nowrap sm:text-[1.5rem] lg:text-[2.1rem]">{grande}</p>
              <p className="text-suave max-lg:text-base max-sm:sr-only">{abajo}</p>
            </div>
          </Rueda>
        </div>
        <div className={`transition-opacity duration-500 lg:mt-4 ${personas ? '' : 'invisible opacity-0'}`}><Cuentas c={c} /></div>
      </div>
      <div className="lg:order-1">
        <ol>
          {FASES.map((f, i) => {
            const Contenido = CONTENIDO[f];
            return (
              <li key={f} data-paso={i} className={bloque}>
                <h3 className={`flex items-baseline gap-4 ${titulo}`}><span aria-hidden="true" className="text-[#9a5637]">{i + 1}</span>{t(NOMBRE[f])}</h3>
                <p>{t(`inicio.${f}Texto`)}</p>
                <Contenido />
              </li>
            );
          })}
        </ol>
        <section id="simulador" data-paso={SIMULADOR} aria-labelledby="simulador-titulo" className={`${bloque} scroll-mt-80 sm:scroll-mt-96 lg:scroll-mt-0`}>
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <h3 id="simulador-titulo" className={titulo}>{t('sim.titulo')}</h3>
            <Boton estilo="discreto" disabled={!Object.keys(simulado).length} onClick={() => mover({})}>{t('sim.vaciar')}</Boton>
          </div>
          <p>{t('inicio.simuladorTexto')}</p>
          <ul className="divide-y divide-linea border-y border-linea">
            {BIENES.map((b) => (
              <li key={b.id} className="flex items-start gap-4 py-3">
                <Foto de={b.id} className="h-20 w-20 max-sm:hidden" />
                <div className="grid flex-1 gap-2">
                  <p className="flex justify-between gap-3 leading-tight"><strong>{b.id}</strong><span>{euros(b.cent)}</span></p>
                  <div role="group" aria-label={t('sim.paraQuien', { bien: b.id })} className="flex flex-wrap gap-1.5">
                    {[...PERSONAS, VENTA].map((a, i) => {
                      const activa = simulado[b.id] === a;
                      const { [b.id]: _, ...resto } = simulado;
                      return <Opcion key={a} activa={activa} tono={a === VENTA ? 'dinero' : tonoDe(i)} onClick={() => mover(activa ? resto : { ...resto, [b.id]: a })}>{a === VENTA ? t('sim.vender') : a}</Opcion>;
                    })}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
};

const claro = 'inline-flex min-h-14 items-center justify-center rounded-lg border-2 border-white px-7 text-center font-semibold no-underline';
const ANCHO = 'mx-auto w-full max-w-[82rem] px-5 lg:px-14';

/** Lo que ve quien llega sin sesión. No necesita la API. */
export const Inicio = () => {
  useEffect(() => { document.title = t('app.nombre'); }, []);
  return (
    <main id="contenido" className="inicio flex-1">
      <div className={`${ANCHO} grid items-center gap-x-16 gap-y-12 pt-8 pb-16 text-white lg:min-h-[calc(100dvh-var(--alto-cabecera)-4rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,min(36rem,calc(100dvh-13rem)))] lg:pt-4 lg:pb-12`}>
        <div className="grid gap-7">
          <h1 className="text-[2.3rem]! min-[22rem]:text-[2.6rem]! leading-[1.05]! text-balance sm:text-[3.6rem]! xl:text-[4.4rem]!">{t('inicio.titulo')}</h1>
          <p className="max-w-[34rem] text-[1.2rem] text-white/85 lg:text-[1.3rem]">{t('inicio.lema')}</p>
          <div className="mt-2 flex flex-wrap gap-3">
            <Link to="/demo" className={`${claro} bg-white text-verde hover:bg-verde-claro`}>{t('inicio.demo')}</Link>
            <Link to="/registro" className={`${claro} text-white hover:bg-white/15`}>{t('inicio.registro')}</Link>
          </div>
        </div>
        <div className="mx-auto w-full max-w-[36rem] max-lg:px-2"><Anillo /></div>
      </div>
      <div className="rounded-t-[2rem] bg-crudo">
        <section id="funciona" aria-labelledby="funciona-titulo" className={`${ANCHO} pt-16 lg:pt-24`}>
          <h2 id="funciona-titulo" className="text-[2.1rem] sm:text-[2.8rem]">{t('inicio.funciona')}</h2>
          <p className="mt-3 text-suave">{t('inicio.ejemplo', { total: euros(TOTAL), nombres: lista(PERSONAS) })}</p>
          <Recorrido />
        </section>
        <section id="garantias" aria-labelledby="garantias-titulo" className={`${ANCHO} grid gap-x-20 gap-y-8 py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:py-28`}>
          <h2 id="garantias-titulo" className="text-[2.1rem] sm:text-[2.8rem]">{t('inicio.garantias')}</h2>
          <dl className="grid gap-x-14 gap-y-10 sm:grid-cols-2">
            {(['confidencialidad', 'trazabilidad', 'cifrado', 'testamento'] as const).map((x) => (
              <div key={x} className="border-t-2 border-verde pt-4"><dt className="text-[1.3rem] font-bold">{t(`inicio.${x}`)}</dt><dd className="mt-2 text-suave">{t(`inicio.${x}Texto`)}</dd></div>
            ))}
          </dl>
        </section>
        <section aria-labelledby="anticipado-titulo" className={`${ANCHO} pb-12`}>
          <div className="flex flex-wrap items-center justify-between gap-x-12 gap-y-6 rounded-[2rem] bg-verde-claro px-6 py-10 sm:px-12 sm:py-14">
            <div className="grid gap-2"><h2 id="anticipado-titulo" className="text-[1.8rem] sm:text-[2.2rem]">{t('inicio.anticipado')}</h2><p>{t('inicio.anticipadoTexto')}</p></div>
            <div className="flex flex-wrap gap-3 max-sm:w-full"><Enlace a="/registro">{t('inicio.registro')}</Enlace><Enlace a="/demo" estilo="secundario">{t('inicio.demo')}</Enlace></div>
          </div>
        </section>
        <PieLegal className="max-w-[82rem] lg:px-14" />
      </div>
    </main>
  );
};
