import type { Alegacion, DetalleProceso } from '@coherencia/comun';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { consultas } from '../api.ts';
import { Cargando, Enlace, Fallo, Tarjeta, Titulo } from '../componentes.tsx';
import { ConProceso } from '../paginas/proceso.tsx';
import { t } from '../textos/index.ts';
import { enCurso, Filas, meToca, puedeAlegar } from './comun.tsx';

const Contenido = ({ p }: { p: DetalleProceso }) => {
  const { data, error } = useQuery(consultas.alegaciones(p.id));
  const grupo = (titulo: string, xs: Alegacion[]) => xs.length > 0 && <Tarjeta><h2>{titulo}</h2><Filas p={p} xs={xs} /></Tarjeta>;
  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <p><Link to={`/procesos/${p.id}`}>{p.nombre}</Link></p>
      <Titulo>{t('ale.titulo')}</Titulo>
      <p>{t('ale.intro')}</p>
      {puedeAlegar(p) ? <p><Enlace a={`/procesos/${p.id}/alegaciones/nueva`}>{t('ale.presentar')}</Enlace></p> : p.miRol !== 'OBSERVADOR' && <p>{t('ale.cerradaFase')}</p>}
      {!data ? (error ? <Fallo error={error} /> : <Cargando />) : data.length === 0 ? <p>{t('ale.ninguna')}</p> : (
        <>
          {grupo(t('ale.esperan'), data.filter(meToca))}
          {grupo(t('ale.enCurso'), data.filter((x) => !meToca(x) && enCurso(x)))}
          {grupo(t('ale.terminadas'), data.filter((x) => !meToca(x) && !enCurso(x)))}
          <p><a href={`/api/procesos/${p.id}/alegaciones/historial`} className="inline-flex min-h-12 items-center">{t('ale.historial')}</a><span className="block text-base text-suave">{t('ale.historialAyuda')}</span></p>
        </>
      )}
    </div>
  );
};
export const ListaAlegaciones = () => <ConProceso>{(p) => <Contenido p={p} />}</ConProceso>;
