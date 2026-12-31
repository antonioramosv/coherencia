import type { AnotacionAdmin, CuentaAdmin, EnlaceDemo, InvitacionesAdmin } from '@coherencia/comun';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { consultas, type ErrorApi, llamar } from '../api.ts';
import { AreaTexto, Boton, Campo, Cargando, Encabezado, Enlace, Fallo, Nota, Tarjeta, Titulo } from '../componentes.tsx';
import { Vistas } from '../marco.tsx';
import { Portada, useSecreto } from '../paginas/acceso.tsx';
import { NoExiste } from '../paginas/noExiste.tsx';
import { Retrato } from '../personas/Persona.tsx';
import { dia, momento, t } from '../textos/index.ts';

const useAdmin = <T,>(hacer: (x: T) => Promise<unknown>) => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: hacer, onSettled: () => qc.invalidateQueries({ queryKey: ['admin'] }) });
};
/** Al caducar la confirmación, cualquier respuesta lleva de vuelta a pedirla. */
const caducada = (e: Error | null) => (e as ErrorApi | null)?.codigo === 'CONFIRMAR';

const Etiqueta = ({ children, fuerte = false }: { children: ReactNode; fuerte?: boolean }) => <span className={`rounded-full px-3 py-0.5 text-base font-semibold ${fuerte ? 'bg-error text-white' : 'bg-verde-claro'}`}>{children}</span>;
const cuantas = (n: number, una: 'admin.coordina1' | 'admin.participa1' | 'admin.sesion1', varias: 'admin.coordina' | 'admin.participa' | 'admin.sesiones') => (n === 0 ? null : n === 1 ? t(una) : t(varias, { n }));

const Cuenta = ({ c }: { c: CuentaAdmin }) => {
  const [abierta, setAbierta] = useState(false);
  const [eliminar, setEliminar] = useState(false);
  const cambio = useAdmin(({ metodo, ruta = '', cuerpo }: { metodo: 'PATCH' | 'DELETE'; ruta?: string; cuerpo?: object }) => llamar(metodo, `/admin/cuentas/${c.id}${ruta}`, cuerpo));
  const ocupado = cambio.isPending;
  const quien = c.nombre ?? c.email;
  const error = cambio.error && (cambio.error as ErrorApi).codigo === 'COORDINAS' ? new Error(t('admin.coordinaAun')) : cambio.error;
  return (
    <li className="grid gap-3 py-4 [&>div:empty]:-mt-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Retrato nombre={quien} />
        <div className="min-w-0 flex-1 basis-52">
          <p className="wrap-anywhere"><strong>{quien}</strong>{c.nombre && <span className="block text-base text-suave">{c.email}</span>}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {c.administra && <Etiqueta>{t('admin.administra')}</Etiqueta>}
          {!c.creaHerencias && <Etiqueta>{t('admin.noCrea')}</Etiqueta>}
          {c.suspendidaEn && <Etiqueta fuerte>{t('admin.suspendida')}</Etiqueta>}
        </div>
        <p className="basis-full text-base text-suave lg:basis-60">
          {[cuantas(c.coordina, 'admin.coordina1', 'admin.coordina'), cuantas(c.participa, 'admin.participa1', 'admin.participa')].filter(Boolean).join(' · ') || t('admin.sinHerencias')}
          <span className="block">{c.usadaEn ? t('admin.usada', { cuando: momento(c.usadaEn) }) : t('admin.alta', { cuando: dia(c.creadaEn, true) })}</span>
        </p>
        {!c.administra && <Boton estilo="discreto" aria-expanded={abierta} aria-label={t('admin.gestionarA', { quien })} onClick={() => { setAbierta(!abierta); setEliminar(false); }}>{t(abierta ? 'admin.ocultar' : 'admin.gestionar')}</Boton>}
      </div>
      <Fallo error={caducada(error) ? null : error} />
      {abierta && !eliminar && (
        <div role="group" aria-label={t('admin.gestionarA', { quien })} className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl bg-verde-claro px-4 py-3">
          <Boton estilo="discreto" disabled={ocupado} onClick={() => cambio.mutate({ metodo: 'PATCH', cuerpo: { creaHerencias: !c.creaHerencias } })}>{t(c.creaHerencias ? 'admin.quitarCrear' : 'admin.permitirCrear')}</Boton>
          {c.sesiones > 0 && <Boton estilo="discreto" disabled={ocupado} onClick={() => cambio.mutate({ metodo: 'DELETE', ruta: '/sesiones' })}>{t('admin.cerrarSesiones')} ({cuantas(c.sesiones, 'admin.sesion1', 'admin.sesiones')})</Boton>}
          <Boton estilo="discreto" disabled={ocupado} onClick={() => cambio.mutate({ metodo: 'PATCH', cuerpo: { suspendida: !c.suspendidaEn } })}>{t(c.suspendidaEn ? 'admin.reactivar' : 'admin.suspender')}</Boton>
          <Boton estilo="discreto" disabled={ocupado} onClick={() => setEliminar(true)}>{t('cuenta.eliminar')}…</Boton>
          {!c.suspendidaEn && <p className="basis-full text-base">{t('admin.suspenderAyuda')}</p>}
        </div>
      )}
      {eliminar && (
        <div className="grid gap-3 rounded-xl border-2 border-error bg-papel p-4">
          <p><strong>{t('admin.eliminarA', { quien })}</strong> {t('admin.eliminarAyuda')}</p>
          <div className="flex flex-wrap gap-4">
            <Boton estilo="secundario" disabled={ocupado} onClick={() => cambio.mutate({ metodo: 'DELETE' })}>{t('cuenta.eliminarSi')}</Boton>
            <Boton estilo="discreto" onClick={() => setEliminar(false)}>{t('app.cancelar')}</Boton>
          </div>
        </div>
      )}
    </li>
  );
};

