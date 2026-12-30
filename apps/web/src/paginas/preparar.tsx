import { type DetalleProceso, escribirFraccion, type Herencia, leerFraccion, type Participante, sumarFracciones, sumanUno } from '@coherencia/comun';
import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { useCambio } from '../api.ts';
import { Boton, Campo, Enlace, Fallo, nombreDe, Opciones, papelDe, Selector, Tarjeta, Titulo } from '../componentes.tsx';
import { t } from '../textos/index.ts';
import { AbrirInventario, Gestion } from '../patrimonio/Gestion.tsx';
import { CamposHerencia, deHerencia, herenciaVacia, paraEnviar } from './herencia.tsx';
import { ConProceso } from './proceso.tsx';

const PASOS = ['herencias', 'personas', 'cuotas', 'bienes', 'revision'] as const;
type Paso = (typeof PASOS)[number];

export const Preparar = () => {
  const { paso } = useParams();
  const [sinGuardar, setSinGuardar] = useState<string[]>([]);
  useEffect(() => setSinGuardar([]), [paso]);
  return (
    <ConProceso>
      {(p) => {
        const n = PASOS.indexOf(paso as Paso);
        if (n < 0 || p.miRol !== 'COORDINADOR' || p.fase !== 'BORRADOR') return <Navigate to={`/procesos/${p.id}`} replace />;
        const avisar = (id: string, si: boolean) => setSinGuardar((antes) => [...antes.filter((x) => x !== id), ...(si ? [id] : [])]);
        const ruta = (i: number) => `/procesos/${p.id}/preparar/${PASOS[i]}`;
        const Contenido = { herencias: Herencias, personas: Personas, cuotas: Cuotas, bienes: Gestion, revision: Revision }[PASOS[n]];
        return (
          <div className={`mx-auto grid gap-6 ${paso === 'bienes' ? '' : 'max-w-2xl'}`}>
            <nav aria-label={p.nombre}>
              <p><Link to={`/procesos/${p.id}`}>{p.nombre}</Link> <span className="text-suave">· {t('paso.de', { n: n + 1, total: PASOS.length })}</span></p>
              <ol className="mt-1 flex flex-wrap gap-x-5">
                {PASOS.map((x, i) => (
                  <li key={x}>
                    <Link to={ruta(i)} aria-current={i === n ? 'step' : undefined} className={`inline-flex min-h-12 items-center ${i === n ? 'font-semibold no-underline' : ''}`}>{t(`paso.${x}`)}</Link>
                  </li>
                ))}
              </ol>
            </nav>
            <Contenido p={p} avisar={avisar} />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-linea pt-5">
              {n > 0 ? <Enlace a={ruta(n - 1)} estilo="discreto">{t('paso.anterior')}</Enlace> : <span />}
              {sinGuardar.length > 0 ? <p className="font-semibold">{t('cuotas.sinGuardar')}</p> : n < PASOS.length - 1 ? <Enlace a={ruta(n + 1)}>{t('paso.siguiente')}</Enlace> : <Enlace a={`/procesos/${p.id}`}>{t('revision.terminar')}</Enlace>}
            </div>
          </div>
        );
      }}
    </ConProceso>
  );
};

type P = { p: DetalleProceso };
type ConAviso = P & { avisar: (id: string, sinGuardar: boolean) => void };

const FormularioHerencia = ({ p, h, cerrar }: P & { h?: Herencia; cerrar: () => void }) => {
  const [f, setF] = useState(h ? deHerencia(h) : herenciaVacia);
  // La versión que se leyó al abrir: si alguien cambia algo mientras tanto, no se pisa
  const [version] = useState(h?.version);
  const cambio = useCambio(p.id);
  return (
    <form className="grid gap-5" onSubmit={(e) => {
      e.preventDefault();
      cambio.mutate(h ? { metodo: 'PATCH', ruta: `/herencias/${h.id}`, cuerpo: { ...paraEnviar(f), version } } : { metodo: 'POST', ruta: '/herencias', cuerpo: paraEnviar(f) }, { onSuccess: cerrar });
    }}>
      {h && <Campo etiqueta={t('herencia.nombre')} required maxLength={120} value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />}
      <CamposHerencia valor={f} cambiar={setF} />
      <Fallo error={cambio.error} />
      <div className="flex flex-wrap gap-3">
        <Boton type="submit" disabled={cambio.isPending}>{t('app.guardar')}</Boton>
        <Boton estilo="discreto" onClick={cerrar}>{t('app.cancelar')}</Boton>
      </div>
    </form>
  );
};

