import { type Bien, type DetalleProceso, type Deuda, euros, type Inventario, leerEuros } from '@coherencia/comun';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Pendientes } from '../alegaciones/comun.tsx';
import { consultas, llamar, urlAdjunto, useCambio } from '../api.ts';
import { AreaTexto, Boton, Campo, Cargando, Enlace, Fallo, nombreDe, Tarjeta, Titulo } from '../componentes.tsx';
import { FormularioHerencia, NuevaPersona } from '../paginas/personas.tsx';
import { fecha, t } from '../textos/index.ts';
import { SelectorHerencia } from './Campos.tsx';
import { Documentos } from './Documentos.tsx';
import { interpretar, type Importacion } from './csv.ts';
import { MapaBienes } from './MapaBienes.tsx';
import { editable, ElegirArchivo } from './Nuevo.tsx';

type P = { p: DetalleProceso; inv: Inventario };

const haceUnAnio = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);
const Bienes = ({ p, inv }: P) => {
  const conAlegacion = new Set(useQuery(consultas.alegaciones(p.id)).data?.filter((x) => x.bloquea).map((x) => x.bienId));
  const foto = (b: Bien) => b.adjuntos.find((x) => x.tipo === 'FOTO');
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {inv.bienes.map((b) => (
        <li key={b.id}>
          <Tarjeta className="flex h-full flex-col gap-2">
            {foto(b) && <img src={urlAdjunto(p.id, foto(b)!.id)} alt="" loading="lazy" className="aspect-4/3 w-full rounded-xl bg-linea object-cover" />}
            <h3><Link to={`/procesos/${p.id}/bienes/${b.id}`}>{b.nombre}</Link></h3>
            <p>{t(`cat.${b.categoria}`)}{b.netoCent !== null && <> · <strong>{euros(b.netoCent)}</strong></>}</p>
            {conAlegacion.has(b.id) && <p className="rounded-xl bg-verde-claro p-2 font-semibold">{t('pat.alegacionAbierta')}</p>}
            {b.fechaValor && b.fechaValor < haceUnAnio && <p className="text-base text-suave">{t('pat.valorAntiguo', { fecha: fecha(b.fechaValor) })}</p>}
            <p className="text-base text-suave">{b.faltas.length ? t('pat.falta', { cosas: b.faltas.map((x) => t(`falta.${x}`)).join(', ') }) : t('pat.completo')}</p>
          </Tarjeta>
        </li>
      ))}
    </ul>
  );
};

const Deudas = ({ p, inv, puede }: P & { puede: boolean }) => {
  const [f, setF] = useState({ herenciaId: p.herencias[0].id, concepto: '', importe: '' });
  const [mal, setMal] = useState(false);
  const cambio = useCambio(p.id);
  return (
    <Tarjeta className="grid gap-4">
      <h2>{t('deudas.titulo')}</h2>
      <p>{t('deudas.intro')}</p>
      <ul className="divide-y divide-linea">
        {inv.deudas.map((d: Deuda) => (
          <li key={d.id} className="py-2">
            {d.concepto}: <strong>{euros(d.importeCent)}</strong>{p.herencias.length > 1 && <span className="text-suave"> · {nombreDe(p, d.herenciaId)}</span>}
            {puede && <div><Boton estilo="discreto" disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'DELETE', ruta: `/deudas/${d.id}` })}>{t('deudas.eliminar', { nombre: d.concepto })}</Boton></div>}
          </li>
        ))}
      </ul>
      {puede && (
        <form className="grid gap-4" onSubmit={(e) => {
          e.preventDefault();
          const importeCent = leerEuros(f.importe);
          setMal(!importeCent);
          if (importeCent) cambio.mutate({ metodo: 'POST', ruta: '/deudas', cuerpo: { herenciaId: f.herenciaId, concepto: f.concepto, importeCent } }, { onSuccess: () => setF({ ...f, concepto: '', importe: '' }) });
        }}>
          <SelectorHerencia herencias={p.herencias} valor={f.herenciaId} cambiar={(herenciaId) => setF({ ...f, herenciaId })} />
          <Campo etiqueta={t('deudas.concepto')} required maxLength={120} autoComplete="off" value={f.concepto} onChange={(e) => setF({ ...f, concepto: e.target.value })} />
          <Campo etiqueta={t('deudas.importe')} required inputMode="decimal" maxLength={20} autoComplete="off" value={f.importe} onChange={(e) => setF({ ...f, importe: e.target.value })} error={mal ? t('bien.valorMal') : null} />
          <p><Boton type="submit" estilo="secundario" disabled={cambio.isPending}>{t('deudas.anadir')}</Boton></p>
        </form>
      )}
      <Fallo error={cambio.error} />
    </Tarjeta>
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
    <>
      <Tarjeta>
        <Pendientes p={p} />
      </Tarjeta>
      {otros.length > 0 && (
        <Tarjeta className="grid gap-4">
          <h2>{t('seg.resolver')}</h2>
          <ul className="grid gap-4">{otros.map((x) => <li key={`${x.codigo}${x.bienId ?? x.herenciaId ?? x.participanteId ?? x.mensaje ?? ''}`}><PorResolver p={p} inv={inv} x={x} /></li>)}</ul>
        </Tarjeta>
      )}
      <Tarjeta className="grid gap-4">
        <h2>{t('seg.titulo')}</h2>
        {faltan.length ? <ul className="list-disc pl-6">{faltan.map((x) => <li key={x.participanteId}>{t('seg.pendiente', { nombre: nombreDe(p, x.participanteId) })}</li>)}</ul> : <p>{t('seg.todos')}</p>}
        <p>{t('seg.avanzarAyuda')}</p>
        {bloqueado ? <p className="rounded-xl bg-verde-claro p-3 font-semibold">{t('seg.faltan')}</p> : (
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); fase.mutate({ a: 'PREFERENCIAS', ...(faltan.length ? { motivo } : {}) }); }}>
            {faltan.length > 0 && <AreaTexto etiqueta={t('seg.motivo')} ayuda={t('seg.motivoAyuda')} required maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}
            <p><Boton type="submit" disabled={fase.isPending}>{t('seg.avanzar')}</Boton></p>
          </form>
        )}
        <Fallo error={fase.error} />
      </Tarjeta>
    </>
  );
};

