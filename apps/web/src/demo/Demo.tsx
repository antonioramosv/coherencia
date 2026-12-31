import { type EstadoDemo, PERSONAJES, type Personaje } from '@coherencia/comun';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef } from 'react';
import { Navigate, useMatch, useNavigate } from 'react-router';
import { consultas, type ErrorApi, llamar } from '../api.ts';
import { Boton, Enlace, Fallo, Titulo } from '../componentes.tsx';
import { RUTA_DEMO } from '../contacto/Contacto.tsx';
import { Portada, useSecreto } from '../paginas/acceso.tsx';
import { hora, t } from '../textos/index.ts';

const papel = (p: Personaje) => t(p === 'Marta' ? 'demo.coordina' : 'demo.hereda');

/** Entra con un personaje. En la misma herencia si también participa en ella; si no, en la lista. */
const useEntrar = () => {
  const qc = useQueryClient();
  const ir = useNavigate();
  const actual = useMatch('/procesos/:procesoId/*')?.params.procesoId;
  return useMutation({
    mutationFn: (d: { token?: string; personaje: Personaje; nueva?: boolean }) => llamar('POST', '/demo', d),
    onSuccess: async () => {
      if (!actual) {
        await qc.resetQueries();
        return ir('/', { replace: true });
      }
      const suyos = await llamar<{ id: string }[]>('GET', '/procesos');
      ir(suyos.some((p) => p.id === actual) ? `/procesos/${actual}` : '/', { replace: true });
      await qc.resetQueries();
    },
  });
};

/** Abre una copia con el enlace recibido y lleva a la lista. */
export const PaginaDemo = () => {
  const token = useSecreto();
  const yo = useQuery(consultas.yo);
  const demo = useQuery({ ...consultas.demo, enabled: !!yo.data });
  const entrar = useEntrar();
  const pedida = useRef(false);
  const abrir = () => entrar.mutate({ token, personaje: 'Marta' });
  const sinSesion = yo.data === null;
  useEffect(() => {
    if (!token || !sinSesion || pedida.current) return;
    pedida.current = true;
    abrir();
  });
  const estado = (entrar.error as ErrorApi | null)?.estado;
  const fallo = yo.error ?? demo.error ?? entrar.error;
  if (demo.data?.personaje) return <Navigate to="/" replace />;
  if (!token || estado === 410 || estado === 400)
    return <Portada><Titulo>{t('demo.cerrada')}</Titulo><p>{t('demo.pedir')}</p><p><Enlace a={RUTA_DEMO}>{t('demo.solicitar')}</Enlace></p></Portada>;
  return (
    <Portada>
      <Titulo>{t('demo.titulo')}</Titulo>
      {fallo ? <><Fallo error={fallo} /><p><Boton onClick={() => { void yo.refetch(); if (yo.data) void demo.refetch(); if (sinSesion) abrir(); }}>{t('demo.reintentar')}</Boton></p></>
        : yo.data && demo.data && !entrar.isPending ? <><p>{t('demo.conCuenta', { correo: yo.data.email })}</p><p><Boton onClick={abrir}>{t('demo.continuar')}</Boton></p></>
        : <p role="status">{t('demo.preparando')}</p>}
    </Portada>
  );
};

/** Encima de la cabecera: recuerda que es una demo y permite ver la herencia como otra persona. */
export const BarraDemo = () => {
  const yo = useQuery(consultas.yo).data;
  const demo = useQuery({ ...consultas.demo, enabled: !!yo }).data;
  return demo?.personaje ? <Barra demo={demo} yo={demo.personaje} /> : null;
};
const Barra = ({ demo, yo }: { demo: EstadoDemo; yo: Personaje }) => {
  const entrar = useEntrar();
  const id = useId();
  return (
    <section aria-label={t('demo.barra')} className="bg-verde-claro text-tinta">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-1.5 text-base lg:pr-10 lg:pl-9">
        <p className="mr-auto"><strong>{t('demo.barra')}</strong><span className="max-sm:sr-only"> · {t(new Date(demo.caducaEn!).getDate() === new Date().getDate() ? 'demo.hasta' : 'demo.hastaManana', { hora: hora(demo.caducaEn!) })}</span></p>
        <div className="flex items-center gap-2">
          <label htmlFor={id}>{t('demo.personaje')}</label>
          <select id={id} value={yo} disabled={entrar.isPending} onChange={(e) => entrar.mutate({ personaje: e.target.value as Personaje })} className="min-h-11 cursor-pointer rounded-lg border-2 border-suave/60 bg-white px-2 font-semibold">
            {PERSONAJES.map((p) => <option key={p} value={p}>{p} · {papel(p)}</option>)}
          </select>
        </div>
        <button type="button" disabled={entrar.isPending} onClick={() => entrar.mutate({ personaje: yo, nueva: true })} className="min-h-11 cursor-pointer underline underline-offset-4 disabled:opacity-60">{t('demo.nueva')}</button>
        {entrar.error && <div className="w-full"><Fallo error={entrar.error} /></div>}
      </div>
    </section>
  );
};
