import { type DetalleProceso, type Deuda, euros, type Inventario, leerEuros } from '@coherencia/comun';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Pendientes } from '../alegaciones/comun.tsx';
import { consultas, llamar, urlAdjunto, useCambio } from '../api.ts';
import { AreaTexto, Boton, Campo, Cargando, Encabezado, Enlace, Fallo, nombreDe, Nota, Tarjeta } from '../componentes.tsx';
import { FormularioHerencia, NuevaPersona } from '../paginas/personas.tsx';
import { fecha, t } from '../textos/index.ts';
import { SelectorHerencia } from './Campos.tsx';
import { Pestanas } from '../marco.tsx';
import { Miniatura } from './Miniatura.tsx';
import { interpretar, type Importacion } from './csv.ts';
import { MapaBienes } from './MapaBienes.tsx';
import { editable, ElegirArchivo } from './Nuevo.tsx';

type P = { p: DetalleProceso; inv: Inventario };

const haceUnAnio = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);
/** Una fila por bien: se recorre con la vista mejor que una rejilla de tarjetas. */
const Bienes = ({ p, inv }: P) => {
  const conAlegacion = new Set(useQuery({ ...consultas.alegaciones(p.id), enabled: p.fase !== 'BORRADOR' }).data?.filter((x) => x.bloquea).map((x) => x.bienId));
  return (
    <ul className="overflow-hidden rounded-2xl border border-linea">
      {inv.bienes.map((b) => {
        const foto = b.adjuntos.find((x) => x.tipo === 'FOTO');
        const notas = [b.faltas.length > 0 && t('pat.falta', { cosas: b.faltas.map((x) => t(`falta.${x}`)).join(', ') }), b.fechaValor && b.fechaValor < haceUnAnio && t('pat.valorAntiguo', { fecha: fecha(b.fechaValor) })].filter(Boolean);
        return (
          <li key={b.id} className="relative grid grid-cols-[4.5rem_1fr] items-center gap-x-5 gap-y-1 border-b border-linea p-3 last:border-b-0 hover:bg-papel sm:grid-cols-[6rem_1fr_auto] lg:grid-cols-[6rem_1.3fr_1fr_9rem] lg:pr-6">
            <span className="row-span-3 self-start lg:row-span-1"><Miniatura foto={foto && urlAdjunto(p.id, foto.id)} categoria={b.categoria} /></span>
            <span>
              <h3><Link className="no-underline after:absolute after:inset-0 hover:underline" to={`/procesos/${p.id}/bienes/${b.id}`}>{b.nombre}</Link></h3>
              <span className="text-base text-suave">{[t(`cat.${b.categoria}`), p.herencias.length > 1 && b.herencias.map((h) => nombreDe(p, h.herenciaId)).join(', ')].filter(Boolean).join(' · ')}</span>
            </span>
            <span className="col-start-2 text-base text-suave lg:col-start-3">
              {conAlegacion.has(b.id) && <strong className="block text-tinta">{t('pat.alegacionAbierta')}</strong>}
              {notas.map((x) => <span key={String(x)} className="block">{x}</span>)}
            </span>
            {b.netoCent !== null && <strong className="col-start-2 text-[1.2rem] whitespace-nowrap sm:col-start-3 sm:row-start-1 sm:text-right lg:col-start-4">{euros(b.netoCent)}</strong>}
          </li>
        );
      })}
    </ul>
  );
};

