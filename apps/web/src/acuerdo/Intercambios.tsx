import type { Intercambio, ParteDePersona, Prueba, PropuestaPublicada } from '@coherencia/comun';
import { euros } from '@coherencia/comun';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { llamar, useCambio } from '../api.ts';
import { Boton, Fallo, Nota, Selector, Tarjeta } from '../componentes.tsx';
import { t } from '../textos/index.ts';
import { Cambia, Casillas, lista, type PC } from './comun.tsx';

const movibles = (x?: ParteDePersona) => (x?.bienes ?? []).filter((b) => !b.fijo && !b.aparte && !b.compartido).map((b) => ({ id: b.id, nombre: b.nombre, nota: euros(b.valorCent) }));

const Uno = ({ p, x }: PC & { x: Intercambio }) => {
  const cambio = useCambio(p.id);
  const ruta = `/cierre/intercambios/${x.id}`;
  const responder = (acepta: boolean) => cambio.mutate({ metodo: 'PUT', ruta, cuerpo: { acepta } });
  const nombres = (xs: Intercambio['da']) => (xs.length ? lista(xs.map((b) => b.nombre)) : t('int.dinero'));
  return (
    <Tarjeta className="grid gap-4">
      <div>
        <p className="text-base text-suave">{t(x.meToca ? 'int.teToca' : `int.${x.estado}`)}</p>
        <h3>{t('int.entre', { de: x.de.nombre, da: nombres(x.da), con: x.con.nombre, recibe: nombres(x.recibe) })}</h3>
      </div>
      {x.prueba && <Cambia antes={x.prueba.antes} despues={x.prueba.despues} />}
      {x.meToca && (
        <>
          <p className="text-base text-suave">{t('int.siAceptas')}</p>
          <div className="flex flex-wrap gap-3">
            <Boton disabled={cambio.isPending} onClick={() => responder(true)}>{t('int.si')}</Boton>
            <Boton estilo="secundario" disabled={cambio.isPending} onClick={() => responder(false)}>{t('int.no')}</Boton>
          </div>
        </>
      )}
      {x.esMio && x.estado === 'PENDIENTE' && <p><Boton estilo="discreto" disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'DELETE', ruta })}>{t('int.retirar')}</Boton></p>}
      <Fallo error={cambio.error} />
    </Tarjeta>
  );
};

const Nuevo = ({ p, c, x }: PC & { x: PropuestaPublicada }) => {
  const yo = c.mia!.participanteId;
  const otras = x.personas.filter((y) => y.participanteId !== yo);
  const [conId, setCon] = useState(otras.length === 1 ? otras[0].participanteId : '');
  const [da, setDa] = useState<string[]>([]);
  const [recibe, setRecibe] = useState<string[]>([]);
  const cambio = useCambio(p.id);
  const cuerpo = { conId, da, recibe };
  const { data: prueba, error } = useQuery({
    queryKey: ['procesos', p.id, 'cierre', 'intercambio', c.numero, cuerpo], enabled: !!conId && da.length + recibe.length > 0,
    queryFn: () => llamar<Prueba>('POST', `/procesos/${p.id}/cierre/intercambios/prueba`, cuerpo),
  });
  const otra = otras.find((y) => y.participanteId === conId);
  const [mios, suyos] = [movibles(x.personas.find((y) => y.participanteId === yo)), movibles(otra)];
  if (!otras.length) return null;
  return (
    <Tarjeta>
      <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); cambio.mutate({ metodo: 'POST', ruta: '/cierre/intercambios', cuerpo }, { onSuccess: () => { setDa([]); setRecibe([]); } }); }}>
        <h2>{t('int.nuevo')}</h2>
        <Selector etiqueta={t('int.con')} valor={conId} cambiar={(v) => { setCon(v); setRecibe([]); }} opciones={otras.map((y) => ({ id: y.participanteId, nombre: y.nombre }))} />
        {otra && (
          <div className="grid gap-5 sm:grid-cols-2">
            {mios.length > 0 ? <Casillas titulo={t('int.das')} opciones={mios} marcadas={da} cambiar={setDa} /> : <p className="text-suave">{t('int.nadaTuyo')}</p>}
            {suyos.length > 0 ? <Casillas titulo={t('int.recibes', { nombre: otra.nombre })} opciones={suyos} marcadas={recibe} cambiar={setRecibe} /> : <p className="text-suave">{t('int.nadaSuyo', { nombre: otra.nombre })}</p>}
          </div>
        )}
        <div role="status" className="grid gap-3">
          {prueba && da.length + recibe.length > 0 && (prueba.posible ? <><h3>{t('int.quedaria')}</h3><Cambia antes={prueba.antes} despues={prueba.despues} /></> : <Nota>{t('int.noPosible')}</Nota>)}
        </div>
        <Fallo error={cambio.error ?? error} />
        <p className="text-base text-suave">{t('int.secreto', { nombre: otra?.nombre ?? t('int.esaPersona') })}</p>
        <p><Boton type="submit" disabled={cambio.isPending || !prueba?.posible || da.length + recibe.length === 0}>{t('int.proponer')}</Boton></p>
      </form>
    </Tarjeta>
  );
};

export const Intercambios = ({ p, c, x }: PC & { x: PropuestaPublicada }) => {
  const cambio = useCambio(p.id);
  const acordados = c.intercambios.filter((y) => y.estado === 'ACEPTADO');
  // Lo que espera respuesta va antes que proponer otro
  const primero = c.intercambios.some((y) => y.meToca);
  const nuevo = c.mia && x.personas.some((y) => y.participanteId === c.mia!.participanteId) && <Nuevo key={c.numero} p={p} c={c} x={x} />;
  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      {!primero && nuevo}
      <div className="grid gap-5">
        {p.miRol === 'COORDINADOR' && acordados.length > 0 && (
          <Tarjeta className="grid gap-3">
            <h2>{t(acordados.length === 1 ? 'int.acordado1' : 'int.acordadosN', { n: acordados.length })}</h2>
            <p>{t('int.incorporarAyuda')}</p>
            <p><Boton disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'POST', ruta: '/cierre/intercambios/incorporar' })}>{t('int.incorporar')}</Boton></p>
            <Fallo error={cambio.error} />
          </Tarjeta>
        )}
        {c.intercambios.map((y) => <Uno key={y.id} p={p} c={c} x={y} />)}
        {!c.intercambios.length && <p className="rounded-2xl border border-linea bg-papel px-6 py-8 text-center">{t('int.vacio')}</p>}
      </div>
      {primero && nuevo}
    </div>
  );
};
