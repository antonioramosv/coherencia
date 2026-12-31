import type { HerenciaDeCuenta, Yo } from '@coherencia/comun';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useId, useRef, useState } from 'react';
import { consultas, llamar } from '../api.ts';
import { Boton, Campo, Cargando, Fallo, Selector, Tarjeta, Titulo } from '../componentes.tsx';
import { urlMiFoto } from '../armazon/MenuPersona.tsx';
import { Retrato } from '../personas/Persona.tsx';
import { momento, t } from '../textos/index.ts';

/** Cambio en la cuenta. Al terminar, se vuelve a pedir todo lo que pueda haber cambiado. */
const useCuenta = <T = void,>(hacer: (x: T) => Promise<unknown>) => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: hacer, onSettled: () => Promise.all([['yo'], ['cuenta'], ['procesos']].map((queryKey) => qc.invalidateQueries({ queryKey }))) });
};

const Bloque = ({ titulo, children }: { titulo: string; children: ReactNode }) => {
  const id = useId();
  return <section aria-labelledby={id}><Tarjeta className="grid gap-4 [&>div:empty]:-mt-4"><h2 id={id}>{titulo}</h2>{children}</Tarjeta></section>;
};

const Datos = ({ yo }: { yo: Yo }) => {
  const [nombre, setNombre] = useState(yo.nombre ?? '');
  const guardar = useCuenta(() => llamar('PATCH', '/yo', { nombre }));
  const cambiado = nombre.trim() !== (yo.nombre ?? '');
  return (
    <Bloque titulo={t('cuenta.datos')}>
      <TuFoto yo={yo} />
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); guardar.mutate(); }}>
        <Campo etiqueta={t('cuenta.nombre')} ayuda={t('cuenta.nombreAyuda')} autoComplete="name" required maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <Fallo error={guardar.error} />
        <div className="flex items-center gap-4">
          <Boton type="submit" estilo="secundario" disabled={guardar.isPending || !cambiado}>{t('cuenta.guardar')}</Boton>
          <span role="status">{guardar.isSuccess && !cambiado && t('cuenta.guardado')}</span>
        </div>
      </form>
      <Correo yo={yo} />
    </Bloque>
  );
};

const TuFoto = ({ yo }: { yo: Yo }) => {
  const elegir = useRef<HTMLInputElement>(null);
  const cambiar = useCuenta((archivo: File | null) => {
    if (!archivo) return llamar('DELETE', '/yo/foto');
    if (archivo.size > 15 * 1024 * 1024) return Promise.reject(new Error(t('bien.pesa')));
    const datos = new FormData();
    datos.append('archivo', archivo);
    return llamar('POST', '/yo/foto', datos);
  });
  return (
    <div className="grid gap-3 border-b border-linea pb-5">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <Retrato nombre={yo.nombre ?? yo.email} url={urlMiFoto(yo)} className="size-24 text-[2rem]" />
        <div className="min-w-0 flex-1 basis-56">
          <p className="font-semibold">{t('cuenta.foto')}</p>
          <p className="text-base text-suave">{t('cuenta.fotoAyuda')}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-4">
            <input ref={elegir} type="file" accept="image/jpeg,image/png,image/webp,image/heic" aria-label={t('cuenta.foto')} className="hidden" onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x) cambiar.mutate(x); }} />
            <Boton estilo="secundario" disabled={cambiar.isPending} onClick={() => elegir.current?.click()}>{t(yo.foto ? 'cuenta.fotoCambiar' : 'cuenta.fotoPoner')}</Boton>
            {yo.foto && <Boton estilo="discreto" disabled={cambiar.isPending} onClick={() => cambiar.mutate(null)}>{t('cuenta.fotoQuitar')}</Boton>}
          </div>
        </div>
      </div>
      <Fallo error={cambiar.error} />
    </div>
  );
};

