import { type DecidirSinInteres, DESTINOS_SIN_INTERES, type DetalleProceso, euros, type SinInteres } from '@coherencia/comun';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { consultas, useCambio } from '../api.ts';
import { AreaTexto, Boton, Cargando, Fallo, nombreDe, Opciones, Selector, Tarjeta, Titulo } from '../componentes.tsx';
import { ConProceso } from '../paginas/proceso.tsx';
import { useFase } from '../patrimonio/Gestion.tsx';
import { fecha, t } from '../textos/index.ts';

type P = { p: DetalleProceso };
const lista = new Intl.ListFormat('es', { type: 'conjunction' });

const Quien = ({ p }: P) => {
  const { data, error } = useQuery(consultas.seguimiento(p.id));
  const cambio = useCambio(p.id);
  const fase = useFase(p.id);
  if (!data) return error ? <Fallo error={error} /> : <Cargando />;
  const coordina = p.participantes.find((x) => x.rol === 'COORDINADOR');
  const mando = p.miRol === 'COORDINADOR' && p.fase === 'PREFERENCIAS';
  const faltan = data.personas.filter((x) => !x.enviado);
  return (
    <>
      <p>{t(p.fase === 'PREFERENCIAS' ? 'pref.quienAyuda' : 'pref.propuestaPronto')}</p>
      <p className="rounded-xl bg-verde-claro p-3">{t(coordina?.hereda ? 'pref.quienNunca' : 'pref.quienCierre', { nombre: coordina?.nombre ?? '' })}</p>
      <Tarjeta className="grid gap-4">
        <ul className="divide-y divide-linea">
          {data.personas.map((x) => (
            <li key={x.participanteId} className="flex flex-wrap items-baseline justify-between gap-x-4 py-3">
              <strong>{nombreDe(p, x.participanteId)}</strong>
              <span className={x.enviado ? 'font-semibold text-verde' : ''}>{t(x.enviado ? 'pref.enviado' : 'pref.pendiente')}</span>
              {!x.enviado && !!x.recordatorios && <span className="basis-full text-base text-suave">{t(x.recordatorios === 1 ? 'pref.avisos1' : 'pref.avisosN', { n: x.recordatorios, fecha: fecha(x.ultimoRecordatorio!) })}</span>}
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

type Fila = SinInteres['bienes'][number];
const Decidir = ({ p, x }: P & { x: Fila }) => {
  const d = x.decision;
  const [abierto, setAbierto] = useState(!d);
  const [f, setF] = useState({ destino: (d?.destino ?? '') as DecidirSinInteres['destino'] | '', participanteId: d?.participanteId ?? '', motivo: d?.motivo ?? '' });
  const cambio = useCambio(p.id);
  const nombre = lista.format(x.bienes.map((b) => b.nombre));
  const que = d && (d.destino === 'ASIGNAR' ? nombreDe(p, d.participanteId) : t(`pref.${d.destino}`));
  return (
    <Tarjeta className="grid gap-4">
      <h3>{nombre}</h3>
      {d && !abierto ? (
        <>
          <p>{t('pref.decidido', { que: que!, motivo: d.motivo })}</p>
          <p><Boton estilo="discreto" onClick={() => setAbierto(true)}>{t('pref.cambiar')}</Boton></p>
        </>
      ) : (
        <form className="grid gap-4" onSubmit={(e) => {
          e.preventDefault();
          const cuerpo = { destino: f.destino, motivo: f.motivo, participanteId: f.destino === 'ASIGNAR' ? f.participanteId : null };
          cambio.mutate({ metodo: 'PUT', ruta: `/preferencias/sin-interes/${x.bienes[0].id}`, cuerpo }, { onSuccess: () => setAbierto(false) });
        }}>
          <Opciones titulo={t('pref.destino')} nombre={`destino-${x.bienes[0].id}`} valor={f.destino} cambiar={(destino) => setF({ ...f, destino })}
            opciones={DESTINOS_SIN_INTERES.filter((v) => (v !== 'VENDER' || x.sePuedeVender) && (v !== 'ASIGNAR' || x.candidatos.length)).map((valor) => ({ valor, texto: t(`pref.${valor}`), ayuda: valor === 'ASIGNAR' ? t('pref.ASIGNARAyuda') : undefined }))} />
          {f.destino === 'ASIGNAR' && <Selector etiqueta={t('pref.aQuien')} valor={f.participanteId} cambiar={(participanteId) => setF({ ...f, participanteId })} opciones={x.candidatos.map((id) => ({ id, nombre: nombreDe(p, id) }))} />}
          <AreaTexto etiqueta={t('pref.motivo')} required maxLength={500} value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value })} />
          <p><Boton type="submit" estilo="secundario" disabled={cambio.isPending}>{t('pref.decidir')}</Boton></p>
          <Fallo error={cambio.error} />
        </form>
      )}
    </Tarjeta>
  );
};
const NadieLosQuiere = ({ p }: P) => {
  const { data, error } = useQuery(consultas.sinInteres(p.id));
  return (
    <section className="grid gap-4">
      <h2>{t('pref.sinInteres')}</h2>
      {!data ? error ? <Fallo error={error} /> : <Cargando /> : !data.bienes.length ? <p>{t('pref.sinInteresNada')}</p> : (
        <>
          <p>{t('pref.sinInteresAyuda')}</p>
          {data.bienes.map((x) => <Decidir key={x.bienes[0].id} p={p} x={x} />)}
        </>
      )}
    </section>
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
        <div className="mx-auto grid max-w-2xl gap-6">
          <p><Link to={`/procesos/${p.id}`}>{p.nombre}</Link></p>
          <Titulo>{t('pref.quien')}</Titulo>
          <Quien p={p} />
          {cerradas && <NadieLosQuiere p={p} />}
          {cerradas && !p.participantes.find((x) => x.soyYo)?.hereda && <Recibidas p={p} />}
        </div>
      );
    }}
  </ConProceso>
);
