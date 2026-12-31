import { type Bien, type Comentario, type DetalleProceso, euros } from '@coherencia/comun';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { SobreEsto } from '../alegaciones/comun.tsx';
import { consultas, llamar, urlAdjunto, useCambio } from '../api.ts';
import { AreaTexto, Boton, Cargando, Encabezado, Fallo, Tarjeta } from '../componentes.tsx';
import { NoExiste } from '../paginas/noExiste.tsx';
import { ConProceso } from '../paginas/proceso.tsx';
import { fecha, t } from '../textos/index.ts';
import { CamposBien } from './Campos.tsx';
import { type ErroresBien, formDe, leerForm } from './formulario.ts';
import { ListaDocumentos, Subir } from './Documentos.tsx';
import { editable } from './Nuevo.tsx';

type P = { p: DetalleProceso; b: Bien; puede: boolean };

const Datos = ({ p, b, puede }: P) => {
  const [f, setF] = useState(() => formDe(b));
  // La versión leída al abrir: si alguien cambia el bien mientras tanto, no se pisa
  const [version, setVersion] = useState(b.version);
  const [errores, setErrores] = useState<ErroresBien>({});
  const cambio = useCambio(p.id);
  if (!cambio.isPending && cambio.isError && version !== b.version) {
    setF(formDe(b));
    setVersion(b.version);
  }
  return (
    <form className="grid gap-5" onSubmit={(e) => {
      e.preventDefault();
      const r = leerForm(f);
      setErrores('errores' in r ? r.errores : {});
      if ('bien' in r) cambio.mutate({ metodo: 'PUT', ruta: `/bienes/${b.id}`, cuerpo: { ...r.bien, version } }, { onSuccess: () => setVersion(version + 1) });
    }}>
      <fieldset disabled={!puede} className="grid gap-5"><CamposBien procesoId={p.id} bienId={b.id} f={f} cambiar={(x) => { setF(x); cambio.reset(); }} errores={errores} herencias={p.herencias} /></fieldset>
      <Fallo error={cambio.error ?? (Object.keys(errores).length ? new Error(t('bien.revisa')) : null)} />
      {puede && <div className="flex flex-wrap items-center gap-4"><Boton type="submit" disabled={cambio.isPending}>{t('bien.guardar')}</Boton><p role="status">{cambio.isSuccess && t('bien.guardado')}</p></div>}
    </form>
  );
};

const Fotos = ({ p, b, puede }: P) => {
  const cambio = useCambio(p.id);
  const fotos = b.adjuntos.filter((x) => x.tipo === 'FOTO');
  return (
    <Tarjeta className="grid gap-4">
      <h2>{t('bien.fotos')}</h2>
      <ul className="grid gap-4 sm:grid-cols-2">
        {fotos.map((x, i) => (
          <li key={x.id}>
            <img src={urlAdjunto(p.id, x.id)} alt={t('bien.fotoDe', { n: i + 1, nombre: b.nombre })} loading="lazy" className="aspect-4/3 w-full rounded-xl bg-linea object-cover" />
            {puede && <Boton estilo="discreto" disabled={cambio.isPending} aria-label={t('bien.quitarArchivo', { nombre: x.nombre })} onClick={() => cambio.mutate({ metodo: 'DELETE', ruta: `/adjuntos/${x.id}` })}>{t('app.quitar')}</Boton>}
          </li>
        ))}
      </ul>
      {puede && <Subir procesoId={p.id} lugar={`bienes/${b.id}/adjuntos`} tipo="FOTO" />}
      <Fallo error={cambio.error} />
    </Tarjeta>
  );
};

