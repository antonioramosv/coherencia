import { type Borrador, type DetalleProceso, euros, type Taller } from '@coherencia/comun';
import { Anillo, tonoDe } from '@coherencia/ui';
import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { consultas, urlAdjunto, useCambio } from '../api.ts';
import { AreaTexto, Boton, Cargando, Encabezado, Fallo, Nota, Tarjeta } from '../componentes.tsx';
import { RetratoDe } from '../personas/Persona.tsx';
import { Miniatura } from '../patrimonio/Miniatura.tsx';
import { t } from '../textos/index.ts';
import { laParte } from './comun.ts';
import { Fuera } from './Fuera.tsx';

type P = { p: DetalleProceso };
type Reparto = Extract<Borrador['resultado'], { tipo: 'REPARTO' }>;
type Sin = Extract<Borrador['resultado'], { tipo: 'SIN_SOLUCION' }>;
type Persona = Reparto['personas'][number];
type Bien = Persona['bienes'][number];
type Mover = { puede: boolean; ocupado: boolean; a: (bien: Bien, persona: Persona) => void; ultimo: string | null };

const TarjetaBien = ({ p, b, de, personas, mover }: P & { b: Bien; de: Persona; personas: Persona[]; mover: Mover }) => {
  const [abierto, setAbierto] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  // Al cambiar de columna, quien usa el teclado sigue en el mismo bien
  useEffect(() => { if (mover.ultimo === b.id) boton.current?.focus(); }, [mover.ultimo, b.id]);
  const puede = mover.puede && !b.fijo;
  return (
    <li draggable={puede && !mover.ocupado} onDragStart={(e) => { e.dataTransfer.setData('text/plain', b.id); e.dataTransfer.effectAllowed = 'move'; }}
      className={`grid grid-cols-[4.5rem_1fr] items-center gap-x-3 gap-y-2 rounded-xl border border-linea bg-white p-2 ${puede ? 'cursor-grab active:cursor-grabbing' : ''}`}>
      <Miniatura foto={b.fotoId ? urlAdjunto(p.id, b.fotoId) : undefined} categoria={b.categoria} />
      <div className="min-w-0">
        <p className="leading-tight font-semibold wrap-anywhere">{b.nombre}</p>
        <p className="text-base text-suave">{euros(b.valorCent)}{b.compartido && ` · ${laParte(b.compartido.num, b.compartido.den)}`}{b.aparte && ` · ${t('prop.aparte')}`}</p>
        {b.fijo && <p className="text-base text-suave">{t('prop.fijo')}</p>}
        {puede && <button ref={boton} type="button" aria-expanded={abierto} aria-label={t('prop.moverBien', { bien: b.nombre })} onClick={() => setAbierto(!abierto)} className="min-h-8 cursor-pointer text-base text-verde underline underline-offset-4">{t('prop.mover')}</button>}
      </div>
      {abierto && (
        <div className="col-span-2 flex flex-wrap gap-2">
          {personas.filter((x) => x !== de).map((x) => (
            <button key={x.participanteId} type="button" disabled={mover.ocupado} onClick={() => mover.a(b, x)} className="min-h-11 cursor-pointer rounded-lg border-2 border-verde px-3 text-base font-semibold disabled:opacity-60">{t('prop.para', { nombre: x.nombre })}</button>
          ))}
        </div>
      )}
    </li>
  );
};

