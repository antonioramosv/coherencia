import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { type ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router';
import { cliente, consultas } from './api.ts';
import { Boton, Cargando, Fallo } from './componentes.tsx';
import './estilos.css';
import { PaginaAcuerdo } from './acuerdo/Acuerdo.tsx';
import { DetalleAlegacion } from './alegaciones/Detalle.tsx';
import { ListaAlegaciones } from './alegaciones/Lista.tsx';
import { NuevaAlegacion } from './alegaciones/Nueva.tsx';
import { PaginaMensajes } from './mensajes/Mensajes.tsx';
import { Marco, MarcoProceso, Pagina } from './marco.tsx';
import { AbrirAdministracion, Administracion } from './administracion/Administracion.tsx';
import { Confirmar, Entrar, Invitacion, Registro } from './paginas/acceso.tsx';
import { Lista, Nueva } from './paginas/lista.tsx';
import { NoExiste } from './paginas/noExiste.tsx';
import { Preparar } from './paginas/preparar.tsx';
import { Actividad, ConProceso, Proceso } from './paginas/proceso.tsx';
import { MisPreferencias } from './preferencias/Mias.tsx';
import { PaginaPropuesta } from './propuesta/Propuesta.tsx';
import { Seguimiento } from './preferencias/Seguimiento.tsx';
import { PaginaSimulador } from './simulador/Simulador.tsx';
import { PaginaVoluntad } from './voluntad/Condiciones.tsx';
import { PaginaDocumentos } from './patrimonio/Documentos.tsx';
import { NuevoBien } from './patrimonio/Nuevo.tsx';
import { FichaBien } from './patrimonio/Ficha.tsx';
import { Gestion } from './patrimonio/Gestion.tsx';
import { Inventario } from './patrimonio/Inventario.tsx';
import { useEnInicio } from './inicio/cabecera.tsx';
import { Inicio } from './inicio/Inicio.tsx';
import { Contacto } from './contacto/Contacto.tsx';
import { Cuenta } from './cuenta/Cuenta.tsx';
import { PaginaDemo } from './demo/Demo.tsx';
import { ConfirmarCorreo, DeshacerCorreo, EliminarCuenta } from './cuenta/desdeCorreo.tsx';
import { Condiciones, Privacidad } from './cuenta/Legal.tsx';
import { t } from './textos/index.ts';

const Patrimonio = () => <ConProceso>{(p) => (p.miRol === 'COORDINADOR' ? <Gestion p={p} /> : <Inventario p={p} />)}</ConProceso>;

const ConSesion = ({ children }: { children?: ReactNode }) => {
  const yo = useQuery(consultas.yo);
  if (yo.isPending) return <main className="p-5"><Cargando /></main>;
  if (yo.error) return <main className="p-5"><Fallo error={yo.error} /><Boton estilo="secundario" onClick={() => void yo.refetch()}>{t('app.volver')}</Boton></main>;
  return yo.data ? children ?? <Outlet /> : <Navigate to="/entrar" replace />;
};

/** Sin sesión, la página de inicio. Con ella, sus herencias. */
const Raiz = () => (useEnInicio() ? <Inicio /> : <Pagina><ConSesion><Lista /></ConSesion></Pagina>);

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <QueryClientProvider client={cliente}>
      <BrowserRouter>
        <Routes>
          <Route element={<Marco />}>
            <Route element={<ConSesion />}>
              <Route path="procesos/:procesoId" element={<MarcoProceso />}>
                <Route index element={<Proceso />} />
                <Route path="patrimonio" element={<Patrimonio />} />
                <Route path="documentos" element={<PaginaDocumentos />} />
                <Route path="bienes/nuevo/:que" element={<NuevoBien />} />
                <Route path="bienes/:bienId" element={<FichaBien />} />
                <Route path="voluntad" element={<PaginaVoluntad />} />
                <Route path="preferencias" element={<MisPreferencias />} />
                <Route path="preferencias/seguimiento" element={<Seguimiento />} />
                <Route path="simulador" element={<PaginaSimulador />} />
                <Route path="propuesta" element={<PaginaPropuesta />} />
                <Route path="acuerdo" element={<PaginaAcuerdo />} />
                <Route path="alegaciones" element={<ListaAlegaciones />} />
                <Route path="alegaciones/nueva" element={<NuevaAlegacion />} />
                <Route path="alegaciones/:alegacionId" element={<DetalleAlegacion />} />
                <Route path="mensajes" element={<PaginaMensajes />} />
                <Route path="mensajes/:conversacionId" element={<PaginaMensajes />} />
                <Route path="actividad" element={<Actividad />} />
                <Route path="preparar/:paso" element={<Preparar />} />
              </Route>
            </Route>
            <Route index element={<Raiz />} />
            <Route element={<Pagina />}>
              <Route path="demo" element={<PaginaDemo />} />
              <Route path="entrar" element={<Entrar />} />
              <Route path="registro" element={<Registro />} />
              <Route path="entrar/confirmar" element={<Confirmar />} />
              <Route path="invitacion" element={<Invitacion />} />
              <Route path="contacto" element={<Contacto />} />
              <Route path="privacidad" element={<Privacidad />} />
              <Route path="condiciones" element={<Condiciones />} />
              <Route path="cuenta/correo" element={<ConfirmarCorreo />} />
              <Route path="cuenta/deshacer" element={<DeshacerCorreo />} />
              <Route path="cuenta/eliminar" element={<EliminarCuenta />} />
              <Route path="admin/confirmar" element={<AbrirAdministracion />} />
              <Route element={<ConSesion />}>
                <Route path="admin" element={<Administracion />} />
                <Route path="nueva" element={<Nueva />} />
                <Route path="cuenta" element={<Cuenta />} />
              </Route>
              <Route path="*" element={<NoExiste />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