const Deudas = ({ p, inv, puede }: P & { puede: boolean }) => {
  const [f, setF] = useState({ herenciaId: p.herencias[0].id, concepto: '', importe: '' });
  const [mal, setMal] = useState(false);
  const cambio = useCambio(p.id);
  return (
    <div className="grid items-start gap-8 lg:grid-cols-2">
      <ul className="divide-y divide-linea">
        {inv.deudas.map((d: Deuda) => (
          <li key={d.id} className="flex flex-wrap items-center gap-x-5 py-2">
            <span className="mr-auto">{d.concepto}{p.herencias.length > 1 && <span className="block text-base text-suave">{nombreDe(p, d.herenciaId)}</span>}</span>
            <strong>{euros(d.importeCent)}</strong>
            {puede && <Boton estilo="discreto" aria-label={t('deudas.eliminar', { nombre: d.concepto })} disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'DELETE', ruta: `/deudas/${d.id}` })}>{t('app.eliminar')}</Boton>}
          </li>
        ))}
        {!inv.deudas.length && <li className="py-2">{t('deudas.nada')}</li>}
      </ul>
      {puede && (
        <Tarjeta><form className="grid gap-4" onSubmit={(e) => {
          e.preventDefault();
          const importeCent = leerEuros(f.importe);
          setMal(!importeCent);
          if (importeCent) cambio.mutate({ metodo: 'POST', ruta: '/deudas', cuerpo: { herenciaId: f.herenciaId, concepto: f.concepto, importeCent } }, { onSuccess: () => setF({ ...f, concepto: '', importe: '' }) });
        }}>
          <SelectorHerencia herencias={p.herencias} valor={f.herenciaId} cambiar={(herenciaId) => setF({ ...f, herenciaId })} />
          <Campo etiqueta={t('deudas.concepto')} required maxLength={120} autoComplete="off" value={f.concepto} onChange={(e) => setF({ ...f, concepto: e.target.value })} />
          <Campo etiqueta={t('deudas.importe')} required inputMode="decimal" maxLength={20} autoComplete="off" value={f.importe} onChange={(e) => setF({ ...f, importe: e.target.value })} error={mal ? t('bien.valorMal') : null} />
          <p><Boton type="submit" estilo="secundario" disabled={cambio.isPending}>{t('deudas.anadir')}</Boton></p>
          <p className="text-base text-suave">{t('deudas.intro')}</p>
          <Fallo error={cambio.error} />
        </form></Tarjeta>
      )}
    </div>
  );
};

const Importar = ({ p, cerrar }: { p: DetalleProceso; cerrar: () => void }) => {
  const [herenciaId, setHerencia] = useState(p.herencias[0].id);
  const [texto, setTexto] = useState<string | null>(null);
  const cambio = useCambio(p.id);
  const r: Importacion | null = texto === null ? null : interpretar(texto, herenciaId);
  const leer = async (f: File | null) => {
    cambio.reset();
    if (!f) return setTexto(null);
    const datos = await f.arrayBuffer();
    // Excel suele guardar en Windows-1252
    try { setTexto(new TextDecoder('utf-8', { fatal: true }).decode(datos)); } catch { setTexto(new TextDecoder('windows-1252').decode(datos)); }
  };
  const listo = r && !r.fallo && !r.errores.length && r.bienes.length > 0;
  return (
    <Tarjeta className="grid gap-4">
      <h2>{t('imp.titulo')}</h2>
      <p>{t('imp.intro')}</p>
      <SelectorHerencia herencias={p.herencias} valor={herenciaId} cambiar={setHerencia} />
      <ElegirArchivo etiqueta={t('imp.archivo')} acepta=".csv,text/csv" alElegir={(f) => void leer(f)} />
      <div role="status" className="grid gap-2">
        {r?.fallo && <p className="font-semibold text-error">{t(r.fallo)}</p>}
        {!!r?.errores.length && (
          <>
            <p className="font-semibold text-error">{t('imp.errores')}</p>
            <ul className="list-disc pl-6">{r.errores.slice(0, 20).map((e) => <li key={e.fila}>{t('imp.fila', { n: e.fila, motivo: t(e.motivo) })}</li>)}</ul>
          </>
        )}
        {listo && (
          <>
            <p>{r.bienes.length === 1 ? t('imp.uno') : t('imp.revisa', { n: r.bienes.length })}</p>
            <ul className="max-h-72 divide-y divide-linea overflow-auto" tabIndex={0} aria-label={t('imp.titulo')}>{r.bienes.map((b, i) => <li key={i} className="py-1">{b.nombre} · {t(`cat.${b.categoria}`)}{b.valorCent != null && ` · ${euros(b.valorCent)}`}</li>)}</ul>
          </>
        )}
      </div>
      <Fallo error={cambio.error} />
      <div className="flex flex-wrap gap-3">
        {listo && <Boton disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'POST', ruta: '/bienes/importacion', cuerpo: { bienes: r.bienes } }, { onSuccess: cerrar })}>{t('imp.boton')}</Boton>}
        <Boton estilo="discreto" onClick={cerrar}>{t('app.cancelar')}</Boton>
      </div>
    </Tarjeta>
  );
};

/** Cambia de fase. `useCambio` vuelve a pedir el proceso, y la pantalla se adapta. */
export const useFase = (procesoId: string, alTerminar?: () => void) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (cuerpo: { a: 'INVENTARIO' | 'PREFERENCIAS' | 'PROPUESTA'; plazoDias?: number; motivo?: string }) => llamar('POST', `/procesos/${procesoId}/fase`, cuerpo),
    onSuccess: alTerminar,
    onSettled: () => qc.invalidateQueries({ queryKey: ['procesos'] }),
  });
};

