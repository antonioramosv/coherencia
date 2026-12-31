import { type PointerEvent as PunteroReact, useEffect, useRef, useState } from 'react';

interface Arrastre { id: string; x: number; y: number; movido: boolean }

/** Arrastrar con ratón, lápiz o dedo. `destino` dice sobre qué está; `soltar` lo recibe, o null si no hay nada. */
export const useArrastre = (destino: (x: number, y: number) => string | null, soltar: (id: string, a: string | null) => void) => {
  const [actual, setActual] = useState<Arrastre | null>(null);
  const agarrado = actual?.id;
  const inicio = useRef({ x: 0, y: 0 });
  useEffect(() => {
    if (!agarrado) return;
    let movido = false;
    const mover = ({ clientX: x, clientY: y }: PointerEvent) => {
      // Un clic con pulso no es arrastrar
      movido ||= Math.hypot(x - inicio.current.x, y - inicio.current.y) > 6;
      if (movido) setActual({ id: agarrado, x, y, movido });
    };
    const fin = (e: PointerEvent) => {
      setActual(null);
      if (movido) soltar(agarrado, destino(e.clientX, e.clientY));
    };
    const dejar = () => setActual(null);
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') dejar(); };
    addEventListener('pointermove', mover);
    addEventListener('pointerup', fin);
    addEventListener('pointercancel', dejar);
    addEventListener('keydown', tecla);
    return () => {
      removeEventListener('pointermove', mover);
      removeEventListener('pointerup', fin);
      removeEventListener('pointercancel', dejar);
      removeEventListener('keydown', tecla);
    };
  }, [agarrado]);
  const movido = actual?.movido ? actual : null;
  return {
    actual: movido,
    sobre: movido && destino(movido.x, movido.y),
    agarrar: (id: string, e: PunteroReact) => {
      if (e.button !== 0) return;
      e.preventDefault();
      inicio.current = { x: e.clientX, y: e.clientY };
      setActual({ id, x: e.clientX, y: e.clientY, movido: false });
    },
  };
};
