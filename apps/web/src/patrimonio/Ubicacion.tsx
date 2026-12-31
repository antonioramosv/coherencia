import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { consultas } from '../api.ts';
import { Boton, Cargando, Selector } from '../componentes.tsx';
import { t } from '../textos/index.ts';
import type { FormBien } from './formulario.ts';

const Mapa = lazy(() => import('./Mapa.tsx'));

/** Dónde está un bien: en uno de los inmuebles o en un punto del mapa. */
export const Ubicacion = ({ procesoId, bienId, f, cambiar }: { procesoId: string; bienId?: string; f: FormBien; cambiar: (f: FormBien) => void }) => {
  const { data } = useQuery(consultas.inventario(procesoId));
  const [abierto, setAbierto] = useState(false);
  const situado = f.lat !== null && f.lon !== null;
  const casas = (data?.bienes ?? []).filter((b) => b.categoria === 'INMUEBLE' && b.lat !== null && b.id !== bienId);
  const en = casas.find((b) => b.lat === f.lat && b.lon === f.lon);
  return (
    <fieldset className="grid gap-3">
      <legend className="font-semibold">{t('ubi.titulo')} <span className="font-normal text-suave">{t('app.opcional')}</span></legend>
      {f.categoria !== 'INMUEBLE' && casas.length > 0 && (
        <Selector etiqueta={t('ubi.en')} vacio={t('ubi.otro')} opcional valor={en?.id ?? ''} opciones={casas}
          cambiar={(id) => { const c = casas.find((b) => b.id === id); cambiar({ ...f, lat: c?.lat ?? null, lon: c?.lon ?? null }); }} />
      )}
      <p role="status">{situado ? (en ? t('ubi.esta', { nombre: en.nombre }) : t('ubi.puesta')) : t('ubi.ninguna')}</p>
      <div className="flex flex-wrap gap-x-5">
        <Boton estilo="discreto" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>{t(abierto ? 'ubi.cerrar' : 'ubi.mapa')}</Boton>
        {situado && <Boton estilo="discreto" onClick={() => cambiar({ ...f, lat: null, lon: null })}>{t('ubi.quitar')}</Boton>}
      </div>
      {abierto && (
        <>
          <p>{t('ubi.toca')}</p>
          <Suspense fallback={<Cargando />}><Mapa etiqueta={t('ubi.titulo')} marcas={situado ? [{ id: 'aqui', nombre: f.nombre || t('ubi.titulo'), lat: f.lat!, lon: f.lon! }] : []} alTocar={(p) => cambiar({ ...f, ...p })} /></Suspense>
        </>
      )}
    </fieldset>
  );
};
