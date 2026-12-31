import type { DetalleProceso } from '@coherencia/comun';
import { euros } from '@coherencia/comun';
import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { nombreDeAlegacion } from '../alegaciones/comun.tsx';
import { consultas, urlAdjunto } from '../api.ts';
import { papelDe } from '../componentes.tsx';
import { Icono, rutaDe, useModulos } from '../marco.tsx';
import { Miniatura } from '../patrimonio/Miniatura.tsx';
import { RetratoDe } from '../personas/Persona.tsx';
import { t } from '../textos/index.ts';

type Resultado = { a: string; texto: string; nota?: string; dibujo: ReactNode };
const llano = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Todo lo de la herencia que esa persona ya puede ver: sale de las mismas consultas que las pantallas. */
const useResultados = (p: DetalleProceso, texto: string): Resultado[] => {
  const base = `/procesos/${p.id}`;
  const dentro = p.abierto && p.fase !== 'BORRADOR';
  const inv = useQuery({ ...consultas.inventario(p.id), enabled: p.abierto }).data;
  const alegaciones = useQuery({ ...consultas.alegaciones(p.id), enabled: dentro }).data ?? [];
  const modulos = useModulos(p).flatMap((m) => m.secciones.map((s): Resultado => ({ a: rutaDe(p, s), texto: s.texto, nota: m.secciones.length > 1 && s.texto !== m.texto ? m.texto : undefined, dibujo: <Icono de={m.icono} /> })));
  const q = llano(texto.trim());
  if (!q) return modulos;
  const bienes = (inv?.bienes ?? []).map((b): Resultado => {
    const foto = b.adjuntos.find((x) => x.tipo === 'FOTO');
    return { a: `${base}/bienes/${b.id}`, texto: b.nombre, nota: [b.direccion, b.netoCent !== null && euros(b.netoCent)].filter(Boolean).join(' · '), dibujo: <span className="w-14"><Miniatura foto={foto && urlAdjunto(p.id, foto.id)} categoria={b.categoria} /></span> };
  });
  const personas = p.participantes.map((x): Resultado => ({ a: p.fase === 'BORRADOR' ? `${base}/preparar/personas` : x.soyYo ? '/cuenta' : `${base}/mensajes`, texto: x.nombre, nota: papelDe(p, x), dibujo: <RetratoDe p={p} id={x.id} className="size-10 text-base" /> }));
  const suyas = alegaciones.map((x): Resultado => ({ a: `${base}/alegaciones/${x.id}`, texto: nombreDeAlegacion(x), nota: t('ale.titulo'), dibujo: <Icono de="alegaciones" /> }));
  return [...modulos, ...bienes, ...personas, ...suyas].filter((x) => q.split(/\s+/).every((y) => llano(`${x.texto} ${x.nota ?? ''}`).includes(y)))
    // Primero lo que empieza así
    .toSorted((a, b) => Number(llano(b.texto).startsWith(q)) - Number(llano(a.texto).startsWith(q))).slice(0, 12);
};

const Dialogo = ({ p, cerrar }: { p: DetalleProceso; cerrar: () => void }) => {
  const [texto, setTexto] = useState('');
  const [i, setI] = useState(0);
  const xs = useResultados(p, texto);
  const ir = useNavigate();
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  useEffect(() => { document.getElementById(`${id}-${i}`)?.scrollIntoView({ block: 'nearest' }); }, [i, id]);
  const elegir = (x?: Resultado) => { if (x) { ref.current?.close(); ir(x.a); } };
  const tecla = (e: React.KeyboardEvent) => {
    const paso = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (paso && xs.length) { e.preventDefault(); setI((i + paso + xs.length) % xs.length); }
    if (e.key === 'Enter') { e.preventDefault(); elegir(xs[i]); }
  };
  return (
    <dialog ref={ref} aria-label={t('buscar.titulo')} onClose={cerrar} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}
      className="m-auto mt-[12dvh] w-[min(38rem,calc(100vw-2rem))] overflow-hidden rounded-2xl bg-white p-0 text-tinta shadow-2xl backdrop:bg-[#1b1027]/60">
      <div className="flex items-center gap-3 border-b border-linea px-5">
        <Lupa />
        <input autoFocus role="combobox" aria-expanded aria-controls={id} aria-autocomplete="list" aria-activedescendant={xs.length ? `${id}-${i}` : undefined} aria-label={t('buscar.titulo')}
          placeholder={t('buscar.que')} value={texto} onChange={(e) => { setTexto(e.target.value); setI(0); }} onKeyDown={tecla} className="min-h-16 min-w-0 flex-1 bg-transparent text-[1.15rem] outline-none placeholder:text-suave" />
        <button type="button" onClick={() => ref.current?.close()} className="min-h-12 cursor-pointer underline underline-offset-4">{t('menu.cerrar')}</button>
      </div>
      <ul id={id} role="listbox" aria-label={t('buscar.resultados')} className="max-h-[55dvh] overflow-y-auto p-2">
        {xs.map((x, k) => (
          <li key={x.a + x.texto} id={`${id}-${k}`} role="option" aria-selected={k === i} onClick={() => elegir(x)} onPointerMove={() => setI(k)} className={`flex min-h-14 cursor-pointer items-center gap-4 rounded-lg px-3 py-1.5 ${k === i ? 'bg-verde-claro' : ''}`}>
            <span className="grid w-14 shrink-0 place-items-center">{x.dibujo}</span>
            <span className="min-w-0"><span className="block truncate font-semibold">{x.texto}</span>{x.nota && <span className="block truncate text-base text-suave">{x.nota}</span>}</span>
          </li>
        ))}
      </ul>
      <p role="status" className={xs.length ? 'sr-only' : 'px-5 pb-6 text-suave'}>{xs.length ? t('buscar.n', { n: xs.length }) : t('buscar.nada')}</p>
    </dialog>
  );
};
const Lupa = () => <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 shrink-0 fill-none stroke-current" strokeWidth="1.9" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></svg>;

/** Va a cualquier sitio de la herencia. También con Ctrl o Cmd y K. */
export const Buscar = ({ p }: { p: DetalleProceso }) => {
  const [abierto, setAbierto] = useState(false);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'k' || !(e.ctrlKey || e.metaKey) || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      setAbierto(true);
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, []);
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" onClick={() => setAbierto(true)} className="inline-flex size-12 cursor-pointer items-center justify-center rounded-lg hover:bg-white/15"><Lupa /><span className="sr-only">{t('buscar.titulo')}</span></button>
      {abierto && <Dialogo p={p} cerrar={() => setAbierto(false)} />}
    </>
  );
};
