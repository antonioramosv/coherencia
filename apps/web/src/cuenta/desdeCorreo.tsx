import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ErrorApi, llamar } from '../api.ts';
import { Boton, Enlace, Fallo, Titulo } from '../componentes.tsx';
import { Portada, useSecreto } from '../paginas/acceso.tsx';
import { type Clave, t } from '../textos/index.ts';

/** Páginas que se abren desde un correo. Hace falta pulsar: algunos programas abren los enlaces solos. */
const DesdeCorreo = ({ ruta, titulo, texto, boton, hecho, seguir }: { ruta: string; titulo: Clave; texto?: Clave; boton: Clave; hecho: Clave; seguir?: { a: string; texto: Clave } }) => {
  const token = useSecreto();
  const qc = useQueryClient();
  const hacer = useMutation({ mutationFn: () => llamar('POST', `/cuenta/${ruta}`, { token }), onSuccess: () => qc.resetQueries() });
  const estado = (hacer.error as ErrorApi | null)?.estado;
  if (hacer.isSuccess) return <Portada><Titulo>{t(hecho)}</Titulo>{seguir && <Enlace a={seguir.a}>{t(seguir.texto)}</Enlace>}</Portada>;
  if (!token || estado === 410 || estado === 400) return <Portada><Titulo>{t('cuenta.enlaceCaducado')}</Titulo><Enlace a="/cuenta">{t('cuenta.irA')}</Enlace></Portada>;
  return (
    <Portada>
      <Titulo>{t(titulo)}</Titulo>
      {texto && <p>{t(texto)}</p>}
      <Fallo error={hacer.error} />
      <Boton onClick={() => hacer.mutate()} disabled={hacer.isPending}>{t(boton)}</Boton>
    </Portada>
  );
};

export const ConfirmarCorreo = () => <DesdeCorreo ruta="correo" titulo="cuenta.confirmarCorreoTitulo" boton="cuenta.confirmarCorreo" hecho="cuenta.correoCambiado" seguir={{ a: '/cuenta', texto: 'cuenta.irA' }} />;
export const DeshacerCorreo = () => <DesdeCorreo ruta="deshacer" titulo="cuenta.deshacerTitulo" texto="cuenta.deshacerTexto" boton="cuenta.deshacer" hecho="cuenta.deshecho" seguir={{ a: '/entrar', texto: 'entrar.boton' }} />;
export const EliminarCuenta = () => <DesdeCorreo ruta="eliminar" titulo="cuenta.eliminarTitulo" texto="cuenta.eliminarAyuda" boton="cuenta.eliminarSi" hecho="cuenta.eliminada" />;