/** Cada cosa que impide cerrar el inventario, con la forma de arreglarla. */
const PorResolver = ({ p, inv, x }: P & { x: Inventario['pendientes'][number] }) => {
  const [abierto, setAbierto] = useState(false);
  const cerrar = () => setAbierto(false);
  const bien = inv.bienes.find((b) => b.id === x.bienId);
  if (bien) return <Link className="inline-flex min-h-12 items-center" to={`/procesos/${p.id}/bienes/${bien.id}`}>{t(x.codigo === 'USUFRUCTO_SIN_VALOR' ? 'seg.usufructo' : 'seg.sinValor', { nombre: bien.nombre })}</Link>;
  if (x.codigo === 'CONDICIONES_CONTRADICTORIAS') return <Link to={`/procesos/${p.id}/voluntad`}>{x.mensaje}</Link>;
  if (x.codigo === 'TERRITORIO_SIN_REPARTO') {
    const h = p.herencias.find((y) => y.id === x.herenciaId)!;
    return (
      <div className="grid gap-3">
        <p>{t(h.territorio === 'NO_LO_SE' ? 'seg.territorioFalta' : 'seg.territorioFuera', { nombre: h.nombre })}</p>
        {abierto ? <FormularioHerencia p={p} h={h} cerrar={cerrar} /> : <p><Boton estilo="secundario" onClick={() => setAbierto(true)}>{t('herencia.editar', { nombre: h.nombre })}</Boton></p>}
      </div>
    );
  }
  if (x.codigo === 'REPRESENTANTE_CON_INTERES') return (
    <div className="grid gap-3">
      <p>{t('seg.interes', { nombre: nombreDe(p, x.participanteId) })}</p>
      {abierto ? <NuevaPersona p={p} representaA={x.participanteId} cerrar={cerrar} /> : <p><Boton estilo="secundario" onClick={() => setAbierto(true)}>{t('seg.otroRepresentante')}</Boton></p>}
    </div>
  );
  return <p>{t('pat.vacio')}</p>;
};

const Seguimiento = ({ p, inv }: P) => {
  const [motivo, setMotivo] = useState('');
  const fase = useFase(p.id);
  const faltan = inv.pendientes.filter((x) => x.codigo === 'SIN_CONFIRMAR');
  const otros = inv.pendientes.filter((x) => !['SIN_CONFIRMAR', 'ALEGACION_PENDIENTE'].includes(x.codigo));
  const bloqueado = inv.pendientes.length > faltan.length;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div className="grid gap-5">
      <Tarjeta>
        <Pendientes p={p} />
      </Tarjeta>
      {otros.length > 0 && (
        <Tarjeta className="grid gap-4">
          <h2>{t('seg.resolver')}</h2>
          <ul className="grid gap-4">{otros.map((x) => <li key={`${x.codigo}${x.bienId ?? x.herenciaId ?? x.participanteId ?? x.mensaje ?? ''}`}><PorResolver p={p} inv={inv} x={x} /></li>)}</ul>
        </Tarjeta>
      )}
      </div>
      <Tarjeta className="grid gap-4">
        <h2>{t('seg.titulo')}</h2>
        {faltan.length ? <ul className="list-disc pl-6">{faltan.map((x) => <li key={x.participanteId}>{t('seg.pendiente', { nombre: nombreDe(p, x.participanteId) })}</li>)}</ul> : <p>{t('seg.todos')}</p>}
        <p>{t('seg.avanzarAyuda')}</p>
        {bloqueado ? <Nota>{t('seg.faltan')}</Nota> : (
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); fase.mutate({ a: 'PREFERENCIAS', ...(faltan.length ? { motivo } : {}) }); }}>
            {faltan.length > 0 && <AreaTexto etiqueta={t('seg.motivo')} ayuda={t('seg.motivoAyuda')} required maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}
            <p><Boton type="submit" disabled={fase.isPending}>{t('seg.avanzar')}</Boton></p>
          </form>
        )}
        <Fallo error={fase.error} />
      </Tarjeta>
    </div>
  );
};

const Reabrir = ({ p, inv }: P) => {
  const fase = useFase(p.id);
  return (
    <Tarjeta className="grid max-w-2xl gap-3">
      <p className="font-semibold">{t('seg.cerrado', { n: inv.versionCongelada ?? 1 })}</p>
      <p>{t('seg.reabrirAyuda')}</p>
      <Fallo error={fase.error} />
      <p><Boton estilo="secundario" disabled={fase.isPending} onClick={() => fase.mutate({ a: 'INVENTARIO' })}>{t('seg.reabrir')}</Boton></p>
    </Tarjeta>
  );
};