const Columna = ({ p, x, i, personas, mover }: P & { x: Persona; i: number; personas: Persona[]; mover: Mover }) => {
  const [encima, setEncima] = useState(false);
  const v = x.privado;
  return (
    <section aria-labelledby={`c-${x.participanteId}`}
      onDragOver={(e) => { if (mover.puede) { e.preventDefault(); setEncima(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setEncima(false); }}
      onDrop={(e) => {
        e.preventDefault();
        setEncima(false);
        const b = personas.filter((y) => y !== x).flatMap((y) => y.bienes).find((y) => y.id === e.dataTransfer.getData('text/plain'));
        if (b && !b.fijo) mover.a(b, x);
      }}
      className={`grid content-start gap-4 rounded-2xl border-2 bg-papel p-4 ${encima ? 'border-verde' : v?.superaLimite ? 'border-error' : 'border-transparent'}`}>
      <div className="grid grid-cols-[5.5rem_1fr] items-center gap-4">
        <Anillo total={x.parteCent} grosor={26} exceso={Math.max(0, -x.importeCent)} tramos={[
          { id: 'b', valor: Math.min(x.valorBienesCent, x.parteCent), tono: tonoDe(i) }, { id: 'd', valor: Math.max(0, x.importeCent), tono: 'dinero' },
        ]}><RetratoDe p={p} id={x.participanteId} /></Anillo>
        <div>
          <h2 id={`c-${x.participanteId}`} className="wrap-anywhere">{x.nombre}</h2>
          <p className="text-base text-suave">{t('prop.suParte', { importe: euros(x.parteCent) })}</p>
        </div>
      </div>
      <dl className="grid gap-1 [&>div]:flex [&>div]:flex-wrap [&>div]:justify-between [&>div]:gap-x-3 [&_dd]:font-semibold">
        <div><dt>{t('prop.enBienes')}</dt><dd>{euros(x.valorBienesCent)}</dd></div>
        <div className={v?.superaLimite ? 'text-error' : ''}><dt>{t(x.importeCent < 0 ? 'prop.aporta' : 'prop.recibe')}</dt><dd>{euros(Math.abs(x.importeCent))}</dd></div>
        {v && <div className="text-base text-suave"><dt>{t('prop.limite')}</dt><dd>{euros(v.aportacionMaxCent)}</dd></div>}
      </dl>
      {v && v.satisfaccion !== null && (
        <div className="grid gap-1">
          <p className="flex justify-between"><span>{t('prop.encaje')}</span><strong>{v.satisfaccion} %</strong></p>
          <span aria-hidden="true" className="block h-2.5 overflow-hidden rounded-full bg-linea"><i className="block h-full bg-verde transition-[width]" style={{ width: `${v.satisfaccion}%` }} /></span>
        </div>
      )}
      <ul className="grid gap-2">{x.bienes.map((b) => <TarjetaBien key={b.id} p={p} b={b} de={x} personas={personas} mover={mover} />)}</ul>
      {!x.bienes.length && <p className="text-suave">{t('prop.sinBienes')}</p>}
      {v && (
        <details>
          <summary className="min-h-11 cursor-pointer py-2 underline underline-offset-4">{t('prop.porque')}<span className="sr-only"> {x.nombre}</span></summary>
          <div className="grid gap-2 text-base">{v.explicacion.map((y) => <p key={y}>{y}</p>)}{v.prefiereLoDe.length > 0 && <p>{t('prop.prefiere', { nombres: new Intl.ListFormat('es').format(v.prefiereLoDe) })}</p>}</div>
        </details>
      )}
    </section>
  );
};

const SinSolucion = ({ p, r }: P & { r: Sin }) => {
  const cambio = useCambio(p.id);
  const [elegido, setElegido] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <section className="grid gap-4 rounded-2xl bg-verde p-6 text-white lg:p-8">
        <h2 className="text-[1.6rem]">{t('prop.sinSolucion')}</h2>
        {r.faltaCent !== null && <p className="text-[2.4rem] leading-tight font-bold tracking-tight">{t('prop.faltan', { importe: euros(r.faltaCent) })}</p>}
        {r.causas.map((x) => <p key={x}>{x}</p>)}
      </section>
      <Tarjeta className="grid gap-5">
        <h2>{t('prop.salidas')}</h2>
        {r.porAportaciones && (
          <div className="grid gap-2">
            {r.salidas.map((x) => <p key={x}>{x}</p>)}
            {r.aportacionPedida ? <p role="status" className="font-semibold">{t('prop.aportacionPedida')}</p> : <><p><Boton disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'POST', ruta: '/propuesta/aportaciones' })}>{t('prop.pedirAportacion')}</Boton></p><p className="text-base text-suave">{t('prop.pedirAportacionAyuda')}</p></>}
          </div>
        )}
        {!r.porAportaciones && r.salidas.map((x) => <p key={x}>{x}</p>)}
        {r.vender.length > 0 && (
          <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (elegido) cambio.mutate({ metodo: 'PUT', ruta: `/propuesta/destinos/${elegido}`, cuerpo: { destino: 'VENDER', motivo } }); }}>
            <h3>{t('prop.venderTitulo')}</h3>
            <div className="flex flex-wrap gap-2">
              {r.vender.map(({ bienes }) => {
                const id = bienes[0].id;
                return <button key={id} type="button" aria-pressed={elegido === id} onClick={() => setElegido(id)} className={`min-h-12 cursor-pointer rounded-lg border-2 px-4 font-semibold ${elegido === id ? 'border-verde bg-verde text-white' : 'border-linea bg-white hover:border-verde'}`}>{new Intl.ListFormat('es').format(bienes.map((b) => b.nombre))}</button>;
              })}
            </div>
            {elegido && <><AreaTexto etiqueta={t('pref.motivo')} ayuda={t('prop.motivoVisible')} required maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} /><p><Boton type="submit" estilo="secundario" disabled={cambio.isPending}>{t('prop.vender')}</Boton></p></>}
          </form>
        )}
        <Fallo error={cambio.error} />
      </Tarjeta>
    </div>
  );
};

