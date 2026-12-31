import type { Encuentro, ParteDePersona, Prueba, PropuestaPublicada } from '@coherencia/comun';
import { euros } from '@coherencia/comun';
import { Anillo, tonoDe } from '@coherencia/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { llamar, urlAdjunto, useCambio } from '../api.ts';
import { AreaTexto, Boton, Campo, Fallo, Nota, Tarjeta } from '../componentes.tsx';
import { RetratoDe } from '../personas/Persona.tsx';
import { Miniatura } from '../patrimonio/Miniatura.tsx';
import { hora, t } from '../textos/index.ts';
import { Casillas, type P, type PC } from './comun.tsx';

const cuando = (iso: string) => `${new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(iso))}, ${hora(iso)}`;

const Convocar = ({ p }: P) => {
  const [fecha, setFecha] = useState('');
  const [lugar, setLugar] = useState('');
  const cambio = useCambio(p.id);
  return (
    <Tarjeta>
      <form className="grid max-w-xl grid-cols-[minmax(0,1fr)] gap-5" onSubmit={(e) => { e.preventDefault(); cambio.mutate({ metodo: 'POST', ruta: '/cierre/encuentros', cuerpo: { fecha: new Date(fecha).toISOString(), lugar } }); }}>
        <h2>{t('enc.convocar')}</h2>
        <p>{t('enc.paraQue')}</p>
        <Campo etiqueta={t('enc.fecha')} type="datetime-local" required value={fecha} onChange={(e) => setFecha(e.target.value)} />
        <Campo etiqueta={t('enc.lugar')} ayuda={t('enc.lugarAyuda')} required maxLength={200} value={lugar} onChange={(e) => setLugar(e.target.value)} />
        <Fallo error={cambio.error} />
        <p><Boton type="submit" disabled={cambio.isPending}>{t('enc.convocarBoton')}</Boton></p>
      </form>
    </Tarjeta>
  );
};