const sinTildes = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const Cuentas = ({ cuentas }: { cuentas: CuentaAdmin[] }) => {
  const [busca, setBusca] = useState('');
  const vistas = cuentas.filter((c) => sinTildes(`${c.nombre ?? ''} ${c.email}`).includes(sinTildes(busca.trim())));
  return (
    <Tarjeta className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2>{t('admin.cuentasN', { n: cuentas.length })}</h2>
        {cuentas.length > 5 && <div className="w-full max-w-sm"><Campo etiqueta={t('admin.buscar')} type="search" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>}
      </div>
      {vistas.length ? <ul className="divide-y divide-linea">{vistas.map((c) => <Cuenta key={c.id} c={c} />)}</ul> : <p role="status">{t('admin.nadie')}</p>}
    </Tarjeta>
  );
};

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const Autorizar = () => {
  const [texto, setTexto] = useState('');
  const [avisar, setAvisar] = useState(true);
  const autorizar = useAdmin((emails: string[]) => llamar<{ nuevos: number; repetidos: number }>('POST', '/admin/invitaciones', { emails, avisar }).then((r) => { setTexto(''); return r; }));
  const [mal, setMal] = useState<string[]>([]);
  const enviar = () => {
    const emails = texto.split(/[\s,;]+/).filter(Boolean);
    const malos = emails.filter((x) => !CORREO.test(x));
    setMal(malos);
    if (emails.length && !malos.length) autorizar.mutate(emails);
  };
  const r = autorizar.data as { nuevos: number; repetidos: number } | undefined;
  return (
    <Tarjeta>
      <form className="grid gap-4 [&>div:empty]:-mt-4" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
        <h2>{t('admin.autorizar')}</h2>
        <AreaTexto etiqueta={t('admin.correos')} ayuda={t('admin.correosAyuda')} required value={texto} onChange={(e) => { setTexto(e.target.value); setMal([]); autorizar.reset(); }} />
        <label className="flex min-h-12 cursor-pointer items-center gap-3">
          <input type="checkbox" checked={avisar} onChange={(e) => setAvisar(e.target.checked)} className="size-5 shrink-0 accent-verde" />
          <span>{t('admin.avisar')}</span>
        </label>
        <Fallo error={mal.length ? new Error(t('admin.correoMal', { cual: mal.join(', ') })) : caducada(autorizar.error) ? null : autorizar.error} />
        <div role="status">{r && <p>{t(r.nuevos === 1 ? 'admin.autorizado1' : 'admin.autorizados', { n: r.nuevos })}{r.repetidos > 0 && ` ${t('admin.repetidos', { n: r.repetidos })}`}</p>}</div>
        <p><Boton type="submit" disabled={autorizar.isPending}>{t(avisar ? 'admin.botonInvitar' : 'admin.botonAutorizar')}</Boton></p>
      </form>
    </Tarjeta>
  );
};

