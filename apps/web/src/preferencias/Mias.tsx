import type { DetalleProceso, MisPreferencias as Datos, Nivel } from '@coherencia/comun';
import { type Categoria, type Nivel as NivelUi, PantallaPreferencias, type Preferencias } from '@coherencia/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { consultas, ErrorApi, llamar, urlAdjunto } from '../api.ts';
import { Boton, Cargando, Fallo } from '../componentes.tsx';
import { ConProceso } from '../paginas/proceso.tsx';
import { t } from '../textos/index.ts';

const deApi = (d: Datos): Preferencias => ({
  niveles: Object.fromEntries(d.elecciones.map((x) => [x.bienId, x.nivel.toLowerCase() as NivelUi])),
  motivos: Object.fromEntries(d.elecciones.filter((x) => x.motivo).map((x) => [x.bienId, { texto: x.motivo!, compartido: x.motivoCompartido }])),
  aportacionMaxCent: d.aportacionMaxCent,
  compartiria: d.elecciones.filter((x) => x.compartiria).map((x) => x.bienId),
});
const paraApi = (v: Preferencias) => ({
  aportacionMaxCent: v.aportacionMaxCent,
  bienes: Object.entries(v.niveles).map(([bienId, n]) => ({
    bienId, nivel: n.toUpperCase() as Nivel, compartiria: v.compartiria?.includes(bienId) ?? false,
    // Lo que da igual no lleva motivo: la pantalla no lo pide ni lo enseña
    motivo: n === 'igual' ? null : v.motivos[bienId]?.texto.trim() || null, motivoCompartido: v.motivos[bienId]?.compartido ?? false,
  })),
});

const ESPERA = 800;
type Guardado = 'nada' | 'guardando' | 'guardado' | 'enviando';

const Respuesta = ({ p, d, recargar }: { p: DetalleProceso; d: Datos; recargar: () => void }) => {
  const qc = useQueryClient();
  const [valor, setValor] = useState(() => deApi(d));
  const [cambiando, setCambiando] = useState(false);
  const [guardado, setGuardado] = useState<Guardado>('nada');
  const [error, setError] = useState<Error | null>(null);
  const version = useRef(d.version);
  const ultimo = useRef(valor);
  const sucio = useRef(false);
  const cola = useRef(Promise.resolve());
  const reloj = useRef<ReturnType<typeof setTimeout>>(undefined);
  const enviado = !!d.enviadoEn;

  // De uno en uno: cada guardado parte de la versión que dejó el anterior
  const guardar = (enviar: boolean) => {
    clearTimeout(reloj.current);
    cola.current = cola.current.then(async () => {
      if (!enviar && !sucio.current) return;
      sucio.current = false;
      setGuardado(enviar ? 'enviando' : 'guardando');
      try {
        await llamar('PUT', `/procesos/${p.id}/preferencias`, { version: version.current, enviar, ...paraApi(ultimo.current) });
        version.current = (version.current ?? -1) + 1;
        setError(null);
        setGuardado(enviar ? 'nada' : 'guardado');
        if (enviar) {
          await qc.invalidateQueries({ queryKey: ['procesos'] });
          setCambiando(false);
        }
      } catch (e) {
        sucio.current = !enviar;
        setGuardado('nada');
        setError(e as Error);
      }
    });
  };
  const cambiar = (v: Preferencias) => {
    setValor(v);
    ultimo.current = v;
    if (enviado) return;
    sucio.current = true;
    clearTimeout(reloj.current);
    reloj.current = setTimeout(() => guardar(false), ESPERA);
  };
  // Al salir de la página no se pierde lo último
  const alSalir = useRef(guardar);
  alSalir.current = guardar;
  useEffect(() => () => { if (sucio.current) alSalir.current(false); }, []);

  const coordina = p.participantes.find((x) => x.rol === 'COORDINADOR');
  const otraVersion = error instanceof ErrorApi && error.codigo === 'CAMBIO_SIMULTANEO';
  return (
    <PantallaPreferencias
      proceso={{ nombre: p.nombre, coordina: coordina?.nombre ?? '', coordinaYHereda: !!coordina?.hereda, hasta: d.abierta ? (p.plazoFase ?? undefined) : undefined }}
      bienes={d.bienes.map((b) => ({ id: b.id, nombre: b.nombre, categoria: b.categoria.toLowerCase() as Categoria, valorCent: b.valorCent, foto: b.fotoId ? { url: urlAdjunto(p.id, b.fotoId), alt: b.nombre } : undefined }))}
      parteCent={d.parteCent}
      valor={valor}
      onCambio={cambiar}
      enviadoEn={cambiando ? undefined : (d.enviadoEn ?? undefined)}
      onEnviar={() => guardar(true)}
      onModificar={() => setCambiando(true)}
      lasVeraQuienCoordina={d.lasVeraQuienCoordina}
      soloLectura={!d.abierta}
      nota={
        <div className="grid gap-3">
          <p><Link to={`/procesos/${p.id}`} className="inline-flex min-h-12 items-center">{p.nombre}</Link></p>
          {d.enNombreDe && <p className="co-nota">{t('pref.enNombre', { nombre: d.enNombreDe })}</p>}
          {d.recuperadas && !enviado && <p className="co-nota">{t('pref.recuperadas')}</p>}
          {d.abierta && !d.bienes.length && <p>{t('pref.sinBienes')}</p>}
          {cambiando && (
            <div className="co-nota">
              <p>{t('pref.sigueValiendo')}</p>
              <Boton estilo="discreto" onClick={recargar}>{t('pref.descartar')}</Boton>
            </div>
          )}
          <p role="status" className="co-suave">{guardado !== 'nada' && t(`pref.${guardado}`)}</p>
          <Fallo error={error} />
          {otraVersion && <p><Boton estilo="secundario" onClick={recargar}>{t('pref.recargar')}</Boton></p>}
        </div>
      }
    />
  );
};

const Cargada = ({ p }: { p: DetalleProceso }) => {
  const [n, setN] = useState(0);
  // Sin copia guardada: al volver, se parte de lo que hay en el servidor
  const { data, error, refetch } = useQuery({ ...consultas.preferencias(p.id), gcTime: 0, refetchOnWindowFocus: false });
  useEffect(() => { document.title = `${t('fase.PREFERENCIAS')} · ${t('app.nombre')}`; }, []);
  if (!data) return <main className="mx-auto max-w-5xl px-4 py-7">{error ? <Fallo error={error} /> : <Cargando />}</main>;
  return <Respuesta key={n} p={p} d={data} recargar={() => void refetch().then(() => setN(n + 1))} />;
};
export const MisPreferencias = () => <ConProceso>{(p) => <div id="contenido"><Cargada p={p} /></div>}</ConProceso>;
