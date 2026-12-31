import type { Alegacion, AnotacionAdmin, Avisos, Cierre, Conversacion, CuentaAdmin, EnlaceDemo, DetalleProceso, EstadoDemo, Evento, HerenciaDeCuenta, Inventario, InvitacionesAdmin, MiPropuesta, MisPreferencias, PreferenciasRecibidas, ProcesoEnLista, SeguimientoPreferencias, SesionAbierta, Simulador, SinInteres, SinLeer, Taller, Voluntad, Yo } from '@coherencia/comun';
import { QueryClient, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { prepararSubida } from './archivos.ts';
import { t } from './textos/index.ts';

export class ErrorApi extends Error {
  constructor(readonly estado: number, mensaje: string, readonly codigo?: string) {
    super(mensaje);
  }
}

export const llamar = async <T>(metodo: string, ruta: string, cuerpo?: unknown): Promise<T> => {
  let r: Response;
  try {
    r = await fetch(`/api${ruta}`, {
      method: metodo,
      headers: cuerpo === undefined || cuerpo instanceof FormData ? {} : { 'Content-Type': 'application/json' },
      body: cuerpo === undefined || cuerpo instanceof FormData ? cuerpo : JSON.stringify(cuerpo),
    });
  } catch {
    throw new ErrorApi(0, t('error.red'));
  }
  if (r.status === 204) return undefined as T;
  const datos = await r.json().catch(() => ({}));
  if (r.ok) return datos as T;
  if (r.status === 413) throw new ErrorApi(413, t('bien.pesa'));
  // Los que llevan código, los 410 y los 429 están escritos para la persona; el resto, no
  const propio = (datos.codigo || [410, 429].includes(r.status)) && typeof datos.message === 'string' ? (datos.message as string) : null;
  throw new ErrorApi(
    r.status,
    datos.codigo === 'YA_EXISTE' ? t('error.correoRepetido') : (propio ?? t(r.status === 400 ? 'error.datos' : 'error.general')),
    datos.codigo,
  );
};

/** Solo si la última vez había sesión, para no enseñar la página de inicio mientras se comprueba. No identifica a nadie. */
const MARCA = 'con-sesion';
export const habiaSesion = () => { try { return localStorage.getItem(MARCA) !== null; } catch { return false; } };
const recordarSesion = (hay: boolean) => { try { if (hay) localStorage.setItem(MARCA, ''); else localStorage.removeItem(MARCA); } catch { /* sin almacenamiento, se ve un momento la de inicio */ } };

export const cliente = new QueryClient({
  defaultOptions: { queries: { retry: (n, e) => n < 2 && !(e instanceof ErrorApi && e.estado >= 400 && e.estado < 500) } },
});

export const consultas = {
  yo: queryOptions({ queryKey: ['yo'], queryFn: () => llamar<Yo>('GET', '/yo').catch((e: ErrorApi) => (e.estado === 401 ? null : Promise.reject(e))).then((yo) => { recordarSesion(!!yo); return yo; }) }),
  adminCuentas: queryOptions({ queryKey: ['admin', 'cuentas'], queryFn: () => llamar<CuentaAdmin[]>('GET', '/admin/cuentas') }),
  adminInvitaciones: queryOptions({ queryKey: ['admin', 'invitaciones'], queryFn: () => llamar<InvitacionesAdmin>('GET', '/admin/invitaciones') }),
  adminDemo: queryOptions({ queryKey: ['admin', 'demo'], queryFn: () => llamar<EnlaceDemo[]>('GET', '/admin/demo') }),
  adminRegistro: queryOptions({ queryKey: ['admin', 'registro'], queryFn: () => llamar<AnotacionAdmin[]>('GET', '/admin/registro') }),
  demo: queryOptions({ queryKey: ['demo'], queryFn: () => llamar<EstadoDemo>('GET', '/demo'), staleTime: Infinity }),
  sesiones: queryOptions({ queryKey: ['cuenta', 'sesiones'], queryFn: () => llamar<SesionAbierta[]>('GET', '/yo/sesiones') }),
  misHerencias: queryOptions({ queryKey: ['procesos', 'cuenta'], queryFn: () => llamar<HerenciaDeCuenta[]>('GET', '/yo/herencias') }),
  /** Cuelga de los procesos: cualquier cambio en uno la vuelve a pedir. */
  avisos: queryOptions({ queryKey: ['procesos', 'avisos'], queryFn: () => llamar<Avisos>('GET', '/yo/avisos') }),
  procesos: queryOptions({ queryKey: ['procesos'], queryFn: () => llamar<ProcesoEnLista[]>('GET', '/procesos') }),
  proceso: (id: string) => queryOptions({ queryKey: ['procesos', id], queryFn: () => llamar<DetalleProceso>('GET', `/procesos/${id}`) }),
  inventario: (id: string) => queryOptions({ queryKey: ['procesos', id, 'inventario'], queryFn: () => llamar<Inventario>('GET', `/procesos/${id}/inventario`) }),
  alegaciones: (id: string) => queryOptions({ queryKey: ['procesos', id, 'alegaciones'], queryFn: () => llamar<Alegacion[]>('GET', `/procesos/${id}/alegaciones`) }),
  conversaciones: (id: string) => queryOptions({ queryKey: ['procesos', id, 'mensajes', 'lista'], queryFn: () => llamar<Conversacion[]>('GET', `/procesos/${id}/mensajes`) }),
  sinLeer: (id: string) => queryOptions({ queryKey: ['procesos', id, 'mensajes', 'sin-leer'], queryFn: () => llamar<SinLeer>('GET', `/procesos/${id}/mensajes/sin-leer`) }),
  voluntad: (id: string) => queryOptions({ queryKey: ['procesos', id, 'voluntad'], queryFn: () => llamar<Voluntad>('GET', `/procesos/${id}/condiciones`) }),
  preferencias: (id: string) => queryOptions({ queryKey: ['procesos', id, 'preferencias'], queryFn: () => llamar<MisPreferencias>('GET', `/procesos/${id}/preferencias`) }),
  seguimiento: (id: string) => queryOptions({ queryKey: ['procesos', id, 'seguimiento'], queryFn: () => llamar<SeguimientoPreferencias>('GET', `/procesos/${id}/preferencias/seguimiento`) }),
  recibidas: (id: string) => queryOptions({ queryKey: ['procesos', id, 'recibidas'], queryFn: () => llamar<PreferenciasRecibidas>('GET', `/procesos/${id}/preferencias/recibidas`) }),
  sinInteres: (id: string) => queryOptions({ queryKey: ['procesos', id, 'sin-interes'], queryFn: () => llamar<SinInteres>('GET', `/procesos/${id}/preferencias/sin-interes`) }),
  propuesta: (id: string, version?: number) => queryOptions({ queryKey: ['procesos', id, 'propuesta', version ?? 'ultima'], queryFn: () => llamar<MiPropuesta>('GET', `/procesos/${id}/propuesta${version ? `?version=${version}` : ''}`) }),
  taller: (id: string) => queryOptions({ queryKey: ['procesos', id, 'taller'], queryFn: () => llamar<Taller>('GET', `/procesos/${id}/propuesta/taller`) }),
  simulador: (id: string) => queryOptions({ queryKey: ['procesos', id, 'simulador'], queryFn: () => llamar<Simulador>('GET', `/procesos/${id}/simulador`) }),
  cierre: (id: string) => queryOptions({ queryKey: ['procesos', id, 'cierre'], queryFn: () => llamar<Cierre>('GET', `/procesos/${id}/cierre`) }),
  actividad: (id: string) => queryOptions({ queryKey: ['procesos', id, 'actividad'], queryFn: () => llamar<Evento[]>('GET', `/procesos/${id}/actividad`) }),
};

/**
 * Si la persona ha tocado algo en los últimos cinco minutos. Lo que se consulta cada poco se para sin uso:
 * así la base de datos puede suspenderse y no gasta las horas del plan gratuito.
 */
export const useEnUso = () => {
  const [enUso, setEnUso] = useState(true);
  useEffect(() => {
    let reloj: ReturnType<typeof setTimeout>;
    const usar = () => {
      setEnUso(true);
      clearTimeout(reloj);
      reloj = setTimeout(() => setEnUso(false), 5 * 60_000);
    };
    const gestos = ['pointermove', 'pointerdown', 'keydown', 'scroll', 'focus'] as const;
    usar();
    for (const g of gestos) addEventListener(g, usar, { passive: true, capture: true });
    return () => { clearTimeout(reloj); for (const g of gestos) removeEventListener(g, usar, { capture: true }); };
  }, []);
  return enUso;
};

/** Cambio dentro de un proceso. Al terminar, bien o mal, se vuelven a pedir los datos. */
export const useCambio = (procesoId: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ metodo, ruta, cuerpo }: { metodo: 'POST' | 'PUT' | 'PATCH' | 'DELETE'; ruta: string; cuerpo?: unknown }) =>
      llamar<{ id: string } | undefined>(metodo, `/procesos/${procesoId}${ruta}`, cuerpo),
    onSettled: () => qc.invalidateQueries({ queryKey: ['procesos'] }),
  });
};

export const subirArchivo = async (procesoId: string, lugar: `bienes/${string}/adjuntos` | `herencias/${string}/documentos`, tipo: 'FOTO' | 'DOCUMENTO', archivo: File, paraTodos = true) => {
  const f = new FormData();
  f.set('tipo', tipo);
  f.set('paraTodos', String(paraTodos));
  f.set('archivo', await prepararSubida(archivo));
  return llamar<{ id: string }>('POST', `/procesos/${procesoId}/${lugar}`, f);
};
export const subirDocumentoDeAlegacion = async (procesoId: string, alegacionId: string, archivo: File) => {
  const f = new FormData();
  f.set('archivo', await prepararSubida(archivo));
  return llamar<{ id: string }>('POST', `/procesos/${procesoId}/alegaciones/${alegacionId}/documentos`, f);
};
export const urlAdjunto = (procesoId: string, id: string) => `/api/procesos/${procesoId}/adjuntos/${id}`;
