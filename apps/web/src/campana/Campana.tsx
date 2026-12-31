import type { AvisoPendiente, Novedad } from '@coherencia/comun';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { nombreDeAlegacion } from '../alegaciones/comun.tsx';
import { consultas, llamar, useEnUso } from '../api.ts';
import { Cargando, Fallo } from '../componentes.tsx';
import { fecha, momento, t } from '../textos/index.ts';
import { deNovedad, dePendiente } from './destinos.ts';

const textoDe = (n: Novedad) => {
  const actor = n.actor ?? t('actividad.alguien');
  if (n.accion) return t(`accion.${n.accion}`, { actor, sobre: n.sobre ?? t('actividad.eliminado') });
  return n.paso ? t(`ale.paso.${n.paso}`, { autor: actor, resultado: n.resultado ? t(`ale.resultado.${n.resultado}`).toLowerCase() : '' }) : t('campana.alego', { actor });
};

const Fila = ({ a, titulo, nueva, alIr, children }: { a: string; titulo: string; nueva?: boolean; alIr: () => void; children: ReactNode }) => (
  <li>
    <Link to={a} onClick={alIr} className="grid min-h-12 grid-cols-[1fr_auto] items-center gap-x-3 px-5 py-3 no-underline hover:bg-verde-claro">
      <span className="min-w-0 wrap-anywhere">
        <span className="font-semibold">{titulo}</span>
        <span className="block text-base text-suave">{children}</span>
      </span>
      {nueva && <span className="size-2.5 rounded-full bg-barro"><span className="sr-only">{t('campana.nueva')}</span></span>}
    </Link>
  </li>
);
const unir = (...xs: (string | null | undefined | false)[]) => xs.filter(Boolean).join(' · ');

/** Lo que espera una decisión y las novedades de todas las herencias. El número cuenta solo las decisiones. */
export const Campana = () => {
  const { data: avisos, error } = useQuery({ ...consultas.avisos, refetchInterval: useEnUso() && 120_000 });
  const qc = useQueryClient();
  const ver = useMutation({ mutationFn: (hasta: string) => llamar('POST', '/yo/avisos/vistos', { hasta }) });
  const [abierta, setAbierta] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const { key } = useLocation();
  // Lo nuevo sigue señalado mientras está abierta
  const cerrar = () => {
    setAbierta(false);
    void qc.invalidateQueries({ queryKey: consultas.avisos.queryKey });
  };
  const abrir = () => {
    setAbierta(true);
    if (avisos?.novedades.some((n) => n.nueva)) ver.mutate(avisos.hasta);
  };
  useEffect(() => setAbierta(false), [key]);
  useEffect(() => {
    if (!abierta) return;
    const fuera = (e: PointerEvent) => { if (!caja.current?.contains(e.target as Node)) cerrar(); };
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { cerrar(); boton.current?.focus(); } };
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('pointerdown', fuera); document.removeEventListener('keydown', tecla); };
  });
  const pendientes = avisos?.pendientes ?? [];
  const novedades = avisos?.novedades ?? [];
  const mensajes = avisos?.mensajes ?? [];
  const sinLeer = mensajes.reduce((s, x) => s + x.sinLeer, 0);
  const nuevas = novedades.filter((n) => n.nueva).length;
  // Con una sola herencia, su nombre no aporta nada
  const varias = new Set([...pendientes, ...mensajes, ...novedades].map((x) => x.proceso.id)).size > 1;
  const de = (x: Pick<Novedad, 'proceso'>) => varias && x.proceso.nombre;
  const sobre = (x: AvisoPendiente | Novedad) => x.alegacion && nombreDeAlegacion(x.alegacion);
  return (
    <div ref={caja} onBlur={(e) => { if (abierta && e.relatedTarget && !caja.current?.contains(e.relatedTarget)) cerrar(); }}>
      <button ref={boton} type="button" aria-expanded={abierta} aria-controls="avisos" onClick={() => (abierta ? cerrar() : abrir())} className="relative inline-flex size-12 cursor-pointer items-center justify-center rounded-lg hover:bg-white/15">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-7 fill-none stroke-current" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 1.5h-15zM10 21h4M12 5V3" /></svg>
        <span className="sr-only">{unir(t('campana.titulo'), pendientes.length > 0 && t('campana.esperanN', { n: pendientes.length }), nuevas > 0 && t('campana.nuevasN', { n: nuevas }), sinLeer > 0 && t('campana.mensajesN', { n: sinLeer }))}</span>
        {pendientes.length > 0 ? <span aria-hidden="true" className="absolute top-0 right-0 min-w-6 rounded-full bg-white px-1.5 text-center text-base leading-6 font-bold text-verde">{pendientes.length}</span>
          : nuevas + sinLeer > 0 && <span aria-hidden="true" className="absolute top-2 right-2 size-3 rounded-full border-2 border-verde bg-white" />}
      </button>
      <div id="avisos" hidden={!abierta} role="region" aria-label={t('campana.titulo')} tabIndex={-1} className="absolute top-full right-3 left-3 z-[1100] mt-1 max-h-[75dvh] overflow-y-auto rounded-xl border border-linea bg-papel text-tinta shadow-xl sm:left-auto sm:w-[30rem] lg:right-8">
        {abierta && <>
        <h2 className="px-5 pt-4 pb-1 text-[1.15rem]">{t('campana.esperan')}</h2>
        {pendientes.length ? (
          <ul className="divide-y divide-linea">
            {pendientes.map((x) => (
              <Fila key={`${x.proceso.id}${x.tipo}${x.alegacion?.id}`} a={dePendiente(x)} titulo={t(`campana.${x.tipo}`)} alIr={cerrar}>
                {unir(sobre(x), de(x), x.plazo && t('fase.hasta', { fecha: fecha(x.plazo).replace(/ de \d{4}$/, '') }))}
              </Fila>
            ))}
          </ul>
        ) : <div className="px-5 pb-4 text-suave">{avisos ? t('campana.nada') : error ? <Fallo error={error} /> : <Cargando />}</div>}
        {mensajes.length > 0 && (
          <>
            <h2 className="border-t-4 border-linea px-5 pt-4 pb-1 text-[1.15rem]">{t('men.titulo')}</h2>
            <ul className="divide-y divide-linea">
              {mensajes.map((x) => <Fila key={x.proceso.id} a={`/procesos/${x.proceso.id}/mensajes`} titulo={t('campana.sinLeerN', { n: x.sinLeer })} alIr={cerrar}>{de(x)}</Fila>)}
            </ul>
          </>
        )}
        {novedades.length > 0 && (
          <>
            <h2 className="border-t-4 border-linea px-5 pt-4 pb-1 text-[1.15rem]">{t('campana.novedades')}</h2>
            <ul className="divide-y divide-linea">
              {novedades.map((x) => <Fila key={x.id} a={deNovedad(x)} titulo={textoDe(x)} nueva={x.nueva} alIr={cerrar}>{unir(sobre(x), de(x), momento(x.creadoEn))}</Fila>)}
            </ul>
          </>
        )}
        </>}
      </div>
    </div>
  );
};