const Publicar = ({ p, b, r }: P & { b: Borrador; r: Reparto }) => {
  const cambio = useCambio(p.id);
  const [motivo, setMotivo] = useState('');
  return (
    <Tarjeta>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); cambio.mutate({ metodo: 'POST', ruta: '/propuesta/publicar', cuerpo: { version: b.version, motivo: b.ajustada ? motivo : null } }); }}>
        {!r.publicable && <h2>{t('prop.noPublicable')}</h2>}
        {r.publicable ? (
          <>
            <p>{t('prop.publicarAyuda')}</p>
            {b.ajustada && <AreaTexto etiqueta={t('prop.motivoAjuste')} ayuda={t('prop.motivoVisible')} required maxLength={1000} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}
            <p><Boton type="submit" disabled={cambio.isPending}>{t('prop.publicar')}</Boton></p>
          </>
        ) : <ul className="grid gap-1 font-semibold text-error">{r.problemas.map((x) => <li key={x}>{x}</li>)}</ul>}
        <Fallo error={cambio.error} />
      </form>
    </Tarjeta>
  );
};

/** Bienes que se podrían compartir. Quien coordina no sabe quién falta por contestar ni quién dice que no. */
const Compartir = ({ p, d, r }: P & { d: Taller; r: Reparto }) => {
  const cambio = useCambio(p.id);
  const nuevas = r.compartir.filter((o) => !d.preguntas.some((x) => x.bienId === o.bienId));
  if (!nuevas.length && !d.preguntas.length) return null;
  return (
    <Tarjeta className="grid gap-4">
      <h2>{t('prop.compartir')}</h2>
      {nuevas.map((o) => (
        <div key={o.bienId} className="grid gap-2">
          <p>{o.texto}</p>
          <p><Boton estilo="secundario" disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'POST', ruta: '/propuesta/compartir', cuerpo: { bienId: o.bienId } })}>{t('prop.preguntar')}</Boton></p>
        </div>
      ))}
      {d.preguntas.map((x) => <p key={x.bienId}><strong>{x.bien}</strong>: {t(`prop.${x.estado}`)}</p>)}
      <Fallo error={cambio.error} />
    </Tarjeta>
  );
};