const Catastro = ({ p, b, puede }: P) => {
  const qc = useQueryClient();
  const traer = useMutation({
    mutationFn: () => llamar<{ avisos: string[] }>('POST', `/procesos/${p.id}/bienes/${b.id}/catastro`),
    onSettled: () => qc.invalidateQueries({ queryKey: ['procesos'] }),
  });
  const c = b.catastro;
  const filas = c ? ([['cata.uso', c.uso], ['cata.superficie', c.superficieM2 && t('cata.m2', { n: c.superficieM2 })], ['cata.parcela', c.parcelaM2 && t('cata.m2', { n: c.parcelaM2 })], ['cata.anio', c.anio]] as const) : [];
  return (
    <Tarjeta className="grid gap-3">
      <h2>{t('cata.titulo')}</h2>
      {c && (
        <>
          <dl className="grid gap-1">{filas.map(([k, v]) => v && <div key={k} className="flex flex-wrap gap-x-2"><dt className="text-suave">{t(k)}:</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
          <p className="text-base text-suave">{t('cata.fuente', { fecha: fecha(c.consultadoEn) })}</p>
          {c.enlace && <p><a href={c.enlace} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center">{t('cata.sede')}</a></p>}
        </>
      )}
      {traer.data?.avisos.map((a) => <p key={a} className="rounded-xl bg-verde-claro p-3">{a}</p>)}
      <Fallo error={traer.error} />
      {puede && <p><Boton estilo="secundario" disabled={traer.isPending} onClick={() => traer.mutate()}>{t(c ? 'cata.actualizar' : 'cata.traer')}</Boton></p>}
      <p role="status">{traer.isPending && t('cata.buscando')}</p>
    </Tarjeta>
  );
};

const Comentarios = ({ p, b, puede, comentarios }: P & { comentarios: Comentario[] }) => {
  const [texto, setTexto] = useState('');
  const cambio = useCambio(p.id);
  return (
    <Tarjeta className="grid gap-4">
      <h2>{t('com.titulo')}</h2>
      <ul className="divide-y divide-linea">
        {comentarios.map((c) => (
          <li key={c.id} className="py-3">
            <p>{c.tipo === 'RECUERDO' ? `«${c.texto}»` : c.texto}</p>
            <p className="text-base text-suave">{c.autor}</p>
            {c.esMio && puede && <Boton estilo="discreto" onClick={() => cambio.mutate({ metodo: 'DELETE', ruta: `/comentarios/${c.id}` })}>{t('com.quitar')}</Boton>}
          </li>
        ))}
      </ul>
      {puede && (
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); cambio.mutate({ metodo: 'POST', ruta: `/bienes/${b.id}/comentarios`, cuerpo: { tipo: 'COMENTARIO', texto } }, { onSuccess: () => setTexto('') }); }}>
          <AreaTexto etiqueta={t('com.escribir')} required maxLength={1000} value={texto} onChange={(e) => setTexto(e.target.value)} />
          <p><Boton type="submit" estilo="secundario" disabled={cambio.isPending}>{t('com.enviar')}</Boton></p>
        </form>
      )}
      <Fallo error={cambio.error} />
    </Tarjeta>
  );
};

const Eliminar = ({ p, b }: P) => {
  const [seguro, setSeguro] = useState(false);
  const cambio = useCambio(p.id);
  const ir = useNavigate();
  return (
    <div className="grid gap-3">
      {seguro ? (
        <>
          <p>{t('bien.confirmar', { nombre: b.nombre })}</p>
          <div className="flex flex-wrap gap-3">
            <Boton estilo="secundario" disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'DELETE', ruta: `/bienes/${b.id}` }, { onSuccess: () => ir(`/procesos/${p.id}/patrimonio`, { replace: true }) })}>{t('bien.siEliminar')}</Boton>
            <Boton estilo="discreto" onClick={() => setSeguro(false)}>{t('app.cancelar')}</Boton>
          </div>
        </>
      ) : <p><Boton estilo="discreto" onClick={() => setSeguro(true)}>{t('bien.eliminar')}</Boton></p>}
      <Fallo error={cambio.error} />
    </div>
  );
};

const Contenido = ({ p, bienId }: { p: DetalleProceso; bienId: string }) => {
  const { data, error } = useQuery(consultas.inventario(p.id));
  const { state } = useLocation() as { state: { avisos?: string[] } | null };
  if (!data) return error ? <Fallo error={error} /> : <Cargando />;
  const b = data.bienes.find((x) => x.id === bienId);
  if (!b) return <NoExiste />;
  const comun = { p, b, puede: editable(p) };
  return (
    <div className="grid gap-6">
      <p><Link to={p.fase === 'BORRADOR' ? `/procesos/${p.id}/preparar/bienes` : `/procesos/${p.id}/patrimonio`}>{t('bien.volver')}</Link></p>
      <Encabezado titulo={b.nombre}>{b.netoCent !== null && <strong className="text-[2rem] leading-tight tracking-tight">{euros(b.netoCent)}</strong>}</Encabezado>
      {state?.avisos?.map((a) => <p key={a} role="alert" className="rounded-lg border-l-4 border-verde bg-verde-claro px-4 py-3 font-semibold">{a}</p>)}
      <div className="grid items-start gap-5 lg:grid-cols-[1.25fr_1fr]">
        <Tarjeta><Datos {...comun} /></Tarjeta>
        <div className="grid gap-5">
          <Fotos {...comun} />
          {b.categoria === 'INMUEBLE' && b.refCatastral && <Catastro {...comun} />}
          <Tarjeta className="grid gap-4">
            <h2>{t('bien.documentos')}</h2>
            <ListaDocumentos procesoId={p.id} documentos={b.adjuntos.filter((x) => x.tipo === 'DOCUMENTO')} puede={comun.puede} />
            {comun.puede && <Subir procesoId={p.id} lugar={`bienes/${b.id}/adjuntos`} tipo="DOCUMENTO" />}
          </Tarjeta>
          {p.fase !== 'BORRADOR' && <Tarjeta><SobreEsto p={p} bienId={b.id} /></Tarjeta>}
          {p.fase !== 'BORRADOR' && <Comentarios {...comun} comentarios={data.comentarios.filter((c) => c.bienId === b.id)} />}
        </div>
      </div>
      {comun.puede && <Eliminar {...comun} />}
    </div>
  );
};
export const FichaBien = () => {
  const { bienId = '' } = useParams();
  return <ConProceso>{(p) => (p.miRol === 'COORDINADOR' ? <Contenido key={bienId} p={p} bienId={bienId} /> : <NoExiste />)}</ConProceso>;
};
