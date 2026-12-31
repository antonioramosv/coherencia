import { MOTIVOS_CONTACTO, type MotivoContacto } from '@coherencia/comun';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { consultas, llamar } from '../api.ts';
import { AreaTexto, Boton, Campo, Cargando, Fallo, Selector, Titulo } from '../componentes.tsx';
import { Portada } from '../paginas/acceso.tsx';
import { type Clave, t } from '../textos/index.ts';

export const RUTA_INVITACION = '/contacto?motivo=invitacion';
export const RUTA_DEMO = '/contacto?motivo=demo';

const Formulario = ({ nombre: suNombre, email: suCorreo }: { nombre: string; email: string }) => {
  const pedido = useSearchParams()[0].get('motivo')?.toUpperCase();
  const [motivo, setMotivo] = useState<MotivoContacto>(MOTIVOS_CONTACTO.find((m) => m === pedido) ?? 'CONSULTA');
  const [nombre, setNombre] = useState(suNombre);
  const [email, setEmail] = useState(suCorreo);
  const [mensaje, setMensaje] = useState('');
  const enviar = useMutation({ mutationFn: () => llamar('POST', '/contacto', { motivo, nombre, email, mensaje }) });
  if (enviar.isSuccess) return <Portada><Titulo>{t('contacto.enviado')}</Titulo><p>{t('contacto.respuesta', { email })}</p></Portada>;
  return (
    <Portada>
      <Titulo>{t('contacto.titulo')}</Titulo>
      <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); enviar.mutate(); }}>
        <Selector etiqueta={t('contacto.motivo')} valor={motivo} cambiar={(m) => setMotivo(m as MotivoContacto)} vacio={null} opciones={MOTIVOS_CONTACTO.map((id) => ({ id, nombre: t(`contacto.${id}` as Clave) }))} />
        <Campo etiqueta={t('contacto.nombre')} autoComplete="name" required maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <Campo etiqueta={t('entrar.correo')} type="email" autoComplete="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
        <AreaTexto etiqueta={t('contacto.mensaje')} rows={5} maxLength={2000} required={motivo === 'CONSULTA'} opcional={motivo !== 'CONSULTA'} value={mensaje} onChange={(e) => setMensaje(e.target.value)} />
        <Fallo error={enviar.error} />
        <Boton type="submit" disabled={enviar.isPending}>{t('contacto.enviar')}</Boton>
      </form>
    </Portada>
  );
};

/** Escribir al responsable. Su correo no está en la web: el mensaje sale del servidor. */
export const Contacto = () => {
  const yo = useQuery(consultas.yo);
  const demo = useQuery({ ...consultas.demo, enabled: !!yo.data });
  const escrito = (useLocation().state as { email?: string } | null)?.email ?? '';
  if (yo.isPending || (yo.data && demo.isPending)) return <Cargando />;
  // El correo de un personaje de la demo no existe
  const real = demo.data?.personaje ? null : yo.data;
  return <Formulario nombre={real?.nombre ?? ''} email={real?.email ?? escrito} />;
};
