import type { Conversacion, ConversacionAbierta, DetalleProceso } from '@coherencia/comun';
import { MAX_MENSAJE } from '@coherencia/comun';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, useParams } from 'react-router';
import { puedeAlegar } from '../alegaciones/comun.tsx';
import { consultas, type ErrorApi, llamar, useCambio, useEnUso } from '../api.ts';
import { AreaTexto, Boton, Cargando, Fallo, Titulo } from '../componentes.tsx';
import { Icono } from '../marco.tsx';
import { NoExiste } from '../paginas/noExiste.tsx';
import { ConProceso } from '../paginas/proceso.tsx';
import { RetratoDe } from '../personas/Persona.tsx';
import { dia, hora, t } from '../textos/index.ts';

type P = { p: DetalleProceso };
/** Con una sola herencia, su grupo es el de todas las personas. */
const nombreDe = (p: DetalleProceso, c: Pick<Conversacion, 'tipo' | 'nombre'>) => (c.tipo === 'GRUPO' && p.herencias.length === 1 ? t('men.todos') : c.nombre);

const Grupo = () => <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-verde text-white"><Icono de="personas" /></span>;

const Lista = ({ p, cs }: P & { cs: Conversacion[] }) => (
  <ul className="divide-y divide-linea">
    {cs.map((c) => (
      <li key={c.id}>
        <NavLink to={`/procesos/${p.id}/mensajes/${c.id}`} className={({ isActive }) => `flex min-h-16 items-center gap-3 px-4 py-2.5 no-underline ${isActive ? 'bg-verde-claro' : 'hover:bg-verde-claro'}`}>
          {c.tipo === 'GRUPO' ? <Grupo /> : <RetratoDe p={p} nombre={c.nombre} />}
          <span className="grid min-w-0 flex-1 grid-cols-[1fr_auto] items-center gap-x-3">
          <span className={`truncate ${c.sinLeer ? 'font-bold' : 'font-semibold'}`}>{nombreDe(p, c)}</span>
          {c.ultimo && <span className="text-base text-suave">{dia(c.ultimo.creadoEn, true)}</span>}
          {c.ultimo && <span className="truncate text-base text-suave">{(c.ultimo.esMio || c.tipo === 'GRUPO') && `${c.ultimo.esMio ? t('men.tu') : c.ultimo.autor}: `}{c.ultimo.texto}</span>}
          {c.sinLeer > 0
            ? <span className={`min-w-7 justify-self-end rounded-full px-2 text-center text-base font-bold ${c.silenciada ? 'bg-linea text-tinta' : 'bg-[#9a5637] text-white'}`}>{c.sinLeer}<span className="sr-only"> {t('men.sinLeer')}</span></span>
            : c.silenciada && <span className="text-base text-suave">{t('men.silenciada')}</span>}
          </span>
        </NavLink>
      </li>
    ))}
  </ul>
);

const Escribir = ({ p, c, nombre }: P & { c: ConversacionAbierta; nombre: string }) => {
  const [texto, setTexto] = useState('');
  const cambio = useCambio(p.id);
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    cambio.mutate({ metodo: 'POST', ruta: `/mensajes/${c.id}`, cuerpo: { texto } }, { onSuccess: () => setTexto('') });
  };
  return (
    <form className="grid gap-3" onSubmit={enviar}>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end"><AreaTexto
        etiqueta={c.tipo === 'GRUPO' ? t('men.escribirGrupo') : t('men.escribirA', { nombre })} rows={2} required maxLength={MAX_MENSAJE}
        ayuda={`${t('men.antes')}${p.fase === 'PREFERENCIAS' ? ` ${t('men.antesPreferencias')}` : ''}`} value={texto} onChange={(e) => setTexto(e.target.value)}
      />
        <p className="lg:pb-2"><Boton type="submit" disabled={cambio.isPending}>{t('men.enviar')}</Boton></p>
      </div>
      <Fallo error={cambio.error} />
    </form>
  );
};

const Ajustes = ({ p, c }: P & { c: ConversacionAbierta }) => {
  const cambio = useCambio(p.id);
  const poner = (cuerpo: object) => cambio.mutate({ metodo: 'PUT', ruta: `/mensajes/${c.id}/ajustes`, cuerpo });
  return (
    <div className="lg:text-right">
      <div className="flex flex-wrap gap-x-5 lg:justify-end">
        <Boton estilo="discreto" disabled={cambio.isPending} onClick={() => poner({ silenciada: !c.silenciada })}>{t(c.silenciada ? 'men.conAvisos' : 'men.silenciar')}</Boton>
        {c.tipo === 'INDIVIDUAL' && <Boton estilo="discreto" disabled={cambio.isPending} onClick={() => poner({ bloqueada: !c.bloqueada })}>{t(c.bloqueada ? 'men.desbloquear' : 'men.bloquear')}</Boton>}
        {c.mensajes.length > 0 && <a href={`/api/procesos/${p.id}/mensajes/${c.id}/pdf`} className="inline-flex min-h-12 items-center">{t('men.descargar')}</a>}
      </div>
      <Fallo error={cambio.error} />
    </div>
  );
};