const Herencias = ({ p }: P) => {
  const [abierta, setAbierta] = useState<string | null>(null);
  const [quitar, setQuitar] = useState<string | null>(null);
  const cambio = useCambio(p.id);
  const cerrar = () => setAbierta(null);
  return (
    <>
      <Titulo>{t('proceso.herencias')}</Titulo>
      <Fallo error={cambio.error} />
      {p.herencias.map((h) => (
        <Tarjeta key={h.id}>
          <h2>{h.nombre}</h2>
          {abierta === h.id ? <div className="mt-4"><FormularioHerencia p={p} h={h} cerrar={cerrar} /></div> : quitar === h.id ? (
            <div className="mt-3 grid gap-3">
              <p>{t('herencia.confirmarEliminar', { nombre: h.nombre })}</p>
              <div className="flex flex-wrap gap-3">
                <Boton estilo="secundario" disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'DELETE', ruta: `/herencias/${h.id}` }, { onError: () => setQuitar(null) })}>{t('herencia.siEliminar')}</Boton>
                <Boton estilo="discreto" onClick={() => setQuitar(null)}>{t('app.cancelar')}</Boton>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-x-5">
              <Boton estilo="discreto" onClick={() => setAbierta(h.id)}>{t('herencia.editar', { nombre: h.nombre })}</Boton>
              {p.herencias.length > 1 && <Boton estilo="discreto" onClick={() => setQuitar(h.id)}>{t('herencia.eliminar', { nombre: h.nombre })}</Boton>}
            </div>
          )}
        </Tarjeta>
      ))}
      {abierta === 'nueva' ? <Tarjeta><FormularioHerencia p={p} cerrar={cerrar} /></Tarjeta> : (
        <div className="grid justify-items-start gap-2">
          <p className="text-suave">{t('herencia.anadirAyuda')}</p>
          <Boton estilo="secundario" onClick={() => setAbierta('nueva')}>{t('herencia.anadir')}</Boton>
        </div>
      )}
    </>
  );
};

type RolNuevo = 'HEREDERO' | 'REPRESENTANTE' | 'OBSERVADOR';
const NuevaPersona = ({ p, cerrar }: P & { cerrar: () => void }) => {
  const [f, setF] = useState({ nombre: '', email: '', rol: 'HEREDERO' as RolNuevo, representaAId: '', esArbitro: false });
  const cambio = useCambio(p.id);
  const herederos = p.participantes.filter((x) => x.rol === 'HEREDERO');
  return (
    <form className="grid gap-5" onSubmit={(e) => {
      e.preventDefault();
      const cuerpo = { nombre: f.nombre, email: f.email || null, rol: f.rol, representaAId: f.rol === 'REPRESENTANTE' ? f.representaAId : null, esArbitro: f.rol === 'OBSERVADOR' && f.esArbitro };
      cambio.mutate({ metodo: 'POST', ruta: '/participantes', cuerpo }, { onSuccess: cerrar });
    }}>
      <Campo etiqueta={t('personas.nombre')} required maxLength={80} autoComplete="off" autoFocus value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />
      <Campo etiqueta={t('personas.correo')} opcional ayuda={t('personas.correoAyuda')} type="email" autoComplete="off" maxLength={254} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
      <Opciones titulo={t('personas.papel')} nombre="papel" valor={f.rol} cambiar={(rol) => setF({ ...f, rol })}
        opciones={(['HEREDERO', 'REPRESENTANTE', 'OBSERVADOR'] as const).filter((r) => r !== 'REPRESENTANTE' || herederos.length).map((valor) => ({ valor, texto: t(`personas.${valor}`), ayuda: t(`personas.${valor}Ayuda`) }))} />
      {f.rol === 'REPRESENTANTE' && (
        <>
          <Selector etiqueta={t('personas.representaA')} valor={f.representaAId} cambiar={(representaAId) => setF({ ...f, representaAId })} opciones={herederos} />
          <p className="rounded-xl bg-verde-claro p-3">{t('personas.avisoMenor')}</p>
        </>
      )}
      {f.rol === 'OBSERVADOR' && (
        <label className="flex min-h-12 cursor-pointer items-center gap-3">
          <input type="checkbox" className="size-5 shrink-0 accent-verde" checked={f.esArbitro} onChange={(e) => setF({ ...f, esArbitro: e.target.checked })} />
          {t('personas.arbitro')}
        </label>
      )}
      <Fallo error={cambio.error} />
      <div className="flex flex-wrap gap-3">
        <Boton type="submit" disabled={cambio.isPending}>{t('app.guardar')}</Boton>
        <Boton estilo="discreto" onClick={cerrar}>{t('app.cancelar')}</Boton>
      </div>
    </form>
  );
};