const Autorizado = ({ a }: { a: InvitacionesAdmin['autorizados'][0] }) => {
  const cambio = useAdmin(({ metodo, ruta = '' }: { metodo: 'POST' | 'DELETE'; ruta?: string }) => llamar(metodo, `/admin/invitaciones/${a.id}${ruta}`));
  return (
    <li className="grid gap-2 py-3 [&>div:empty]:-mt-2">
      <div className="flex flex-wrap items-center gap-x-6">
        <p className="min-w-0 flex-1 basis-52 wrap-anywhere"><strong>{a.email}</strong><span className="block text-base text-suave">{a.avisadoEn ? t('admin.invitado', { cuando: momento(a.avisadoEn) }) : t('admin.sinAvisar')}</span></p>
        <Boton estilo="discreto" aria-label={`${t(a.avisadoEn ? 'admin.reenviar' : 'admin.enviar')}: ${a.email}`} disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'POST', ruta: '/correo' })}>{t(a.avisadoEn ? 'admin.reenviar' : 'admin.enviar')}</Boton>
        <Boton estilo="discreto" aria-label={`${t('admin.retirar')}: ${a.email}`} disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'DELETE' })}>{t('admin.retirar')}</Boton>
      </div>
      <Fallo error={caducada(cambio.error) ? null : cambio.error} />
    </li>
  );
};

const Invitaciones = ({ i }: { i: InvitacionesAdmin }) => (
  <div className="grid gap-5">
    {!i.limitado && <Nota>{t('admin.abierto')}</Nota>}
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Autorizar />
      <div className="grid gap-5">
        <Tarjeta className="grid gap-2">
          <h2>{t('admin.pendientes')}</h2>
          {i.autorizados.length ? <ul className="divide-y divide-linea">{i.autorizados.map((a) => <Autorizado key={a.id} a={a} />)}</ul> : <p className="text-suave">{t('admin.sinPendientes')}</p>}
        </Tarjeta>
        {i.deHerencias.length > 0 && (
          <Tarjeta className="grid gap-2">
            <h2>{t('admin.deHerencias')}</h2>
            <p className="text-base text-suave">{t('admin.deHerenciasAyuda')}</p>
            <ul className="divide-y divide-linea">{i.deHerencias.map((x) => <li key={x.email} className="py-3 wrap-anywhere"><strong>{x.email}</strong><span className="block text-base text-suave">{t('admin.caduca', { cuando: dia(x.caducaEn) })}</span></li>)}</ul>
          </Tarjeta>
        )}
      </div>
    </div>
  </div>
);

