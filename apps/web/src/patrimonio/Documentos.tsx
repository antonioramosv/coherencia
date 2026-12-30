import type { Adjunto, DetalleProceso, Inventario } from '@coherencia/comun';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { subirArchivo, urlAdjunto, useCambio } from '../api.ts';
import { Boton, Fallo, Tarjeta } from '../componentes.tsx';
import { fecha, t } from '../textos/index.ts';
import { ElegirArchivo } from './Nuevo.tsx';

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
      {!foto && <Casilla marcada={paraTodos} cambiar={setParaTodos} />}
      <ElegirArchivo key={n} etiqueta={t(foto ? 'bien.anadirFoto' : 'bien.anadirDocumento')} ayuda={t(foto ? 'bien.fotoAyuda' : lugar.startsWith('bienes') ? 'bien.documentosAyuda' : 'docs.herenciaAyuda')}
        acepta={`image/jpeg,image/png,image/webp${foto ? '' : ',application/pdf'}`} alElegir={(f) => f && subir.mutate(f)} />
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
                <Boton estilo="discreto" disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'PATCH', ruta: `/adjuntos/${x.id}`, cuerpo: { paraTodos: !x.paraTodos } })}>{t(x.paraTodos ? 'docs.reservar' : 'docs.compartir', { nombre: x.nombre })}</Boton>
                <Boton estilo="discreto" disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'DELETE', ruta: `/adjuntos/${x.id}` })}>{t('bien.quitarArchivo', { nombre: x.nombre })}</Boton>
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
export const Documentos = ({ p, inv, puede = false }: { p: DetalleProceso; inv: Inventario; puede?: boolean }) => {
  const deBienes = inv.bienes.map((b) => ({ b, suyos: b.adjuntos.filter((x) => x.tipo === 'DOCUMENTO') })).filter((x) => x.suyos.length);
  if (!puede && !deBienes.length && !inv.documentos.length) return null;
  return (
    <Tarjeta className="grid gap-5">
      <h2>{t('docs.titulo')}</h2>
      {p.herencias.map((h) => {
        const suyos = inv.documentos.filter((x) => x.herenciaId === h.id);
        return (puede || suyos.length > 0) && (
          <section key={h.id} className="grid gap-2">
            <h3>{h.nombre}</h3>
            <ListaDocumentos procesoId={p.id} documentos={suyos} puede={puede} />
            {puede && <Subir procesoId={p.id} lugar={`herencias/${h.id}/documentos`} tipo="DOCUMENTO" />}
          </section>
        );
      })}
      {deBienes.map(({ b, suyos }) => (
        <section key={b.id}>
          <h3>{b.nombre}</h3>
          <ListaDocumentos procesoId={p.id} documentos={suyos} />
        </section>
      ))}
    </Tarjeta>
  );
};