const Reabrir = ({ p, inv }: P) => {
  const fase = useFase(p.id);
  return (
    <Tarjeta className="grid gap-3">
      <p>{t('seg.cerrado', { n: inv.versionCongelada ?? 1 })}</p>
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
  if (!inv) return error ? <Fallo error={error} /> : <Cargando />;
  const puede = editable(p);
  return (
    <div className="grid gap-6">
      <Titulo>{t('pat.titulo')}</Titulo>
      <p>{t('pat.intro', { nombre: p.herencias.map((h) => h.fallecidoNombre).join(', ') })}</p>
      <Tarjeta>
        <p className="text-suave">{t('pat.total')}</p>
        <p className="font-serif text-[2rem] font-semibold">{euros(inv.totalCent)}</p>
        <p className="text-base text-suave">{t('pat.totalAyuda')} {inv.sinValor > 0 && t('pat.sinValor', { n: inv.sinValor })}</p>
      </Tarjeta>
      {puede && (
        <div className="flex flex-wrap gap-3">
          <Enlace a={`/procesos/${p.id}/bienes/nuevo/inmueble`}>{t('pat.inmueble')}</Enlace>
          <Enlace a={`/procesos/${p.id}/bienes/nuevo/otro`} estilo="secundario">{t('pat.otro')}</Enlace>
          <Boton estilo="secundario" aria-expanded={importando} onClick={() => setImportando(!importando)}>{t('pat.importar')}</Boton>
        </div>
      )}
      {importando && <Importar p={p} cerrar={() => setImportando(false)} />}
      {(p.fase === 'PREFERENCIAS' || p.fase === 'PROPUESTA') && <Reabrir p={p} inv={inv} />}
      {p.fase === 'INVENTARIO' && <Seguimiento p={p} inv={inv} />}
      <MapaBienes procesoId={p.id} bienes={inv.bienes} abrir={(b) => <Link className="inline-flex min-h-12 items-center" to={`/procesos/${p.id}/bienes/${b.id}`}>{t('pat.abrir', { nombre: b.nombre })}</Link>} />
      {inv.bienes.length ? <Bienes p={p} inv={inv} /> : <p>{t('pat.vacio')}</p>}
      <Documentos p={p} inv={inv} puede={puede} />
      <Deudas p={p} inv={inv} puede={puede} />
      {p.fase !== 'BORRADOR' && <p><Link to={`/procesos/${p.id}/voluntad`} className="inline-flex min-h-12 items-center">{t('vol.titulo')}</Link></p>}
      <details className="rounded-2xl border border-linea bg-papel p-5">
        <summary className="flex min-h-12 cursor-pointer items-center font-semibold">{t('pat.donde')}</summary>
        <ul className="list-disc space-y-2 pl-6">{DONDE.map((x) => <li key={x}>{t(`donde.${x}`)}</li>)}</ul>
      </details>
      {inv.bienes.length > 0 && <p><a href={`/api/procesos/${p.id}/inventario/pdf`} className="inline-flex min-h-12 items-center">{t('pat.pdf')}</a></p>}
    </div>
  );
};
