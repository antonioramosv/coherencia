import type { DetalleProceso, Fase } from '@coherencia/comun';
import { type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes, useEffect, useId, useRef } from 'react';
import { Link } from 'react-router';
import { type Clave, t } from './textos/index.ts';

const boton = 'inline-flex min-h-12 items-center justify-center rounded-lg border-2 border-verde px-5 py-2 text-center font-semibold no-underline cursor-pointer disabled:cursor-wait disabled:opacity-60';
const estilos = {
  principal: `${boton} bg-verde text-white w-full sm:w-auto`,
  secundario: `${boton} text-verde`,
  claro: `${boton} bg-white text-verde w-full sm:w-auto`,
  discreto: 'inline-flex min-h-12 items-center text-left text-verde underline underline-offset-4 cursor-pointer disabled:opacity-60',
};
type Estilo = keyof typeof estilos;

export const Boton = ({ estilo = 'principal', type = 'button', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { estilo?: Estilo }) => (
  <button type={type} className={estilos[estilo]} {...p} />
);
export const Enlace = ({ a, estilo = 'principal', children }: { a: string; estilo?: Estilo; children: ReactNode }) => (
  <Link to={a} className={estilos[estilo]}>{children}</Link>
);

/** Cambia el título de la pestaña y lleva el foco al encabezado, para quien usa lector de pantalla. */
export const Titulo = ({ children }: { children: string }) => {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.title = `${children} · ${t('app.nombre')}`;
    ref.current?.focus();
  }, [children]);
  return <h1 ref={ref} tabIndex={-1} className="outline-none">{children}</h1>;
};

export const Tarjeta = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div className={`rounded-2xl border border-linea bg-papel p-5 ${className}`}>{children}</div>
);

const entrada = 'min-h-12 w-full rounded-xl border-2 border-suave/60 bg-white px-3 py-2';
export const Campo = ({ etiqueta, ayuda, error, opcional, ...p }: InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; ayuda?: string; error?: string | null; opcional?: boolean }) => {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="font-semibold">{etiqueta} {opcional && <span className="font-normal text-suave">{t('app.opcional')}</span>}</label>
      {ayuda && <p id={`${id}-a`} className="text-base text-suave">{ayuda}</p>}
      <input id={id} className={`${entrada} mt-1 ${error ? 'border-error' : ''}`} aria-invalid={!!error} aria-describedby={[ayuda && `${id}-a`, error && `${id}-e`].filter(Boolean).join(' ') || undefined} {...p} />
      {error && <p id={`${id}-e`} className="mt-1 font-semibold text-error">{error}</p>}
    </div>
  );
};

export const Opciones = <T extends string>({ titulo, nombre, valor, cambiar, opciones }: {
  titulo: string; nombre: string; valor: T; cambiar: (v: T) => void; opciones: { valor: T; texto: string; ayuda?: string }[];
}) => (
  <fieldset>
    <legend className="font-semibold">{titulo}</legend>
    <div className="mt-1 grid gap-2">
      {opciones.map((o) => (
        <label key={o.valor} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-2 px-3 py-2 ${valor === o.valor ? 'border-verde bg-verde-claro' : 'border-linea bg-white'}`}>
          <input type="radio" required name={nombre} value={o.valor} checked={valor === o.valor} onChange={() => cambiar(o.valor)} className="size-5 shrink-0 accent-verde" />
          <span>{o.texto}{o.ayuda && <span className="block text-base text-suave">{o.ayuda}</span>}</span>
        </label>
      ))}
    </div>
  </fieldset>
);

export const AreaTexto = ({ etiqueta, ayuda, opcional, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & { etiqueta: string; ayuda?: string; opcional?: boolean }) => {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="font-semibold">{etiqueta} {opcional && <span className="font-normal text-suave">{t('app.opcional')}</span>}</label>
      {ayuda && <p id={`${id}-a`} className="text-base text-suave">{ayuda}</p>}
      <textarea id={id} rows={3} className={`${entrada} mt-1`} aria-describedby={ayuda ? `${id}-a` : undefined} {...p} />
    </div>
  );
};

export const Selector = ({ etiqueta, valor, cambiar, opciones, opcional, vacio = t('personas.elegir') }: { etiqueta: string; valor: string; cambiar: (v: string) => void; opciones: { id: string; nombre: string }[]; vacio?: string | null; opcional?: boolean }) => {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="font-semibold">{etiqueta}</label>
      <select id={id} required={!opcional} value={valor} onChange={(e) => cambiar(e.target.value)} className={`${entrada} mt-1`}>
        {vacio !== null && <option value="">{vacio}</option>}
        {opciones.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
      </select>
    </div>
  );
};

export const Fallo = ({ error }: { error: Error | null }) => (
  <div role="alert">{error && <p className="rounded-xl border-2 border-error bg-papel p-3 font-semibold text-error">{error.message}</p>}</div>
);
export const Cargando = () => <p role="status" className="text-suave">{t('app.cargando')}</p>;

export const LINEA: Fase[] = ['BORRADOR', 'INVENTARIO', 'PREFERENCIAS', 'PROPUESTA', 'RECLAMACIONES', 'ACEPTACION', 'CERRADO'];
export const LineaDeFases = ({ fase }: { fase: Fase }) => {
  const n = LINEA.indexOf(fase);
  return (
    <nav aria-label={t('fase.linea')}>
      <p className="font-semibold sm:hidden">{t(`fase.${fase}`)}{n >= 0 && <span className="font-normal text-suave"> · {n + 1}/{LINEA.length}</span>}</p>
      <ol className="mt-2 flex gap-1.5">
        {LINEA.map((f, i) => (
          <li key={f} aria-current={f === fase ? 'step' : undefined} className="min-w-0 flex-1">
            <span className={`block h-2.5 rounded-full ${i < n ? 'bg-verde-medio' : i === n ? 'bg-verde' : 'bg-linea'}`} />
            <span className={`sr-only text-base leading-tight sm:not-sr-only sm:mt-2 sm:block ${i === n ? 'font-semibold' : 'text-suave'}`}>{t(`fase.${f}`)}</span>
          </li>
        ))}
      </ol>
    </nav>
  );
};

/** Una frase que la persona tiene que ver: dinero, privacidad, consecuencias. */
export const Nota = ({ children }: { children: ReactNode }) => <p className="rounded-lg border-l-4 border-verde bg-verde-claro px-4 py-3">{children}</p>;

/** Título de la pantalla con sus acciones a la derecha, o debajo si no caben. */
export const Encabezado = ({ titulo, sobre, children }: { titulo: string; sobre?: ReactNode; children?: ReactNode }) => (
  <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
    <div>{sobre}<Titulo>{titulo}</Titulo></div>
    {children && <div className="flex flex-wrap items-center gap-x-4 gap-y-3">{children}</div>}
  </div>
);

/** Nombre por identificador, de personas y herencias del proceso. */
export const nombreDe = (p: DetalleProceso, id?: string | null) => [...p.participantes, ...p.herencias].find((x) => x.id === id)?.nombre ?? '';

export const papelDe = (p: DetalleProceso, x: DetalleProceso['participantes'][0]): string =>
  x.rol === 'COORDINADOR' && x.hereda
    ? `${t('rol.COORDINADOR')} · ${t('rol.HEREDERO')}`
    : [t(`rol.${x.rol}` as Clave, { nombre: nombreDe(p, x.representaAId) }), x.esArbitro && t('rol.arbitro')].filter(Boolean).join(' · ');