const Tablero = ({ p, d, b, r }: P & { d: Taller; b: Borrador; r: Reparto }) => {
  const cambio = useCambio(p.id);
  const [ultimo, setUltimo] = useState<string | null>(null);
  const [dicho, setDicho] = useState('');
  const mover: Mover = {
    puede: d.puedeAjustar && b.alDia && r.personas.length > 1, ocupado: cambio.isPending, ultimo,
    a: (bien, persona) => {
      setUltimo(null);
      cambio.mutate({ metodo: 'PUT', ruta: '/propuesta/mover', cuerpo: { version: b.version, bienId: bien.id, participanteId: persona.participanteId } }, {
        onSuccess: () => { setUltimo(bien.id); setDicho(t('prop.movido', { bien: bien.nombre, nombre: persona.nombre })); },
      });
    },
  };
  const avisos: ReactNode[] = [
    !d.puedeAjustar && t('prop.tambienHeredas'), !r.optimo && !b.ajustada && t('prop.noOptima'), r.dependeDeVentas && t('prop.ventas'), ...r.avisos,
  ].filter(Boolean);
  return (
    <>
      <p role="status" className="sr-only">{dicho}</p>
      {cambio.error && <Fallo error={cambio.error} />}
      <div className="grid items-start gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,17.5rem),1fr))]">
        {r.personas.map((x, i) => <Columna key={x.participanteId} p={p} x={x} i={i} personas={r.personas} mover={mover} />)}
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {b.alDia && <Publicar key={b.version} p={p} b={b} r={r} />}
        {avisos.length > 0 && <Tarjeta><h2>{t('prop.avisos')}</h2><ul className="mt-2 grid list-disc gap-2 pl-5">{avisos.map((x) => <li key={String(x)}>{x}</li>)}</ul></Tarjeta>}
        <Compartir p={p} d={d} r={r} />
        <Fuera p={p} />
      </div>
    </>
  );
};

/** Quien coordina calcula, ajusta y publica. */
export const ZonaTaller = ({ p, sobre }: P & { sobre?: ReactNode }) => {
  const { data: d, error } = useQuery(consultas.taller(p.id));
  const cambio = useCambio(p.id);
  if (!d) return error ? <Fallo error={error} /> : <Cargando />;
  const b = d.borrador;
  const r = b?.resultado;
  const conjunto = r?.tipo === 'REPARTO' ? r.conjunto : null;
  const calcular = (preferirConjunto: boolean) => cambio.mutate({ metodo: 'POST', ruta: '/propuesta/calcular', cuerpo: { preferirConjunto } });
  return (
    <div className="grid gap-6">
      <Encabezado titulo={t('fase.PROPUESTA')} sobre={sobre}>
        {!d.faltanDecisiones && <Boton estilo={b?.alDia ? 'secundario' : 'principal'} disabled={cambio.isPending} onClick={() => calcular(conjunto?.elegido ?? false)}>{t(cambio.isPending ? 'prop.calculando' : b ? 'prop.recalcular' : 'prop.calcular')}</Boton>}
      </Encabezado>
      {cambio.error && <Fallo error={cambio.error} />}
      {d.faltanDecisiones && <Nota>{t('prop.faltanDecisiones')}</Nota>}
      {b && !b.alDia && <Nota>{t('prop.desfasada')}</Nota>}
      {!b && !d.faltanDecisiones && <p>{t(d.versiones.length ? 'prop.vacioOtra' : 'prop.vacio')}</p>}
      {conjunto && (
        <Tarjeta className="flex flex-wrap items-center gap-4">
          <p className="mr-auto max-w-prose">{conjunto.texto}</p>
          <Boton estilo="secundario" disabled={cambio.isPending} onClick={() => calcular(!conjunto.elegido)}>{t(conjunto.elegido ? 'prop.porSeparado' : 'prop.enConjunto')}</Boton>
        </Tarjeta>
      )}
      {b && r?.tipo === 'REPARTO' && <Tablero p={p} d={d} b={b} r={r} />}
      {r?.tipo === 'SIN_SOLUCION' && <SinSolucion key={b!.version} p={p} r={r} />}
      {r?.tipo !== 'REPARTO' && <Fuera p={p} />}
    </div>
  );
};
