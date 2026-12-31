import { useQuery } from '@tanstack/react-query';
import { Link, useMatch } from 'react-router';
import { consultas, habiaSesion } from '../api.ts';
import { t } from '../textos/index.ts';

/** Si toca la página de inicio. Se enseña sin esperar a la API, salvo que la última vez hubiera sesión. */
export const useEnInicio = () => {
  const { data } = useQuery(consultas.yo);
  return !!useMatch('/') && !data && (data === null || !habiaSesion());
};

export const Apartados = () => (
  <nav aria-label={t('inicio.apartados')}>
    <ul className="flex justify-center gap-x-10">
      {([['funciona', 'inicio.funciona'], ['simulador', 'sim.titulo'], ['garantias', 'inicio.garantias']] as const).map(([id, texto]) => (
        <li key={id}><a href={`#${id}`} className="inline-flex min-h-12 items-center text-white/85 no-underline hover:text-white hover:underline">{t(texto)}</a></li>
      ))}
    </ul>
  </nav>
);
export const Accesos = () => (
  <div className="flex items-center gap-x-1 sm:gap-x-3">
    <Link to="/entrar" className="inline-flex min-h-12 items-center rounded-lg px-3 font-semibold text-white no-underline hover:bg-white/15 sm:px-4">{t('entrar.titulo')}</Link>
    <Link to="/registro" className="inline-flex min-h-12 items-center rounded-lg bg-white px-3 font-semibold text-verde no-underline hover:bg-verde-claro sm:px-5">{t('inicio.registro')}</Link>
  </div>
);
