import { type Bien, euros } from '@coherencia/comun';
import { lazy, type ReactNode, Suspense, useState } from 'react';
import { urlAdjunto } from '../api.ts';
import { Cargando, Tarjeta } from '../componentes.tsx';
import { Miniatura } from './Miniatura.tsx';
import { t } from '../textos/index.ts';

const Mapa = lazy(() => import('./Mapa.tsx'));

/** Todos los bienes con ubicación, con vista previa al pulsar su chincheta, y la lista de los que no la tienen. */
export const MapaBienes = ({ procesoId, bienes, abrir }: { procesoId: string; bienes: Bien[]; abrir: (b: Bien) => ReactNode }) => {
  const [elegidos, setElegidos] = useState<string[]>([]);
  const marcas = bienes.flatMap((b) => (b.lat !== null && b.lon !== null ? [{ id: b.id, nombre: b.nombre, lat: b.lat, lon: b.lon, contorno: b.catastro?.contorno }] : []));
  const sin = bienes.filter((b) => b.lat === null && b.categoria !== 'DINERO');
  if (!marcas.length) return <p>{t('mapa.vacio')}</p>;
  const vistos = bienes.filter((b) => elegidos.includes(b.id));
  return (
    <section className="grid items-start gap-6 lg:grid-cols-[1.7fr_1fr]">
      <Suspense fallback={<Cargando />}><Mapa etiqueta={t('mapa.titulo')} marcas={marcas} alElegir={setElegidos} elegidos={elegidos} /></Suspense>
      <div className="grid gap-4">
      <div role="status">
        {vistos.length === 0 ? <p className="text-suave">{t('mapa.pulsa')}</p> : (
          <ul className="grid gap-3">
            {vistos.map((b) => {
              const foto = b.adjuntos.find((x) => x.tipo === 'FOTO');
              return (
                <li key={b.id}>
                  <Tarjeta className="flex h-full items-center gap-4">
                    <span className="w-24 shrink-0"><Miniatura foto={foto && urlAdjunto(procesoId, foto.id)} categoria={b.categoria} /></span>
                    <div className="min-w-0">
                      <h3>{b.nombre}</h3>
                      <p>{t(`cat.${b.categoria}`)}{b.netoCent !== null && <> · <strong>{euros(b.netoCent)}</strong></>}</p>
                      {abrir(b)}
                    </div>
                  </Tarjeta>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {sin.length > 0 && (
        <details className="rounded-2xl border border-linea bg-papel p-5">
          <summary className="flex min-h-12 cursor-pointer items-center font-semibold">{t('mapa.sin', { n: sin.length })}</summary>
          <ul className="divide-y divide-linea">{sin.map((b) => <li key={b.id} className="flex flex-wrap items-center gap-x-4 py-1"><span>{b.nombre}</span>{abrir(b)}</li>)}</ul>
        </details>
      )}
      </div>
    </section>
  );
};
