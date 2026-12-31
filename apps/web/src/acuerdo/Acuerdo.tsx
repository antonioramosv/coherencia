import { DIAS_PARA_ACEPTAR, type EstadoDeHerencia } from '@coherencia/comun';
import { Anillo } from '@coherencia/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { consultas, useCambio } from '../api.ts';
import { AreaTexto, Boton, Cargando, Enlace, Encabezado, Fallo, Nota, Tarjeta } from '../componentes.tsx';
import { Pestanas } from '../marco.tsx';
import { ConProceso } from '../paginas/proceso.tsx';
import { useFase } from '../patrimonio/Gestion.tsx';
import { Persona } from '../personas/Persona.tsx';
import { fecha, t } from '../textos/index.ts';
import { enAcuerdo, type P, type PC } from './comun.tsx';
import { Encuentros } from './Encuentros.tsx';
import { Final } from './Final.tsx';
import { Intercambios } from './Intercambios.tsx';
import { MiRespuesta } from './Respuesta.tsx';

/** Cómo se cierra cada herencia y cuánto falta. Cuántas personas, nunca quiénes. */
const Regla = ({ h, varias, contando }: { h: EstadoDeHerencia; varias: boolean; contando: boolean }) => (
  <Tarjeta className={contando ? 'grid grid-cols-[6rem_1fr] items-center gap-5' : ''}>
    {contando && <Anillo grosor={26} total={h.necesarias} tramos={[{ id: 'a', valor: h.aceptan, tono: 'principal' }]}><strong className="text-[1.2rem]">{h.aceptan}/{h.necesarias}</strong></Anillo>}
    <div>
      {varias && <p className="text-suave wrap-anywhere">{h.nombre}</p>}
      <h3>{t(`regla.${h.regla}`)}</h3>
      <p>{t(`reglaAyuda.${h.regla}`)}</p>
      {h.decide && <p className="font-semibold wrap-anywhere">{t('regla.decide', { nombre: h.decide })}</p>}
      {contando && <p className="text-suave">{t(h.aceptan === 1 ? 'acu.aceptan1' : 'acu.aceptanN', { n: h.aceptan, total: h.necesarias })}</p>}
    </div>
  </Tarjeta>
);

const Coordinar = ({ p, c }: PC) => {
  const fase = useFase(p.id);
  const cambio = useCambio(p.id);
  const [texto, setTexto] = useState('');
  const confirma = c.herencias.find((h) => h.pideConfirmacion);
  const ale = `/procesos/${p.id}/alegaciones`;
  const pendientes = c.alegacionesPendientes > 0 && <p><Link to={ale}>{t(c.alegacionesPendientes === 1 ? 'acu.pendiente1' : 'acu.pendientesN', { n: c.alegacionesPendientes })}</Link></p>;
  if (p.fase === 'RECLAMACIONES') return (
    <Tarjeta className="grid gap-3">
      <h2>{t('acu.pedir')}</h2>
      {pendientes || (c.puedePedirAceptacion ? (
        <>
          <p>{p.plazoFase && new Date(p.plazoFase) > new Date() ? t('acu.pedirAntes', { fecha: fecha(p.plazoFase) }) : t('acu.pedirYa')}</p>
          <p><Boton disabled={fase.isPending} onClick={() => fase.mutate({ a: 'ACEPTACION', plazoDias: DIAS_PARA_ACEPTAR })}>{t('acu.pedirBoton')}</Boton></p>
        </>
      ) : <p>{t('acu.sinVigente')}</p>)}
      <Fallo error={fase.error} />
    </Tarjeta>
  );
  return (
    <Tarjeta className="grid gap-4">
      <h2>{t('acu.cerrar')}</h2>
      {c.puedeCerrar ? (
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); cambio.mutate({ metodo: 'POST', ruta: '/cierre', cuerpo: { confirmacion: confirma ? texto : null } }); }}>
          {confirma && <AreaTexto etiqueta={t('acu.confirmacion')} ayuda={t('acu.confirmacionAyuda')} required maxLength={1000} value={texto} onChange={(e) => setTexto(e.target.value)} />}
          <p>{t('acu.cerrarAyuda')}</p>
          <p><Boton type="submit" disabled={cambio.isPending}>{t('acu.cerrarBoton')}</Boton></p>
        </form>
      ) : pendientes || <p>{t('acu.noSePuede')}</p>}
      <Fallo error={cambio.error ?? fase.error} />
      <p><Boton estilo="discreto" disabled={fase.isPending} onClick={() => fase.mutate({ a: 'RECLAMACIONES' })}>{t('acu.volver')}</Boton></p>
    </Tarjeta>
  );
};

