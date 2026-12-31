import { type DecidirSinInteres, DESTINOS_SIN_INTERES, type DetalleProceso, type SinInteres } from '@coherencia/comun';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { consultas, useCambio } from '../api.ts';
import { AreaTexto, Boton, Fallo, nombreDe, Opciones, Selector, Tarjeta } from '../componentes.tsx';
import { t } from '../textos/index.ts';

type P = { p: DetalleProceso };
type Fila = SinInteres['bienes'][number];
const lista = new Intl.ListFormat('es', { type: 'conjunction' });

/** Vender, donar o asignar un bien, o los que van con él, con su motivo. */
const Decidir = ({ p, x, cerrar }: P & { x: Fila; cerrar: () => void }) => {
  const d = x.decision;
  const [f, setF] = useState({ destino: (d?.destino ?? '') as DecidirSinInteres['destino'] | '', participanteId: d?.participanteId ?? '', motivo: d?.motivo ?? '' });
  const cambio = useCambio(p.id);
  return (
    <form className="grid gap-4" onSubmit={(e) => {
      e.preventDefault();
      cambio.mutate({ metodo: 'PUT', ruta: `/propuesta/destinos/${x.bienes[0].id}`, cuerpo: { destino: f.destino, motivo: f.motivo, participanteId: f.destino === 'ASIGNAR' ? f.participanteId : null } }, { onSuccess: cerrar });
    }}>
      <Opciones titulo={t('pref.destino')} nombre={`destino-${x.bienes[0].id}`} valor={f.destino} cambiar={(destino) => setF({ ...f, destino })}
        opciones={DESTINOS_SIN_INTERES.filter((v) => (v !== 'VENDER' || x.sePuedeVender) && (v !== 'ASIGNAR' || x.candidatos.length)).map((valor) => ({ valor, texto: t(`pref.${valor}`), ayuda: valor === 'ASIGNAR' ? t('pref.ASIGNARAyuda') : undefined }))} />
      {f.destino === 'ASIGNAR' && <Selector etiqueta={t('pref.aQuien')} valor={f.participanteId} cambiar={(participanteId) => setF({ ...f, participanteId })} opciones={x.candidatos.map((id) => ({ id, nombre: nombreDe(p, id) }))} />}
      <AreaTexto etiqueta={t('pref.motivo')} ayuda={t('prop.motivoVisible')} required maxLength={500} value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value })} />
      <div className="flex flex-wrap gap-3">
        <Boton type="submit" disabled={cambio.isPending}>{t('pref.decidir')}</Boton>
        <Boton estilo="secundario" onClick={cerrar}>{t('app.cancelar')}</Boton>
      </div>
      <Fallo error={cambio.error} />
    </form>
  );
};

const Linea = ({ p, x }: P & { x: Fila }) => {
  const [abierto, setAbierto] = useState(false);
  const cambio = useCambio(p.id);
  const nombre = lista.format(x.bienes.map((b) => b.nombre));
  const d = x.decision;
  // Con candidatos, nadie lo quería: por defecto se vende. Sin ellos, se decidió vender algo que alguien quiere
  const nadie = x.candidatos.length > 0;
  const estado = d ? (d.destino === 'ASIGNAR' ? t('prop.para', { nombre: nombreDe(p, d.participanteId) }) : t(`prop.${d.destino}`)) : x.sePuedeVender ? t('prop.VENDER') : t('prop.sinDecidir');
  return (
    <li className="grid gap-3 py-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <div className="mr-auto min-w-0">
          <h3 className="wrap-anywhere">{nombre}</h3>
          <p className={d || x.sePuedeVender ? 'text-suave' : 'font-semibold text-error'}>{estado}{d ? `: ${d.motivo}` : ''}</p>
        </div>
        {!abierto && nadie && <Boton estilo="secundario" aria-label={t('prop.cambiarDestino', { bien: nombre })} onClick={() => setAbierto(true)}>{t(d || x.sePuedeVender ? 'prop.cambiar' : 'prop.decidir')}</Boton>}
        {!abierto && d && <Boton estilo="discreto" aria-label={t('prop.deshacerDestino', { bien: nombre })} disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'DELETE', ruta: `/propuesta/destinos/${x.bienes[0].id}` })}>{t('prop.deshacer')}</Boton>}
      </div>
      {abierto && <Decidir p={p} x={x} cerrar={() => setAbierto(false)} />}
      <Fallo error={cambio.error} />
    </li>
  );
};

/** Lo que nadie quiere, a la venta mientras no se decida otra cosa. */
export const Fuera = ({ p }: P) => {
  const { data } = useQuery(consultas.sinInteres(p.id));
  if (!data?.bienes.length) return null;
  return (
    <Tarjeta>
      <h2>{t('prop.sinInteres')}</h2>
      <ul className="mt-2 divide-y divide-linea">{data.bienes.map((x) => <Linea key={`${x.bienes[0].id}${x.decision?.destino}`} p={p} x={x} />)}</ul>
    </Tarjeta>
  );
};
