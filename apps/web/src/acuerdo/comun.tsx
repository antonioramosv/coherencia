import type { Cierre, DetalleProceso, ParteDePersona } from '@coherencia/comun';
import { euros } from '@coherencia/comun';
import { t } from '../textos/index.ts';

export type P = { p: DetalleProceso };
export type PC = P & { c: Cierre };
export const lista = (xs: string[]) => new Intl.ListFormat('es').format(xs);
export const enAcuerdo = (p: DetalleProceso) => p.fase === 'RECLAMACIONES' || p.fase === 'ACEPTACION';

const dinero = (x: ParteDePersona) => t(x.importeCent < 0 ? 'acu.aporta' : 'acu.recibe', { importe: euros(Math.abs(x.importeCent)) });

/** Qué cambia para cada persona: solo lo que ya no es igual lleva el antes. */
export const Cambia = ({ antes, despues }: { antes: ParteDePersona[]; despues: ParteDePersona[] }) => (
  <ul className="grid gap-3 sm:grid-cols-2">
    {despues.map((x) => {
      const a = antes.find((y) => y.participanteId === x.participanteId);
      const entran = x.bienes.filter((b) => !a?.bienes.some((y) => y.id === b.id));
      const salen = a?.bienes.filter((b) => !x.bienes.some((y) => y.id === b.id)) ?? [];
      return (
        <li key={x.participanteId} className="grid content-start gap-1 rounded-xl border border-linea bg-white p-4">
          <h4 className="font-bold wrap-anywhere">{x.nombre}</h4>
          {entran.map((b) => <p key={b.id} className="font-semibold text-verde wrap-anywhere">+ {b.nombre}</p>)}
          {salen.map((b) => <p key={b.id} className="text-suave wrap-anywhere">− {b.nombre}</p>)}
          <p>{a && a.importeCent !== x.importeCent && <><span className="sr-only">{t('acu.antes')} </span><s className="text-suave">{dinero(a)}</s><br /></>}<strong>{dinero(x)}</strong></p>
        </li>
      );
    })}
  </ul>
);

/** Lista de casillas. */
export const Casillas = ({ titulo, ayuda, opciones, marcadas, cambiar }: { titulo: string; ayuda?: string; opciones: { id: string; nombre: string; nota?: string }[]; marcadas: string[]; cambiar: (xs: string[]) => void }) => (
  <fieldset>
    <legend className="font-semibold">{titulo}</legend>
    {ayuda && <p className="text-base text-suave">{ayuda}</p>}
    <div className="mt-1 grid gap-2">
      {opciones.map((o) => {
        const si = marcadas.includes(o.id);
        return (
          <label key={o.id} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-2 px-3 py-2 ${si ? 'border-verde bg-verde-claro' : 'border-linea bg-white'}`}>
            <input type="checkbox" checked={si} onChange={() => cambiar(si ? marcadas.filter((x) => x !== o.id) : [...marcadas, o.id])} className="size-5 shrink-0 accent-verde" />
            <span className="min-w-0 wrap-anywhere">{o.nombre}{o.nota && <span className="block text-base text-suave">{o.nota}</span>}</span>
          </label>
        );
      })}
    </div>
  </fieldset>
);

/** Lo que hay además de la respuesta. Lo usan el menú y la propia pantalla. */
export const vistasDeAcuerdo = (p: DetalleProceso, c: Cierre): { id: 'intercambios' | 'encuentro'; texto: string; avisos?: number }[] => [
  ...(enAcuerdo(p) && c.numero !== null && (c.mia || c.intercambios.length > 0) ? [{ id: 'intercambios' as const, texto: t('int.titulo'), avisos: c.intercambios.filter((x) => x.meToca).length }] : []),
  ...((enAcuerdo(p) && p.miRol === 'COORDINADOR') || c.encuentros.length > 0 ? [{ id: 'encuentro' as const, texto: t('enc.titulo') }] : []),
];
