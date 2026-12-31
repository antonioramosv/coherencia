import type { Adjunto, DetalleProceso } from '@coherencia/comun';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { consultas, subirArchivo, urlAdjunto, useCambio } from '../api.ts';
import { Boton, Cargando, Fallo, Tarjeta, Titulo } from '../componentes.tsx';
import { fecha, t } from '../textos/index.ts';
import { ConProceso } from '../paginas/proceso.tsx';
import { editable, ElegirArchivo } from './Nuevo.tsx';

type Lugar = Parameters<typeof subirArchivo>[1];
const Casilla = ({ marcada, cambiar }: { marcada: boolean; cambiar: (v: boolean) => void }) => (
  <label className="flex min-h-12 cursor-pointer items-center gap-3">
    <input type="checkbox" className="size-5 shrink-0 accent-verde" checked={marcada} onChange={(e) => cambiar(e.target.checked)} />
    {t('bien.paraTodos')}
  </label>
);

export const Subir = ({ procesoId, lugar, tipo }: { procesoId: string; lugar: Lugar; tipo: Adjunto['tipo'] }) => {
  const foto = tipo === 'FOTO';
  // Un documento empieza reservado: compartirlo es una decisión, no un descuido
  const [paraTodos, setParaTodos] = useState(foto);
  const [n, setN] = useState(0);
  const qc = useQueryClient();
  const subir = useMutation({
    mutationFn: (archivo: File) => subirArchivo(procesoId, lugar, tipo, archivo, paraTodos),
    onSettled: () => { setN(n + 1); void qc.invalidateQueries({ queryKey: ['procesos'] }); },
  });
  return (
    <div className="grid gap-3">
      <ElegirArchivo key={n} etiqueta={t(foto ? 'bien.anadirFoto' : 'bien.anadirDocumento')} ayuda={t(foto ? 'bien.fotoAyuda' : 'bien.documentosAyuda')}
        acepta={`image/jpeg,image/png,image/webp${foto ? '' : ',application/pdf'}`} alElegir={(f) => f && subir.mutate(f)} />
      {!foto && <Casilla marcada={paraTodos} cambiar={setParaTodos} />}
      <p role="status">{subir.isPending && t('bien.subiendo')}</p>
      <Fallo error={subir.error} />
    </div>
  );
};

export const ListaDocumentos = ({ procesoId, documentos, puede = false }: { procesoId: string; documentos: Adjunto[]; puede?: boolean }) => {
  const cambio = useCambio(procesoId);
  return (
    <>
      <ul className="divide-y divide-linea">
        {documentos.map((x) => (
          <li key={x.id} className="py-1">
            <a href={urlAdjunto(procesoId, x.id)} className="inline-flex min-h-12 items-center wrap-anywhere">{x.nombre}</a>
            <span className="text-base text-suave"> · {fecha(x.creadoEn)}{!x.paraTodos && ` · ${t('bien.soloCoordina')}`}</span>
            {puede && (
              <div className="flex flex-wrap gap-x-5">
                <Boton estilo="discreto" aria-label={`${t(x.paraTodos ? 'docs.reservarCorto' : 'docs.compartirCorto')}: ${x.nombre}`} disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'PATCH', ruta: `/adjuntos/${x.id}`, cuerpo: { paraTodos: !x.paraTodos } })}>{t(x.paraTodos ? 'docs.reservarCorto' : 'docs.compartirCorto')}</Boton>
                <Boton estilo="discreto" aria-label={t('bien.quitarArchivo', { nombre: x.nombre })} disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'DELETE', ruta: `/adjuntos/${x.id}` })}>{t('app.quitar')}</Boton>
              </div>
            )}
          </li>
        ))}
      </ul>
      <Fallo error={cambio.error} />
    </>
  );
};

/** Los documentos de cada herencia y los de todos sus bienes, juntos para consultarlos. */
export const PaginaDocumentos = () => <ConProceso>{(p) => <Documentos p={p} />}</ConProceso>;
const Documentos = ({ p }: { p: DetalleProceso }) => {
  const { data: inv, error } = useQuery(consultas.inventario(p.id));
  if (!inv) return error ? <Fallo error={error} /> : <Cargando />;
  const puede = editable(p);
  const deBienes = inv.bienes.map((b) => ({ b, suyos: b.adjuntos.filter((x) => x.tipo === 'DOCUMENTO') })).filter((x) => x.suyos.length);
  const vacio = !puede && !deBienes.length && !inv.documentos.length;
  return (
    <div className="grid gap-7">
      <Titulo>{t('docs.titulo')}</Titulo>
      {vacio && <p>{t('docs.nada')}</p>}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {p.herencias.map((h) => {
          const suyos = inv.documentos.filter((x) => x.herenciaId === h.id);
          return (puede || suyos.length > 0) && (
            <Tarjeta key={h.id}>
              <section className="grid gap-3">
                <h2>{h.nombre}</h2>
                <ListaDocumentos procesoId={p.id} documentos={suyos} puede={puede} />
                {puede && <Subir procesoId={p.id} lugar={`herencias/${h.id}/documentos`} tipo="DOCUMENTO" />}
              </section>
            </Tarjeta>
          );
        })}
        {deBienes.map(({ b, suyos }) => (
          <Tarjeta key={b.id}>
            <h2>{b.nombre}</h2>
            <ListaDocumentos procesoId={p.id} documentos={suyos} />
          </Tarjeta>
        ))}
      </div>
    </div>
  );
};