const Persona = ({ p, x }: P & { x: Participante }) => {
  const [modo, setModo] = useState<'ver' | 'editar' | 'quitar'>('ver');
  const [nombre, setNombre] = useState(x.nombre);
  const [email, setEmail] = useState(x.email ?? '');
  const [version, setVersion] = useState(x.version);
  const editar = () => {
    setNombre(x.nombre);
    setEmail(x.email ?? '');
    setVersion(x.version);
    cambio.reset();
    setModo('editar');
  };
  const cambio = useCambio(p.id);
  const ruta = `/participantes/${x.id}`;
  const deOtra = { nombre: x.nombre };
  return (
    <li>
      <Tarjeta>
        <h3>{x.nombre}{x.soyYo && ` (${t('rol.tu')})`}</h3>
        <p className="text-suave">{papelDe(p, x)} · {t(!x.email ? 'invitado.sinCorreo' : `invitado.${x.estadoInvitacion}`)}{!x.soyYo && x.email && ` · ${x.email}`}</p>
        <Fallo error={cambio.error} />
        {modo === 'editar' && (
          <form className="mt-3 grid gap-4" onSubmit={(e) => {
            e.preventDefault();
            cambio.mutate({ metodo: 'PATCH', ruta, cuerpo: { nombre, email: x.estadoInvitacion === 'ACEPTADA' ? undefined : email || null, version } }, { onSuccess: () => setModo('ver') });
          }}>
            <Campo etiqueta={t('personas.nombre')} required maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} />
            {x.estadoInvitacion !== 'ACEPTADA' && <Campo etiqueta={t('personas.correo')} opcional type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />}
            <div className="flex flex-wrap gap-3">
              <Boton type="submit" disabled={cambio.isPending}>{t('app.guardar')}</Boton>
              <Boton estilo="discreto" onClick={() => setModo('ver')}>{t('app.cancelar')}</Boton>
            </div>
          </form>
        )}
        {modo === 'quitar' && (
          <div className="mt-3 grid gap-3">
            <p>{t('personas.confirmarEliminar', deOtra)}</p>
            <div className="flex flex-wrap gap-3">
              <Boton estilo="secundario" disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'DELETE', ruta }, { onError: () => setModo('ver') })}>{t('personas.siQuitar')}</Boton>
              <Boton estilo="discreto" onClick={() => setModo('ver')}>{t('app.cancelar')}</Boton>
            </div>
          </div>
        )}
        {modo === 'ver' && (
          <div className="flex flex-wrap gap-x-5">
            {x.email && x.estadoInvitacion !== 'ACEPTADA' && (
              <Boton estilo="discreto" disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'POST', ruta: `${ruta}/invitacion` })}>
                {t(x.estadoInvitacion === 'ENVIADA' ? 'personas.reenviar' : 'personas.invitar', deOtra)}
              </Boton>
            )}
            {x.estadoInvitacion === 'ENVIADA' && <Boton estilo="discreto" disabled={cambio.isPending} onClick={() => cambio.mutate({ metodo: 'DELETE', ruta: `${ruta}/invitacion` })}>{t('personas.revocar', deOtra)}</Boton>}
            <Boton estilo="discreto" onClick={editar}>{t('personas.editar', deOtra)}</Boton>
            {x.rol !== 'COORDINADOR' && <Boton estilo="discreto" onClick={() => setModo('quitar')}>{t('personas.eliminar', deOtra)}</Boton>}
          </div>
        )}
      </Tarjeta>
    </li>
  );
};

const Personas = ({ p }: P) => {
  const [anadiendo, setAnadiendo] = useState(false);
  return (
    <>
      <Titulo>{t('personas.titulo')}</Titulo>
      <p>{t('personas.intro')}</p>
      <ul className="grid gap-4">{p.participantes.map((x) => <Persona key={x.id} p={p} x={x} />)}</ul>
      {anadiendo ? <Tarjeta><NuevaPersona p={p} cerrar={() => setAnadiendo(false)} /></Tarjeta> : <p><Boton estilo="secundario" onClick={() => setAnadiendo(true)}>{t('personas.anadir')}</Boton></p>}
    </>
  );
};

