import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { consultas, type ErrorApi, llamar } from '../api.ts';
import { Boton, Campo, Cargando, Enlace, Fallo, Titulo } from '../componentes.tsx';
import { PortadaDemo } from '../demo/Demo.tsx';
import { t } from '../textos/index.ts';

export const Portada = ({ children }: { children: ReactNode }) => <div className="mx-auto grid max-w-md gap-5 py-6 sm:py-14">{children}</div>;

/** El secreto llega tras #. Se lee una vez y se quita de la barra de direcciones y del historial. */
export const useSecreto = () => {
  const [secreto] = useState(() => location.hash.slice(1));
  useEffect(() => history.replaceState(history.state, '', location.pathname), []);
  return secreto;
};

export const Entrar = () => {
  const yo = useQuery(consultas.yo);
  const demo = useQuery(consultas.demo);
  const [email, setEmail] = useState('');
  const pedir = useMutation({ mutationFn: () => llamar('POST', '/acceso/enlace', { email }) });
  if (yo.data) return <Navigate to="/" replace />;
  if (demo.isPending) return <Cargando />;
  if (demo.data?.activa) return <PortadaDemo />;
  if (pedir.isSuccess)
    return (
      <Portada>
        <Titulo>{t('entrar.enviadoTitulo')}</Titulo>
        <p>{t('entrar.enviado', { email })}</p>
        <p><Boton estilo="discreto" onClick={() => pedir.reset()}>{t('entrar.otro')}</Boton></p>
      </Portada>
    );
  return (
    <Portada>
      <Titulo>{t('entrar.titulo')}</Titulo>
      <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); pedir.mutate(); }}>
        <Campo etiqueta={t('entrar.correo')} type="email" autoComplete="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
        <Fallo error={pedir.error} />
        <Boton type="submit" disabled={pedir.isPending}>{t('entrar.enviar')}</Boton>
        <p className="text-suave">{t('entrar.sinClave')}</p>
      </form>
    </Portada>
  );
};

/** Hace falta pulsar: algunos programas de correo abren los enlaces solos y los gastarían. */
export const Confirmar = () => {
  const token = useSecreto();
  const ir = useNavigate();
  const qc = useQueryClient();
  const [compartido, setCompartido] = useState(false);
  const entrar = useMutation({
    mutationFn: () => llamar<{ procesoId: string | null }>('POST', '/acceso/entrar', { token, recordar: !compartido }),
    onSuccess: async ({ procesoId }) => {
      await qc.resetQueries();
      ir(procesoId ? `/procesos/${procesoId}` : '/', { replace: true });
    },
  });
  const estado = (entrar.error as ErrorApi | null)?.estado;
  if (!token || estado === 410 || estado === 400)
    return (
      <Portada>
        <Titulo>{t('entrar.caducado')}</Titulo>
        <p>{t('entrar.caducadoAyuda')}</p>
        <Enlace a="/entrar">{t('entrar.pedirOtro')}</Enlace>
      </Portada>
    );
  return (
    <Portada>
      <Titulo>{t('entrar.confirmarTitulo')}</Titulo>
      <label className="flex min-h-12 cursor-pointer items-center gap-3">
        <input type="checkbox" checked={compartido} onChange={(e) => setCompartido(e.target.checked)} className="size-5 shrink-0 accent-verde" />
        <span>{t('entrar.compartido')}<span className="block text-base text-suave">{t('entrar.compartidoAyuda')}</span></span>
      </label>
      <Fallo error={entrar.error} />
      <Boton onClick={() => entrar.mutate()} disabled={entrar.isPending}>{t('entrar.boton')}</Boton>
    </Portada>
  );
};

export const Invitacion = () => {
  const token = useSecreto();
  const yo = useQuery(consultas.yo);
  const ir = useNavigate();
  const qc = useQueryClient();
  const aceptar = useMutation({
    mutationFn: () => llamar<{ procesoId: string }>('POST', '/invitaciones/aceptar', { token }),
    onSuccess: ({ procesoId }) => {
      void qc.invalidateQueries();
      ir(`/procesos/${procesoId}`, { replace: true });
    },
  });
  const enlace = useMutation({ mutationFn: () => llamar('POST', '/invitaciones/enlace', { token }) });
  const estado = (enlace.error as ErrorApi | null)?.estado;
  if (yo.isPending) return <Cargando />;
  if (!token || estado === 410 || estado === 400)
    return (
      <Portada>
        <Titulo>{t('invitacion.caducada')}</Titulo>
        <p>{t('invitacion.caducadaAyuda')}</p>
      </Portada>
    );
  if (enlace.isSuccess)
    return (
      <Portada>
        <Titulo>{t('entrar.enviadoTitulo')}</Titulo>
        <p>{t('invitacion.enviado')}</p>
      </Portada>
    );
  const conSesion = yo.data && !aceptar.isError;
  return (
    <Portada>
      <Titulo>{t('invitacion.titulo')}</Titulo>
      {!conSesion && <p>{t(aceptar.isError ? 'invitacion.otroCorreo' : 'invitacion.confirmar')}</p>}
      <Fallo error={enlace.error} />
      {conSesion
        ? <Boton onClick={() => aceptar.mutate()} disabled={aceptar.isPending}>{t('invitacion.aceptar')}</Boton>
        : <Boton onClick={() => enlace.mutate()} disabled={enlace.isPending}>{t('invitacion.continuar')}</Boton>}
    </Portada>
  );
};
