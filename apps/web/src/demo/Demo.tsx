import { type EstadoDemo, PERSONAJES, type Personaje } from '@coherencia/comun';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId } from 'react';
import { useMatch, useNavigate } from 'react-router';
import casa from '../../../../packages/ui/demo/fotos/casa.jpg';
import joyas from '../../../../packages/ui/demo/fotos/joyas.jpg';
import piano from '../../../../packages/ui/demo/fotos/piano.jpg';
import piso from '../../../../packages/ui/demo/fotos/piso.jpg';
import reloj from '../../../../packages/ui/demo/fotos/reloj.jpg';
import { consultas, llamar } from '../api.ts';
import { Boton, Fallo, Titulo } from '../componentes.tsx';
import { hora, t } from '../textos/index.ts';

const papel = (p: Personaje) => t(p === 'Marta' ? 'demo.coordina' : 'demo.hereda');

/** Entra con un personaje. En la misma herencia si también participa en ella; si no, en la lista. */
const useEntrar = () => {
  const qc = useQueryClient();
  const ir = useNavigate();
  const actual = useMatch('/procesos/:procesoId/*')?.params.procesoId;
  return useMutation({
    mutationFn: (d: { personaje: Personaje; nueva?: boolean }) => llamar('POST', '/demo', d),
    onSuccess: async () => {
      const suyos = await llamar<{ id: string }[]>('GET', '/procesos');
      ir(actual && suyos.some((p) => p.id === actual) ? `/procesos/${actual}` : '/', { replace: true });
      await qc.resetQueries();
    },
  });
};

/** La portada de la demo, en lugar de pedir un correo. */
export const PortadaDemo = () => {
  const entrar = useEntrar();
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-16">
      <div className="grid gap-7">
        <div className="grid gap-4">
          <Titulo>{t('demo.titulo')}</Titulo>
          <p className="max-w-prose text-[1.2rem] text-suave">{t('demo.resumen')}</p>
        </div>
        <div className="grid gap-3">
          <p><Boton onClick={() => entrar.mutate({ personaje: 'Marta' })} disabled={entrar.isPending}>{t(entrar.isPending ? 'demo.preparando' : 'demo.ver')}</Boton></p>
          <Fallo error={entrar.error} />
          <p className="text-suave">{t('demo.condiciones')}</p>
        </div>
      </div>
      <div aria-hidden="true" className="grid h-64 grid-cols-6 grid-rows-2 gap-1.5 overflow-hidden rounded-3xl sm:h-96 lg:h-[30rem]">
        {[[casa, 'col-span-4'], [piano, 'col-span-2'], [joyas, 'col-span-2'], [reloj, 'col-span-1'], [piso, 'col-span-3']].map(([src, ancho]) => <img key={src} src={src} alt="" className={`size-full object-cover ${ancho}`} />)}
      </div>
    </div>
  );
};

/** Encima de la cabecera: recuerda que es una demo y permite ver la herencia como otra persona. */
export const BarraDemo = () => {
  const demo = useQuery(consultas.demo).data;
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