const Quienes = ({ p, c, coordina }: PC & { coordina: boolean }) => (
  <Tarjeta>
    <h2>{t('acu.respuestas')}</h2>
    <ul className="mt-2 divide-y divide-linea">
      {c.personas.map((x) => (
        <li key={x.participanteId} className="flex flex-wrap items-center justify-between gap-x-4 py-3">
          <Persona p={p} id={x.participanteId} nombre={x.nombre}>{x.sinCuota && <span className="block text-base text-suave">{t('acu.sinCuota')}</span>}</Persona>
          <span className={x.decision === 'ACEPTA' ? 'font-semibold text-verde' : ''}>{t(x.decision ? `acu.suya.${x.decision}` : 'acu.suya.falta')}</span>
        </li>
      ))}
    </ul>
    {coordina && <p className="text-base text-suave">{t('acu.soloTu')}</p>}
  </Tarjeta>
);

const Vista = ({ p }: P) => {
  const [q] = useSearchParams();
  const { data: c, error } = useQuery(consultas.cierre(p.id));
  const abierto = enAcuerdo(p);
  const x = useQuery({ ...consultas.propuesta(p.id), enabled: p.hayPropuesta }).data?.publicada ?? null;
  if (!c) return error ? <Fallo error={error} /> : <Cargando />;
  const coordina = p.miRol === 'COORDINADOR';
  const meToca = c.intercambios.filter((y) => y.meToca).length;
  const vigente = c.numero !== null && !!x;
  // Si a la izquierda no hay nada más, lo de coordinar pasa allí
  const alLado = !!c.mia || p.fase !== 'RECLAMACIONES';
  const vistas = [
    { id: '', texto: t('acu.respuesta') },
    ...(abierto && vigente && (c.mia || c.intercambios.length > 0) ? [{ id: 'intercambios', texto: <>{t('int.titulo')}{meToca > 0 && <span className="min-w-7 rounded-full bg-[#9a5637] px-2 text-center text-base font-bold text-white">{meToca}</span>}</> }] : []),
    ...((abierto && coordina) || c.encuentros.length > 0 ? [{ id: 'encuentro', texto: t('enc.titulo') }] : []),
  ];
  const ver = vistas.find((y) => y.id === q.get('ver'))?.id ?? '';
  return (
    <div className="grid gap-7">
      <Encabezado titulo={t('acu.titulo')} />
      {vistas.length > 1 && <Pestanas etiqueta={t('acu.titulo')} actual={ver} vistas={vistas} />}
      {ver === 'intercambios' && x && <Intercambios p={p} c={c} x={x} />}
      {ver === 'encuentro' && <Encuentros p={p} c={c} x={vigente ? x : null} abierto={abierto} />}
      {ver === '' && (
        <div className="grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
          <div className="grid gap-5">
            {!abierto && <Final p={p} c={c} />}
            {alLado || (abierto && coordina && <Coordinar p={p} c={c} />)}
            {abierto && !vigente && <Nota>{t('acu.sinVigente')}</Nota>}
            {abierto && vigente && c.mia && <MiRespuesta key={`${c.numero}${p.fase}`} p={p} c={c} x={x} />}
            {abierto && vigente && !c.mia && !coordina && <Tarjeta className="grid gap-4"><p>{t('acu.soloMiras')}</p><p><Enlace a={`/procesos/${p.id}/propuesta`} estilo="secundario">{t('proceso.verPropuesta')}</Enlace></p></Tarjeta>}
            {c.personas.length > 0 && p.fase !== 'RECLAMACIONES' && <Quienes p={p} c={c} coordina={coordina && p.fase !== 'CERRADO'} />}
          </div>
          <div className="grid gap-5">
            {alLado && abierto && coordina && <Coordinar p={p} c={c} />}
            {c.herencias.map((h) => <Regla key={h.id} h={h} varias={c.herencias.length > 1} contando={p.fase === 'ACEPTACION' || p.fase === 'CERRADO'} />)}
          </div>
        </div>
      )}
    </div>
  );
};
export const PaginaAcuerdo = () => <ConProceso>{(p) => <Vista p={p} />}</ConProceso>;
