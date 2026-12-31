import { type DetalleProceso, escribirFraccion } from '@coherencia/comun';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { Resumen } from '../alegaciones/comun.tsx';
import { consultas, type ErrorApi } from '../api.ts';
import { Cargando, Enlace, Fallo, LineaDeFases, nombreDe, papelDe, Tarjeta, Titulo } from '../componentes.tsx';
import { fecha, momento, t } from '../textos/index.ts';
import { SinAcceso } from '../cuenta/SinAcceso.tsx';
import { NoExiste } from './noExiste.tsx';

/** Carga el proceso de la URL y se ocupa de la espera y de los errores. */
export const ConProceso = ({ children }: { children: (p: DetalleProceso) => ReactNode }) => {
  const { procesoId = '' } = useParams();
  const { data, error } = useQuery(consultas.proceso(procesoId));
  if ((error as ErrorApi | null)?.estado === 404) return <NoExiste />;
  if (!data) return error ? <Fallo error={error} /> : <Cargando />;
  return children(data);
};

/** Una sola acción principal: lo que le toca a quien mira en esta fase. */
const QueToca = ({ p }: { p: DetalleProceso }) => {
  const coordina = p.miRol === 'COORDINADOR';
  const ver = (estilo?: 'secundario') => <Enlace a="patrimonio" estilo={estilo}>{t(coordina && p.fase === 'INVENTARIO' ? 'proceso.gestionar' : 'proceso.verInventario')}</Enlace>;
  if (p.fase !== 'PREFERENCIAS' && p.fase !== 'PROPUESTA') return <p>{ver()}</p>;
  const seguir = (estilo?: 'secundario') => <Enlace a="preferencias/seguimiento" estilo={estilo}>{t(coordina ? 'pref.gestionar' : 'pref.verQuien')}</Enlace>;
  return (
    <div className="grid gap-3">
      <p>{p.fase === 'PROPUESTA' ? t('pref.propuestaPronto') : t(p.misPreferencias === 'PENDIENTES' ? 'pref.teToca' : p.misPreferencias === 'ENVIADAS' ? 'pref.yaEnviaste' : 'pref.enCurso')}</p>
      <div className="flex flex-wrap gap-3">
        {p.misPreferencias && <Enlace a="preferencias" estilo={p.misPreferencias === 'ENVIADAS' ? 'secundario' : 'principal'}>{t(p.misPreferencias === 'ENVIADAS' ? 'pref.verMias' : 'pref.elegir')}</Enlace>}
        {seguir(p.misPreferencias === 'PENDIENTES' ? 'secundario' : undefined)}
        {ver('secundario')}
      </div>
    </div>
  );
};

export const Proceso = () => (
  <ConProceso>
    {(p) => {
      const coordinaYHereda = p.participantes.find((x) => x.rol === 'COORDINADOR' && x.hereda);
      return (
        <div className="grid gap-7">
          <Titulo>{p.nombre}</Titulo>
          <LineaDeFases fase={p.fase} />
          {!p.abierto ? (
            <Tarjeta><h2>{t('proceso.preparando')}</h2><p className="mt-2">{t('proceso.preparandoAyuda')}</p></Tarjeta>
          ) : (
            <>
              {p.miRol === 'COORDINADOR' && p.fase === 'BORRADOR' ? (
                <div className="flex flex-wrap gap-3"><Enlace a="preparar/personas">{t('proceso.seguir')}</Enlace><Enlace a="patrimonio" estilo="secundario">{t('proceso.verInventario')}</Enlace></div>
              ) : (
                <QueToca p={p} />
              )}
              <SinAcceso p={p} />
              <Resumen p={p} />
              <div className="grid items-start gap-5 md:grid-cols-2">
                <Tarjeta>
                  <h2>{t('proceso.personas')}</h2>
                  {coordinaYHereda && <p className="mt-2 rounded-xl bg-verde-claro p-3">{t('rol.coordinaYHereda', { nombre: coordinaYHereda.nombre })}</p>}
                  <ul className="mt-2 divide-y divide-linea">
                    {p.participantes.map((x) => (
                      <li key={x.id} className="py-3">
                        <strong>{x.nombre}</strong>{x.soyYo && ` (${t('rol.tu')})`}
                        <span className="block text-suave">{papelDe(p, x)} · {t(`invitado.${x.estadoInvitacion}`)}</span>
                      </li>
                    ))}
                  </ul>
                </Tarjeta>
                <div className="grid gap-5">
                  <h2 className="sr-only">{t('proceso.herencias')}</h2>
                  {p.herencias.map((h) => (
                    <Tarjeta key={h.id}>
                      <h3>{h.nombre}</h3>
                      <p className="text-suave">{[h.fallecidoNombre, h.fechaFallecimiento && fecha(h.fechaFallecimiento), t(`territorio.${h.territorio}`)].filter(Boolean).join(' · ')}</p>
                      <ul className="mt-2">{h.cuotas.map((c) => <li key={c.participanteId}>{t('proceso.cuota', { nombre: nombreDe(p, c.participanteId), cuota: escribirFraccion(c) })}</li>)}</ul>
                    </Tarjeta>
                  ))}
                </div>
              </div>
              <p><Link to="voluntad" className="inline-flex min-h-12 items-center">{t('vol.titulo')}</Link></p>
              <p><Link to="actividad">{t('proceso.verActividad')}</Link></p>
              <p className="max-w-prose text-base text-suave">{t('app.aviso')}</p>
            </>
          )}
        </div>
      );
    }}
  </ConProceso>
);

const Registro = ({ id }: { id: string }) => {
  const { data, error } = useQuery(consultas.actividad(id));
  if (!data) return error ? <Fallo error={error} /> : <Cargando />;
  return (
    <ol className="divide-y divide-linea">
      {data.map((e) => (
        <li key={e.id} className="py-3">
          {t(`accion.${e.accion}`, { actor: e.actor ?? t('actividad.alguien'), sobre: e.sobre ?? t('actividad.eliminado') })}
          <time dateTime={e.creadoEn} className="block text-base text-suave">{momento(e.creadoEn)}</time>
        </li>
      ))}
    </ol>
  );
};
export const Actividad = () => (
  <ConProceso>
    {(p) => (
      <div className="mx-auto grid max-w-2xl gap-5">
        <p><Link to={`/procesos/${p.id}`}>{p.nombre}</Link></p>
        <Titulo>{t('actividad.titulo')}</Titulo>
        <Registro id={p.id} />
      </div>
    )}
  </ConProceso>
);
