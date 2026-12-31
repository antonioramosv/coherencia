import { type DetalleProceso, euros } from '@coherencia/comun';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { consultas, useCambio } from '../api.ts';
import { Boton, Cargando, Fallo, nombreDe, Nota, Tarjeta, Titulo } from '../componentes.tsx';
import { ConProceso } from '../paginas/proceso.tsx';
import { useFase } from '../patrimonio/Gestion.tsx';
import { Persona } from '../personas/Persona.tsx';
import { fecha, t } from '../textos/index.ts';

type P = { p: DetalleProceso };

const Quien = ({ p }: P) => {
  const { data, error } = useQuery(consultas.seguimiento(p.id));
  const cambio = useCambio(p.id);
  const ir = useNavigate();
  const fase = useFase(p.id, () => ir(`/procesos/${p.id}/propuesta`));
  if (!data) return error ? <Fallo error={error} /> : <Cargando />;
  const coordina = p.participantes.find((x) => x.rol === 'COORDINADOR');
  const mando = p.miRol === 'COORDINADOR' && p.fase === 'PREFERENCIAS';
  const faltan = data.personas.filter((x) => !x.enviado);
  return (
    <>
      <Nota>{t(coordina?.hereda ? 'pref.quienNunca' : 'pref.quienCierre', { nombre: coordina?.nombre ?? '' })}</Nota>
      <Tarjeta className="grid gap-4">
        <ul className="divide-y divide-linea">
          {data.personas.map((x) => (
            <li key={x.participanteId} className="flex flex-wrap items-center justify-between gap-x-4 py-3">
              <Persona p={p} id={x.participanteId} nombre={nombreDe(p, x.participanteId)} />
              <span className={x.enviado ? 'font-semibold text-verde' : ''}>{t(x.enviado ? 'pref.enviado' : 'pref.pendiente')}</span>
              {!x.enviado && !!x.recordatorios && <span className="basis-full pl-14 text-base text-suave">{t(x.recordatorios === 1 ? 'pref.avisos1' : 'pref.avisosN', { n: x.recordatorios, fecha: fecha(x.ultimoRecordatorio!) })}</span>}
            </li>
          ))}
        </ul>
        {mando && faltan.length > 0 && (
          <>
            {data.personas.some((x) => x.sePuedeRecordar) && <p><Boton estilo="secundario" disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'POST', ruta: '/preferencias/recordatorios', cuerpo: {} })}>{t('pref.recordar')}</Boton></p>}
            <p className="text-base text-suave">{t('pref.recordarAyuda')}</p>
          </>
        )}
        <p role="status">{cambio.isSuccess && t('pref.recordado')}</p>
        <Fallo error={cambio.error} />
      </Tarjeta>
      {mando && (
        <Tarjeta className="grid gap-3">
          <h2>{t('pref.cerrar')}</h2>
          {data.puedeCerrar ? (
            <>
              <p>{t('pref.cerrarAyuda')} {faltan.length > 0 && t('pref.cerrarSin')}</p>
              <p><Boton disabled={fase.isPending} onClick={() => fase.mutate({ a: 'PROPUESTA' })}>{t('pref.cerrar')}</Boton></p>
            </>
          ) : (
            <>
              {data.alegacionesPendientes && <p><Link to={`/procesos/${p.id}/alegaciones`}>{t('pref.noAlegaciones')}</Link></p>}
              {p.misPreferencias === 'PENDIENTES' && <p><Link to={`/procesos/${p.id}/preferencias`}>{t('pref.tuFalta')}</Link></p>}
              {faltan.length > 0 && <p>{t('pref.noPuede')}</p>}
            </>
          )}
          <Fallo error={fase.error} />
        </Tarjeta>
      )}
    </>
  );
};

/** Solo si quien coordina no hereda. La API lo comprueba igualmente. */
const Recibidas = ({ p }: P) => {
  const { data, error } = useQuery(consultas.recibidas(p.id));
  return (
    <section className="grid gap-4">
      <h2>{t('pref.recibidas')}</h2>
      <p>{t('pref.recibidasAyuda')}</p>
      {!data ? error ? <Fallo error={error} /> : <Cargando /> : data.personas.map((x) => (
        <Tarjeta key={x.participanteId} className="grid gap-2">
          <h3>{nombreDe(p, x.participanteId)}</h3>
          {!x.enviado ? <p>{t('pref.noRespondio')}</p> : (
            <>
              <p>{t('pref.aporta', { importe: euros(x.aportacionMaxCent) })}</p>
              <ul className="divide-y divide-linea">
                {[...x.elecciones].sort((a, b) => b.puntos - a.puntos).map((y) => (
                  <li key={y.bienId} className="py-2">
                    <strong>{y.bien}</strong>: {[t(`pref.nivel.${y.nivel}`), y.puntos > 0 && t('pref.puntos', { n: y.puntos }), y.compartiria && t('pref.compartiria')].filter(Boolean).join(' · ')}
                    {y.motivo && <span className="block wrap-anywhere">{t(y.motivoCompartido ? 'pref.motivoAbierto' : 'pref.motivoDe')}: «{y.motivo}»</span>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </Tarjeta>
      ))}
    </section>
  );
};

export const Seguimiento = () => (
  <ConProceso>
    {(p) => {
      const cerradas = p.miRol === 'COORDINADOR' && p.fase === 'PROPUESTA';
      return (
        <div className="grid max-w-3xl gap-6">
          <Titulo>{t('pref.quien')}</Titulo>
          <Quien p={p} />
          {cerradas && !p.participantes.find((x) => x.soyYo)?.hereda && <Recibidas p={p} />}
        </div>
      );
    }}
  </ConProceso>
);