const Abierta = ({ p, id }: P & { id: string }) => {
  const qc = useQueryClient();
  const enUso = useEnUso();
  const { data, error, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['procesos', p.id, 'mensajes', id],
    queryFn: ({ pageParam }) => llamar<ConversacionAbierta>('GET', `/procesos/${p.id}/mensajes/${id}${pageParam && `?antes=${pageParam}`}`),
    initialPageParam: '',
    getNextPageParam: (u) => (u.hayAnteriores ? u.mensajes[0].id : undefined),
    refetchInterval: enUso && 10_000,
  });
  const leer = useMutation({
    mutationFn: (hasta: string) => llamar('POST', `/procesos/${p.id}/mensajes/${id}/lectura`, { hasta }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: consultas.avisos.queryKey });
      void qc.invalidateQueries({ queryKey: ['procesos', p.id, 'mensajes'], predicate: (q) => q.queryKey[3] !== id });
    },
  }).mutate;
  const zona = useRef<HTMLDivElement>(null);
  const c = data?.pages[0];
  const ultimo = c?.mensajes.at(-1);
  // Al abrirla y con cada mensaje nuevo: abajo del todo, y leído
  useLayoutEffect(() => { if (zona.current) zona.current.scrollTop = zona.current.scrollHeight; }, [ultimo?.id]);
  useEffect(() => { if (ultimo && !ultimo.esMio) leer(ultimo.id); }, [ultimo?.id, ultimo?.esMio, leer]);
  if ((error as ErrorApi | null)?.estado === 404) return <NoExiste />;
  if (!c) return error ? <Fallo error={error} /> : <Cargando />;
  const nombre = nombreDe(p, c);
  const mensajes = data.pages.toReversed().flatMap((x) => x.mensajes);
  const alegar = `/procesos/${p.id}/alegaciones/nueva${c.tipo === 'GRUPO' ? `?herencia=${c.id}` : ''}`;
  return (
    <section className="flex flex-col gap-4 lg:h-[calc(100dvh-9.5rem)] lg:min-h-[34rem]">
      <div>
        <p className="lg:hidden"><Link to={`/procesos/${p.id}/mensajes`} className="inline-flex min-h-12 items-center">{t('men.volver')}</Link></p>
        <div className="flex flex-wrap items-end justify-between gap-x-8">
        <div><Titulo>{nombre}</Titulo><p className="mt-1 text-suave">{c.tipo === 'GRUPO' ? t('men.laLeen', { nombres: new Intl.ListFormat('es').format(c.laLeen) }) : t('men.soloDos', { nombre })}</p></div>
        <Ajustes p={p} c={c} />
        </div>
      </div>
      <div ref={zona} role="log" aria-label={t('men.mensajes')} tabIndex={0} className="max-h-[60dvh] min-h-40 flex-1 overflow-y-auto rounded-2xl border border-linea bg-papel p-4 lg:max-h-none lg:p-6">
        {hasNextPage && <p className="text-center"><Boton estilo="discreto" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>{t('men.anteriores')}</Boton></p>}
        {!mensajes.length && <p className="text-suave">{t('men.sinMensajes')}</p>}
        <ol className="grid gap-3">
          {mensajes.map((m, i) => (
            <Fragment key={m.id}>
              {dia(m.creadoEn) !== (mensajes[i - 1] && dia(mensajes[i - 1].creadoEn)) && <li className="pt-2 text-center text-base text-suave">{dia(m.creadoEn)}</li>}
              <li className={`grid max-w-[85%] gap-0.5 lg:max-w-[70%] ${m.esMio ? 'justify-self-end' : 'justify-self-start'}`}>
                <p className={`text-base text-suave ${m.esMio ? 'text-right' : ''}`}>{m.esMio ? <span className="sr-only">{t('men.tu')} </span> : c.tipo === 'GRUPO' && <strong className="text-tinta">{m.autor} </strong>}{hora(m.creadoEn)}</p>
                <p className={`rounded-xl px-4 py-2.5 whitespace-pre-wrap wrap-anywhere ${m.esMio ? 'bg-verde text-white' : 'border border-linea bg-white'}`}>{m.texto}</p>
                {m.esMio && puedeAlegar(p) && <Link to={alegar} state={{ texto: m.texto }} className="justify-self-end py-1 text-base">{t('men.alegar')}</Link>}
              </li>
            </Fragment>
          ))}
        </ol>
      </div>
      {c.impedimento ? <p className="rounded-lg border-l-4 border-verde bg-verde-claro px-4 py-3">{t(`men.no.${c.impedimento}`, { nombre })}</p> : <Escribir p={p} c={c} nombre={nombre} />}
    </section>
  );
};

const Contenido = ({ p }: P) => {
  const { conversacionId } = useParams();
  const enUso = useEnUso();
  const { data, error } = useQuery({ ...consultas.conversaciones(p.id), refetchInterval: enUso && 30_000 });
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-10">
      <div className={`grid gap-4 ${conversacionId ? 'hidden lg:grid' : ''}`}>
        {conversacionId ? <h2>{t('men.titulo')}</h2> : <Titulo>{t('men.titulo')}</Titulo>}
        {!data ? (error ? <Fallo error={error} /> : <Cargando />) : <nav aria-label={t('men.conversaciones')} className="overflow-hidden rounded-2xl border border-linea bg-papel"><Lista p={p} cs={data} /></nav>}
      </div>
      {conversacionId ? <Abierta key={conversacionId} p={p} id={conversacionId} /> : <p className="hidden self-center text-center text-suave lg:block">{t('men.elige')}</p>}
    </div>
  );
};
export const PaginaMensajes = () => <ConProceso>{(p) => <Contenido p={p} />}</ConProceso>;
