import type { BuscarDireccion, InmuebleCatastro, ResultadoCatastro } from '@coherencia/comun';
import { useMutation } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { ErrorApi, llamar } from '../api.ts';
import { Boton, Campo, Cargando, Fallo, Opciones, Selector } from '../componentes.tsx';
import { t } from '../textos/index.ts';
import { PROVINCIAS } from './provincias.ts';

const Mapa = lazy(() => import('./Mapa.tsx'));
type Via = Exclude<BuscarDireccion['via'], string>;
const detalle = (i: InmuebleCatastro) =>
  [i.planta && t('bus.plantaPuerta', { planta: i.planta, puerta: i.puerta ?? '-' }), i.uso, i.superficieM2 && t('cata.m2', { n: i.superficieM2 }), i.anio].filter(Boolean).join(' · ');

/** Encuentra un inmueble en el Catastro por dirección, referencia o mapa. */
export const Buscador = ({ procesoId, alElegir, aMano }: { procesoId: string; alElegir: (i: InmuebleCatastro) => void; aMano: () => void }) => {
  const [modo, setModo] = useState<'direccion' | 'referencia' | 'mapa'>('direccion');
  const [d, setD] = useState({ provincia: '', municipio: '', via: '', numero: '', planta: '', puerta: '' });
  const [referencia, setReferencia] = useState('');
  const [filtro, setFiltro] = useState('');
  const buscar = useMutation({
    mutationFn: ({ ruta, cuerpo }: { ruta: string; cuerpo: unknown }) => llamar<{ resultado: ResultadoCatastro }>('POST', `/procesos/${procesoId}/catastro/${ruta}`, cuerpo),
    onMutate: () => setFiltro(''),
  });
  const porDireccion = (cambios: Partial<Omit<BuscarDireccion, 'via'>> & { via?: Via | string } = {}) =>
    buscar.mutate({ ruta: 'direccion', cuerpo: { ...d, ...cambios } });
  const [via, setVia] = useState<Via | null>(null);
  const porReferencia = (r: string) => buscar.mutate({ ruta: 'referencia', cuerpo: { referencia: r } });
  const poner = (k: keyof typeof d) => (e: { target: { value: string } }) => { if (k !== 'numero' && k !== 'planta' && k !== 'puerta') setVia(null); setD({ ...d, [k]: e.target.value }); };
  const r = buscar.data?.resultado;

  return (
    <div className="grid items-start gap-x-12 gap-y-6 lg:grid-cols-2">
      <div className="grid gap-6">
      <Opciones titulo={t('bus.como')} nombre="modo" valor={modo} cambiar={(m) => { setModo(m); buscar.reset(); }}
        opciones={(['direccion', 'referencia', 'mapa'] as const).map((valor) => ({ valor, texto: t(`bus.${valor}`) }))} />
      {modo === 'direccion' && (
        <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); porDireccion(via ? { via } : {}); }}>
          <Selector etiqueta={t('bus.provincia')} vacio={t('bus.elegirProvincia')} valor={d.provincia} cambiar={(provincia) => { setVia(null); setD({ ...d, provincia }); }} opciones={PROVINCIAS.map((p) => ({ id: p, nombre: p }))} />
          <Campo etiqueta={t('bus.municipio')} required maxLength={80} autoComplete="off" value={d.municipio} onChange={poner('municipio')} />
          <Campo etiqueta={t('bus.via')} required maxLength={120} autoComplete="off" value={d.via} onChange={poner('via')} />
          <div className="grid grid-cols-3 gap-3">
            <Campo etiqueta={t('bus.numero')} required inputMode="numeric" pattern="\d{1,4}" maxLength={4} autoComplete="off" value={d.numero} onChange={poner('numero')} />
            <Campo etiqueta={t('bus.planta')} maxLength={10} autoComplete="off" value={d.planta} onChange={poner('planta')} />
            <Campo etiqueta={t('bus.puerta')} maxLength={10} autoComplete="off" value={d.puerta} onChange={poner('puerta')} />
          </div>
          <Boton type="submit" disabled={buscar.isPending}>{t('bus.buscar')}</Boton>
        </form>
      )}
      {modo === 'referencia' && (
        <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); porReferencia(referencia); }}>
          <Campo etiqueta={t('bien.referencia')} ayuda={t('bien.referenciaAyuda')} required maxLength={40} autoComplete="off" autoCapitalize="characters" value={referencia} onChange={(e) => setReferencia(e.target.value)} />
          <Boton type="submit" disabled={buscar.isPending}>{t('bus.buscar')}</Boton>
        </form>
      )}
      {modo === 'mapa' && (
        <div className="grid gap-2">
          <p>{t('bus.tocaMapa')}</p>
          <Suspense fallback={<Cargando />}><Mapa etiqueta={t('bus.mapa')} alTocar={(p) => !buscar.isPending && buscar.mutate({ ruta: 'punto', cuerpo: p })} /></Suspense>
        </div>
      )}
      <div>
        <p className="text-suave">{t('bus.manoAyuda')}</p>
        <Boton estilo="discreto" onClick={aMano}>{t('bus.mano')}</Boton>
      </div>
      </div>
      <div className="grid gap-4">
      <div role="status">{buscar.isPending && <p>{t('cata.buscando')}</p>}</div>
      <Fallo error={buscar.error instanceof ErrorApi ? buscar.error : null} />

      {r?.tipo === 'ELEGIR_VIA' && (
        <section className="grid gap-2">
          <h2>{t('bus.eligeVia')}</h2>
          {r.vias.map((v) => (
            <p key={`${v.tipo} ${v.nombre}`}><Boton estilo="secundario" onClick={() => { setVia(v); setD({ ...d, via: `${v.tipo} ${v.nombre}` }); porDireccion({ via: v }); }}>{v.tipo} {v.nombre}</Boton></p>
          ))}
        </section>
      )}
      {r?.tipo === 'OTRO_NUMERO' && (
        <section className="grid gap-2">
          <h2>{t('bus.otroNumero')}</h2>
          <div className="flex flex-wrap gap-2">
            {r.numeros.map((numero) => <Boton key={numero} estilo="secundario" onClick={() => { setD({ ...d, numero }); porDireccion({ numero, ...(via ? { via } : {}) }); }}>{numero}</Boton>)}
          </div>
        </section>
      )}
      {r?.tipo === 'PARCELAS' && (r.parcelas.length === 0 ? <p>{t('bus.nadaPunto')}</p> : (
        <section className="grid gap-2">
          <h2>{t('bus.elige')}</h2>
          {r.parcelas.map((p) => (
            <button key={p.referencia} type="button" onClick={() => porReferencia(p.referencia)} className="min-h-12 cursor-pointer rounded-xl border-2 border-linea bg-white p-3 text-left hover:border-verde">
              {p.direccion} <span className="block text-base text-suave">{t('bus.cerca', { n: Math.round(p.distanciaM) })}</span>
            </button>
          ))}
        </section>
      ))}
      {r?.tipo === 'INMUEBLES' && (
        <section className="grid gap-3">
          <h2>{r.inmuebles.length === 1 ? t('bus.encontrado') : t('bus.elige')}</h2>
          {!r.coincideDetalle && <p>{t('bus.sinDetalle')}</p>}
          {r.inmuebles.length > 6 && <Campo etiqueta={t('bus.filtrar')} autoComplete="off" value={filtro} onChange={(e) => setFiltro(e.target.value)} />}
          <ul className="grid gap-2">
            {r.inmuebles.filter((i) => `${i.planta ?? ''} ${i.puerta ?? ''} ${i.direccion}`.toLowerCase().includes(filtro.trim().toLowerCase())).slice(0, 60).map((i) => (
              <li key={i.referencia}>
                <button type="button" onClick={() => alElegir(i)} className="w-full min-h-12 cursor-pointer rounded-xl border-2 border-linea bg-white p-3 text-left hover:border-verde">
                  <strong>{i.direccion}</strong>
                  <span className="block text-base text-suave">{detalle(i)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      </div>
    </div>
  );
};