const Correo = ({ yo }: { yo: Yo }) => {
  const [abierto, setAbierto] = useState(false);
  const [email, setEmail] = useState('');
  const pedir = useCuenta(() => llamar('POST', '/yo/correo', { email }));
  const cerrar = () => { setAbierto(false); setEmail(''); pedir.reset(); };
  return (
    <div className="grid gap-3 border-t border-linea pt-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <p className="min-w-0"><span className="block font-semibold">{t('cuenta.correo')}</span><span className="break-words">{yo.email}</span></p>
        {!abierto && <Boton estilo="discreto" onClick={() => setAbierto(true)}>{t('cuenta.cambiarCorreo')}</Boton>}
      </div>
      <div role="status">{pedir.isSuccess && <p>{t('cuenta.correoEnviado', { email })}</p>}</div>
      {abierto && !pedir.isSuccess && (
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); pedir.mutate(); }}>
          <Campo etiqueta={t('cuenta.correoNuevo')} type="email" autoComplete="email" autoFocus required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
          <Fallo error={pedir.error} />
          <div className="flex flex-wrap gap-4">
            <Boton type="submit" estilo="secundario" disabled={pedir.isPending}>{t('cuenta.enviarConfirmacion')}</Boton>
            <Boton estilo="discreto" onClick={cerrar}>{t('cuenta.cancelar')}</Boton>
          </div>
        </form>
      )}
    </div>
  );
};

const Sesiones = () => {
  const { data, error } = useQuery(consultas.sesiones);
  const cerrar = useCuenta((ruta: string) => llamar('DELETE', `/yo/sesiones${ruta}`));
  return (
    <Bloque titulo={t('cuenta.sesiones')}>
      <Fallo error={error ?? cerrar.error} />
      {!data ? !error && <Cargando /> : (
        <ul className="divide-y divide-linea">
          {data.map((s) => {
            const nombre = s.dispositivo ?? t('cuenta.dispositivo');
            return (
              <li key={s.id} className="flex min-h-16 items-center justify-between gap-4 py-2">
                <p><strong>{nombre}</strong><span className="block text-base text-suave">{s.estaMisma ? t('cuenta.estaSesion') : t('cuenta.ultimoUso', { cuando: momento(s.usadaEn) })}</span></p>
                {!s.estaMisma && <Boton estilo="discreto" aria-label={t('cuenta.cerrarDe', { cual: nombre })} disabled={cerrar.isPending} onClick={() => cerrar.mutate(`/${s.id}`)}>{t('cuenta.cerrar')}</Boton>}
              </li>
            );
          })}
        </ul>
      )}
      {data && data.length > 2 && <p><Boton estilo="secundario" disabled={cerrar.isPending} onClick={() => cerrar.mutate('')}>{t('cuenta.cerrarDemas')}</Boton></p>}
    </Bloque>
  );
};

const Relevo = ({ h }: { h: HerenciaDeCuenta }) => {
  const [a, setA] = useState('');
  const relevo = useCuenta(({ metodo, ruta = '', cuerpo }: { metodo: string; ruta?: string; cuerpo?: object }) => llamar(metodo, `/procesos/${h.id}/relevo${ruta}`, cuerpo));
  const { nombre } = h;
  return (
    <li className="grid gap-3 py-3 [&>div:empty]:-mt-3">
      {h.meLaOfrecen ? (
        <>
          <p><strong>{t('cuenta.teOfrecen', { nombre })}</strong><span className="block text-base text-suave">{t('cuenta.teOfrecenAyuda')}</span></p>
          <div className="flex flex-wrap gap-4">
            <Boton disabled={relevo.isPending} onClick={() => relevo.mutate({ metodo: 'POST', ruta: '/aceptar' })}>{t('cuenta.aceptar')}</Boton>
            <Boton estilo="discreto" disabled={relevo.isPending} onClick={() => relevo.mutate({ metodo: 'DELETE' })}>{t('cuenta.rechazar')}</Boton>
          </div>
        </>
      ) : h.ofrecidaA ? (
        <div>
          <p>{t('cuenta.ofrecida', { nombre, persona: h.ofrecidaA.nombre })}</p>
          <Boton estilo="discreto" disabled={relevo.isPending} onClick={() => relevo.mutate({ metodo: 'DELETE' })}>{t('cuenta.retirarOferta')}</Boton>
        </div>
      ) : !h.candidatos.length ? <p className="text-suave">{t('cuenta.sinCandidatos', { nombre })}</p> : (
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); relevo.mutate({ metodo: 'PUT', cuerpo: { participanteId: a } }); }}>
          <Selector etiqueta={t('cuenta.pasarA', { nombre })} valor={a} cambiar={setA} opciones={h.candidatos} />
          {a && <p className="text-base text-suave">{t('cuenta.pasarAyuda')}</p>}
          <p><Boton type="submit" estilo="secundario" disabled={relevo.isPending}>{t('cuenta.ofrecer')}</Boton></p>
        </form>
      )}
      <Fallo error={relevo.error} />
    </li>
  );
};