/** El reparto a la vista de todos. Mover un bien aquí no cambia nada hasta que se termina. */
const Columna = ({ p, x, i, todas, movidos, mover }: P & { x: ParteDePersona; i: number; todas: ParteDePersona[]; movidos: Set<string>; mover: (bienId: string, a: string) => void }) => (
  <section aria-labelledby={`m-${x.participanteId}`} className="grid content-start gap-4 rounded-2xl bg-papel p-4">
    <div className="grid grid-cols-[5.5rem_1fr] items-center gap-4">
      <Anillo total={x.parteCent} grosor={26} exceso={Math.max(0, -x.importeCent)} tramos={[{ id: 'b', valor: Math.min(x.valorBienesCent, x.parteCent), tono: tonoDe(i) }, { id: 'd', valor: Math.max(0, x.importeCent), tono: 'dinero' }]}><RetratoDe p={p} id={x.participanteId} className="size-9 text-base" /></Anillo>
      <div>
        <h3 id={`m-${x.participanteId}`} className="wrap-anywhere">{x.nombre}</h3>
        <p className="font-semibold">{t(x.importeCent < 0 ? 'acu.aporta' : 'acu.recibe', { importe: euros(Math.abs(x.importeCent)) })}</p>
      </div>
    </div>
    <ul className="grid gap-2">
      {x.bienes.map((b) => (
        <li key={b.id} className={`grid grid-cols-[5.5rem_1fr] items-center gap-3 rounded-xl border-2 bg-white p-2 ${movidos.has(b.id) ? 'border-verde' : 'border-linea'}`}>
          <Miniatura foto={b.fotoId ? urlAdjunto(p.id, b.fotoId) : undefined} categoria={b.categoria} />
          <div className="min-w-0">
            <p className="leading-tight font-semibold wrap-anywhere">{b.nombre}</p>
            <p className="text-base text-suave">{euros(b.valorCent)}</p>
            {b.fijo ? <p className="text-base text-suave">{t('prop.fijo')}</p> : !b.compartido && (
              <select aria-label={t('enc.paraQuien', { bien: b.nombre })} value={x.participanteId} onChange={(e) => mover(b.id, e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border-2 border-suave/60 bg-white px-2 text-base">
                {todas.map((y) => <option key={y.participanteId} value={y.participanteId}>{y.nombre}</option>)}
              </select>
            )}
          </div>
        </li>
      ))}
    </ul>
  </section>
);

const Mesa = ({ p, c, x, e }: PC & { x: PropuestaPublicada; e: Encuentro }) => {
  const [cambios, setCambios] = useState<Record<string, string>>({});
  const [resumen, setResumen] = useState('');
  const [asistentes, setAsistentes] = useState<string[]>([]);
  const cambio = useCambio(p.id);
  const lista = Object.entries(cambios).map(([bienId, participanteId]) => ({ bienId, participanteId }));
  const { data: d, error } = useQuery({
    queryKey: ['procesos', p.id, 'cierre', 'mesa', c.numero, lista], placeholderData: keepPreviousData,
    queryFn: () => llamar<Prueba>('POST', `/procesos/${p.id}/cierre/encuentros/prueba`, { cambios: lista }),
  });
  const partes = d?.despues ?? x.personas;
  const original = (id: string) => x.personas.find((y) => y.bienes.some((b) => b.id === id))?.participanteId;
  const mover = (bienId: string, a: string) => setCambios(({ [bienId]: _, ...resto }) => (original(bienId) === a ? resto : { ...resto, [bienId]: a }));
  const hay = lista.length > 0;
  return (
    <form className="grid gap-6" onSubmit={(ev) => { ev.preventDefault(); cambio.mutate({ metodo: 'POST', ruta: `/cierre/encuentros/${e.id}/resumen`, cuerpo: { resumen, asistentes, cambios: lista } }); }}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2>{t('enc.mesa')}</h2>
        {hay && <Boton estilo="discreto" onClick={() => setCambios({})}>{t('enc.deshacer')}</Boton>}
      </div>
      <Fallo error={error} />
      {d && !d.posible && <Nota>{t('int.noPosible')}</Nota>}
      <div data-ancho className="grid items-start gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,17.5rem),1fr))]">
        {partes.map((y, i) => <Columna key={y.participanteId} p={p} x={y} i={i} todas={partes} movidos={new Set(Object.keys(cambios))} mover={mover} />)}
      </div>
      <Tarjeta className="grid gap-5 lg:grid-cols-2">
        <Casillas titulo={t('enc.asistentes')} opciones={p.participantes} marcadas={asistentes} cambiar={setAsistentes} />
        <div className="grid content-start gap-5">
          <AreaTexto etiqueta={t('enc.resumen')} ayuda={t('enc.resumenAyuda')} rows={6} required maxLength={5000} value={resumen} onChange={(ev) => setResumen(ev.target.value)} />
          <p>{t(hay ? 'enc.conCambios' : 'enc.sinCambios')}</p>
          <Fallo error={cambio.error} />
          <p><Boton type="submit" disabled={cambio.isPending || d?.posible === false}>{t(hay ? 'enc.terminarPublicar' : 'enc.terminar')}</Boton></p>
        </div>
      </Tarjeta>
    </form>
  );
};

const Convocada = ({ p, c, x, e, manda }: PC & { x: PropuestaPublicada | null; e: Encuentro; manda: boolean }) => {
  const [abierta, setAbierta] = useState(false);
  const cambio = useCambio(p.id);
  return (
    <>
      <div className="grid gap-5 lg:grid-cols-[1.7fr_1fr]">
        <section className="grid content-start gap-4 rounded-2xl bg-verde p-6 text-white lg:p-8">
          <h2 className="text-[1.6rem] first-letter:uppercase">{cuando(e.fecha)}</h2>
          <p className="text-[1.2rem] wrap-anywhere">{e.lugar}</p>
          <p>{t('enc.voluntaria')}</p>
          {manda && x && !abierta && <p><Boton estilo="claro" onClick={() => setAbierta(true)}>{t('enc.empezar')}</Boton></p>}
        </section>
        <Tarjeta>
          <h2>{t('enc.temas')}</h2>
          {c.temas.length ? <ul className="mt-2 divide-y divide-linea">{c.temas.map((y) => <li key={y.id} className="py-1"><Link className="inline-flex min-h-11 items-center" to={`/procesos/${p.id}/${y.tipo === 'ALEGACION' ? 'alegaciones' : 'bienes'}/${y.id}`}>{t(`enc.${y.tipo}`, { nombre: y.nombre })}</Link></li>)}</ul> : <p className="mt-2 text-suave">{t('enc.sinTemas')}</p>}
        </Tarjeta>
      </div>
      {manda && !abierta && <p><Boton estilo="discreto" disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'DELETE', ruta: `/cierre/encuentros/${e.id}` })}>{t('enc.anular')}</Boton></p>}
      <Fallo error={cambio.error} />
      {abierta && x && <Mesa key={c.numero} p={p} c={c} x={x} e={e} />}
    </>
  );
};

export const Encuentros = ({ p, c, x, abierto }: PC & { x: PropuestaPublicada | null; abierto: boolean }) => {
  const manda = p.miRol === 'COORDINADOR' && abierto;
  const convocada = c.encuentros.find((e) => !e.terminado);
  const pasadas = c.encuentros.filter((e) => e.terminado);
  return (
    <div className="grid gap-6">
      {convocada ? <Convocada p={p} c={c} x={x} e={convocada} manda={manda} /> : manda ? <Convocar p={p} /> : !pasadas.length && <p>{t('enc.ninguna')}</p>}
      {pasadas.map((e) => (
        <Tarjeta key={e.id} className="grid gap-3">
          <h2 className="first-letter:uppercase">{cuando(e.fecha)}</h2>
          <p className="text-suave">{[e.lugar, e.asistentes.length > 0 && t('enc.estuvieron', { nombres: new Intl.ListFormat('es').format(e.asistentes) })].filter(Boolean).join(' · ')}</p>
          <p className="max-w-prose whitespace-pre-line wrap-anywhere">{e.resumen}</p>
          {e.propuesta && <p><Link to={`/procesos/${p.id}/propuesta?ver=publicada&version=${e.propuesta}`}>{t('enc.version', { n: e.propuesta })}</Link></p>}
        </Tarjeta>
      ))}
    </div>
  );
};
