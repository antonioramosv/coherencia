import type { DetalleProceso, Evento, ResumenProceso, Yo } from '@coherencia/comun';
import { QueryClient, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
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
      headers: cuerpo === undefined ? {} : { 'Content-Type': 'application/json' },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
  } catch {
    throw new ErrorApi(0, t('error.red'));
  }
  if (r.status === 204) return undefined as T;
  const datos = await r.json().catch(() => ({}));
  if (r.ok) return datos as T;
  // Los mensajes 409, 410 y 429 están escritos para la persona; el resto, no
  const propio = [409, 410, 429].includes(r.status) && typeof datos.message === 'string' ? (datos.message as string) : null;
  throw new ErrorApi(
    r.status,
    datos.codigo === 'YA_EXISTE' ? t('error.correoRepetido') : (propio ?? t(r.status === 400 ? 'error.datos' : 'error.general')),
    datos.codigo,
  );
};

export const cliente = new QueryClient({
  defaultOptions: { queries: { retry: (n, e) => n < 2 && !(e instanceof ErrorApi && e.estado >= 400 && e.estado < 500) } },
});

export const consultas = {
  yo: queryOptions({ queryKey: ['yo'], queryFn: () => llamar<Yo>('GET', '/yo').catch((e: ErrorApi) => (e.estado === 401 ? null : Promise.reject(e))) }),
  procesos: queryOptions({ queryKey: ['procesos'], queryFn: () => llamar<ResumenProceso[]>('GET', '/procesos') }),
  proceso: (id: string) => queryOptions({ queryKey: ['procesos', id], queryFn: () => llamar<DetalleProceso>('GET', `/procesos/${id}`) }),
  actividad: (id: string) => queryOptions({ queryKey: ['procesos', id, 'actividad'], queryFn: () => llamar<Evento[]>('GET', `/procesos/${id}/actividad`) }),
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
