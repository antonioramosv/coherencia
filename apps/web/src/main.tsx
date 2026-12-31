import { QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes } from 'react-router';
import { cliente, consultas, llamar } from './api.ts';
import { Boton, Cargando, Fallo } from './componentes.tsx';
import './estilos.css';
import { DetalleAlegacion } from './alegaciones/Detalle.tsx';
import { ListaAlegaciones } from './alegaciones/Lista.tsx';
import { NuevaAlegacion } from './alegaciones/Nueva.tsx';
import { Confirmar, Entrar, Invitacion } from './paginas/acceso.tsx';
import { Lista, Nueva } from './paginas/lista.tsx';
import { NoExiste } from './paginas/noExiste.tsx';
import { Preparar } from './paginas/preparar.tsx';
import { Actividad, ConProceso, Proceso } from './paginas/proceso.tsx';
import { MisPreferencias } from './preferencias/Mias.tsx';
import { Seguimiento } from './preferencias/Seguimiento.tsx';
import { PaginaVoluntad } from './voluntad/Condiciones.tsx';
import { NuevoBien } from './patrimonio/Nuevo.tsx';
import { FichaBien } from './patrimonio/Ficha.tsx';
import { Gestion } from './patrimonio/Gestion.tsx';
import { Inventario } from './patrimonio/Inventario.tsx';
import { Cuenta } from './cuenta/Cuenta.tsx';
import { ConfirmarCorreo, DeshacerCorreo, EliminarCuenta } from './cuenta/desdeCorreo.tsx';
import { Condiciones, PieLegal, Privacidad } from './cuenta/Legal.tsx';
import { t, usarIdioma } from './textos/index.ts';

const Marco = () => {
  const yo = useQuery(consultas.yo).data;
  const qc = useQueryClient();
  const salir = useMutation({ mutationFn: () => llamar('POST', '/acceso/salir'), onSuccess: () => { qc.clear(); location.assign('/entrar'); } });
  if (yo) usarIdioma(yo.idioma);
  return (
    <>
      <a href="#contenido" className="sr-only focus:not-sr-only focus:absolute focus:bg-papel focus:p-3">{t('app.saltar')}</a>
      <header className="bg-verde text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 px-4 py-2">
          <Link to="/" className="inline-flex min-h-12 items-center gap-2.5 text-[1.5rem] font-bold lowercase tracking-tight text-white no-underline"><img src="/simbolo-claro.svg" alt="" className="size-7" />{t('app.nombre')}</Link>
          {yo && (
            <div className="flex items-center gap-2">
              <Link to="/cuenta" className="inline-flex min-h-12 items-center px-2 text-white">{yo.nombre ?? t('cuenta.titulo')}</Link>
              <button type="button" onClick={() => salir.mutate()} className="min-h-12 cursor-pointer px-2 underline underline-offset-4">{t('app.salir')}</button>
            </div>
          )}
        </div>
      </header>
      <Outlet />
      <PieLegal />
    </>
  );
};
const Pagina = () => <main id="contenido" className="mx-auto max-w-5xl px-4 py-7"><Outlet /></main>;
/** La pantalla de quien hereda trae su propia cabecera y ocupa todo el ancho. */
const Patrimonio = () => (
  <ConProceso>
    {(p) => (p.miRol === 'COORDINADOR'
      ? <main id="contenido" className="mx-auto max-w-5xl px-4 py-7"><p className="mb-5"><Link to={`/procesos/${p.id}`}>{p.nombre}</Link></p><Gestion p={p} /></main>
      : <div id="contenido"><Inventario p={p} /></div>)}
  </ConProceso>
);

const ConSesion = () => {
  const yo = useQuery(consultas.yo);
  if (yo.isPending) return <Cargando />;
  if (yo.error) return <><Fallo error={yo.error} /><Boton estilo="secundario" onClick={() => void yo.refetch()}>{t('app.volver')}</Boton></>;
  return yo.data ? <Outlet /> : <Navigate to="/entrar" replace />;
};

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <QueryClientProvider client={cliente}>
      <BrowserRouter>
        <Routes>
          <Route element={<Marco />}>
            <Route element={<ConSesion />}>
              <Route path="procesos/:procesoId/patrimonio" element={<Patrimonio />} />
              <Route path="procesos/:procesoId/preferencias" element={<MisPreferencias />} />
            </Route>
            <Route element={<Pagina />}>
            <Route path="entrar" element={<Entrar />} />
            <Route path="entrar/confirmar" element={<Confirmar />} />
            <Route path="invitacion" element={<Invitacion />} />
            <Route path="privacidad" element={<Privacidad />} />
            <Route path="condiciones" element={<Condiciones />} />
            <Route path="cuenta/correo" element={<ConfirmarCorreo />} />
            <Route path="cuenta/deshacer" element={<DeshacerCorreo />} />
            <Route path="cuenta/eliminar" element={<EliminarCuenta />} />
            <Route element={<ConSesion />}>
              <Route index element={<Lista />} />
              <Route path="nueva" element={<Nueva />} />
              <Route path="cuenta" element={<Cuenta />} />
              <Route path="procesos/:procesoId" element={<Proceso />} />
              <Route path="procesos/:procesoId/actividad" element={<Actividad />} />
              <Route path="procesos/:procesoId/voluntad" element={<PaginaVoluntad />} />
              <Route path="procesos/:procesoId/preferencias/seguimiento" element={<Seguimiento />} />
              <Route path="procesos/:procesoId/alegaciones" element={<ListaAlegaciones />} />
              <Route path="procesos/:procesoId/alegaciones/nueva" element={<NuevaAlegacion />} />
              <Route path="procesos/:procesoId/alegaciones/:alegacionId" element={<DetalleAlegacion />} />
              <Route path="procesos/:procesoId/bienes/nuevo/:que" element={<NuevoBien />} />
              <Route path="procesos/:procesoId/bienes/:bienId" element={<FichaBien />} />
              <Route path="procesos/:procesoId/preparar/:paso" element={<Preparar />} />
            </Route>
            <Route path="*" element={<NoExiste />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
