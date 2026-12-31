import { type DetalleProceso, euros, type Simulador as Datos } from '@coherencia/comun';
import { completar, type Cuentas, cuentas, type Destinos, destinosValidos, VENTA } from '@coherencia/motor/simular';
import { type Tono, tonoDe } from '@coherencia/ui';
import { useQuery } from '@tanstack/react-query';
import { type PointerEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { consultas, urlAdjunto } from '../api.ts';
import { Boton, Cargando, Encabezado, Fallo, nombreDe, Nota } from '../componentes.tsx';
import { Miniatura } from '../patrimonio/Miniatura.tsx';
import { ConProceso } from '../paginas/proceso.tsx';
import { t } from '../textos/index.ts';
import { useArrastre } from './arrastrar.ts';
import { personaEn, Rueda } from './Rueda.tsx';
import { RetratoDe } from '../personas/Persona.tsx';

type P = { p: DetalleProceso };
type Unidad = Datos['base']['unidades'][number];
type Estado = { destinos: Destinos; antes: Destinos[] };
const lista = (xs: string[]) => new Intl.ListFormat('es').format(xs);

/** Solo en memoria: sobrevive al cambiar de pantalla, y se borra al recargar o al salir. */
const guardadas = new Map<string, Estado>();

export const Opcion = ({ activa, tono, children, ...resto }: { activa: boolean; tono: Tono; children: string; disabled?: boolean; onClick: () => void }) => (
  <button type="button" aria-pressed={activa} {...resto}
    className={`inline-flex min-h-10 cursor-pointer scroll-mt-80 items-center gap-1.5 rounded-lg border-2 px-2 text-base disabled:cursor-not-allowed disabled:text-suave disabled:line-through ${activa ? 'border-verde bg-verde-claro font-semibold' : 'border-linea bg-white enabled:hover:border-verde'}`}>
    <span aria-hidden="true" className={`co-punto co-fondo-${tono}`} />{children}
  </button>
);

const Fila = ({ p, u, bienes, personas, destino, dar, resaltar, alAgarrar }: P & {
  u: Unidad; bienes: Datos['bienes']; personas: Cuentas['personas']; destino?: string; dar: (id: string, a: string | null) => void; resaltar: (id: string | null) => void; alAgarrar: (id: string, e: PointerEvent) => void;
}) => {
  const nombre = lista(bienes.map((b) => b.nombre));
  const valor = u.valorCent.reduce((s, x) => s + x, 0);
  const elegir = (a: string) => dar(u.id, destino === a ? null : a);
  return (
    <li onPointerEnter={() => resaltar(u.id)} onPointerLeave={() => resaltar(null)} className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-start gap-x-3 gap-y-2 py-3">
      <span onPointerDown={(e) => { if (!u.asignada && e.pointerType !== 'touch') alAgarrar(u.id, e); }} className={u.asignada ? '' : 'pointer-fine:cursor-grab'}>
        <Miniatura foto={bienes[0].fotoId ? urlAdjunto(p.id, bienes[0].fotoId) : undefined} categoria={bienes[0].categoria} />
      </span>
      <div className="grid gap-2">
        <p className="flex flex-wrap justify-between gap-x-3 leading-tight"><strong className="wrap-anywhere">{nombre}</strong><span>{bienes.some((b) => b.sinValor) ? t('sim.sinValor') : euros(valor)}</span></p>
        {u.asignada ? <p className="text-base text-suave">{t('sim.fijo', { nombre: nombreDe(p, u.candidatos[0]) })}</p> : (
          <div role="group" aria-label={t('sim.paraQuien', { bien: nombre })} className="flex flex-wrap gap-1.5">
            {personas.map((x, i) => <Opcion key={x.id} activa={destino === x.id} tono={tonoDe(i)} disabled={!u.candidatos.includes(x.id)} onClick={() => elegir(x.id)}>{nombreDe(p, x.id)}</Opcion>)}
            {!u.noVender && <Opcion activa={destino === VENTA} tono="dinero" onClick={() => elegir(VENTA)}>{t('sim.vender')}</Opcion>}
          </div>
        )}
      </div>
    </li>
  );
};

const Marcador = ({ titulo, que, cent, detalle, tono, id, encima, retrato }: { retrato?: ReactNode; titulo: string; que?: string; cent: number; detalle?: string; tono: Tono; id: string; encima: boolean }) => (
  <li data-destino={id} className={`rounded-xl border-2 bg-papel px-2.5 py-2 ${id === VENTA ? 'col-span-full flex flex-wrap items-baseline gap-x-3' : 'grid content-start'} ${encima ? 'border-verde' : 'border-transparent'}`}>
    <p className="flex items-center gap-1.5 font-semibold"><span aria-hidden="true" className={`co-punto co-fondo-${tono}`} />{retrato}<span className="wrap-anywhere">{titulo}</span></p>
    <p className="flex flex-wrap items-baseline gap-x-1.5 leading-tight">{que && <span className="text-base">{que}</span>}<strong className="text-[1.3rem] tracking-tight whitespace-nowrap">{euros(cent)}</strong></p>
    {detalle && <p className="text-base text-suave">{detalle}</p>}
  </li>
);

const Centro = ({ p, c }: P & { c: Cuentas }) => {
  const ponen = c.personas.filter((x) => x.aportaCent > 0);
  const [arriba, grande, abajo] = c.pendientes
    ? [t('sim.porRepartir'), euros(c.porRepartirCent), c.pendientes === 1 ? t('sim.queda1') : t('sim.quedan', { n: c.pendientes })]
    : ponen.length
      ? [t('sim.paraCuadrar'), euros(ponen.reduce((s, x) => s + x.aportaCent, 0)), t(ponen.length === 1 ? 'sim.pone' : 'sim.ponen', { nombres: lista(ponen.map((x) => nombreDe(p, x.id))) })]
      : ['', t('sim.cuadra'), t('sim.nadiePone')];
  return (
    <div role="status" className="contents">
      <p className="text-base text-suave">{arriba}</p>
      <p className="text-[1.35rem] font-bold tracking-tight whitespace-nowrap sm:text-[1.8rem]">{grande}</p>
      <p className="text-base text-suave wrap-anywhere">{abajo}</p>
    </div>
  );
};

const Tablero = ({ p, d }: P & { d: Datos }) => {
  const [{ destinos: elegidos, antes }, setEstado] = useState<Estado>(() => guardadas.get(p.id) ?? { destinos: {}, antes: [] });
  const [cola, setCola] = useState<{ id: string; a: string }[]>([]);
  const [resaltada, resaltar] = useState<string | null>(null);
  const rueda = useRef<SVGSVGElement>(null);
  useEffect(() => void guardadas.set(p.id, { destinos: elegidos, antes }), [p.id, elegidos, antes]);

  // Las personas, en el orden de toda la app
  const base = useMemo(() => ({ ...d.base, ...enOrden(d.base, p.participantes.map((x) => x.id)) }), [d.base, p.participantes]);
  const bienes = useMemo(() => new Map(d.bienes.map((b) => [b.id, b])), [d.bienes]);
  const destinos = useMemo(() => destinosValidos(base, elegidos), [base, elegidos]);
  const c = useMemo(() => cuentas(base, destinos), [base, destinos]);
  const cambiar = (f: (x: Destinos) => Destinos) => setEstado((s) => ({ destinos: f(s.destinos), antes: [...s.antes.slice(-49), s.destinos] }));
  const empezar = (x: Destinos) => { setCola([]); cambiar(() => x); };
  const dar = (id: string, a: string | null) => { setCola([]); cambiar(({ [id]: _, ...resto }) => (a ? { ...resto, [id]: a } : resto)); };

  // Uno a uno, para que se vea cómo se va llenando. Se deshace de una vez
  useEffect(() => {
    if (!cola.length) return;
    const reloj = setTimeout(() => {
      setEstado((s) => ({ ...s, destinos: { ...s.destinos, [cola[0].id]: cola[0].a } }));
      setCola(cola.slice(1));
    }, Math.min(350, 2500 / base.unidades.length));
    return () => clearTimeout(reloj);
  }, [cola, base]);
  const completarPorValor = () => {
    const pasos = completar(base, destinos);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return cambiar((x) => ({ ...x, ...Object.fromEntries(pasos.map((y) => [y.id, y.a])) }));
    cambiar((x) => x);
    setCola(pasos);
  };

  const { actual, sobre, agarrar } = useArrastre(
    (x, y) => (document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-destino]')?.dataset.destino ?? (rueda.current && personaEn(rueda.current, c.personas, x, y))),
    (id, a) => {
      const u = base.unidades.find((y) => y.id === id)!;
      if (a === null ? destinos[id] : a !== destinos[id] && (a === VENTA ? !u.noVender : u.candidatos.includes(a))) dar(id, a);
    },
  );

  const propuesta = useQuery({ ...consultas.propuesta(p.id), enabled: p.hayPropuesta }).data?.publicada;
  const deLaPropuesta = () => {
    const suyo = new Map([...propuesta!.personas.flatMap((x) => x.bienes.filter((b) => !b.compartido).map((b) => [b.id, x.participanteId] as const)), ...propuesta!.fuera.filter((b) => b.destino === 'VENDER').map((b) => [b.id, VENTA] as const)]);
    empezar(destinosValidos(base, Object.fromEntries(base.unidades.flatMap((u) => (suyo.has(u.id) ? [[u.id, suyo.get(u.id)!]] : [])))));
  };

  const libres = base.unidades.filter((u) => !u.asignada);
  const hayAlgo = libres.some((u) => destinos[u.id]);
  const terminado = !libres.some((u) => !destinos[u.id] && u.candidatos.length);
  const ventas = base.unidades.filter((u) => destinos[u.id] === VENTA).reduce((s, u) => s + u.valorCent.reduce((x, y) => x + y, 0), 0);
  const nombre = (id: string) => bienes.get(id)!.nombre;
  const nombres = new Map(c.personas.map((x) => [x.id, nombreDe(p, x.id)]));
  const llevado = actual && bienes.get(base.unidades.find((u) => u.id === actual.id)!.bienesIds[0]);
  return (
    <div className="grid gap-5">
        <Encabezado titulo={t('sim.titulo')} nota={<p className="text-suave">{t('sim.privado')}</p>}>
          {antes.length > 0 && <Boton estilo="discreto" onClick={() => { setCola([]); setEstado((s) => ({ destinos: s.antes.at(-1) ?? {}, antes: s.antes.slice(0, -1) })); }}>{t('sim.deshacer')}</Boton>}
          {hayAlgo && !terminado && <Boton estilo="discreto" onClick={() => empezar({})}>{t('sim.vaciar')}</Boton>}
          {propuesta?.vigente && <Boton estilo="secundario" onClick={deLaPropuesta}>{t('sim.propuesta')}</Boton>}
          {libres.length > 0 && (terminado ? <Boton key="b" estilo="secundario" onClick={() => empezar({})}>{t('sim.vaciar')}</Boton> : <Boton key="b" onClick={completarPorValor}>{t('sim.completar')}</Boton>)}
        </Encabezado>
      {c.personas.filter((x) => x.parteCent < 0).map((x) => <Nota key={x.id}>{t('sim.negativa', { nombre: nombreDe(p, x.id) })}</Nota>)}
      <div className="grid items-start gap-x-10 gap-y-4 xl:grid-cols-[minmax(0,1fr)_27rem]">
        <div className="z-1 grid gap-3 bg-crudo xl:sticky xl:top-[calc(var(--alto-cabecera,0rem)+1rem)] max-xl:contents">
          <div className="z-1 bg-crudo max-xl:[@media(min-height:44rem)]:sticky max-xl:top-0">
            <Rueda ref={rueda} procesoId={p.id} base={base} bienes={bienes} cuentas={c} destinos={destinos} nombres={nombres} sobre={sobre} resaltada={[actual?.id ?? resaltada].find((x) => x && destinos[x]) ?? null} alAgarrar={agarrar}>
              <Centro p={p} c={c} />
            </Rueda>
          </div>
          <ul aria-label={t('sim.cuentas')} className={`grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-2 ${c.personas.length === 3 ? 'xl:grid-cols-3' : ''}`}>
            {c.personas.map((x, i) => {
              const aporta = x.aportaCent > 0;
              return <Marcador key={x.id} id={x.id} encima={sobre === x.id} tono={tonoDe(i)} retrato={<RetratoDe p={p} id={x.id} className="size-7 text-base" />} titulo={nombreDe(p, x.id)} que={t(aporta ? 'prop.aporta' : c.pendientes ? 'sim.leFaltan' : 'prop.recibe')} cent={aporta ? x.aportaCent : x.saldoCent} detalle={t('sim.deSuParte', { bienes: euros(x.valorBienesCent), parte: euros(x.parteCent) })} />;
            })}
            <Marcador id={VENTA} encima={sobre === VENTA} tono="dinero" titulo={t('sim.dinero')} cent={c.dineroCent} detalle={ventas ? t('sim.conVentas', { importe: euros(ventas) }) : undefined} />
          </ul>
          {c.compensa && <Nota>{t('sim.compensa')}</Nota>}
        </div>
        <section aria-label={t('sim.bienes')}>
          <ul className="divide-y divide-linea border-y border-linea">
            {base.unidades.map((u) => <Fila key={u.id} p={p} u={u} bienes={u.bienesIds.map((id) => bienes.get(id)!)} personas={c.personas} destino={destinos[u.id]} dar={dar} resaltar={resaltar} alAgarrar={agarrar} />)}
            {d.fuera.map((x) => <li key={x.bienId} className="py-3"><strong>{nombre(x.bienId)}</strong> <span className="text-suave">{t(`sim.${x.destino}`, { nombre: nombreDe(p, x.participanteId) })}</span></li>)}
          </ul>
        </section>
      </div>
      {actual && llevado && <div aria-hidden="true" className="pointer-events-none fixed z-50 w-20 -translate-1/2 overflow-hidden rounded-lg shadow-lg" style={{ left: actual.x, top: actual.y }}><Miniatura foto={llevado.fotoId ? urlAdjunto(p.id, llevado.fotoId) : undefined} categoria={llevado.categoria} /></div>}
    </div>
  );
};

/** Reordena las personas, y con ellas las clases, que las nombran por su posición. */
const enOrden = (b: Datos['base'], ids: string[]): Pick<Datos['base'], 'personas' | 'clases'> => {
  const personas = [...b.personas].sort((x, y) => ids.indexOf(x.id) - ids.indexOf(y.id));
  return { personas, clases: b.clases.map((k) => k.map((i) => personas.indexOf(b.personas[i]))) };
};

const Vista = ({ p }: P) => {
  const { data, error } = useQuery(consultas.simulador(p.id));
  if (!data) return error ? <Fallo error={error} /> : <Cargando />;
  return <Tablero p={p} d={data} />;
};
export const PaginaSimulador = () => <ConProceso>{(p) => <Vista key={p.id} p={p} />}</ConProceso>;
