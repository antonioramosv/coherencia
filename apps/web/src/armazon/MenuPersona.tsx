import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Yo } from '@coherencia/comun';
import { Link } from 'react-router';
import { llamar } from '../api.ts';
import { Retrato } from '../personas/Persona.tsx';
import { t } from '../textos/index.ts';
import { useDesplegable } from './desplegable.ts';

export const urlMiFoto = (yo: Yo) => yo.foto && `/api/yo/foto?v=${yo.foto}`;
const fila = 'flex min-h-12 w-full cursor-pointer items-center px-5 text-left no-underline hover:bg-verde-claro';

export const MenuPersona = ({ yo }: { yo: Yo }) => {
  const { abierto, caja, boton } = useDesplegable();
  const qc = useQueryClient();
  const salir = useMutation({ mutationFn: () => llamar('POST', '/acceso/salir'), onSuccess: () => { qc.clear(); location.assign('/entrar'); } });
  const nombre = yo.nombre ?? t('cuenta.titulo');
  return (
    <div {...caja} className="relative">
      <button {...boton} aria-controls="menu-persona" className="flex min-h-12 cursor-pointer items-center gap-2.5 rounded-full py-1 pr-1 pl-1 font-semibold hover:bg-white/15 sm:pr-4">
        <Retrato nombre={yo.nombre ?? yo.email} url={urlMiFoto(yo)} className="size-10 text-base" />
        <span className="sr-only max-w-40 truncate sm:not-sr-only">{nombre}</span>
      </button>
      <div id="menu-persona" hidden={!abierto} className="absolute top-full right-0 z-[1100] mt-2 w-64 rounded-xl border border-linea bg-white py-2 text-tinta shadow-xl">
        <ul>
          <li><Link to="/" className={fila}>{t('app.inicio')}</Link></li>
          <li><Link to="/cuenta" className={fila}>{t('cuenta.titulo')}</Link></li>
          {yo.administra && <li><Link to="/admin" className={fila}>{t('admin.titulo')}</Link></li>}
          <li className="mt-2 border-t border-linea pt-2"><button type="button" onClick={() => salir.mutate()} className={fila}>{t('app.salir')}</button></li>
        </ul>
      </div>
    </div>
  );
};