const Enlazado = ({ x }: { x: EnlaceDemo }) => {
  const [copiado, setCopiado] = useState(false);
  const anular = useAdmin(() => llamar('DELETE', `/admin/demo/${x.id}`));
  const caducado = new Date(x.caducaEn) < new Date();
  return (
    <li className="grid gap-3 py-4 [&>div:empty]:-mt-3">
      <p className="wrap-anywhere"><strong>{x.nota}</strong><span className="block text-base text-suave">{t(caducado ? 'admin.demoCaducado' : 'admin.caduca', { cuando: dia(x.caducaEn) })} · {x.usadoEn ? t(x.usos === 1 ? 'admin.demoUso1' : 'admin.demoUsos', { n: x.usos, cuando: momento(x.usadoEn) }) : t('admin.demoSinUso')}</span></p>
      {!caducado && <input readOnly aria-label={t('admin.demoEnlace', { nota: x.nota })} value={x.url} onFocus={(e) => e.target.select()} className="min-h-12 w-full rounded-xl border-2 border-suave/60 bg-white px-3 py-2 text-base" />}
      <div className="flex flex-wrap items-center gap-x-6">
        {!caducado && <Boton estilo="secundario" aria-label={`${t('admin.copiar')}: ${x.nota}`} onClick={() => void navigator.clipboard.writeText(x.url).then(() => setCopiado(true), () => undefined)}>{t('admin.copiar')}</Boton>}
        <Boton estilo="discreto" aria-label={`${t('admin.anular')}: ${x.nota}`} disabled={anular.isPending} onClick={() => anular.mutate(undefined)}>{t('admin.anular')}</Boton>
        <span role="status">{copiado && t('admin.copiado')}</span>
      </div>
      <Fallo error={caducada(anular.error) ? null : anular.error} />
    </li>
  );
};
const Demo = ({ xs }: { xs: EnlaceDemo[] }) => {
  const [nota, setNota] = useState('');
  const crear = useAdmin(() => llamar('POST', '/admin/demo', { nota }).then(() => setNota('')));
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Tarjeta>
        <form className="grid gap-4 [&>div:empty]:-mt-4" onSubmit={(e) => { e.preventDefault(); crear.mutate(undefined); }}>
          <h2>{t('admin.demoNuevo')}</h2>
          <Campo etiqueta={t('admin.demoPara')} ayuda={t('admin.demoParaAyuda')} required maxLength={120} value={nota} onChange={(e) => setNota(e.target.value)} />
          <Fallo error={caducada(crear.error) ? null : crear.error} />
          <p><Boton type="submit" disabled={crear.isPending}>{t('admin.demoCrear')}</Boton></p>
        </form>
      </Tarjeta>
      <Tarjeta className="grid gap-2">
        <h2>{t('admin.demoEnlaces')}</h2>
        {xs.length ? <ul className="divide-y divide-linea">{xs.map((x) => <Enlazado key={x.id} x={x} />)}</ul> : <p className="text-suave">{t('admin.demoNinguno')}</p>}
      </Tarjeta>
    </div>
  );
};

const Registro = ({ xs }: { xs: AnotacionAdmin[] }) => (
  <Tarjeta className="grid gap-2">
    <h2>{t('admin.registro')}</h2>
    <ol className="divide-y divide-linea">
      {xs.map((x) => (
        <li key={x.id} className="flex flex-wrap items-baseline justify-between gap-x-6 py-3">
          <p className="min-w-0 wrap-anywhere"><strong>{t(`admin.accion.${x.accion}`)}</strong>{x.haySobre && `: ${x.sobre ?? t('admin.yaNo')}`}<span className="block text-base text-suave">{x.actor ?? t('admin.yaNo')}</span></p>
          <time dateTime={x.creadoEn} className="text-base text-suave">{momento(x.creadoEn)}</time>
        </li>
      ))}
    </ol>
  </Tarjeta>
);