const Eliminar = ({ yo, herencias }: { yo: Yo; herencias: HerenciaDeCuenta[] }) => {
  const [abierto, setAbierto] = useState(false);
  const pedir = useCuenta(() => llamar('POST', '/yo/eliminar'));
  const bloqueada = herencias.some((h) => h.alEliminar === 'RELEVO');
  return (
    <Bloque titulo={t('cuenta.eliminar')}>
      <div role="status">{pedir.isSuccess && <p>{t('cuenta.eliminarEnviado', { email: yo.email })}</p>}</div>
      {pedir.isSuccess ? null : !abierto ? <p><Boton estilo="discreto" onClick={() => setAbierto(true)}>{t('cuenta.eliminar')}…</Boton></p> : (
        <>
          <ul className="list-disc space-y-1 pl-5">
            <li>{t('cuenta.eliminarBorra')}</li>
            {herencias.some((h) => h.alEliminar === 'SIGUE') && <li>{t('cuenta.eliminarQueda')}</li>}
            {herencias.map((h) => <li key={h.id} className={h.alEliminar === 'RELEVO' ? 'font-semibold' : ''}>{t(`cuenta.eliminar.${h.alEliminar}`, { nombre: h.nombre })}</li>)}
          </ul>
          <Fallo error={pedir.error} />
          {!bloqueada && <p className="font-semibold">{t('cuenta.eliminarAyuda')}</p>}
          <div className="flex flex-wrap gap-4">
            {!bloqueada && <Boton estilo="secundario" disabled={pedir.isPending} onClick={() => pedir.mutate()}>{t('cuenta.eliminarPedir')}</Boton>}
            <Boton estilo="discreto" onClick={() => setAbierto(false)}>{t('cuenta.cancelar')}</Boton>
          </div>
        </>
      )}
    </Bloque>
  );
};

export const Cuenta = () => {
  const yo = useQuery(consultas.yo).data;
  const { data: herencias, error } = useQuery(consultas.misHerencias);
  if (!yo) return <Cargando />;
  const relevos = herencias?.filter((h) => h.coordino || h.meLaOfrecen) ?? [];
  return (
    <div className="grid gap-6">
      <Titulo>{t('cuenta.titulo')}</Titulo>
      <Fallo error={error} />
      <div className="grid items-start gap-5 md:grid-cols-2">
        <div className="grid gap-5">
          <Datos yo={yo} />
          {relevos.length > 0 && <Bloque titulo={t('cuenta.coordinacion')}><ul className="divide-y divide-linea">{relevos.map((h) => <Relevo key={h.id} h={h} />)}</ul></Bloque>}
        </div>
        <div className="grid gap-5">
          <Sesiones />
          <Bloque titulo={t('cuenta.descarga')}>
            <p>{t('cuenta.descargaAyuda')}</p>
            <p><a href="/api/yo/datos" download className="inline-flex min-h-12 items-center rounded-xl border-2 border-verde px-5 py-2 font-semibold no-underline">{t('cuenta.descargar')}</a></p>
          </Bloque>
          {herencias && <Eliminar yo={yo} herencias={herencias} />}
        </div>
      </div>
    </div>
  );
};