export const AbrirInventario = ({ p }: { p: DetalleProceso }) => {
  const ir = useNavigate();
  const [dias, setDias] = useState('14');
  const fase = useFase(p.id, () => void ir(`/procesos/${p.id}`));
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); fase.mutate({ a: 'INVENTARIO', plazoDias: Number(dias) }); }}>
      <p>{t('revision.abrirAyuda')}</p>
      <Campo etiqueta={t('revision.plazo')} ayuda={t('revision.plazoAyuda')} type="number" min={1} max={180} required value={dias} onChange={(e) => setDias(e.target.value)} />
      <Fallo error={fase.error} />
      <p><Boton type="submit" disabled={fase.isPending}>{t('revision.abrir')}</Boton></p>
    </form>
  );
};

const DONDE = ['bancos', 'seguros', 'testamento', 'inmuebles', 'vehiculos', 'otros'] as const;
/** Todo el patrimonio, para quien coordina. Sirve también sin llegar a iniciar un reparto. */
export const Gestion = ({ p }: { p: DetalleProceso }) => {
  const { data: inv, error } = useQuery(consultas.inventario(p.id));
  const [importando, setImportando] = useState(false);
  const [consulta] = useSearchParams();
  if (!inv) return error ? <Fallo error={error} /> : <Cargando />;
  const puede = editable(p);
  const conCierre = p.fase === 'INVENTARIO' || p.fase === 'PREFERENCIAS' || p.fase === 'PROPUESTA';
  const vistas = [
    { id: '', texto: t('pat.bienes') }, { id: 'mapa', texto: t('mapa.titulo') }, { id: 'deudas', texto: t('deudas.titulo') },
    ...(conCierre ? [{ id: 'cierre', texto: <>{t('pat.cierre')}{p.fase === 'INVENTARIO' && inv.pendientes.length > 0 && <span className="min-w-7 rounded-full bg-verde-claro px-2 text-center text-base">{inv.pendientes.length}</span>}</> }] : []),
  ];
  const ver = vistas.find((x) => x.id === consulta.get('ver'))?.id ?? '';
  return (
    <div className="grid gap-7">
      <Encabezado titulo={t('pat.titulo')}>
        <p className="sm:text-right">
          <span className="block text-base text-suave">{[t('pat.total'), inv.sinValor > 0 && t('pat.sinValor', { n: inv.sinValor })].filter(Boolean).join(' · ')}</span>
          <strong className="text-[2rem] leading-tight tracking-tight">{euros(inv.totalCent)}</strong>
        </p>
      </Encabezado>
      <Pestanas etiqueta={t('pat.titulo')} actual={ver} vistas={vistas} />
      {ver === '' && (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            {puede && <Enlace a={`/procesos/${p.id}/bienes/nuevo/inmueble`}>{t('pat.inmueble')}</Enlace>}
            {puede && <Enlace a={`/procesos/${p.id}/bienes/nuevo/otro`} estilo="secundario">{t('pat.otro')}</Enlace>}
            {puede && <Boton estilo="discreto" aria-expanded={importando} onClick={() => setImportando(!importando)}>{t('pat.importar')}</Boton>}
            {inv.bienes.length > 0 && <a href={`/api/procesos/${p.id}/inventario/pdf`} className="inline-flex min-h-12 items-center lg:ml-auto">{t('pat.pdf')}</a>}
          </div>
          {importando && <Importar p={p} cerrar={() => setImportando(false)} />}
          {inv.bienes.length ? <Bienes p={p} inv={inv} /> : <p className="rounded-2xl border border-linea bg-papel px-6 py-10 text-center">{t('pat.vacio')}</p>}
          {puede && (
            <details>
              <summary className="inline-flex min-h-12 cursor-pointer items-center underline underline-offset-4">{t('pat.donde')}</summary>
              <ul className="list-disc space-y-1.5 pl-6">{DONDE.map((x) => <li key={x}>{t(`donde.${x}`)}</li>)}</ul>
            </details>
          )}
        </>
      )}
      {ver === 'mapa' && <MapaBienes procesoId={p.id} bienes={inv.bienes} abrir={(b) => <Link className="inline-flex min-h-12 items-center" to={`/procesos/${p.id}/bienes/${b.id}`}>{t('pat.abrir', { nombre: b.nombre })}</Link>} />}
      {ver === 'deudas' && <Deudas p={p} inv={inv} puede={puede} />}
      {ver === 'cierre' && (p.fase === 'INVENTARIO' ? <Seguimiento p={p} inv={inv} /> : <Reabrir p={p} inv={inv} />)}
    </div>
  );
};