const Pedir = ({ email }: { email: string }) => {
  const pedir = useMutation({ mutationFn: () => llamar('POST', '/admin/confirmacion') });
  return (
    <Portada>
      <Titulo>{t(pedir.isSuccess ? 'entrar.enviadoTitulo' : 'admin.titulo')}</Titulo>
      <p>{t(pedir.isSuccess ? 'admin.enviado' : 'admin.confirma', { email })}</p>
      <Fallo error={pedir.error} />
      {!pedir.isSuccess && <Boton disabled={pedir.isPending} onClick={() => pedir.mutate()}>{t('admin.pedir')}</Boton>}
    </Portada>
  );
};

export const Administracion = () => {
  const yo = useQuery(consultas.yo).data!;
  const pedida = useSearchParams()[0].get('ver') ?? '';
  const ver = ['invitaciones', 'demo', 'registro'].includes(pedida) ? pedida : '';
  // Cada vista pide lo suyo al abrirse, para que esté al día
  const cuentas = useQuery({ ...consultas.adminCuentas, enabled: yo.administra && ver === '' });
  const invitaciones = useQuery({ ...consultas.adminInvitaciones, enabled: yo.administra && ver === 'invitaciones' });
  const demo = useQuery({ ...consultas.adminDemo, enabled: yo.administra && ver === 'demo' });
  const registro = useQuery({ ...consultas.adminRegistro, enabled: yo.administra && ver === 'registro' });
  if (!yo.administra) return <NoExiste />;
  const error = { invitaciones: invitaciones.error, demo: demo.error, registro: registro.error }[ver] ?? (ver ? null : cuentas.error);
  if (caducada(error)) return <Pedir email={yo.email} />;
  const esperando = <Cargando />;
  return (
    <div className="grid gap-6">
      <Encabezado titulo={t('admin.titulo')}>
        <Vistas etiqueta={t('admin.titulo')} actual={ver} vistas={[{ id: '', texto: t('admin.cuentas') }, { id: 'invitaciones', texto: t('admin.invitaciones') }, { id: 'demo', texto: t('admin.demo') }, { id: 'registro', texto: t('admin.registro') }]} />
      </Encabezado>
      <Fallo error={error} />
      {error ? null : ver === 'invitaciones' ? (invitaciones.data ? <Invitaciones i={invitaciones.data} /> : esperando)
        : ver === 'demo' ? (demo.data ? <Demo xs={demo.data} /> : esperando)
        : ver === 'registro' ? (registro.data ? <Registro xs={registro.data} /> : esperando)
        : cuentas.data ? <Cuentas cuentas={cuentas.data} /> : esperando}
    </div>
  );
};

/** Desde el correo. Vale solo en el navegador donde se pidió: es esa sesión la que queda confirmada. */
export const AbrirAdministracion = () => {
  const token = useSecreto();
  const ir = useNavigate();
  const qc = useQueryClient();
  const yo = useQuery(consultas.yo);
  const abrir = useMutation({ mutationFn: () => llamar('POST', '/admin/abrir', { token }) });
  useEffect(() => { if (abrir.isSuccess) void qc.resetQueries({ queryKey: ['admin'] }).then(() => ir('/admin', { replace: true })); }, [abrir.isSuccess, ir, qc]);
  const estado = (abrir.error as ErrorApi | null)?.estado;
  if (yo.isPending) return <Cargando />;
  if (!token && !abrir.isSuccess) return <Navigate to="/admin" replace />;
  if (!yo.data) return <Portada><Titulo>{t('admin.titulo')}</Titulo><p>{t('admin.otroNavegador')}</p></Portada>;
  if (estado && [400, 403, 410].includes(estado)) return <Portada><Titulo>{t('cuenta.enlaceCaducado')}</Titulo><Enlace a="/admin">{t('entrar.pedirOtro')}</Enlace></Portada>;
  return (
    <Portada>
      <Titulo>{t('admin.titulo')}</Titulo>
      <Fallo error={abrir.error} />
      <Boton disabled={abrir.isPending || abrir.isSuccess} onClick={() => abrir.mutate()}>{t('admin.abrir')}</Boton>
    </Portada>
  );
};