const CuotasDe = ({ p, h, avisar }: ConAviso & { h: Herencia }) => {
  const personas = p.participantes.filter((x) => x.rol === 'HEREDERO' || x.rol === 'COORDINADOR');
  const inicial = () => Object.fromEntries(personas.map((x) => { const c = h.cuotas.find((y) => y.participanteId === x.id); return [x.id, c ? escribirFraccion(c) : '']; }));
  const [v, setV] = useState<Record<string, string>>(inicial);
  const cambio = useCambio(p.id);
  // Tras guardar, o si alguien las cambió a la vez, se muestran las que hay en el servidor
  useEffect(() => { setV(inicial()); avisar(h.id, false); }, [h.version]);
  const leidas = personas.map((x) => ({ x, texto: v[x.id]?.trim() ?? '', f: leerFraccion(v[x.id] ?? '') }));
  const validas = leidas.flatMap(({ x, f }) => (f ? [{ participanteId: x.id, ...f }] : []));
  const hayError = leidas.some(({ texto, f }) => texto && !f);
  const suma = sumarFracciones(validas);
  const dif = { num: Math.abs(suma.den - suma.num), den: suma.den };
  const poner = (nuevo: Record<string, string>) => { setV(nuevo); cambio.reset(); avisar(h.id, true); };
  const iguales = () => {
    // Quien coordina solo entra si ya tiene cuota: heredar no se da por supuesto
    const quienes = personas.filter((x) => x.rol === 'HEREDERO' || v[x.id]?.trim());
    poner(Object.fromEntries(personas.map((x) => [x.id, quienes.includes(x) ? escribirFraccion({ num: 1, den: quienes.length }) : ''])));
  };
  return (
    <Tarjeta>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (!hayError) cambio.mutate({ metodo: 'PUT', ruta: `/herencias/${h.id}/cuotas`, cuerpo: { version: h.version, cuotas: validas } }, { onSuccess: () => avisar(h.id, false) }); }}>
        <h2>{h.nombre}</h2>
        {personas.length > 2 && <p><Boton estilo="discreto" onClick={iguales}>{t('cuotas.iguales')}</Boton></p>}
        {leidas.map(({ x, texto, f }) => (
          <Campo key={x.id} etiqueta={t('cuotas.campo', { nombre: x.nombre })} ayuda={x.rol === 'COORDINADOR' ? t('rol.COORDINADOR') : undefined} autoComplete="off" maxLength={9} value={v[x.id] ?? ''}
            error={texto && !f ? t('cuotas.mal', { valor: texto }) : null} onChange={(e) => poner({ ...v, [x.id]: e.target.value })} />
        ))}
        <p role="status" className="rounded-xl bg-verde-claro p-3 font-semibold">
          {sumanUno(validas) ? t('cuotas.completa') : t(suma.num > suma.den ? 'cuotas.sobra' : 'cuotas.falta', { suma: escribirFraccion(suma), resto: escribirFraccion(dif) })}
          {cambio.isSuccess && ` ${t('cuotas.guardado')}.`}
        </p>
        <Fallo error={cambio.error} />
        <p><Boton type="submit" estilo="secundario" disabled={cambio.isPending || hayError}>{t('cuotas.guardar')}</Boton></p>
      </form>
    </Tarjeta>
  );
};
const Cuotas = ({ p, avisar }: ConAviso) => (
  <>
    <Titulo>{t('cuotas.titulo')}</Titulo>
    <p>{t('cuotas.intro')} {t('cuotas.noHereda')}</p>
    {p.herencias.map((h) => <CuotasDe key={h.id} p={p} h={h} avisar={avisar} />)}
  </>
);

const DONDE = { FALTAN_HEREDEROS: 'personas', CUOTAS_NO_SUMAN_UNO: 'cuotas', HEREDERO_SIN_CUOTA: 'cuotas', HEREDERO_SIN_CONTACTO: 'personas', SIN_BIENES: 'bienes' } as const;
const Revision = ({ p }: P) => (
  <>
    <Titulo>{t('revision.titulo')}</Titulo>
    {p.pendientes.length ? (
      <Tarjeta>
        <h2>{t('revision.falta')}</h2>
        <ul className="mt-2 list-disc pl-6">
          {p.pendientes.map((x) => (
            <li key={x.codigo + (x.herenciaId ?? '') + (x.participanteId ?? '')} className="py-1">
              <Link to={`/procesos/${p.id}/preparar/${DONDE[x.codigo]}`}>{t(`pendiente.${x.codigo}`, { nombre: nombreDe(p, x.herenciaId ?? x.participanteId) })}</Link>
            </li>
          ))}
        </ul>
      </Tarjeta>
    ) : <Tarjeta><p className="font-semibold">{t('revision.completa')}</p><p className="my-2">{t('revision.bienes')}</p><AbrirInventario p={p} /></Tarjeta>}
  </>
);
